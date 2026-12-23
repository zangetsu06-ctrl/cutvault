import { useEffect, useState, useCallback, useMemo } from 'react';
import { useTheme } from './ThemeContext';
import { useToast } from './useToast';
import {
  fetchAdminStats,
  fetchAdminUsers,
  fetchAdminDownloads,
  fetchAdminUploads,
  fetchAdminPlans,
  updateUserPlan,
  updatePlanPrice,
} from '../api/admin';

export default function AdminDashboard({ onBackToLibrary }) {
  const { isDark } = useTheme();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'downloads' | 'plans'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const [stats, setStats] = useState({
    total_users: 0,
    online_users: 0,
    pro_users: 0,
    total_downloads: 0,
    total_assets: 0,
  });
  const [users, setUsers] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [uploads, setUploads] = useState([]);
  const [plans, setPlans] = useState([]);

  // Filtering states
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'online' | 'offline'
  const [planFilter, setPlanFilter] = useState('all'); // 'all' | 'free' | 'pro'
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'admin' | 'user'

  const [downloadSearch, setDownloadSearch] = useState('');
  const [activityType, setActivityType] = useState('downloads'); // 'downloads' | 'uploads'

  // Selected User for Plan Edit Modal
  const [selectedUserForPlan, setSelectedUserForPlan] = useState(null);
  const [targetPlanSlug, setTargetPlanSlug] = useState('pro-monthly');
  const [updatingPlan, setUpdatingPlan] = useState(false);

  // Selected User for Activity Drawer
  const [activityDrawerUser, setActivityDrawerUser] = useState(null);

  // Actions dropdown per-user
  const [openActionMenu, setOpenActionMenu] = useState(null);

  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    setRefreshing(true);
    try {
      const [statsRes, usersRes, downloadsRes, uploadsRes, plansRes] = await Promise.all([
        fetchAdminStats(),
        fetchAdminUsers(),
        fetchAdminDownloads(),
        fetchAdminUploads(),
        fetchAdminPlans(),
      ]);

      if (statsRes) setStats(statsRes);
      if (usersRes?.users) setUsers(usersRes.users);
      if (downloadsRes?.downloads) setDownloads(downloadsRes.downloads);
      if (uploadsRes?.uploads) setUploads(uploadsRes.uploads);
      if (plansRes?.plans) setPlans(plansRes.plans);
    } catch (err) {
      toast.error(err.message || 'Failed to load admin dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboardData();
    // Auto refresh every 30 seconds
    const interval = setInterval(() => {
      loadDashboardData(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [loadDashboardData]);

  // Close action menu on outside click
  useEffect(() => {
    const handleClickOutside = () => setOpenActionMenu(null);
    if (openActionMenu !== null) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [openActionMenu]);

  // Handle plan update submit
  const handlePlanUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUserForPlan) return;

    setUpdatingPlan(true);
    try {
      const res = await updateUserPlan(selectedUserForPlan.id, targetPlanSlug);
      toast.success(res.message || 'User subscription updated successfully.');
      setSelectedUserForPlan(null);
      await loadDashboardData(true);
    } catch (err) {
      toast.error(err.message || 'Failed to update user subscription.');
    } finally {
      setUpdatingPlan(false);
    }
  };

  const [editingPlanId, setEditingPlanId] = useState(null);
  const [editPrice, setEditPrice] = useState('');

  const handleEditPriceSave = async (planId) => {
    try {
      await updatePlanPrice(planId, Number(editPrice));
      toast.success('Price updated successfully.');
      setEditingPlanId(null);
      await loadDashboardData(true);
    } catch (err) {
      toast.error(err.message || 'Failed to update price.');
    }
  };

  // Filtered Users
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const query = userSearch.toLowerCase().trim();
      const matchesSearch =
        !query ||
        u.username.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'online' && u.is_online) ||
        (statusFilter === 'offline' && !u.is_online);

      const isPro = u.plan && u.plan.slug !== 'free';
      const matchesPlan =
        planFilter === 'all' ||
        (planFilter === 'pro' && isPro) ||
        (planFilter === 'free' && !isPro);

      const matchesRole =
        roleFilter === 'all' || u.role === roleFilter;

      return matchesSearch && matchesStatus && matchesPlan && matchesRole;
    });
  }, [users, userSearch, statusFilter, planFilter, roleFilter]);

  // Filtered Activity (Downloads or Uploads)
  const filteredActivity = useMemo(() => {
    const list = activityType === 'downloads' ? downloads : uploads;
    return list.filter((item) => {
      const query = downloadSearch.toLowerCase().trim();
      if (!query) return true;
      return (
        item.username?.toLowerCase().includes(query) ||
        item.email?.toLowerCase().includes(query) ||
        item.original_name?.toLowerCase().includes(query) ||
        item.category?.toLowerCase().includes(query)
      );
    });
  }, [downloads, uploads, activityType, downloadSearch]);

  // Format Helper
  const formatNPR = (npr) => {
    return `NPR ${(Number(npr) || 0).toLocaleString('en-IN')}`;
  };

  const formatTimeAgo = (dateStr) => {
    if (!dateStr) return 'Never';
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now - date;
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  /* ── Design tokens ── */
  const t = {
    page: isDark ? 'bg-[#0E0D0B] text-[#EDE8DC]' : 'bg-[#F5F1E8] text-[#14120F]',
    header: isDark ? 'border-[#2A2723] bg-[#0E0D0B]/95' : 'border-[#DCD5C6] bg-[#F5F1E8]/95',
    rule: isDark ? 'border-[#2A2723]' : 'border-[#DCD5C6]',
    surface: isDark ? 'bg-[#171512]' : 'bg-[#FBF8F1]',
    surface2: isDark ? 'bg-[#1F1C18]' : 'bg-[#EFEADF]',
    card: isDark ? 'border border-[#2A2723] bg-[#171512]' : 'border border-[#DCD5C6] bg-[#FBF8F1]',
    tableWrap: isDark ? 'border border-[#2A2723] bg-[#171512]' : 'border border-[#DCD5C6] bg-[#FBF8F1]',
    tableHead: isDark ? 'text-[#8A8375]' : 'text-[#6E685C]',
    tableDivide: isDark ? 'divide-[#2A2723]' : 'divide-[#E6E0D3]',
    tableRowHover: isDark ? 'hover:bg-[#1F1C18]' : 'hover:bg-[#F0EBDF]',
    input: isDark ? 'border-[#2A2723] bg-[#171512] text-[#EDE8DC] placeholder-[#6E685C] focus:border-[#B33A2B]' : 'border-[#DCD5C6] bg-[#FBF8F1] text-[#14120F] placeholder-[#8A8375] focus:border-[#B33A2B]',
    select: isDark ? 'border-[#2A2723] bg-[#171512] text-[#A8A092] focus:border-[#B33A2B]' : 'border-[#DCD5C6] bg-[#FBF8F1] text-[#4A453C] focus:border-[#B33A2B]',
    labelMuted: isDark ? 'text-[#8A8375]' : 'text-[#6E685C]',
    textPrimary: isDark ? 'text-[#EDE8DC]' : 'text-[#14120F]',
    textSecondary: isDark ? 'text-[#A8A092]' : 'text-[#4A453C]',
    textTertiary: isDark ? 'text-[#6E685C]' : 'text-[#8A8375]',
    accent: isDark ? 'text-[#D9664F]' : 'text-[#B33A2B]',
    tabActive: isDark ? 'text-[#EDE8DC] border-[#B33A2B]' : 'text-[#14120F] border-[#B33A2B]',
    tabInactive: isDark ? 'text-[#8A8375] border-transparent hover:text-[#EDE8DC]' : 'text-[#6E685C] border-transparent hover:text-[#14120F]',
    avatar: isDark ? 'border border-[#2A2723] bg-[#1F1C18] text-[#A8A092]' : 'border border-[#DCD5C6] bg-[#EFEADF] text-[#4A453C]',
    avatarAdmin: isDark ? 'border border-[#5A2A22] bg-[#3A1E19] text-[#D9664F]' : 'border border-[#E6B5AC] bg-[#F2DCD6] text-[#B33A2B]',
    badge: isDark ? 'border border-[#3A3630] text-[#A8A092]' : 'border border-[#DCD5C6] text-[#4A453C]',
    badgeAccent: isDark ? 'border border-[#5A2A22] text-[#D9664F]' : 'border border-[#E6B5AC] text-[#B33A2B]',
    badgePositive: isDark ? 'border border-[#2A4A36] text-[#5FB07F]' : 'border border-[#B8D8C4] text-[#2F7D4F]',
    modalOverlay: 'bg-black/60',
    modal: isDark ? 'border border-[#2A2723] bg-[#171512] text-[#EDE8DC]' : 'border border-[#DCD5C6] bg-[#FBF8F1] text-[#14120F]',
    modalDivider: isDark ? 'border-[#2A2723]' : 'border-[#DCD5C6]',
    drawer: isDark ? 'border-l border-[#2A2723] bg-[#0E0D0B] text-[#EDE8DC]' : 'border-l border-[#DCD5C6] bg-[#F5F1E8] text-[#14120F]',
    drawerCard: isDark ? 'border border-[#2A2723] bg-[#171512]' : 'border border-[#DCD5C6] bg-[#FBF8F1]',
    btnPrimary: isDark ? 'bg-[#EDE8DC] text-[#0E0D0B] hover:bg-white' : 'bg-[#14120F] text-[#F5F1E8] hover:bg-[#2A2723]',
    btnGhost: isDark ? 'text-[#8A8375] hover:text-[#EDE8DC] hover:bg-[#1F1C18]' : 'text-[#6E685C] hover:text-[#14120F] hover:bg-[#EFEADF]',
    btnOutline: isDark ? 'border border-[#3A3630] bg-transparent text-[#A8A092] hover:border-[#EDE8DC] hover:text-[#EDE8DC]' : 'border border-[#DCD5C6] bg-transparent text-[#4A453C] hover:border-[#14120F] hover:text-[#14120F]',
    planSelected: isDark ? 'border-[#B33A2B] bg-[#1F1C18]' : 'border-[#B33A2B] bg-[#FBF8F1]',
    planUnselected: isDark ? 'border-[#2A2723] bg-transparent hover:border-[#3A3630]' : 'border-[#DCD5C6] bg-transparent hover:border-[#B8B0A0]',
  };

  return (
    <div className={`min-h-screen font-sans antialiased ${t.page} transition-colors`}>
      {/* ─── Header ─── */}
      <header className={`sticky top-0 z-40 border-b ${t.header}`}>
        <div className="mx-auto flex h-12 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-baseline gap-2.5">
            <span className={`text-sm font-semibold tracking-tight ${t.textPrimary}`}>Cut Vault</span>
            <span className={`text-[10px] font-mono uppercase tracking-widest ${t.textTertiary}`}>admin</span>
          </div>
          <div className="flex items-center gap-4">
            <span className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest ${t.textTertiary}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-[#2F7D4F]" /> live
            </span>
            <button type="button" onClick={() => loadDashboardData()} disabled={refreshing}
              className={`text-[11px] font-mono uppercase tracking-widest cursor-pointer disabled:opacity-40 transition-colors ${t.btnGhost}`}>
              {refreshing ? 'syncing' : 'refresh'}
            </button>
            <button type="button" onClick={onBackToLibrary}
              className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${t.btnOutline}`}>
              Library <span className="font-mono">→</span>
            </button>
          </div>
        </div>
      </header>

      {/* ─── Main ─── */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">

        {/* ── Ledger Strip ── */}
        <div className={`mb-6 flex flex-wrap items-baseline gap-x-7 gap-y-2 border-b pb-4 ${t.rule}`}>
          {[
            ['users', stats.total_users],
            ['online', stats.online_users],
            ['pro', stats.pro_users],
            ['downloads', stats.total_downloads],
            ['assets', stats.total_assets],
          ].map(([label, value]) => (
            <div key={label} className="flex items-baseline gap-2">
              <span className={`text-[10px] font-mono uppercase tracking-widest ${t.labelMuted}`}>{label}</span>
              <span className={`text-lg font-semibold tabular-nums tracking-tight ${t.textPrimary}`}>
                {loading ? '—' : value}
              </span>
            </div>
          ))}
        </div>

        {/* ── Tab Navigation ── */}
        <nav className={`mb-4 flex items-center gap-6 border-b ${t.rule}`}>
          {[
            { key: 'users', label: 'Users', count: users.length },
            { key: 'downloads', label: 'Activity', count: downloads.length + uploads.length },
            { key: 'plans', label: 'Plans', count: plans.length },
          ].map((tab) => (
            <button key={tab.key} type="button" onClick={() => setActiveTab(tab.key)}
              className={`-mb-px border-b-2 pb-2.5 text-xs font-medium cursor-pointer transition-colors ${
                activeTab === tab.key ? t.tabActive : t.tabInactive
              }`}>
              {tab.label}
              <span className={`ml-1.5 text-[10px] font-mono tabular-nums ${t.textTertiary}`}>{tab.count}</span>
            </button>
          ))}
        </nav>

        {/* ═══ TAB 1: USERS ═══ */}
        {activeTab === 'users' && (
          <div className="space-y-3">
            {/* Filters */}
            <div className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-3.5 rounded-sm ${t.card}`}>
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="search users"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className={`w-full rounded-sm border py-2 px-3 text-xs font-medium focus:outline-none transition-colors ${t.input}`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`appearance-none rounded-sm border py-2 pl-2.5 pr-7 text-xs font-mono leading-none focus:outline-none cursor-pointer transition-colors ${t.select}`}>
                    <option value="all">status</option>
                    <option value="online">online</option>
                    <option value="offline">offline</option>
                  </select>
                  <span className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono leading-none ${t.textTertiary}`}>▾</span>
                </div>
                <div className="relative">
                  <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className={`appearance-none rounded-sm border py-2 pl-2.5 pr-7 text-xs font-mono leading-none focus:outline-none cursor-pointer transition-colors ${t.select}`}>
                    <option value="all">plan</option>
                    <option value="pro">pro</option>
                    <option value="free">free</option>
                  </select>
                  <span className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono leading-none ${t.textTertiary}`}>▾</span>
                </div>
                <div className="relative">
                  <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className={`appearance-none rounded-sm border py-2 pl-2.5 pr-7 text-xs font-mono leading-none focus:outline-none cursor-pointer transition-colors ${t.select}`}>
                    <option value="all">role</option>
                    <option value="admin">admin</option>
                    <option value="user">user</option>
                  </select>
                  <span className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono leading-none ${t.textTertiary}`}>▾</span>
                </div>
              </div>
            </div>

            {/* Users Table */}
            <div className={`overflow-hidden rounded-sm ${t.tableWrap}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className={`border-b text-[10px] font-mono uppercase tracking-widest ${t.rule} ${t.tableHead}`}>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Downloads</th>
                      <th className="py-3 px-4">Last Active</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${t.tableDivide}`}>
                    {loading ? (
                      <tr>
                        <td colSpan={7} className={`py-12 text-center text-xs ${t.textTertiary}`}>
                          <span className="font-mono">Loading</span>
                        </td>
                      </tr>
                    ) : filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className={`py-12 text-center text-xs ${t.textTertiary}`}>
                          No matches.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        const isPro = u.plan && u.plan.slug !== 'free';
                        return (
                          <tr key={u.id} className={`transition-colors ${t.tableRowHover}`}>
                            {/* User */}
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className={`flex h-8 w-8 items-center justify-center rounded-sm text-xs font-mono uppercase ${
                                  u.role === 'admin' ? t.avatarAdmin : t.avatar
                                }`}>
                                  {u.username.slice(0, 2)}
                                </div>
                                <div>
                                  <div className={`font-semibold text-xs ${t.textPrimary} flex items-center gap-1.5`}>
                                    <span>{u.username}</span>
                                    {u.id === 1 && (
                                      <span className={`text-[10px] font-normal ${t.textTertiary}`}>(Primary)</span>
                                    )}
                                  </div>
                                  <div className={`text-[11px] font-mono tabular-nums ${t.textTertiary}`}>{u.email}</div>
                                </div>
                              </div>
                            </td>

                            {/* Status — dot + text */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${t.textSecondary}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${u.is_online ? 'bg-[#2F7D4F]' : isDark ? 'bg-[#3A3630]' : 'bg-[#DCD5C6]'}`}></span>
                                {u.is_online ? 'Online' : 'Offline'}
                              </span>
                            </td>

                            {/* Role */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              {u.role === 'admin' ? (
                                <span className={`text-[10px] font-mono uppercase tracking-widest ${t.accent}`}>
                                  admin
                                </span>
                              ) : (
                                <span className={`text-[10px] font-mono uppercase tracking-widest ${t.textTertiary}`}>
                                  member
                                </span>
                              )}
                            </td>

                            {/* Plan */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-widest ${isPro ? t.badgeAccent : t.badge}`}>
                                {u.plan?.plan_name || 'Free'}
                              </span>
                            </td>

                            {/* Downloads */}
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`text-xs font-mono tabular-nums font-medium ${t.textSecondary}`}>{u.downloads_count}</span>
                            </td>

                            {/* Last Active */}
                            <td className={`py-3 px-4 whitespace-nowrap text-xs font-mono tabular-nums ${t.textTertiary}`}>
                              {formatTimeAgo(u.last_active_at || u.last_login_at)}
                            </td>

                            {/* Actions */}
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="relative inline-block">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenActionMenu(openActionMenu === u.id ? null : u.id);
                                  }}
                                  className={`inline-flex items-center justify-center h-7 w-7 rounded-sm font-mono text-sm transition-colors cursor-pointer ${t.btnGhost}`}
                                  title="Actions"
                                >
                                  ⋯
                                </button>

                                {openActionMenu === u.id && (
                                  <div
                                    className={`absolute right-0 top-full mt-1 z-30 w-36 rounded-sm border ${t.rule} ${t.surface} py-1`}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedUserForPlan(u);
                                        setTargetPlanSlug(u.plan?.slug === 'free' ? 'pro-monthly' : u.plan?.slug || 'pro-monthly');
                                        setOpenActionMenu(null);
                                      }}
                                      className={`w-full text-left px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${t.btnGhost}`}
                                    >
                                      Set plan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActivityDrawerUser(u);
                                        setOpenActionMenu(null);
                                      }}
                                      className={`w-full text-left px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${t.btnGhost}`}
                                    >
                                      Activity
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 2: ACTIVITY ═══ */}
        {activeTab === 'downloads' && (
          <div className="space-y-3">
            <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-sm ${t.card}`}>
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="filter activity"
                  value={downloadSearch}
                  onChange={(e) => setDownloadSearch(e.target.value)}
                  className={`w-full rounded-sm border py-2 px-3 text-xs font-medium focus:outline-none transition-colors ${t.input}`}
                />
              </div>
              <div className={`flex rounded-sm border p-0.5 ${t.rule} ${t.surface2}`}>
                <button
                  type="button"
                  onClick={() => setActivityType('downloads')}
                  className={`px-3 py-1 rounded-sm text-xs font-medium cursor-pointer transition-colors ${
                    activityType === 'downloads'
                      ? `${t.surface} ${t.textPrimary}`
                      : t.textTertiary
                  }`}
                >
                  Downloads <span className="font-mono tabular-nums text-[10px]">{downloads.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivityType('uploads')}
                  className={`px-3 py-1 rounded-sm text-xs font-medium cursor-pointer transition-colors ${
                    activityType === 'uploads'
                      ? `${t.surface} ${t.textPrimary}`
                      : t.textTertiary
                  }`}
                >
                  Uploads <span className="font-mono tabular-nums text-[10px]">{uploads.length}</span>
                </button>
              </div>
            </div>

            <div className={`overflow-hidden rounded-sm ${t.tableWrap}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className={`border-b text-[10px] font-mono uppercase tracking-widest ${t.rule} ${t.tableHead}`}>
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Asset</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Size</th>
                      <th className="py-3 px-4 text-right">Type</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${t.tableDivide}`}>
                    {filteredActivity.length === 0 ? (
                      <tr>
                        <td colSpan={6} className={`py-12 text-center text-xs ${t.textTertiary}`}>
                          No activity yet.
                        </td>
                      </tr>
                    ) : (
                      filteredActivity.map((a) => {
                        const isDownload = activityType === 'downloads';
                        const timeVal = isDownload ? a.downloaded_at : a.uploaded_at;
                        // Use a unique key per type since IDs can overlap between the two tables
                        const rowKey = `${activityType}-${a.id || a.asset_id}`;
                        return (
                          <tr key={rowKey} className={`transition-colors ${t.tableRowHover}`}>
                            <td className={`py-3 px-4 text-xs font-mono tabular-nums ${t.textTertiary}`}>
                              {new Date(timeVal).toLocaleString()}
                            </td>
                            <td className="py-3 px-4">
                              <div className={`font-semibold text-xs ${t.textPrimary}`}>{a.username}</div>
                              <div className={`text-[11px] font-mono tabular-nums ${t.textTertiary}`}>{a.email}</div>
                            </td>
                            <td className="py-3 px-4">
                              <span className={`font-medium text-xs ${t.textSecondary}`}>{a.original_name}</span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-widest ${t.badge}`}>
                                {a.category || 'Other'}
                              </span>
                            </td>
                            <td className={`py-3 px-4 whitespace-nowrap text-xs font-mono tabular-nums ${t.textTertiary}`}>
                              {formatBytes(a.file_size)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {a.is_pro ? (
                                <span className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-mono lowercase ${t.badgeAccent}`}>
                                  pro
                                </span>
                              ) : (
                                <span className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-mono lowercase ${t.badge}`}>
                                  free
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ═══ TAB 3: PLANS ═══ */}
        {activeTab === 'plans' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div key={p.id} className={`rounded-sm p-5 flex flex-col justify-between ${t.card}`}>
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className={`text-base font-bold ${t.textPrimary}`}>{p.name}</h3>
                    <span className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-widest ${t.badge}`}>
                      {p.slug}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    {editingPlanId === p.id ? (
                      <div className="flex items-center gap-2">
                        <span className={`font-mono font-bold ${t.textPrimary}`}>NPR</span>
                        <input
                          type="number"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className={`w-24 rounded-sm border px-2 py-1 text-sm font-mono tabular-nums ${t.input}`}
                        />
                        <button
                          onClick={() => handleEditPriceSave(p.id)}
                          className={`rounded-sm px-2 py-1 text-xs cursor-pointer ${t.btnPrimary}`}
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingPlanId(null)}
                          className={`rounded-sm px-2 py-1 text-xs cursor-pointer ${t.btnGhost}`}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 group">
                        <span className={`text-2xl font-bold font-mono tabular-nums ${t.textPrimary}`}>{formatNPR(p.price_np)}</span>
                        <span className={`text-xs font-mono ${t.textTertiary}`}>/ {p.duration_days || 30}d</span>
                        {p.slug !== 'free' && (
                          <button
                            onClick={() => {
                              setEditingPlanId(p.id);
                              setEditPrice(p.price_np);
                            }}
                            className={`opacity-0 group-hover:opacity-100 transition-opacity px-1.5 py-0.5 rounded-sm text-[10px] font-mono uppercase tracking-widest cursor-pointer ${t.btnGhost}`}
                            title="Edit Price"
                          >
                            edit
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className={`mt-4 border-t pt-4 space-y-2.5 text-xs ${t.modalDivider}`}>
                    <div className="flex justify-between">
                      <span className={t.textTertiary}>Storage</span>
                      <span className={`font-mono tabular-nums font-semibold ${t.textPrimary}`}>{p.storage_gb} GB</span>
                    </div>
                    <div className="flex flex-col gap-2 pt-1">
                      <span className={t.textTertiary}>Features</span>
                      <ul className={`space-y-1.5 pl-1 ${t.textSecondary}`}>
                        {(() => {
                          let feats = p.features;
                          if (typeof feats === 'string') {
                            try { feats = JSON.parse(feats); } catch (e) {}
                          }
                          if (Array.isArray(feats)) {
                            return feats.map((f, i) => (
                              <li key={i} className="flex items-start gap-2 text-xs">
                                <span className={`font-mono flex-shrink-0 ${t.accent}`}>✓</span>
                                <span>{f}</span>
                              </li>
                            ));
                          }
                          return <li className="text-xs">{p.features || 'Full Vault Access'}</li>;
                        })()}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* ═══ PLAN MODAL ═══ */}
      {selectedUserForPlan && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in ${t.modalOverlay}`}>
          <div className={`w-full max-w-md rounded-sm p-5 ${t.modal}`}>
            <div className={`flex items-center justify-between pb-4 border-b ${t.modalDivider}`}>
              <div>
                <h3 className={`text-sm font-bold ${t.textPrimary}`}>Set plan</h3>
                <p className={`text-xs font-mono ${t.textTertiary} mt-0.5`}>
                  {selectedUserForPlan.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserForPlan(null)}
                className={`rounded-sm px-2 py-1 font-mono text-sm cursor-pointer transition-colors ${t.btnGhost}`}
              >
                ×
              </button>
            </div>

            <form onSubmit={handlePlanUpdateSubmit} className="mt-4 space-y-3">
              <div>
                <label className={`block text-[10px] font-mono uppercase tracking-widest ${t.labelMuted} mb-2`}>Select Plan</label>
                <div className="space-y-2">
                  <label className={`flex items-center justify-between p-3 rounded-sm border cursor-pointer transition-colors ${
                    targetPlanSlug === 'free' ? t.planSelected : t.planUnselected
                  }`}>
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="plan_select"
                        value="free"
                        checked={targetPlanSlug === 'free'}
                        onChange={(e) => setTargetPlanSlug(e.target.value)}
                        className="accent-[#B33A2B]"
                      />
                      <div>
                        <div className="font-semibold text-xs">Free Plan</div>
                        <div className={`text-[11px] font-mono tabular-nums ${t.textTertiary}`}>2 GB Storage</div>
                      </div>
                    </div>
                    <span className={`text-xs font-mono ${t.textTertiary}`}>Free</span>
                  </label>

                  {plans.filter(p => p.slug !== 'free').map((p) => {
                    const isSelected = targetPlanSlug === p.slug || targetPlanSlug === p.slug.replace('_', '-');
                    return (
                      <label key={p.id} className={`flex items-center justify-between p-3 rounded-sm border cursor-pointer transition-colors ${
                        isSelected ? t.planSelected : t.planUnselected
                      }`}>
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="plan_select"
                            value={p.slug}
                            checked={isSelected}
                            onChange={(e) => setTargetPlanSlug(e.target.value)}
                            className="accent-[#B33A2B]"
                          />
                          <div>
                            <div className="font-semibold text-xs">{p.name}</div>
                            <div className={`text-[11px] font-mono tabular-nums ${t.textTertiary}`}>{p.storage_gb} GB · {p.duration_days || 30} days</div>
                          </div>
                        </div>
                        <span className={`text-xs font-mono tabular-nums font-semibold ${t.accent}`}>{formatNPR(p.price_np)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className={`flex items-center justify-end gap-2 pt-4 border-t ${t.modalDivider}`}>
                <button
                  type="button"
                  onClick={() => setSelectedUserForPlan(null)}
                  className={`px-3.5 py-1.5 rounded-sm text-xs font-medium cursor-pointer transition-colors ${t.btnGhost}`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingPlan}
                  className={`px-4 py-1.5 rounded-sm text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors ${t.btnPrimary}`}
                >
                  {updatingPlan ? 'Updating…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══ ACTIVITY DRAWER ═══ */}
      {activityDrawerUser && (
        <div className={`fixed inset-0 z-50 flex justify-end animate-fade-in ${t.modalOverlay}`}>
          <div className={`w-full max-w-lg h-full p-5 overflow-y-auto ${t.drawer}`}>
            <div className={`flex items-center justify-between pb-4 border-b ${t.modalDivider}`}>
              <div>
                <h3 className={`text-sm font-bold ${t.textPrimary}`}>User Activity</h3>
                <p className={`text-xs font-mono ${t.textTertiary} mt-0.5`}>{activityDrawerUser.username} · {activityDrawerUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setActivityDrawerUser(null)}
                className={`rounded-sm px-2 py-1 font-mono text-sm cursor-pointer transition-colors ${t.btnGhost}`}
              >
                ×
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Account summary */}
              <div className={`rounded-sm border p-4 space-y-2.5 text-xs ${t.drawerCard}`}>
                <div className="flex justify-between">
                  <span className={t.textTertiary}>Role</span>
                  <span className={`font-mono uppercase tracking-widest ${activityDrawerUser.role === 'admin' ? t.accent : t.textPrimary}`}>{activityDrawerUser.role}</span>
                </div>
                <div className="flex justify-between">
                  <span className={t.textTertiary}>Plan</span>
                  <span className={`font-mono ${t.accent}`}>{activityDrawerUser.plan?.plan_name} ({activityDrawerUser.plan?.storage_gb} GB)</span>
                </div>
                <div className="flex justify-between">
                  <span className={t.textTertiary}>Downloads</span>
                  <span className={`font-mono tabular-nums font-semibold ${t.textPrimary}`}>{activityDrawerUser.downloads_count} files</span>
                </div>
                <div className="flex justify-between">
                  <span className={t.textTertiary}>Joined</span>
                  <span className={`font-mono tabular-nums ${t.textSecondary}`}>{new Date(activityDrawerUser.created_at).toLocaleDateString()}</span>
                </div>
              </div>

              {/* Download History */}
              <div>
                <h4 className={`text-[10px] font-mono uppercase tracking-widest ${t.labelMuted} mb-3`}>Recent Downloads</h4>
                {activityDrawerUser.recent_downloads?.length === 0 ? (
                  <div className={`text-xs py-6 text-center border border-dashed rounded-sm ${t.rule} ${t.textTertiary}`}>
                    No downloads yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activityDrawerUser.recent_downloads?.map((dl) => (
                      <div key={dl.id} className={`p-3 rounded-sm border flex items-center justify-between text-xs ${t.drawerCard}`}>
                        <div>
                          <div className={`font-semibold ${t.textPrimary}`}>{dl.asset_title}</div>
                          <div className={`text-[10px] font-mono tabular-nums ${t.textTertiary}`}>{dl.category || 'Asset'} · {new Date(dl.downloaded_at).toLocaleString()}</div>
                        </div>
                        {dl.is_pro ? (
                          <span className={`text-[10px] font-mono lowercase rounded-sm border px-1.5 py-0.5 ${t.badgeAccent}`}>pro</span>
                        ) : (
                          <span className={`text-[10px] font-mono lowercase rounded-sm border px-1.5 py-0.5 ${t.badge}`}>free</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
