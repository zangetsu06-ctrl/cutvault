import { useRef, useState, useCallback } from 'react';
import { ASSETS_API_URL } from '../api/assets';
import { useTheme } from './ThemeContext';

const STREAM_BASE = `${ASSETS_API_URL}?action=stream&id=`;

function fmt(seconds) {
  const t = Number(seconds) || 0;
  return `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
}
function fmtSize(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1073741824) return `${(n / 1073741824).toFixed(1)} GB`;
  if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}
function fmtDate(s) {
  if (!s) return '';
  return new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCategoryBadgeClass(category, isDark) {
  const darkMap = {
    'Raw Footage': 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    'B-Roll':      'text-amber-400 bg-amber-500/10 border-amber-500/20',
    'Music':       'text-purple-400 bg-purple-500/10 border-purple-500/20',
    'SFX':         'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',

    'Other':       'text-zinc-400 bg-zinc-500/10 border-zinc-500/20',
  };
  const lightMap = {
    'Raw Footage': 'text-blue-700 bg-blue-50 border-blue-200',
    'B-Roll':      'text-amber-700 bg-amber-50 border-amber-200',
    'Music':       'text-purple-700 bg-purple-50 border-purple-200',
    'SFX':         'text-emerald-700 bg-emerald-50 border-emerald-200',

    'Other':       'text-slate-700 bg-slate-100 border-slate-200',
  };
  return isDark ? (darkMap[category] || darkMap['Other']) : (lightMap[category] || lightMap['Other']);
}

// ─── Video card ────────────────────────────────────────────────────────
function VideoCard({ asset, onOpen, onDownload, onUpgrade, isAdmin, onEdit, onDelete, isUpgradedUser }) {
  const { isDark } = useTheme();
  const videoRef = useRef(null);
  const timer = useRef(null);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);

  const title = asset.title || asset.original_name || 'Untitled';
  const size = asset.fileSize ?? asset.file_size ?? 0;
  const catBadge = getCategoryBadgeClass(asset.category, isDark);

  const enter = useCallback(() => {
    timer.current = setTimeout(() => {
      setActive(true);
      videoRef.current?.play().catch(() => {});
    }, 400);
  }, []);

  const leave = useCallback(() => {
    clearTimeout(timer.current);
    setActive(false);
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0.1;
    }
  }, []);

  const move = useCallback((e) => {
    if (!active || !videoRef.current?.duration) return;
    const r = e.currentTarget.getBoundingClientRect();
    videoRef.current.currentTime = ((e.clientX - r.left) / r.width) * videoRef.current.duration;
  }, [active]);

  return (
    <div
      className={isDark 
        ? "group flex flex-col bg-[#18181b] border border-zinc-800 rounded-xl overflow-hidden cursor-pointer hover:border-zinc-700 transition-all duration-200 shadow-sm"
        : "group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-slate-300 hover:shadow-md transition-all duration-200 shadow-xs"
      }
      onMouseEnter={enter}
      onMouseLeave={leave}
      onMouseMove={move}
      onClick={() => onOpen(asset)}
    >
      {/* Thumbnail */}
      <div className={isDark ? "relative aspect-video bg-[#0f0f12] overflow-hidden" : "relative aspect-video bg-slate-100 overflow-hidden"}>
        <video
          ref={videoRef}
          src={`${STREAM_BASE}${asset.id}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          onCanPlay={() => setReady(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${ready ? 'opacity-100' : 'opacity-0'}`}
        />

        {/* Static placeholder icon */}
        <div className={`absolute inset-0 flex items-center justify-center transition-opacity duration-200 ${ready ? 'opacity-0' : 'opacity-100'}`}>
          <svg className={isDark ? "h-8 w-8 text-zinc-700" : "h-8 w-8 text-slate-300"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
          </svg>
        </div>

        {/* Scrub progress line */}
        {active && (
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/20">
            <div className="h-full w-full bg-white/80" />
          </div>
        )}

        {/* Play button hover */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div className={`flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-lg transition-all duration-200
            ${active ? 'opacity-100 scale-100' : 'opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100'}`}>
            <svg className="h-4 w-4 text-slate-900 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>

        {/* Tier */}
        <div className="absolute top-2 left-2 z-10">
          {asset.is_pro
            ? <span className={isDark ? "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-black bg-white" : "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-900 bg-amber-400 shadow-xs"}>PRO</span>
            : <span className={isDark ? "rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white bg-white/20 backdrop-blur-xs" : "rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-700 bg-slate-200/90"}>FREE</span>
          }
        </div>

        {/* Duration */}
        {asset.duration > 0 && (
          <span className="absolute bottom-2 right-2 z-10 rounded px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white bg-black/75 backdrop-blur-xs">
            {fmt(asset.duration)}
          </span>
        )}

        {/* Admin controls */}
        {isAdmin && (
          <div className="absolute right-2 top-2 z-20 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
            <button onClick={() => onEdit(asset)} className="rounded bg-black/80 p-1.5 text-white hover:bg-black" title="Edit">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6 18l-4 1 1-4 11.862-11.513z" />
              </svg>
            </button>
            <button onClick={() => onDelete(asset)} className="rounded bg-black/80 p-1.5 text-red-400 hover:bg-black" title="Delete">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="p-3.5 flex flex-col gap-2.5" onClick={e => { e.stopPropagation(); }}>
        <p className={isDark ? "text-sm font-semibold text-white truncate leading-snug" : "text-sm font-semibold text-slate-900 truncate leading-snug"} title={title}>{title}</p>
        {asset.uploader_username && (
          <p className={isDark ? "text-[10px] text-zinc-500 flex items-center gap-1" : "text-[10px] text-slate-400 flex items-center gap-1"}>
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            {asset.uploader_username}
          </p>
        )}
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${catBadge}`}>{asset.category}</span>
          <span className={isDark ? "text-[11px] text-zinc-500" : "text-[11px] text-slate-500"}>{fmtSize(size)}</span>
        </div>
        <div className={isDark ? "flex items-center justify-between pt-2 border-t border-zinc-800" : "flex items-center justify-between pt-2 border-t border-slate-100"}>
          <span className={isDark ? "text-[11px] text-zinc-500" : "text-[11px] text-slate-500"}>{fmtDate(asset.uploaded_at)}</span>
          {asset.is_pro && !isUpgradedUser
            ? <button onClick={e => { e.stopPropagation(); onUpgrade(asset); }}
                className={isDark ? "text-[11px] font-semibold text-amber-400 hover:underline" : "text-[11px] font-semibold text-amber-600 hover:underline"}>Upgrade ↑</button>
            : <button onClick={e => { e.stopPropagation(); onDownload(asset); }}
                className={isDark ? "text-[11px] font-medium text-zinc-400 hover:text-white transition-colors" : "text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors"}>Download</button>
          }
        </div>
      </div>
    </div>
  );
}

