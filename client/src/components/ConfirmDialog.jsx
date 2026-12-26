import { useEffect } from 'react';

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
  loading,
  variant = 'danger', // 'danger' | 'warning'
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (e.key === 'Escape') onCancel(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center px-4"
      style={{ backdropFilter: 'blur(6px)', backgroundColor: 'rgba(0,0,0,0.55)' }}
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[360px] rounded-2xl border border-white/[0.07] bg-[#111115] shadow-[0_32px_64px_rgba(0,0,0,0.6)] overflow-hidden"
        style={{ animation: 'dialogPop 0.18s cubic-bezier(0.34,1.56,0.64,1) both' }}
      >
        {/* Top accent line */}
        <div className={`h-[2px] w-full ${variant === 'danger' ? 'bg-gradient-to-r from-rose-600 via-rose-500 to-transparent' : 'bg-gradient-to-r from-amber-500 via-amber-400 to-transparent'}`} />

        <div className="px-6 pt-5 pb-6">
          {/* Icon + Title */}
          <div className="flex items-start gap-3.5 mb-3">
            <div className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${variant === 'danger' ? 'bg-rose-500/10' : 'bg-amber-500/10'}`}>
              {variant === 'danger' ? (
                <svg className="h-4 w-4 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              ) : (
                <svg className="h-4 w-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white leading-snug">{title}</h3>
              <p className="mt-1 text-xs text-zinc-400 leading-relaxed">{message}</p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 mt-5">
            <button
              onClick={onCancel}
              disabled={loading}
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white disabled:opacity-50 transition-all"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`relative rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 transition-all active:scale-95 ${
                variant === 'danger'
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_16px_rgba(225,29,72,0.3)]'
                  : 'bg-amber-600 hover:bg-amber-500 shadow-[0_0_16px_rgba(217,119,6,0.3)]'
              }`}
            >
              {loading ? (
                <span className="flex items-center gap-1.5">
                  <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                  </svg>
                  Working…
                </span>
              ) : confirmLabel}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes dialogPop {
          from { opacity: 0; transform: scale(0.93) translateY(6px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>
  );
}
