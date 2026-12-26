import { useEffect, useRef, useCallback } from 'react';
import { ASSETS_API_URL } from '../api/assets';
import { useToast } from './useToast';

const STREAM_BASE = `${ASSETS_API_URL}?action=stream&id=`;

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

function formatDate(str) {
  if (!str) return '';
  return new Date(str).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCategoryStyle(category) {
  const map = {
    'Raw Footage': 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/30',
    'B-Roll':      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30',
    'Music':       'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30',
    'SFX':         'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30',

    'Other':       'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  };
  return map[category] || map['Other'];
}

export default function AssetPreviewModal({ asset, onClose, isUpgradedUser = false, onUpgrade }) {
  const toast = useToast();
  const backdropRef = useRef(null);
  const videoRef = useRef(null);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [handleKeyDown]);

  if (!asset) return null;

  const title = asset.title || asset.original_name || 'Untitled';
  const mime = asset.mime_type || '';
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');
  const isImage = mime.startsWith('image/');
  const isProAsset = Boolean(asset.is_pro);
  const blockDownload = isProAsset && !isUpgradedUser;
  const streamUrl = `${STREAM_BASE}${asset.id}`;
  const downloadUrl = `${ASSETS_API_URL}?action=download&id=${asset.id}`;
  const displaySize = asset.fileSize ?? asset.file_size ?? 0;
  const catStyle = getCategoryStyle(asset.category);

  const handleBlockedSave = (e) => {
    if (!blockDownload) return;
    e.preventDefault();
    toast.error(`"${title}" requires a Pro subscription to download.`);
  };

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) onClose();
  };

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-apple-fade"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview: ${title}`}
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl overflow-hidden bg-white dark:bg-[#18181b] shadow-2xl border border-zinc-200 dark:border-zinc-800 transition-colors animate-apple-pop">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`flex-shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catStyle}`}>
              {asset.category}
            </span>
            {isProAsset ? (
              <span className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/30 text-amber-800 dark:text-amber-400 px-2 py-0.5 text-[10px] font-bold tracking-wide">
                <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 7.4h7.6l-6.2 4.5 2.4 7.4-6.2-4.5-6.2 4.5 2.4-7.4-6.2-4.5h7.6z" />
                </svg>
                PRO
              </span>
            ) : (
              <span className="flex-shrink-0 inline-flex items-center rounded-full bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-semibold">
                FREE
              </span>
            )}
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white truncate" title={title}>{title}</h2>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0 ml-3">
            {blockDownload ? (
              <button
                onClick={() => {
                  onClose();
                  onUpgrade?.(asset);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 shadow-xs transition-all active:scale-95"
                title="Upgrade to unlock this asset"
              >
                <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2l2.4 7.4h7.6l-6.2 4.5 2.4 7.4-6.2-4.5-6.2 4.5 2.4-7.4-6.2-4.5h7.6z" />
                </svg>
                Upgrade to Download
              </button>
            ) : (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noreferrer"
                title="Download"
                className="flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-white/10 hover:bg-zinc-800 dark:hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition-colors"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download
              </a>
            )}
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors"
              title="Close (Esc)"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Media Area */}
        <div className="flex-1 overflow-auto min-h-0 flex flex-col">
          <div className="flex-1 flex items-center justify-center bg-zinc-950/90 dark:bg-black/60 relative min-h-[240px]">
            {isVideo && (
              <video
                ref={videoRef}
                key={asset.id}
                src={streamUrl}
                controls
                controlsList={blockDownload ? 'nodownload' : undefined}
                onContextMenu={handleBlockedSave}
                autoPlay
                playsInline
                className="max-h-[60vh] w-full object-contain"
                style={{ outline: 'none' }}
              >
                Your browser does not support the video tag.
              </video>
            )}

            {isAudio && (
              <div className="flex flex-col items-center justify-center gap-6 px-8 py-12 w-full">
                {/* Album art or waveform */}
                {asset.cover_image_url ? (
                  <div className="relative h-40 w-40 rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/10">
                    <img src={asset.cover_image_url} alt={title} className="h-full w-full object-cover" />
                  </div>
                ) : (
                  <div className="flex items-end gap-1 h-16">
                    {Array.from({ length: 40 }, (_, i) => {
                      const h = 20 + Math.abs(Math.sin(i * 0.7)) * 44;
                      return (
                        <div
                          key={i}
                          className="w-1.5 rounded-full bg-zinc-400 opacity-80"
                          style={{ height: `${h}%` }}
                        />
                      );
                    })}
                  </div>
                )}
                <div className="flex flex-col items-center gap-2">
                  {!asset.cover_image_url && (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-800 border border-zinc-700">
                      <svg className="h-7 w-7 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" />
                      </svg>
                    </div>
                  )}
                  <span className="text-zinc-200 text-sm font-medium">{title}</span>
                </div>
                <audio
                  key={asset.id}
                  src={streamUrl}
                  controls
                  controlsList={blockDownload ? 'nodownload' : undefined}
                  onContextMenu={handleBlockedSave}
                  autoPlay
                  className="w-full max-w-md"
                  style={{ colorScheme: 'dark' }}
                >
                  Your browser does not support the audio element.
                </audio>
              </div>
            )}

            {isImage && (
              <img
                key={asset.id}
                src={streamUrl}
                alt={title}
                onContextMenu={handleBlockedSave}
                className="max-h-[65vh] max-w-full object-contain select-none"
                draggable={false}
              />
            )}

            {!isVideo && !isAudio && !isImage && (
              <div className="flex flex-col items-center justify-center gap-4 py-16 text-zinc-400">
                <svg className="h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                </svg>
                <p className="text-sm">Preview not available for this file type.</p>
                {blockDownload ? (
                  <button
                    onClick={() => {
                      onClose();
                      onUpgrade?.(asset);
                    }}
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 shadow-xs transition-colors"
                  >
                    Upgrade to Download
                  </button>
                ) : (
                  <a
                    href={downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg bg-zinc-800 hover:bg-zinc-700 px-4 py-2 text-sm font-medium text-white transition-colors"
                  >
                    Download to view
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Metadata strip */}
          <div className="flex-shrink-0 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-zinc-200 dark:border-zinc-800 px-5 py-3 text-xs text-zinc-500 dark:text-zinc-400">
            {displaySize > 0 && (
              <span className="flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
                {formatSize(displaySize)}
              </span>
            )}
            {asset.duration > 0 && (
              <span className="flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                {formatDuration(asset.duration)}
              </span>
            )}
            {mime && (
              <span className="flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23-.693L5 14.5m14.8.8l1.402 1.402c1 1 .3 2.7-1.135 2.7H4.933c-1.436 0-2.137-1.7-1.135-2.7L5 14.5" />
                </svg>
                {mime}
              </span>
            )}
            {asset.uploaded_at && (
              <span className="flex items-center gap-1.5">
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
                </svg>
                {formatDate(asset.uploaded_at)}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
