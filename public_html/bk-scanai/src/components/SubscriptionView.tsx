import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Lock,
  Receipt,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_PLATFORM_CONFIG,
  type BillingTransactionRecord,
  type PricingCustomization,
  type SubscriptionPlanConfig,
  type SubscriptionPlanId,
  type UserProfileRecord,
} from '../types.ts';
import { apiFetch } from '../lib/apiClient.ts';

interface PlanDetails {
  id: SubscriptionPlanId;
  name: string;
  badge?: string;
  monthlyPrice: number;
  annualPrice: number;
  docsLimit: string;
  creditsLimit: number;
  description: string;
  features: string[];
  recommended?: boolean;
}

function buildPlans(
  pricing: PricingCustomization,
  dynamicPlans?: SubscriptionPlanConfig[]
): PlanDetails[] {
  const activeDynamic = Array.isArray(dynamicPlans)
    ? dynamicPlans.filter((p) => p && p.active !== false)
    : [];

  if (activeDynamic.length > 0) {
    const presetMeta: Record<string, { description: string; features: string[]; recommended?: boolean }> = {
      starter: {
        description: 'Perfect for small teams, testing and pilot integrations.',
        features: [
          'Standard digital PDF & image OCR',
          'Validation Center auditing',
          'Standard math tolerance checks',
          'Email support',
        ],
      },
      professional: {
        description: 'For growing finance, accounting and operations departments.',
        recommended: true,
        features: [
          '1,000+ page chunked PDF streaming',
          'PDF-to-PDF & PDF-to-Excel Cross-Verification',
          'Multi-sheet XLSX, XLS & CSV parsing',
          'Real-time SSE processing updates',
          'Hybrid keyword + vector AI search',
        ],
      },
      enterprise: {
        description: 'Dedicated high-throughput pipelines with priority AI failover & SLAs.',
        features: [
          'Priority multi-provider AI failover',
          'Custom tolerance & audit reporting',
          'Full PostgreSQL workspace history',
          'Dedicated support SLA',
        ],
      },
    };

    return activeDynamic.map((p) => {
      const meta = presetMeta[p.id];
      const monthlyPrice =
        p.id === 'starter'
          ? pricing.starterMonthly ?? p.monthlyPriceUsd
          : p.id === 'professional'
            ? pricing.proMonthly ?? p.monthlyPriceUsd
            : p.id === 'enterprise'
              ? pricing.enterpriseMonthly ?? p.monthlyPriceUsd
              : p.monthlyPriceUsd;
      const annualPrice =
        p.id === 'starter'
          ? pricing.starterMonthly ?? p.annualPriceUsd
          : p.id === 'professional'
            ? pricing.proAnnual ?? p.annualPriceUsd
            : p.id === 'enterprise'
              ? pricing.enterpriseAnnual ?? p.annualPriceUsd
              : p.annualPriceUsd;
      const docs =
        p.id === 'starter'
          ? pricing.starterDocs ?? p.monthlyDocLimit
          : p.id === 'professional'
            ? pricing.proDocs ?? p.monthlyDocLimit
            : p.id === 'enterprise'
              ? pricing.enterpriseDocs ?? p.monthlyDocLimit
              : p.monthlyDocLimit;
      const credits =
        p.id === 'starter'
          ? pricing.starterCredits ?? p.monthlyCredits
          : p.id === 'professional'
            ? pricing.proCredits ?? p.monthlyCredits
            : p.id === 'enterprise'
              ? pricing.enterpriseCredits ?? p.monthlyCredits
              : p.monthlyCredits;

      const baseFeatures = meta?.features ?? [
        `Up to ${p.maxFileSizeMb} MB per uploaded file`,
        `${(p.aiTokensLimit || 1000000).toLocaleString()} monthly AI tokens`,
        `${p.allowedModules.length || 6} enabled workspace modules`,
      ];

      return {
        id: p.id as SubscriptionPlanId,
        name: p.name,
        badge: p.highlight || undefined,
        recommended: Boolean(meta?.recommended || (p.highlight && /popular|recommended/i.test(p.highlight))),
        monthlyPrice,
        annualPrice,
        docsLimit: docs >= 100000 ? 'Unlimited documents / month' : `${docs.toLocaleString()} documents / month`,
        creditsLimit: credits,
        description:
          meta?.description ??
          `Includes up to ${p.maxFileSizeMb} MB uploads and ${p.allowedModules.length} workspace modules.`,
        features: [`${credits.toLocaleString()} monthly AI credits`, ...baseFeatures],
      };
    });
  }

  return [
    {
      id: 'starter',
      name: 'Starter Pilot',
      monthlyPrice: pricing.starterMonthly,
      annualPrice: pricing.starterMonthly,
      docsLimit: `${pricing.starterDocs.toLocaleString()} documents / month`,
      creditsLimit: pricing.starterCredits,
      description: 'Perfect for small teams, testing and pilot integrations.',
      features: [
        `${pricing.starterCredits.toLocaleString()} monthly AI credits`,
        'Standard digital PDF & image OCR',
        'Validation Center auditing',
        'Standard math tolerance checks',
        'Email support',
      ],
    },
    {
      id: 'professional',
      name: 'Professional Team',
      badge: 'Most Popular',
      recommended: true,
      monthlyPrice: pricing.proMonthly,
      annualPrice: pricing.proAnnual,
      docsLimit: `${pricing.proDocs.toLocaleString()} documents / month`,
      creditsLimit: pricing.proCredits,
      description: 'For growing finance, accounting and operations departments.',
      features: [
        `${pricing.proCredits.toLocaleString()} monthly AI credits`,
        '1,000+ page chunked PDF streaming',
        'PDF-to-PDF & PDF-to-Excel Cross-Verification',
        'Multi-sheet XLSX, XLS & CSV parsing',
        'Real-time SSE processing updates',
        'Hybrid keyword + vector AI search',
      ],
    },
    {
      id: 'enterprise',
      name: 'Enterprise Elite',
      monthlyPrice: pricing.enterpriseMonthly,
      annualPrice: pricing.enterpriseAnnual,
      docsLimit:
        pricing.enterpriseDocs >= 100000
          ? 'Unlimited documents / month'
          : `${pricing.enterpriseDocs.toLocaleString()} documents / month`,
      creditsLimit: pricing.enterpriseCredits,
      description: 'Dedicated high-throughput pipelines with priority AI failover & SLAs.',
      features: [
        `${pricing.enterpriseCredits.toLocaleString()} monthly AI credits`,
        'Priority multi-provider AI failover',
        'Custom tolerance & audit reporting',
        'Full PostgreSQL workspace history',
        'Dedicated support SLA',
      ],
    },
  ];
}

