import { useState, useEffect } from 'react';
import { fetchPlans, fetchMySubscription, initiatePayment } from '../api/payments';

// prices_np is stored in NPR (not paisa) — payments.php sends price_np * 100 paisa to Khalti
function formatNPR(npr) {
  return `NPR ${(Number(npr) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0 })}`;
}

function CheckIcon({ className = "h-4 w-4 text-emerald-600" }) {
  return (
    <svg className={`${className} flex-shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

const COMPARISON_ROWS = [
  { name: 'Cloud Storage', free: '2 GB', monthly: '50 GB', annual: '50 GB' },
  { name: 'Max File Size', free: '500 MB', monthly: '10 GB', annual: '10 GB' },
  { name: 'In-Browser Media Player', free: 'Basic (720p)', monthly: 'Full HD & High-Res', annual: 'Full HD & High-Res' },
  { name: 'Audio Waveform & Seeking', free: true, monthly: true, annual: true },
  { name: 'Priority Upload Bandwidth', free: false, monthly: true, annual: true },
  { name: 'Custom Tags & Categories', free: true, monthly: true, annual: true },
  { name: 'Direct CDN Downloads', free: false, monthly: true, annual: true },
  { name: 'Support SLA', free: 'Community', monthly: 'Standard (24h)', annual: 'Priority (4h)' },
];

const FAQS = [
  {
    q: 'How does payment via Khalti work?',
    a: 'You can pay instantly using your Khalti digital wallet balance, Mobile Banking, e-Banking, SCT cards, or ConnectIPS. Once confirmed, your subscription activates immediately.',
  },
  {
    q: 'Can I switch from Monthly to Annual later?',
    a: 'Yes, you can upgrade anytime. Your remaining monthly credit will be prorated towards your annual plan.',
  },
  {
    q: 'What happens to my files if my subscription expires?',
    a: 'Your files remain completely safe. You will always be able to view and download existing assets, though new uploads will pause until storage fits your plan.',
  },
];

export default function PricingPage({ onBack, currentUser }) {
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [subscribing, setSubscribing] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const subPromise = currentUser
      ? fetchMySubscription().catch(() => ({ subscription: null }))
      : Promise.resolve({ subscription: null });

    Promise.all([fetchPlans(), subPromise])
      .then(([plansData, subData]) => {
        setPlans(plansData.plans || []);
        setSubscription(subData?.subscription || null);
      })
      .catch((err) => setError(err.message || 'Failed to load plans.'))
      .finally(() => setLoadingPlans(false));
  }, [currentUser]);

  const handleSubscribe = async (plan) => {
    if (plan.slug === 'free') return;
    if (!currentUser) {
      setError('Please sign in to subscribe to a plan.');
      return;
    }
    setError('');
    setSubscribing(plan.slug);
    try {
      const result = await initiatePayment(plan.id);
      window.location.assign(result.payment_url);
    } catch (err) {
      setError(err.message || 'Failed to initiate payment. Please try again.');
      setSubscribing(null);
    }
  };

  const isActivePlan = (slug) => subscription?.slug === slug;
  const isPro = subscription && subscription.slug !== 'free';

  // Sort plans so Free is first, then monthly, then annual
  const sortedPlans = [...plans].sort((a, b) => {
    const order = { free: 1, pro_monthly: 2, pro_annual: 3 };
    return (order[a.slug] || 99) - (order[b.slug] || 99);
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onBack('library')}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              <span>Back to library</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <span className="font-semibold text-slate-900 text-sm tracking-tight">CutVault</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        {/* Header Title Section */}
        <div className="mx-auto max-w-2xl text-center mb-12">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 mb-4">
            <svg className="h-3.5 w-3.5 text-slate-600" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401z" clipRule="evenodd" />
            </svg>
            Storage & Performance Plans
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Simple plans for modern video creators
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Expand your media library storage with fast upload speeds, priority delivery, and in-browser preview streaming.
          </p>

          {isPro && (
            <div className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-sm text-emerald-800">
              <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>
                Active: <strong>{subscription.plan_name}</strong> (Valid until{' '}
                {new Date(subscription.expires_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
                )
              </span>
            </div>
          )}
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-8 mx-auto max-w-xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')} className="text-rose-500 hover:text-rose-700">✕</button>
          </div>
        )}

        {/* Plan Cards Grid */}
        {loadingPlans ? (
          <div className="grid gap-6 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-96 rounded-2xl border border-slate-200 bg-white animate-pulse p-6" />
            ))}
          </div>
        ) : (
          <div className="grid gap-6 lg:gap-8 sm:grid-cols-3 items-stretch">
            {sortedPlans.map((plan) => {
              const isFree = plan.slug === 'free';
              const isAnnual = plan.slug === 'pro_annual';
              const isMonthly = plan.slug === 'pro_monthly';
              const active = isActivePlan(plan.slug);
              const isProcessing = subscribing === plan.slug;

              return (
                <div
                  key={plan.id}
                  className={`relative flex flex-col rounded-2xl transition-all duration-200 ${
                    isAnnual
                      ? 'border-2 border-slate-900 bg-white shadow-md'
                      : 'border border-slate-200 bg-white hover:border-slate-300 shadow-sm'
                  } p-6 sm:p-8`}
                >
                  {isAnnual && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-3.5 py-0.5 text-xs font-semibold text-white tracking-wide uppercase">
                      Recommended · Save 25%
                    </div>
                  )}

                  {active && (
                    <div className="absolute top-4 right-4 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Current Plan
                    </div>
                  )}

                  <div className="mb-6">
                    <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {isFree
                        ? 'For casual hobbyists getting started'
                        : isMonthly
                        ? 'For active freelancers and editors'
                        : 'For studios and high-volume creators'}
                    </p>

                    <div className="mt-5 flex items-baseline gap-1">
                      {isFree ? (
                        <span className="text-3xl sm:text-4xl font-extrabold text-slate-900">Free</span>
                      ) : (
                        <>
                          <span className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                            {formatNPR(plan.price_np)}
                          </span>
                          <span className="text-sm font-medium text-slate-500">
                            /{plan.duration_days === 30 ? 'month' : 'year'}
                          </span>
                        </>
                      )}
                    </div>

                    {isAnnual && (
                      <p className="mt-1.5 text-xs font-medium text-emerald-700">
                        Equates to ~{formatNPR(Math.round(plan.price_np / 12))}/month
                      </p>
                    )}
                  </div>

                  {/* Feature Checklist */}
                  <div className="border-t border-slate-100 pt-6 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
                      What's included
                    </p>
                    <ul className="space-y-3 mb-8">
                      {plan.features?.map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-3 text-sm text-slate-700">
                          <CheckIcon />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Action Button */}
                  <div className="pt-2">
                    <button
                      id={`subscribe-${plan.slug}`}
                      disabled={isFree || active || isProcessing}
                      onClick={() => handleSubscribe(plan)}
                      className={`w-full rounded-xl py-3 px-4 text-sm font-semibold transition-all ${
                        active
                          ? 'bg-slate-100 text-slate-400 cursor-default'
                          : isFree
                          ? 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                          : isAnnual
                          ? 'bg-slate-900 text-white hover:bg-slate-800 shadow-sm active:scale-[0.99]'
                          : 'bg-slate-800 text-white hover:bg-slate-700 shadow-sm active:scale-[0.99]'
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {isProcessing ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                          </svg>
                          Connecting to Khalti…
                        </span>
                      ) : active ? (
                        'Active Plan'
                      ) : isFree ? (
                        'Included by Default'
                      ) : (
                        `Upgrade with Khalti`
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Feature Comparison Table */}
        <div className="mt-20 border-t border-slate-200 pt-16">
          <div className="text-center mb-10">
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Compare plan features</h2>
            <p className="mt-2 text-sm text-slate-500">Every plan includes essential media indexing and tagging.</p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/75 text-xs uppercase font-semibold text-slate-500">
                <tr>
                  <th className="py-3.5 px-6">Feature</th>
                  <th className="py-3.5 px-6 text-center">Free</th>
                  <th className="py-3.5 px-6 text-center">Pro Monthly</th>
                  <th className="py-3.5 px-6 text-center">Pro Annual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {COMPARISON_ROWS.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-slate-900">{row.name}</td>
                    <td className="py-3.5 px-6 text-center">
                      {typeof row.free === 'boolean' ? (
                        row.free ? <CheckIcon className="h-4 w-4 text-emerald-600 mx-auto" /> : <span className="text-slate-300">—</span>
                      ) : (
                        <span className="text-slate-600">{row.free}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-center font-medium">
                      {typeof row.monthly === 'boolean' ? (
                        row.monthly ? <CheckIcon className="h-4 w-4 text-emerald-600 mx-auto" /> : <span className="text-slate-300">—</span>
                      ) : (
                        <span className="text-slate-900">{row.monthly}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-center font-medium">
                      {typeof row.annual === 'boolean' ? (
                        row.annual ? <CheckIcon className="h-4 w-4 text-emerald-600 mx-auto" /> : <span className="text-slate-300">—</span>
                      ) : (
                        <span className="text-slate-900">{row.annual}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Khalti Trust Strip */}
        <div className="mt-14 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 border border-purple-100 text-purple-700">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12.75L11.25 15 15 9.75m-2.48 7.25H6.25A2.25 2.25 0 014 15.75V8.25A2.25 2.25 0 016.25 6h11.5A2.25 2.25 0 0120 8.25v7.5a2.25 2.25 0 01-2.25 2.25h-5.27z" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-900">Supported by Khalti e-Payment Gateway</h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Pay with Khalti Wallet, e-Banking, Mobile Banking, SCT, or ConnectIPS. Instant automated activation.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <svg className="h-4 w-4 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            <span>256-Bit SSL Encrypted</span>
          </div>
        </div>

        {/* FAQs */}
        <div className="mt-16 mx-auto max-w-3xl">
          <h3 className="text-xl font-bold text-slate-900 text-center mb-8">Frequently asked questions</h3>
          <div className="space-y-6">
            {FAQS.map((faq, idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-white p-5">
                <h4 className="text-sm font-semibold text-slate-900">{faq.q}</h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
        <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} CutVault Media Management. All prices in Nepalese Rupees (NPR).</p>
      </footer>
    </div>
  );
}
