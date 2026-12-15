"use client";

import { useMemo, useState } from "react";
import { Spinner } from "@/app/components/TemplateIcons";
import {
  ALL_PLAN_MODEL_BADGES,
  type BillingCycle,
  CREDIT_PLANS,
  CUSTOM_CREDIT_PRICE_INR,
  MAX_CUSTOM_CREDITS,
  MIN_CUSTOM_CREDITS,
  MODEL_CREDIT_HIGHLIGHTS,
  formatCredits,
} from "@/lib/pricing";

type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayFailedResponse = {
  error?: {
    description?: string;
    reason?: string;
  };
};

type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", cb: (res: RazorpayFailedResponse) => void) => void;
};

type RazorpayConstructor = new (options: {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}) => RazorpayInstance;

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if ((window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const BILLING_TABS: { id: BillingCycle; label: string; badge?: string }[] = [
  { id: "one_time", label: "One-time" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly", badge: "22% OFF" },
  { id: "custom", label: "Custom" },
];

export function BuyCreditsModal({
  open,
  currentCredits,
  onClose,
  onPaymentVerified,
}: {
  open: boolean;
  currentCredits: number;
  onClose: () => void;
  onPaymentVerified: (newBalance: number, added: number, packageName?: string) => void;
}) {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [selectedPlanByCycle, setSelectedPlanByCycle] = useState<
    Record<Exclude<BillingCycle, "custom">, string>
  >({
    one_time: "ot-150",
    monthly: "mo-150",
    yearly: "yr-1800",
  });
  const [customAmount, setCustomAmount] = useState<number>(250);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visiblePlans = useMemo(
    () => (cycle === "custom" ? [] : CREDIT_PLANS.filter((p) => p.cycle === cycle)),
    [cycle],
  );

  const selectedPlan = useMemo(() => {
    if (cycle === "custom") return null;
    const targetId = selectedPlanByCycle[cycle];
    return visiblePlans.find((p) => p.id === targetId) ?? visiblePlans[0] ?? null;
  }, [cycle, selectedPlanByCycle, visiblePlans]);

  if (!open) return null;

  const customPriceInr = Number((customAmount * CUSTOM_CREDIT_PRICE_INR).toFixed(2));
  const activeCredits = cycle === "custom" ? customAmount : (selectedPlan?.credits ?? 0);
  const activePriceInr = cycle === "custom" ? customPriceInr : (selectedPlan?.priceInr ?? 0);

  async function handleCheckout() {
    if (submitting) return;
    if (cycle === "custom") {
      if (
        !Number.isFinite(customAmount) ||
        customAmount < MIN_CUSTOM_CREDITS ||
        customAmount > MAX_CUSTOM_CREDITS
      ) {
        setError(
          `Choose between ${MIN_CUSTOM_CREDITS.toLocaleString()} and ${MAX_CUSTOM_CREDITS.toLocaleString()} credits.`,
        );
        return;
      }
    } else if (!selectedPlan) {
      setError("Please select a plan first.");
      return;
    }

    setError(null);
    setStatusMsg("Creating Razorpay order…");
    setSubmitting(true);

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error("Could not load Razorpay Checkout script. Check your internet connection.");
      }

      const orderRes = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          cycle === "custom"
            ? { billingCycle: "custom", planId: "custom", customAmount }
            : { billingCycle: cycle, planId: selectedPlan!.id },
        ),
      });

      const orderData = (await orderRes.json()) as {
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        planName?: string;
        credits?: number;
        userEmail?: string;
        userName?: string;
        error?: string;
      };

      if (!orderRes.ok || !orderData?.orderId || !orderData?.keyId) {
        throw new Error(orderData?.error || "Could not create Razorpay order.");
      }

      const RazorpayCtor = (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;
      if (!RazorpayCtor) {
        throw new Error("Razorpay Checkout failed to initialize.");
      }

      setStatusMsg("Waiting for payment confirmation in Razorpay…");

      const rzp = new RazorpayCtor({
        key: orderData.keyId,
        amount: orderData.amountPaise ?? Math.round(activePriceInr * 100),
        currency: orderData.currency ?? "INR",
        name: "Creative Agent Studio",
        description: `${orderData.planName ?? "Credits"} (${(orderData.credits ?? activeCredits).toLocaleString()} credits)`,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.userName,
          email: orderData.userEmail,
        },
        theme: {
          color: "#7c3aed",
        },
        handler: async (response) => {
          setStatusMsg("Verifying payment signature…");
          try {
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(response),
            });
            const verifyData = (await verifyRes.json()) as {
              paid?: boolean;
              credits?: number;
              added?: number;
              packageName?: string;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData?.paid || typeof verifyData.credits !== "number") {
              throw new Error(
                verifyData?.error || "Payment could not be verified. No credits were added.",
              );
            }
            setStatusMsg(null);
            setSubmitting(false);
            onPaymentVerified(
              verifyData.credits,
              verifyData.added ?? activeCredits,
              verifyData.packageName ?? orderData.planName,
            );
            onClose();
          } catch (err) {
            setStatusMsg(null);
            setSubmitting(false);
            setError(
              err instanceof Error
                ? err.message
                : "Payment verification failed. No credits were added.",
            );
          }
        },
        modal: {
          ondismiss: () => {
            setStatusMsg(null);
            setSubmitting(false);
            setError("Payment cancelled — no credits were added.");
          },
        },
      });

      rzp.on("payment.failed", (failed) => {
        setStatusMsg(null);
        setSubmitting(false);
        setError(
          failed?.error?.description ||
            failed?.error?.reason ||
            "Payment failed. No credits were added.",
        );
      });

      rzp.open();
    } catch (err) {
      setStatusMsg(null);
      setSubmitting(false);
      setError(err instanceof Error ? err.message : "Could not initialize Razorpay checkout.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-5"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="buy-credits-title"
        onClick={(e) => e.stopPropagation()}
        className="prism-glass-strong animate-pop-in relative grid max-h-[92dvh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-[24px] sm:rounded-[28px] md:grid-cols-[1.02fr_1.18fr] md:overflow-hidden"
      >
        {/* Left column: All Models & Credit Value Showcase */}
        <div className="relative flex flex-col justify-between overflow-hidden border-b border-[var(--line)] bg-gradient-to-br from-slate-500/8 via-[var(--surface)] to-[#4f46e5]/8 p-4 sm:p-6 md:border-b-0 md:border-r">
          <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#4f46e5]/12 blur-3xl" />
          <div className="pointer-events-none absolute -right-20 bottom-12 h-56 w-56 rounded-full bg-slate-500/12 blur-3xl" />

          <div className="relative">
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1 text-[11px] font-semibold tracking-wide text-[var(--ink)]">
              <CreditGemIcon className="h-3.5 w-3.5 text-[var(--violet)]" />
              <span>Balance: {formatCredits(currentCredits)} credits</span>
            </div>

            <h2
              id="buy-credits-title"
              className="font-display mt-4 text-xl font-bold tracking-tight text-[var(--ink)] sm:text-2xl"
            >
              Pay for what you use.
              <span className="block text-[var(--violet)]">
                No hidden charges
              </span>
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
              One credit wallet unlocks every image and video engine in your Creative Studio.
            </p>

            <ul className="mt-5 space-y-2.5">
              {MODEL_CREDIT_HIGHLIGHTS.map((item) => (
                <li
                  key={item.label}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#4f46e5]/12 text-[10px] font-bold text-[var(--violet)]">
                      ✓
                    </span>
                    <span className="text-xs leading-snug text-[var(--ink)]">{item.label}</span>
                  </div>
                  <span className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--violet)]">
                    {item.detail}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mt-6 border-t border-[var(--line)] pt-4">
            <div className="text-[11px] font-semibold tracking-wide text-[var(--ink)]">
              All the latest AI models · Available for all plans
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {ALL_PLAN_MODEL_BADGES.map((model) => (
                <span
                  key={model.id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                    model.kind === "image"
                      ? "border-[#4f46e5]/25 bg-[#4f46e5]/8 text-[var(--ink)]"
                      : "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      model.kind === "image" ? "bg-[var(--violet)]" : "bg-[var(--muted)]"
                    }`}
                  />
                  {model.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right column: Billing Tabs, Plan Selection & Razorpay Checkout */}
        <div className="flex flex-col justify-between p-4 sm:p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-1">
                {BILLING_TABS.map((tab) => {
                  const active = cycle === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setCycle(tab.id);
                        setError(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? "bg-[var(--ink)] text-[var(--bg)] shadow-xs"
                          : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${
                            active
                              ? "bg-[#4f46e5] text-white"
                              : "bg-[#4f46e5]/12 text-[var(--violet)]"
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                aria-label="Close credits modal"
                className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--muted)] transition hover:text-[var(--ink)] disabled:opacity-40"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                {cycle === "custom" ? "Choose custom credit amount" : "Select a plan"}
              </h3>
              <span className="text-[11px] font-medium text-[var(--muted)]">Secured by Razorpay</span>
            </div>

            {error && (
              <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]">
                {error}
              </div>
            )}

            {statusMsg && !error && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
                <Spinner className="h-3.5 w-3.5" />
                <span>{statusMsg}</span>
              </div>
            )}

            {cycle === "custom" ? (
              <div className="mt-3 space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-2xl font-bold text-[var(--ink)]">
                      {customAmount.toLocaleString()} credits
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      ₹{CUSTOM_CREDIT_PRICE_INR.toFixed(2)} / credit · One-time payment
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-[var(--violet)]">
                      ₹{customPriceInr.toLocaleString("en-IN")}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">INR total</div>
                  </div>
                </div>

                <input
                  type="range"
                  min={MIN_CUSTOM_CREDITS}
                  max={5000}
                  step={50}
                  value={Math.min(5000, Math.max(MIN_CUSTOM_CREDITS, customAmount))}
                  onChange={(e) => setCustomAmount(Number(e.target.value))}
                  className="w-full accent-[#4f46e5]"
                />

                <div className="flex items-center justify-between gap-3">
                  <label className="text-xs text-[var(--ink)]" htmlFor="custom-credits-input">
                    Exact credits ({MIN_CUSTOM_CREDITS}–{MAX_CUSTOM_CREDITS.toLocaleString()})
                  </label>
                  <input
                    id="custom-credits-input"
                    type="number"
                    min={MIN_CUSTOM_CREDITS}
                    max={MAX_CUSTOM_CREDITS}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(Number(e.target.value) || 0)}
                    className="w-32 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-1.5 text-right text-sm font-semibold text-[var(--ink)] outline-none focus:border-[var(--violet)]"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {visiblePlans.map((plan) => {
                  const isSelected = selectedPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setSelectedPlanByCycle((prev) => ({
                          ...prev,
                          [cycle]: plan.id,
                        }));
                        setError(null);
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition duration-150 ${
                        isSelected
                          ? "border-[#4f46e5] bg-[#4f46e5]/10 shadow-sm"
                          : "border-[var(--line)] bg-[var(--surface)] hover:border-[#4f46e5]/45"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                            isSelected
                              ? "border-[#4f46e5] bg-[#4f46e5]"
                              : "border-[var(--line)] bg-transparent"
                          }`}
                        >
                          {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-base font-bold text-[var(--ink)]">
                              ₹{plan.priceInr.toLocaleString("en-IN")}
                            </span>
                            {plan.popular && (
                              <span className="rounded-full bg-[#4f46e5] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                                Popular
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--muted)]">{plan.intervalLabel}</div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-semibold text-[var(--ink)]">
                          {plan.creditsLabel}
                        </div>
                        <div className="text-[11px] text-[var(--muted)]">
                          ₹{plan.perCreditInr.toFixed(2)} / credit
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[var(--line)] pt-4">
            <p className="text-center text-[11px] text-[var(--muted)]">
              {cycle === "monthly" || cycle === "yearly"
                ? "Selected plan credits unlock immediately after successful Razorpay payment."
                : "One-time Razorpay payment. Credits are added only after verified payment."}
            </p>

            <button
              type="button"
              disabled={submitting || activeCredits <= 0}
              onClick={() => void handleCheckout()}
              className="prism-create-btn mt-3 flex w-full items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Spinner className="h-4 w-4 border-white/30 border-t-white" />
                  <span>Processing Razorpay Payment…</span>
                </>
              ) : (
                <>
                  <LockIcon className="h-4 w-4" />
                  <span>
                    Pay ₹{activePriceInr.toLocaleString("en-IN")} with Razorpay —{" "}
                    {activeCredits.toLocaleString()} credits
                  </span>
                </>
              )}
            </button>

            <div className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-[var(--muted)]">
              <span>UPI, Cards, Netbanking &amp; Wallets powered by</span>
              <span className="font-semibold text-[var(--violet)]">Razorpay</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CreditGemIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M6 3h12l4 6-10 12L2 9l4-6Z" strokeLinejoin="round" />
      <path d="M2 9h20M12 21 8.5 9 12 3l3.5 6L12 21Z" strokeLinejoin="round" opacity="0.7" />
    </svg>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
      <rect x="4" y="11" width="16" height="10" rx="2.5" />
      <path d="M8 11V7a4 4 0 1 1 8 0v4" strokeLinecap="round" />
    </svg>
  );
}
