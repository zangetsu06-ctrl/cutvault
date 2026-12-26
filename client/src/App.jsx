/* eslint-disable react-hooks/set-state-in-effect */
import { useCallback, useEffect, useState } from 'react';
import { ToastProvider } from './components/Toast';
import { useToast } from './components/useToast';
import { ThemeContext, useTheme } from './components/ThemeContext';
import ViewModeToggleSwitch from './components/ViewModeToggleSwitch';
import AssetFormModal from './components/AssetFormModal';
import AssetCard from './components/AssetCard';
import AssetPreviewModal from './components/AssetPreviewModal';
import ConfirmDialog from './components/ConfirmDialog';
import EmptyState from './components/EmptyState';
import AuthScreen from './components/AuthScreen';
import LandingPage from './components/LandingPage';
import PricingPage from './components/PricingPage';
import PaymentVerify from './components/PaymentVerify';
import ResetPassword from './components/ResetPassword';
import AdminDashboard from './components/AdminDashboard';
import { checkMeApi, logoutApi } from './api/auth';
import { fetchMySubscription } from './api/payments';
import {
  ApiError,
  ASSET_CATEGORIES,
  createAsset,
  deleteAsset,
  downloadAsset,
  fetchAssets,
  updateAsset,
} from './api/assets';

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  const m = Math.floor(total / 60);
  const s = Math.round(total % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatSize(bytes) {
  const num = Number(bytes) || 0;
  if (num >= 1073741824) return `${(num / 1073741824).toFixed(2)} GB`;
  if (num >= 1048576) return `${(num / 1048576).toFixed(1)} MB`;
  if (num >= 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${num} B`;
}

function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric', 
    year: 'numeric' 
  });
}

function getFileIcon(mimeType) {
  if (!mimeType) return '📄';
  if (mimeType.startsWith('video/')) return '🎬';
  if (mimeType.startsWith('audio/')) return '🎵';
  if (mimeType.startsWith('image/')) return '🖼️';
  return '📄';
}

function getCategoryColor(category, isDark) {
  const darkColors = {
    'Raw Footage': 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    'B-Roll': 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    'Music': 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    'SFX': 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    'Other': 'bg-zinc-800 text-zinc-300 border-zinc-700',
  };
  const lightColors = {
    'Raw Footage': 'bg-blue-50 text-blue-700 border-blue-200',
    'B-Roll': 'bg-amber-50 text-amber-700 border-amber-200',
    'Music': 'bg-purple-50 text-purple-700 border-purple-200',
    'SFX': 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Other': 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return isDark ? (darkColors[category] || darkColors['Other']) : (lightColors[category] || lightColors['Other']);
}

function AppContent() {
  const toast = useToast();
  const { isDark } = useTheme();
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [showAuth, setShowAuth] = useState(false);

  // Page routing state: 'library' | 'pricing' | 'payment-verify' | 'reset-password' | 'admin'
  const [page, setPage] = useState(() => {
    if (window.location.pathname.startsWith('/payment/verify')) return 'payment-verify';
    if (window.location.pathname.startsWith('/pricing')) return 'pricing';
    if (window.location.pathname.startsWith('/reset-password')) return 'reset-password';
    if (window.location.pathname.startsWith('/admin')) return 'admin';
    return 'library';
  });

  const [subscription, setSubscription] = useState(null);

  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [accessFilter, setAccessFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [activeAsset, setActiveAsset] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [viewMode, setViewMode] = useState('grid');

  // Preview modal
  const [previewAsset, setPreviewAsset] = useState(null);

  useEffect(() => {
    checkMeApi()
      .then((user) => {
        setCurrentUser(user);
        if (user) {
          fetchMySubscription()
            .then(({ subscription: sub }) => {
              if (sub) setSubscription(sub);
            })
            .catch(() => {});
          // Admins always land on the admin dashboard
          if (user.role === 'admin' && !window.location.pathname.startsWith('/admin')) {
            setPage('admin');
            window.history.replaceState({}, '', '/admin');
          }
        }
      })
      .catch(() => {
        setCurrentUser(null);
      })
      .finally(() => {
        setAuthChecking(false);
      });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path.startsWith('/payment/verify')) setPage('payment-verify');
      else if (path.startsWith('/pricing')) setPage('pricing');
      else if (path.startsWith('/reset-password')) setPage('reset-password');
      else if (path.startsWith('/admin')) setPage('admin');
      else setPage('library');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((dest) => {
    setPage(dest);
    const pathMap = {
      library: '/',
      pricing: '/pricing',
      'payment-verify': '/payment/verify',
      'reset-password': '/reset-password',
      admin: '/admin',
    };
    if (pathMap[dest]) {
      window.history.pushState({}, '', pathMap[dest]);
    }
  }, []);

  useEffect(() => {
    if (!authChecking) {
      if (page === 'admin' && (!currentUser || currentUser.role !== 'admin')) {
        // Non-admins can't access /admin
        navigateTo('library');
      }
    }
  }, [authChecking, page, currentUser, navigateTo]);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAssets({ search, category, access: accessFilter });
      setAssets(data || []);
    } catch (err) {
      if (!(err instanceof ApiError)) {
        toast.error('Could not load assets. Please refresh.');
      }
    } finally {
      setLoading(false);
    }
  }, [search, category, accessFilter, toast]);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const handleOpenCreateModal = () => {
    setModalMode('create');
    setActiveAsset(null);
    setModalOpen(true);
  };

  const handleFormSubmit = async (payload) => {
    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const newAsset = await createAsset(payload);
        toast.success(`"${newAsset.title || newAsset.original_name}" uploaded successfully.`);
      } else {
        const updated = await updateAsset(activeAsset.id, payload);
        toast.success(`"${updated.title || updated.original_name}" updated.`);
      }
      setModalOpen(false);
      loadAssets();
    } catch (err) {
      toast.error(err.message || 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteAsset(pendingDelete.id);
      toast.success(`"${pendingDelete.title || pendingDelete.original_name}" deleted.`);
      setPendingDelete(null);
      loadAssets();
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    const wasAdmin = currentUser?.role === 'admin';
    try {
      await logoutApi();
      setCurrentUser(null);
      navigateTo('library');
      if (wasAdmin) {
        setShowAuth(true);
      } else {
        setShowAuth(false);
      }
      toast.info('Signed out.');
    } catch {
      toast.error('Logout failed.');
    }
  };

  const handleProUpgradePrompt = (assetItem) => {
    const name = assetItem?.title || assetItem?.original_name || 'This asset';
    toast.error(`"${name}" requires a Pro subscription to download.`);
    navigateTo('pricing');
  };

  const isAdmin = currentUser?.role === 'admin';
  const isUpgradedUser = Boolean(
    isAdmin || (subscription && subscription.slug !== 'free')
  );

  const safeAssets = Array.isArray(assets) ? assets : [];
  const assetCount = safeAssets.length;
  const activeCategory = category || 'All Assets';

  if (authChecking) {
    return (
      <div className={isDark ? "flex h-screen items-center justify-center bg-[#0e0e11]" : "flex h-screen items-center justify-center bg-slate-50"}>
        <div className={isDark ? "flex items-center gap-3 text-zinc-400" : "flex items-center gap-3 text-slate-600"}>
          <svg className="h-5 w-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
          </svg>
          <span className="text-sm font-medium">Loading CutVault…</span>
        </div>
      </div>
    );
  }

  if (page === 'reset-password') {
    return (
      <ResetPassword
        onBack={() => navigateTo('library')}
        onSuccess={() => navigateTo('library')}
      />
    );
  }

  if (page === 'pricing') {
    return (
      <PricingPage
        currentUser={currentUser}
        subscription={subscription}
        onBack={() => navigateTo('library')}
        onAuthRequired={() => setShowAuth(true)}
      />
    );
  }

  if (page === 'payment-verify') {
    return (
      <PaymentVerify
        onBack={(destination) => {
          checkMeApi().then((user) => {
            if (user) setCurrentUser(user);
          }).catch(() => {});
          fetchMySubscription()
            .then(({ subscription: sub }) => {
              if (sub) setSubscription(sub);
            })
            .catch(() => {});
          navigateTo(destination || 'library');
        }}
      />
    );
  }

  if (page === 'admin' && isAdmin) {
    return <AdminDashboard onBackToLibrary={() => navigateTo('library')} />;
  }

  if (!currentUser) {
    if (showAuth) {
      return (
        <AuthScreen
          onAuthSuccess={(user) => {
            setCurrentUser(user);
            setShowAuth(false);
            fetchMySubscription()
              .then(({ subscription: sub }) => {
                if (sub) setSubscription(sub);
              })
              .catch(() => {});
            // Redirect admin to admin dashboard right after login
            if (user.role === 'admin') {
              navigateTo('admin');
            }
          }}
          onBack={() => setShowAuth(false)}
        />
      );
    }

    return (
      <LandingPage
        onGetStarted={() => setShowAuth(true)}
        onViewPricing={() => navigateTo('pricing')}
      />
    );
  }

  return (
    <div className={isDark ? "min-h-screen bg-[#0f0f12] text-zinc-100 transition-colors" : "min-h-screen bg-[#f8fafc] text-slate-900 transition-colors"}>
      <header className={isDark ? "sticky top-0 z-50 border-b border-zinc-800 bg-[#18181b]" : "sticky top-0 z-50 border-b border-slate-200 bg-white shadow-xs"}>
        <div className="flex h-14 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigateTo('library')}>
              <svg className={isDark ? "h-5 w-5 text-white" : "h-5 w-5 text-slate-900"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
              </svg>
              <span className={isDark ? "text-sm font-bold text-white tracking-tight" : "text-sm font-bold text-slate-900 tracking-tight"}>CutVault</span>
            </div>
            {isAdmin && (
              <button
                onClick={() => navigateTo('admin')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E131F] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1a2133] cursor-pointer transition-all active:scale-[0.97] shadow-sm"
                title="Open Database Admin Control Panel"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
                Admin Panel
              </button>
            )}
          </div>

          <div className="hidden flex-1 max-w-sm mx-4 lg:block">
            <div className="relative">
              <svg className={isDark ? "absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" : "absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search assets…"
                className={isDark 
                  ? "w-full rounded-lg border border-zinc-800 bg-[#222226] py-2 pl-9 pr-4 text-sm text-white placeholder-zinc-500 focus:border-zinc-600 focus:bg-[#28282d] focus:outline-none transition-all"
                  : "w-full rounded-lg border border-slate-300 bg-slate-100/80 py-2 pl-9 pr-4 text-sm text-slate-900 placeholder-slate-400 focus:border-slate-500 focus:bg-white focus:outline-none transition-all"
                }
              />
              {search && (
                <button onClick={() => setSearch('')} className={isDark ? "absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white" : "absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800"}>
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isAdmin && (
              subscription && subscription.slug !== 'free' ? (
                <button onClick={() => navigateTo('pricing')}
                  className={isDark
                    ? "inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#222226] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 transition-colors"
                    : "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 transition-colors"
                  }
                  title={`Active: ${subscription.plan_name || 'Pro'}`}>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {subscription.plan_name || 'Pro'}
                </button>
              ) : (
                <button onClick={() => navigateTo('pricing')}
                  className={isDark
                    ? "rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors"
                    : "rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                  }>
                  Upgrade
                </button>
              )
            )}
            {/* Upload button — hidden for admins */}
            {!isAdmin && (
              <button onClick={handleOpenCreateModal}
                className={isDark
                  ? "inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-zinc-200 transition-colors"
                  : "inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
                }>
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
                Upload
              </button>
            )}
            <button onClick={handleLogout}
              className={isDark
                ? "rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                : "rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
              }>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className={isDark ? "hidden w-56 shrink-0 border-r border-zinc-800 bg-[#18181b] lg:block" : "hidden w-56 shrink-0 border-r border-slate-200 bg-white lg:block"}>
          <nav className="sticky top-14 p-4">
            <div className="mb-5">
              <p className={isDark ? "mb-2.5 px-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500" : "mb-2.5 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500"}>Categories</p>
              <div className="space-y-1">
                <button onClick={() => setCategory('')}
                  className={`w-full rounded-xl px-3 py-2 text-sm text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform active:scale-97 ${
                    category === '' 
                      ? (isDark ? 'bg-zinc-800 text-white font-semibold shadow-xs' : 'bg-slate-900 text-white font-semibold shadow-xs') 
                      : (isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800/60' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100')
                  }`}>
                  All
                  <span className={isDark ? "float-right text-xs text-zinc-500 mt-0.5" : "float-right text-xs opacity-70 mt-0.5"}>{assetCount}</span>
                </button>
                {ASSET_CATEGORIES.map((cat) => (
                  <button key={cat} onClick={() => setCategory(cat)}
                    className={`w-full rounded-xl px-3 py-2 text-sm text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform active:scale-97 ${
                      category === cat 
                        ? (isDark ? 'bg-zinc-800 text-white font-semibold shadow-xs' : 'bg-slate-900 text-white font-semibold shadow-xs') 
                        : (isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800/60' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100')
                    }`}>
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className={isDark ? "mb-4 pt-4 border-t border-zinc-800" : "mb-4 pt-4 border-t border-slate-200"}>
              <p className={isDark ? "mb-2.5 px-2 text-[10px] font-bold uppercase tracking-widest text-zinc-500" : "mb-2.5 px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500"}>Access</p>
              <div className="space-y-1">
                {[['', 'All Access'], ['free', 'Free Assets'], ['pro', 'Pro Tier']].map(([val, label]) => (
                  <button key={val} onClick={() => setAccessFilter(val)}
                    className={`w-full rounded-xl px-3 py-2 text-sm text-left transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] transform active:scale-97 ${
                      accessFilter === val 
                        ? (isDark ? 'bg-zinc-800 text-white font-semibold shadow-xs' : 'bg-slate-900 text-white font-semibold shadow-xs') 
                        : (isDark ? 'text-zinc-400 hover:text-white hover:bg-zinc-800/60' : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100')
                    }`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </nav>
        </aside>

        <main className="flex-1 min-w-0">
          {/* Mobile search bar */}
          <div className={isDark ? "border-b border-zinc-800 bg-[#18181b] p-4 lg:hidden" : "border-b border-slate-200 bg-white p-4 lg:hidden"}>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search assets…"
              className={isDark 
                ? "w-full rounded-lg border border-zinc-800 bg-[#222226] px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none mb-3"
                : "w-full rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none mb-3"
              } />
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button onClick={() => setCategory('')}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                  category === '' 
                    ? (isDark ? 'bg-white text-black' : 'bg-slate-900 text-white') 
                    : (isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-slate-200 text-slate-700')
                }`}>All</button>
              {ASSET_CATEGORIES.map(cat => (
                <button key={cat} onClick={() => setCategory(cat)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-200 active:scale-95 ${
                    category === cat 
                      ? (isDark ? 'bg-white text-black' : 'bg-slate-900 text-white') 
                      : (isDark ? 'bg-zinc-800 text-zinc-400' : 'bg-slate-200 text-slate-700')
                  }`}>{cat}</button>
              ))}
            </div>
          </div>

          {/* Subheader bar */}
          <div className={isDark ? "border-b border-zinc-800 bg-[#141416] px-6 py-4" : "border-b border-slate-200 bg-white px-6 py-4"}>
            <div className="flex items-center justify-between">
              <div>
                <h2 className={isDark ? "text-base font-bold text-white tracking-tight" : "text-base font-bold text-slate-900 tracking-tight"}>{activeCategory}</h2>
                <p className={isDark ? "text-xs text-zinc-500" : "text-xs text-slate-500"}>{assetCount} asset{assetCount !== 1 ? 's' : ''} available</p>
              </div>
              <ViewModeToggleSwitch viewMode={viewMode} onChange={setViewMode} />
            </div>
          </div>

          {/* Main Content Area */}
          <div className="p-6 lg:p-8">
            <div key={`view-section-${category}-${accessFilter}-${search}-${viewMode}`} className="animate-category-switch">
            {loading ? (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {[...Array(10)].map((_, i) => (
                  <div key={i} className="animate-pulse">
                    <div className={isDark ? "aspect-video rounded-xl bg-zinc-800" : "aspect-video rounded-xl bg-slate-200"} />
                    <div className={isDark ? "mt-3 h-4 w-3/4 rounded bg-zinc-800" : "mt-3 h-4 w-3/4 rounded bg-slate-200"} />
                    <div className={isDark ? "mt-1.5 h-3 w-1/2 rounded bg-zinc-800" : "mt-1.5 h-3 w-1/2 rounded bg-slate-200"} />
                  </div>
                ))}
              </div>
            ) : safeAssets.length === 0 ? (
              <EmptyState
                hasFilters={Boolean(search || category || accessFilter)}
                onClearFilters={() => {
                  setSearch('');
                  setCategory('');
                  setAccessFilter('');
                }}
                onAdd={handleOpenCreateModal}
                isAdmin={isAdmin}
              />
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {safeAssets.map((asset) => (
                  <AssetCard
                    key={asset.id}
                    asset={asset}
                    onOpen={setPreviewAsset}
                    onDownload={(a) => { toast.success(`Downloading "${a.title || a.original_name}"`); downloadAsset(a.id); }}
                    onUpgrade={handleProUpgradePrompt}
                    onEdit={(a) => { setModalMode('edit'); setActiveAsset(a); setModalOpen(true); }}
                    onDelete={setPendingDelete}
                    isAdmin={isAdmin}
                    isUpgradedUser={isUpgradedUser}
                  />
                ))}
              </div>
            ) : (
              <div className={isDark ? "overflow-hidden rounded-xl border border-zinc-800 bg-[#18181b] shadow-xs" : "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"}>
                <table className={isDark ? "min-w-full divide-y divide-zinc-800" : "min-w-full divide-y divide-slate-200"}>
                  <thead className={isDark ? "bg-zinc-900" : "bg-slate-50"}>
                    <tr>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Name</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Category</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Tier</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Uploader</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Size</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Duration</th>
                      <th className={isDark ? "px-5 py-3.5 text-left text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Date</th>
                      <th className={isDark ? "px-5 py-3.5 text-right text-xs font-semibold text-zinc-400 uppercase tracking-wider" : "px-5 py-3.5 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider"}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className={isDark ? "divide-y divide-zinc-800" : "divide-y divide-slate-200"}>
                    {safeAssets.map((asset) => {
                      const displayTitle = asset.title || asset.original_name || 'Untitled';
                      const displaySize = asset.fileSize ?? asset.file_size ?? 0;
                      const catColor = getCategoryColor(asset.category, isDark);

                      return (
                        <tr key={asset.id} className={isDark ? "hover:bg-zinc-800/50 transition-colors" : "hover:bg-slate-50 transition-colors"}>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <span className="text-xl">{getFileIcon(asset.mime_type)}</span>
                              <span
                                onClick={() => setPreviewAsset(asset)}
                                className={isDark ? "text-sm font-semibold text-white hover:text-blue-400 cursor-pointer truncate max-w-[220px]" : "text-sm font-semibold text-slate-900 hover:text-blue-600 cursor-pointer truncate max-w-[220px]"}
                              >
                                {displayTitle}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <span className={`inline-flex rounded border px-2.5 py-0.5 text-xs font-semibold ${catColor}`}>{asset.category}</span>
                          </td>
                          <td className="px-5 py-4">
                            {asset.is_pro ? (
                              <span className={isDark ? "inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-500/30 px-2.5 py-0.5 text-xs font-bold text-amber-400" : "inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-xs font-bold text-amber-900"}>
                                <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24">
                                  <path d="M12 2l2.4 7.4h7.6l-6.2 4.5 2.4 7.4-6.2-4.5-6.2 4.5 2.4-7.4-6.2-4.5h7.6z" />
                                </svg>
                                Pro
                              </span>
                            ) : (
                              <span className={isDark ? "inline-flex items-center rounded-full bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold text-emerald-400" : "inline-flex items-center rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"}>
                                Free
                              </span>
                            )}
                          </td>
                          <td className={isDark ? "px-5 py-4 text-sm text-zinc-400" : "px-5 py-4 text-sm text-slate-600"}>
                            {asset.uploader_username ? (
                              <span className="inline-flex items-center gap-1">
                                <svg className="h-3.5 w-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                                {asset.uploader_username}
                              </span>
                            ) : '—'}
                          </td>
                          <td className={isDark ? "px-5 py-4 text-sm text-zinc-400" : "px-5 py-4 text-sm text-slate-600"}>{formatSize(displaySize)}</td>
                          <td className={isDark ? "px-5 py-4 text-sm text-zinc-400" : "px-5 py-4 text-sm text-slate-600"}>{formatDuration(asset.duration)}</td>
                          <td className={isDark ? "px-5 py-4 text-sm text-zinc-400" : "px-5 py-4 text-sm text-slate-600"}>{formatDate(asset.uploaded_at)}</td>
                          <td className="px-5 py-4 text-right">
                            <div className="flex justify-end gap-2.5">
                              {asset.is_pro && !isUpgradedUser ? (
                                <button
                                  onClick={() => {
                                    toast.error(`"${displayTitle}" requires an upgraded plan to download.`);
                                    navigateTo('pricing');
                                  }}
                                  className="text-amber-500 hover:text-amber-600"
                                  title="Upgrade to Download"
                                >
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                  </svg>
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    toast.success(`Starting download for "${displayTitle}"`);
                                    downloadAsset(asset.id);
                                  }}
                                  className={isDark ? "text-zinc-400 hover:text-white" : "text-slate-400 hover:text-slate-700"}
                                  title="Download"
                                >
                                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                  </svg>
                                </button>
                              )}
                              {isAdmin && (
                                <>
                                  <button
                                    onClick={() => {
                                      setModalMode('edit');
                                      setActiveAsset(asset);
                                      setModalOpen(true);
                                    }}
                                    className={isDark ? "text-zinc-400 hover:text-white" : "text-slate-400 hover:text-slate-700"}
                                    title="Edit"
                                  >
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                                    </svg>
                                  </button>
                                  <button
                                    onClick={() => setPendingDelete(asset)}
                                    className="text-slate-400 hover:text-rose-600"
                                    title="Delete"
                                  >
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          </div>
        </main>
      </div>

      <AssetFormModal
        open={modalOpen}
        mode={modalMode}
        initialAsset={activeAsset}
        onClose={() => setModalOpen(false)}
        onSubmit={handleFormSubmit}
        submitting={submitting}
        isAdmin={isAdmin}
      />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete asset?"
        message={pendingDelete ? `Are you sure you want to delete "${pendingDelete.title || pendingDelete.original_name}"? This action cannot be undone.` : ''}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
        loading={deleting}
        variant="danger"
      />
      {previewAsset && (
        <AssetPreviewModal
          asset={previewAsset}
          onClose={() => setPreviewAsset(null)}
          isUpgradedUser={isUpgradedUser}
          onUpgrade={handleProUpgradePrompt}
        />
      )}
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('cutvault_theme') || 'dark');

  useEffect(() => {
    localStorage.setItem('cutvault_theme', theme);
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme }}>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ThemeContext.Provider>
  );
}