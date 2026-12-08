import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileCheck2,
  HelpCircle,
  Layers,
  Lock,
  Receipt,
  Server,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';

export type SubscriptionPlanId = 'starter' | 'professional' | 'enterprise';

interface PlanDetails {
  id: SubscriptionPlanId;
  name: string;
  badge?: string;
  monthlyPrice: number;
  annualPrice: number;
  docsLimit: string;
  description: string;
  features: string[];
  recommended?: boolean;
}

const PLANS: PlanDetails[] = [
  {
    id: 'starter',
    name: 'Starter Pilot',
    monthlyPrice: 0,
    annualPrice: 0,
    docsLimit: '500 documents / month',
    description: 'Perfect for small teams, testing and pilot integrations.',
    features: [
      '500 documents / month',
      'Max 10 pages per PDF',
      'Standard digital PDF & image OCR',
      'Basic REST API endpoints',
      'Standard math validation',
      'Community & email support',
    ],
  },
  {
    id: 'professional',
    name: 'Professional Team',
    badge: 'Most Popular',
    recommended: true,
    monthlyPrice: 29,
    annualPrice: 19,
    docsLimit: '10,000 documents / month',
    description: 'For growing finance, accounting and operations departments.',
    features: [
      '10,000 documents / month',
      '1,000+ page chunked PDF streaming',
      'PDF ↔ Excel Cross-Verification',
      'Multi-sheet XLSX, XLS & CSV parsing',
      'Cloud SQL PostgreSQL persistence',
      'Real-time SSE event stream',
      'Semantic vector search indexing',
      'Priority 24/7 technical support',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise Elite',
    monthlyPrice: 99,
    annualPrice: 79,
    docsLimit: 'Unlimited documents / month',
    description: 'Dedicated high-throughput clusters with custom compliance & SLAs.',
    features: [
      'Unlimited documents & page chunks',
      'Dedicated OCR worker instance',
      'Custom invoice schema fine-tuning',
      'VPC isolation & on-premise deployment',
      'Custom ERP integrations (SAP, NetSuite)',
      'Immutable cryptographic audit logs',
      '99.99% uptime SLA guarantee',
      'Dedicated technical account manager',
    ],
  },
];

interface InvoiceHistoryItem {
  id: string;
  date: string;
  amount: string;
  planName: string;
  status: 'paid' | 'pending';
}

export function SubscriptionView() {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [activePlanId, setActivePlanId] = useState<SubscriptionPlanId>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem('bk_subscription_plan');
      if (stored === 'starter' || stored === 'professional' || stored === 'enterprise') {
        return stored;
      }
    }
    return 'professional';
  });

  const [checkoutModalPlan, setCheckoutModalPlan] = useState<PlanDetails | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'bank' | 'invoice'>('card');
  const [activating, setActivating] = useState(false);
  const [activationSuccess, setActivationSuccess] = useState<string | null>(null);

  const [invoiceHistory, setInvoiceHistory] = useState<InvoiceHistoryItem[]>([
    {
      id: 'INV-BK-2026-1102',
      date: 'Nov 01, 2026',
      amount: '$29.00',
      planName: 'Professional Team',
      status: 'paid',
    },
    {
      id: 'INV-BK-2026-1001',
      date: 'Oct 01, 2026',
      amount: '$29.00',
      planName: 'Professional Team',
      status: 'paid',
    },
    {
      id: 'INV-BK-2026-0901',
      date: 'Sep 01, 2026',
      amount: '$29.00',
      planName: 'Professional Team',
      status: 'paid',
    },
  ]);

  const activePlan = PLANS.find((p) => p.id === activePlanId) || PLANS[1];

  const handleConfirmActivation = () => {
    if (!checkoutModalPlan) return;
    setActivating(true);
    setTimeout(() => {
      setActivePlanId(checkoutModalPlan.id);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('bk_subscription_plan', checkoutModalPlan.id);
      }
      setActivating(false);
      setActivationSuccess(
        `Successfully activated ${checkoutModalPlan.name}! Your workspace quotas have been updated.`
      );

      // Add a simulated invoice if not free
      if (checkoutModalPlan.monthlyPrice > 0) {
        const newInv: InvoiceHistoryItem = {
          id: `INV-BK-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          date: 'Dec 07, 2026',
          amount: `$${
            billingCycle === 'annual'
              ? checkoutModalPlan.annualPrice * 12
              : checkoutModalPlan.monthlyPrice
          }.00`,
          planName: checkoutModalPlan.name,
          status: 'paid',
        };
        setInvoiceHistory((prev) => [newInv, ...prev]);
      }

      setCheckoutModalPlan(null);
      setTimeout(() => setActivationSuccess(null), 6000);
    }, 1200);
  };

  const handleDownloadInvoice = (inv: InvoiceHistoryItem) => {
    const data = JSON.stringify(
      {
        invoiceId: inv.id,
        date: inv.date,
        amount: inv.amount,
        plan: inv.planName,
        status: inv.status,
        issuer: 'BK ScanAI Enterprise Technologies Ltd.',
        taxNumber: 'US-EIN-94-8821902',
      },
      null,
      2
    );
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="font-display text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Subscription & Licensing
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage your BK ScanAI plan, upgrade processing capacity, and review billing invoices.
          </p>
        </div>

        {/* Monthly vs Annual Toggle */}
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

      {/* Activation Success Toast Banner */}
      {activationSuccess && (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-50 p-4 text-xs font-medium text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{activationSuccess}</span>
        </div>
      )}

      {/* Active Subscription Status Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-blue-500/30 bg-gradient-to-r from-[#071746] via-[#0C2974] to-[#0A2260] p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#00E5FF]/20 px-3 py-1 font-mono text-xs font-bold text-[#00E5FF]">
                Active License
              </span>
              <span className="text-xs text-slate-300">Renews on December 01, 2026</span>
            </div>
            <h2 className="mt-3 font-display text-2xl font-black text-white sm:text-3xl">
              {activePlan.name}
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              {activePlan.docsLimit} · Cloud SQL PostgreSQL persistence · 99.9% extraction accuracy
            </p>
          </div>

          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Monthly Volume Usage</span>
              <span className="font-mono text-[#00E5FF]">
                {activePlan.id === 'starter'
                  ? '340 / 500 docs'
                  : activePlan.id === 'professional'
                  ? '14,820 / 50,000 docs'
                  : '82,400 docs (Unlimited)'}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div
                style={{
                  width:
                    activePlan.id === 'starter'
                      ? '68%'
                      : activePlan.id === 'professional'
                      ? '30%'
                      : '18%',
                }}
                className="h-full rounded-full bg-gradient-to-r from-[#00A3FF] to-[#00E5FF]"
              />
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-slate-300">
              <span>Billing Cycle: Dec 01 - Dec 31</span>
              <span>Reset in 24 days</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3 Subscription Plan Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const isCurrent = plan.id === activePlanId;
          const displayPrice =
            billingCycle === 'annual' ? plan.annualPrice : plan.monthlyPrice;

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
                {/* Header Badge */}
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

                {/* Price Display */}
                <div className="mt-6 flex items-baseline gap-1.5 border-b border-slate-100 pb-6 dark:border-slate-800">
                  <span className="font-display text-4xl font-black text-slate-900 dark:text-white">
                    ${displayPrice}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    / month {billingCycle === 'annual' && plan.monthlyPrice > 0 && '(billed annually)'}
                  </span>
                </div>

                {/* Volume Allowance */}
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-xs font-semibold text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <Zap className="h-4 w-4 text-[#0066FF]" />
                  <span>{plan.docsLimit}</span>
                </div>

                {/* Features List */}
                <ul className="mt-6 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0066FF]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Button */}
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

      {/* Invoicing & Billing History */}
      <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-7">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Billing History & Tax Receipts
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Download GST / VAT compliant invoices for company expense reporting.
            </p>
          </div>
          <Receipt className="h-5 w-5 text-slate-400" />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 dark:border-slate-800">
                <th className="py-2.5 font-semibold">Invoice ID</th>
                <th className="py-2.5 font-semibold">Date</th>
                <th className="py-2.5 font-semibold">Plan</th>
                <th className="py-2.5 font-semibold">Amount</th>
                <th className="py-2.5 font-semibold">Status</th>
                <th className="py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700 dark:divide-slate-800 dark:text-slate-300">
              {invoiceHistory.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="py-3 font-mono font-medium">{inv.id}</td>
                  <td className="py-3">{inv.date}</td>
                  <td className="py-3">{inv.planName}</td>
                  <td className="py-3 font-mono font-bold">{inv.amount}</td>
                  <td className="py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Paid</span>
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(inv)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3" />
                      <span>Receipt</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Plan Activation / Checkout Modal */}
      {checkoutModalPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#071336] sm:p-7">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Activate {checkoutModalPlan.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Immediate capacity upgrade for your workspace.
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
              {/* Plan Summary Box */}
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900/50 dark:bg-blue-950/40">
                <div className="flex items-center justify-between font-bold">
                  <span className="text-slate-900 dark:text-white">
                    {checkoutModalPlan.name} ({billingCycle === 'annual' ? 'Annual' : 'Monthly'})
                  </span>
                  <span className="font-mono text-base text-[#0066FF] dark:text-[#00E5FF]">
                    ${billingCycle === 'annual' ? checkoutModalPlan.annualPrice : checkoutModalPlan.monthlyPrice} / mo
                  </span>
                </div>
                <div className="mt-1 text-slate-500 dark:text-slate-400">
                  {checkoutModalPlan.docsLimit} · 1,000+ page chunked PDFs · Cloud SQL storage
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="font-bold text-slate-800 dark:text-slate-200">
                  Payment Method
                </label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`rounded-xl border p-2.5 text-center font-semibold transition-all ${
                      paymentMethod === 'card'
                        ? 'border-[#0066FF] bg-blue-50 text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    Credit Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bank')}
                    className={`rounded-xl border p-2.5 text-center font-semibold transition-all ${
                      paymentMethod === 'bank'
                        ? 'border-[#0066FF] bg-blue-50 text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    ACH / Wire
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('invoice')}
                    className={`rounded-xl border p-2.5 text-center font-semibold transition-all ${
                      paymentMethod === 'invoice'
                        ? 'border-[#0066FF] bg-blue-50 text-[#0066FF] dark:bg-blue-950/60 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-400'
                    }`}
                  >
                    Net-30 Invoice
                  </button>
                </div>
              </div>

              {/* Security Note */}
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <Lock className="h-4 w-4 text-[#0066FF]" />
                <span>
                  Encrypted 256-bit enterprise transaction. Zero setup fee, cancel or change plans anytime.
                </span>
              </div>
            </div>

            {/* Modal Buttons */}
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
                  <span>Processing Activation...</span>
                ) : (
                  <>
                    <span>Confirm & Activate Subscription</span>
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