interface SubscriptionViewProps {
  pricingConfig?: PricingCustomization;
  subscriptionPlans?: SubscriptionPlanConfig[];
  userProfile?: UserProfileRecord | null;
  onProfileUpdated?: (profile: UserProfileRecord) => void;
}

export function SubscriptionView({
  pricingConfig = DEFAULT_PLATFORM_CONFIG.pricing,
  subscriptionPlans,
  userProfile,
  onProfileUpdated,
}: SubscriptionViewProps) {
  const PLANS = buildPlans(pricingConfig, subscriptionPlans);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [activePlanId, setActivePlanId] = useState<SubscriptionPlanId>(
    userProfile?.plan ?? 'starter'
  );
  const [transactions, setTransactions] = useState<BillingTransactionRecord[]>([]);
  const [checkoutModalPlan, setCheckoutModalPlan] = useState<PlanDetails | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bank' | 'invoice'>('card');
  const [activating, setActivating] = useState(false);
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);
  const [activationError, setActivationError] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile?.plan) {
      setActivePlanId(userProfile.plan);
    }
  }, [userProfile?.plan]);

  useEffect(() => {
    apiFetch('/api/me/billing')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            profile?: UserProfileRecord;
            transactions?: BillingTransactionRecord[];
          } | null
        ) => {
          if (d?.profile?.plan) setActivePlanId(d.profile.plan);
          if (Array.isArray(d?.transactions)) setTransactions(d.transactions);
        }
      )
      .catch(() => {});
  }, []);

  const activePlan = PLANS.find((p) => p.id === activePlanId) || PLANS[0];
  const creditsBalance = userProfile?.creditsBalance ?? activePlan.creditsLimit;
  const creditsUsed = userProfile?.creditsUsed ?? 0;
  const monthlyLimit = userProfile?.monthlyDocLimit ?? activePlan.creditsLimit;
  const usagePct =
    monthlyLimit > 0 ? Math.min(100, Math.round((creditsUsed / monthlyLimit) * 100)) : 0;

  const handleConfirmActivation = async () => {
    if (!checkoutModalPlan) return;
    setActivating(true);
    setActivationError(null);
    try {
      const res = await apiFetch('/api/me/subscription/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: checkoutModalPlan.id,
          billingCycle,
          paymentMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Plan activation failed');

      if (data.profile) {
        setActivePlanId(data.profile.plan);
        onProfileUpdated?.(data.profile);
      }
      if (data.transaction) {
        setTransactions((prev) => [data.transaction, ...prev]);
      }
      setActivationSuccess(
        `Activated ${checkoutModalPlan.name}! ${checkoutModalPlan.creditsLimit.toLocaleString()} credits provisioned.`
      );
      setCheckoutModalPlan(null);
      setTimeout(() => setActivationSuccess(null), 6000);
    } catch (err) {
      setActivationError(err instanceof Error ? err.message : 'Activation failed');
    } finally {
      setActivating(false);
    }
  };

  const handleDownloadInvoice = (tx: BillingTransactionRecord) => {
    const data = JSON.stringify(
      {
        transactionId: tx.id,
        date: tx.createdAt,
        amountUsd: tx.amountUsd,
        currency: tx.currency,
        planId: tx.planId,
        billingCycle: tx.billingCycle,
        creditsGranted: tx.creditsGranted,
        status: tx.status,
        description: tx.description,
      },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tx.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Usage, Credits & Billing
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track monthly processing credits, upgrade workspace capacity, and download tax
            receipts.
          </p>
        </div>

        <div className="flex items-center rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              billingCycle === 'monthly'
                ? 'bg-[#0066FF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Monthly Billing
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('annual')}
            className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              billingCycle === 'annual'
                ? 'bg-[#0066FF] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <span>Annual Billing</span>
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-400">
              Save 20%
            </span>
          </button>
        </div>
      </div>

      {activationSuccess && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50 p-4 text-xs font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{activationSuccess}</span>
        </div>
      )}

      {activationError && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-50 p-4 text-xs font-medium text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {activationError}
        </div>
      )}

      {/* Active Subscription & Credit Balance */}
      <div className="relative overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-r from-[#071746] via-[#0C2974] to-[#0A2260] p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <span className="rounded-full bg-[#00E5FF]/20 px-3 py-1 font-mono text-xs font-bold text-[#00E5FF]">
              Active Plan
            </span>
            <h2 className="mt-3 font-display text-2xl font-black text-white sm:text-3xl">
              {activePlan.name}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {activePlan.docsLimit} · Cloud SQL PostgreSQL persistence · Priority validation pipeline
            </p>
          </div>

          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Credit Balance</span>
              <span className="font-mono tabular-nums text-[#00E5FF]">
                {creditsBalance.toLocaleString()} / {monthlyLimit.toLocaleString()} left
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                style={{ width: `${usagePct}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#00A3FF] to-[#00E5FF]"
              />
            </div>
            <div className="mt-2 flex justify-between text-[11px] tabular-nums text-slate-300">
              <span>Used: {creditsUsed.toLocaleString()} credits</span>
              <span>{usagePct}% consumed</span>
            </div>
          </div>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const isCurrent = plan.id === activePlanId;
          const displayPrice = billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

          return (
            <div
              key={plan.id}
              className={`relative flex flex-col justify-between rounded-3xl border p-6 transition-all duration-150 sm:p-7 ${
                isCurrent
                  ? 'border-[#0066FF] bg-white shadow-xl shadow-[#0066FF]/10 ring-2 ring-[#0066FF] dark:border-[#0066FF] dark:bg-slate-900'
                  : plan.recommended
                    ? 'border-blue-300/80 bg-white shadow-md dark:border-blue-900 dark:bg-slate-900'
                    : 'border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </span>
                  {isCurrent ? (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      Current Plan
                    </span>
                  ) : plan.recommended ? (
                    <span className="rounded-full bg-[#0066FF] px-2.5 py-1 text-[11px] font-bold text-white">
                      Recommended
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {plan.description}
                </p>

                <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6 dark:border-slate-800">
                  <span className="font-display text-4xl font-black tabular-nums text-slate-900 dark:text-white">
                    ${displayPrice}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    / month{' '}
                    {billingCycle === 'annual' && plan.monthlyPrice > 0 && '(billed annually)'}
                  </span>
                </div>

                <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <Zap className="h-4 w-4 text-[#0066FF]" />
                  <span>{plan.docsLimit}</span>
                </div>

                <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-4">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-xl bg-slate-100 py-3 text-xs font-bold text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  >
                    Active on this Workspace
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCheckoutModalPlan(plan)}
                    className="w-full rounded-xl bg-[#0066FF] py-3 text-xs font-bold text-white shadow-md shadow-[#0066FF]/25 transition-all hover:bg-[#0052D6]"
                  >
                    Activate {plan.name}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Real PostgreSQL Billing Transactions */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Billing History & Receipts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified subscription charges and admin credit adjustments from PostgreSQL.
            </p>
          </div>
          <Receipt className="h-5 w-5 text-slate-400" />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 dark:border-slate-800">
                <th className="py-2.5 font-semibold">Transaction ID</th>
                <th className="py-2.5 font-semibold">Date</th>
                <th className="py-2.5 font-semibold">Description</th>
                <th className="py-2.5 font-semibold">Credits</th>
                <th className="py-2.5 font-semibold">Amount</th>
                <th className="py-2.5 font-semibold">Status</th>
                <th className="py-2.5 text-right font-semibold">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500">
                    No billing transactions recorded yet. Select a plan above to generate a receipt.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-mono font-medium">{tx.id}</td>
                    <td className="py-3">{tx.createdAt.slice(0, 10)}</td>
                    <td className="py-3">{tx.description}</td>
                    <td className="py-3 font-mono font-semibold text-blue-600 dark:text-sky-400">
                      +{tx.creditsGranted.toLocaleString()}
                    </td>
                    <td className="py-3 font-mono font-bold">${tx.amountUsd.toFixed(2)}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        <span className="capitalize">{tx.status}</span>
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoice(tx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Download className="h-3 w-3" />
                        <span>JSON</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {checkoutModalPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#071336] sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Activate {checkoutModalPlan.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Immediate credit and quota provisioning for your workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModalPlan(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 space-y-4 text-xs">
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/50 dark:bg-blue-950/40">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-slate-900 dark:text-white">
                    {checkoutModalPlan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
                  </span>
                  <span className="font-mono text-base text-[#0066FF] dark:text-[#00E5FF]">
                    ${billingCycle === 'annual' ? checkoutModalPlan.annualPrice : checkoutModalPlan.monthlyPrice}{' '}
                    / mo
                  </span>
                </div>
                <div className="mt-1 text-slate-500 dark:text-slate-400">
                  {checkoutModalPlan.creditsLimit.toLocaleString()} processing credits ·{' '}
                  {checkoutModalPlan.docsLimit}
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Billing Method
                </label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[
                    { id: 'card' as const, label: 'Credit Card' },
                    { id: 'bank' as const, label: 'ACH / Wire' },
                    { id: 'invoice' as const, label: 'Net-30 Invoice' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`rounded-xl border p-2.5 text-center font-semibold transition-all ${
                        paymentMethod === m.id
                          ? 'border-[#0066FF] bg-blue-50 text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <Lock className="h-4 w-4 text-[#0066FF]" />
                <span>Change plans anytime. Quotas apply immediately upon confirmation.</span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => setCheckoutModalPlan(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={activating}
                onClick={handleConfirmActivation}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0066FF] px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-[#0066FF]/25 hover:bg-[#0052D6] disabled:opacity-60"
              >
                {activating ? (
                  <span>Activating Plan...</span>
                ) : (
                  <>
                    <span>Confirm & Activate Plan</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
