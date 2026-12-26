// client/src/components/PaymentVerify.jsx
import { useEffect, useState } from 'react';
import { verifyPayment, getPaymentStatus } from '../api/payments';

const MAX_POLL_ATTEMPTS = 15;   // 15 × 2s = 30s
const POLL_INTERVAL_MS = 2000;

export default function PaymentVerify({ onBack }) {
  // 'loading' | 'pending' | 'success' | 'failed'
  // Missing pidx is decided at mount so the effect body never sets state synchronously.
  const [status, setStatus] = useState(() =>
    new URLSearchParams(window.location.search).get('pidx') ? 'loading' : 'failed'
  );
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).get('pidx')
      ? ''
      : 'No payment reference found. Please try subscribing again.'
  );
  const [result, setResult] = useState(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pidx = params.get('pidx');

    if (!pidx) {
      return;
    }

    let cancelled = false;
    let pollTimer = null;
    let attempts = 0;

    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };

    const pollStatus = async () => {
      attempts++;
      try {
        const data = await getPaymentStatus(pidx);

        if (cancelled) return;

        if (data.status === 'active' || data.status === 'completed') {
          stopPolling();
          setResult(data);
          setStatus('success');
          return;
        }

        if (data.status === 'failed' || data.status === 'expired') {
          stopPolling();
          setError('Payment was not completed. Your card was not charged.');
          setStatus('failed');
          return;
        }

        // Still pending → give up after MAX_POLL_ATTEMPTS
        if (attempts >= MAX_POLL_ATTEMPTS) {
          stopPolling();
          setStatus('pending');
        }
      } catch {
        // Transient network error — keep trying until max attempts
        if (attempts >= MAX_POLL_ATTEMPTS) {
          stopPolling();
          setStatus('pending');
        }
      }
    };

    const startPolling = () => {
      pollTimer = setInterval(pollStatus, POLL_INTERVAL_MS);
    };

    // Step 1: kick off a single server-side verification.
    // The backend talks to Khalti directly; the frontend never
    // trusts the URL params.
    verifyPayment(pidx)
      .then(() => {
        if (cancelled) return;
        // Step 2: poll the DB until webhook (or our verify call)
        // flips it to active.
        startPolling();
      })
      .catch((err) => {
        if (cancelled) return;
        // 401 = session expired mid-verify; tell user to sign in again
        const isAuthError =
          err.message?.toLowerCase().includes('authenticated') ||
          err.message?.toLowerCase().includes('not found');
        setError(
          isAuthError
            ? 'Your session expired. Please sign in again and check your subscription status.'
            : err.message || 'Payment verification failed.'
        );
        setStatus('failed');
      });

    return () => {
      cancelled = true;
      stopPolling();
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between text-slate-900">
      {/* Header Bar */}
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div 
            onClick={() => onBack('library', result)}
            className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z"
                />
              </svg>
            </div>
            <span className="font-semibold text-slate-900 tracking-tight">
              CutVault
            </span>
          </div>
          <button
            onClick={() => onBack('library', result)}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer transition-colors"
          >
            Back to library
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          {/* ---------- LOADING ---------- */}
          {status === 'loading' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-slate-100 text-slate-700 mb-5">
                <svg
                  className="h-6 w-6 animate-spin text-slate-800"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v8z"
                  />
                </svg>
              </div>
              <h1 className="text-xl font-semibold text-slate-900">
                Verifying transaction
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Confirming your payment status with Khalti. This usually
                takes just a second…
              </p>
            </div>
          )}

          {/* ---------- SUCCESS ---------- */}
          {status === 'success' && result && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 mb-5">
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2.5}
                    d="M4.5 12.75l6 6 9-13.5"
                  />
                </svg>
              </div>

              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Payment confirmed
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                You have been upgraded to{' '}
                <strong className="font-semibold text-slate-900">
                  {result.plan_name}
                </strong>
                . Your upgraded quota and features are active now.
              </p>

              <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 text-left text-sm divide-y divide-slate-200/60">
                <div className="flex justify-between py-2">
                  <span className="text-slate-500">Plan</span>
                  <span className="font-medium text-slate-900">
                    {result.plan_name}
                  </span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-slate-500">Storage capacity</span>
                  <span className="font-medium text-slate-900">
                    {result.storage_gb} GB
                  </span>
                </div>
                {result.expires_at && (
                  <div className="flex justify-between py-2">
                    <span className="text-slate-500">Renewal date</span>
                    <span className="font-medium text-slate-900">
                      {new Date(result.expires_at).toLocaleDateString(
                        'en-US',
                        {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        }
                      )}
                    </span>
                  </div>
                )}
                {result.txn_id && (
                  <div className="flex justify-between py-2">
                    <span className="text-slate-500">Reference ID</span>
                    <span className="font-mono text-xs text-slate-700 truncate max-w-[200px]">
                      {result.txn_id}
                    </span>
                  </div>
                )}
              </div>

              <button
                id="payment-success-back"
                onClick={() => onBack('library', result)}
                className="mt-6 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.99] transition-all"
              >
                Go to media library
              </button>
            </div>
          )}

          {/* ---------- PENDING (soft timeout) ---------- */}
          {status === 'pending' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 border border-amber-200 text-amber-600 mb-5">
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>

              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Confirming payment
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Khalti is still processing your transaction. This can take
                up to a minute. Your account will upgrade automatically as
                soon as it clears.
              </p>

              <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 text-left text-sm">
                <p className="text-slate-500">
                  You can safely close this tab. Your Pro features will
                  activate in the background — we&apos;ll email you when
                  it&apos;s confirmed.
                </p>
              </div>

              <button
                onClick={() => onBack('library')}
                className="mt-6 w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.99] transition-all"
              >
                Back to library
              </button>
            </div>
          )}

          {/* ---------- FAILED ---------- */}
          {status === 'failed' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 border border-rose-200 text-rose-600 mb-5">
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </div>

              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                Payment incomplete
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                {error ||
                  'Your payment was not finalized or was canceled. Your card was not charged.'}
              </p>

              <div className="mt-6 flex flex-col gap-3">
                <button
                  id="payment-retry"
                  onClick={() => onBack('pricing')}
                  className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.99] transition-all"
                >
                  Return to pricing plans
                </button>
                <button
                  id="payment-failed-back"
                  onClick={() => onBack('library')}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Back to library
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-400">
        CutVault Media Platform · Payments processed securely via Khalti
        Nepal
      </footer>
    </div>
  );
}