// ─── Generic card: audio / image / other ─────────────────────────────────
function GenericCard({ asset, onOpen, onDownload, onUpgrade, isAdmin, onEdit, onDelete, isUpgradedUser }) {
  const { isDark } = useTheme();
  const title = asset.title || asset.original_name || 'Untitled';
  const size = asset.fileSize ?? asset.file_size ?? 0;
  const catBadge = getCategoryBadgeClass(asset.category, isDark);
  const isAudio = asset.mime_type?.startsWith('audio/');
  const isImage = asset.mime_type?.startsWith('image/');
  const streamUrl = `${STREAM_BASE}${asset.id}`;

  return (
    <div
      className={isDark 
        ? "group flex flex-col bg-[#18181b] border border-zinc-800 rounded-xl overflow-hidden cursor-pointer hover:border-zinc-700 transition-all duration-200 shadow-sm"
        : "group flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden cursor-pointer hover:border-slate-300 hover:shadow-md transition-all duration-200 shadow-xs"
      }
      onClick={() => onOpen(asset)}
    >
      {/* Thumbnail */}
      <div className={isDark ? "relative aspect-video bg-[#0f0f12] overflow-hidden flex items-center justify-center" : "relative aspect-video bg-slate-100 overflow-hidden flex items-center justify-center"}>
        {isImage && (
          <img src={streamUrl} alt={title} className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        )}
        {isAudio && (
          asset.cover_image_url ? (
            <img
              src={asset.cover_image_url}
              alt={title}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex flex-col items-center gap-3">
              <svg className={isDark ? "h-7 w-7 text-zinc-600" : "h-7 w-7 text-slate-400"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 002.25-2.25zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" />
              </svg>
              <div className="flex items-end gap-0.5">
                {[3, 6, 4, 8, 5, 7, 3, 6, 4, 5].map((h, i) => (
                  <div key={i} className={isDark ? "w-1 bg-zinc-700 rounded-sm" : "w-1 bg-slate-300 rounded-sm"} style={{ height: `${h * 2}px` }} />
                ))}
              </div>
            </div>
          )
        )}
        {!isAudio && !isImage && (
          <svg className={isDark ? "h-8 w-8 text-zinc-700" : "h-8 w-8 text-slate-300"} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
          </svg>
        )}

        {/* Overlay */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition-colors">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-200 shadow-md">
            {isAudio
              ? <svg className="h-4 w-4 text-slate-900 ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
              : <svg className="h-4 w-4 text-slate-900" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
            }
          </div>
        </div>

        {/* Tier */}
        <div className="absolute top-2 left-2 z-10">
          {asset.is_pro
            ? <span className={isDark ? "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-black bg-white" : "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-900 bg-amber-400 shadow-xs"}>PRO</span>
            : <span className={isDark ? "rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white bg-white/20 backdrop-blur-xs" : "rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-700 bg-slate-200/90"}>FREE</span>
          }
        </div>

        {/* Admin */}
        {isAdmin && (
          <div className="absolute right-2 top-2 z-20 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
            <button onClick={() => onEdit(asset)} className="rounded bg-black/80 p-1.5 text-white hover:bg-black" title="Edit">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6 18l-4 1 1-4 11.862-11.513z" />
              </svg>
            </button>
            <button onClick={() => onDelete(asset)} className="rounded bg-black/80 p-1.5 text-red-400 hover:bg-black" title="Delete">
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="p-3.5 flex flex-col gap-2.5" onClick={e => e.stopPropagation()}>
        <p className={isDark ? "text-sm font-semibold text-white truncate leading-snug" : "text-sm font-semibold text-slate-900 truncate leading-snug"} title={title}>{title}</p>
        {asset.uploader_username && (
          <p className={isDark ? "text-[10px] text-zinc-500 flex items-center gap-1" : "text-[10px] text-slate-400 flex items-center gap-1"}>
            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            {asset.uploader_username}
          </p>
        )}
        <div className="flex items-center justify-between">
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${catBadge}`}>{asset.category}</span>
          <span className={isDark ? "text-[11px] text-zinc-500" : "text-[11px] text-slate-500"}>{fmtSize(size)}</span>
        </div>
        <div className={isDark ? "flex items-center justify-between pt-2 border-t border-zinc-800" : "flex items-center justify-between pt-2 border-t border-slate-100"}>
          <span className={isDark ? "text-[11px] text-zinc-500" : "text-[11px] text-slate-500"}>{fmtDate(asset.uploaded_at)}</span>
          {asset.is_pro && !isUpgradedUser
            ? <button onClick={e => { e.stopPropagation(); onUpgrade(asset); }}
                className={isDark ? "text-[11px] font-semibold text-amber-400 hover:underline" : "text-[11px] font-semibold text-amber-600 hover:underline"}>Upgrade ↑</button>
            : <button onClick={e => { e.stopPropagation(); onDownload(asset); }}
                className={isDark ? "text-[11px] font-medium text-zinc-400 hover:text-white transition-colors" : "text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors"}>Download</button>
          }
        </div>
      </div>
    </div>
  );
}

export default function AssetCard(props) {
  return props.asset?.mime_type?.startsWith('video/')
    ? <VideoCard {...props} />
    : <GenericCard {...props} />;
}
