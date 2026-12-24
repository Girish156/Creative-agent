"use client";

import { useEffect, useRef, useState } from "react";
import { CreditGemIcon } from "@/app/components/BuyCreditsModal";

export type StudioToastTone = "success" | "credit" | "info" | "error";

export type StudioToastItem = {
  id: string;
  tone: StudioToastTone;
  title: string;
  message: string;
  delta?: string;
  balance?: string;
  meta?: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
};

const TONE_THEME: Record<
  StudioToastTone,
  {
    border: string;
    aura: string;
    topGlow: string;
    iconBg: string;
    iconText: string;
    deltaPill: string;
    progressBar: string;
  }
> = {
  success: {
    border: "border-emerald-500/35",
    aura: "radial-gradient(120% 90% at 0% 0%, rgba(16, 185, 129, 0.18), transparent 62%)",
    topGlow: "from-transparent via-emerald-400/75 to-transparent",
    iconBg: "bg-gradient-to-br from-emerald-500/25 to-teal-500/15 ring-emerald-500/35",
    iconText: "text-emerald-500",
    deltaPill: "border-emerald-500/30 bg-emerald-500/12 text-emerald-500",
    progressBar: "from-emerald-400 via-teal-400 to-emerald-500",
  },
  credit: {
    border: "border-[#4f46e5]/40",
    aura: "radial-gradient(120% 90% at 0% 0%, rgba(79, 70, 229, 0.2), transparent 62%)",
    topGlow: "from-transparent via-[#818cf8]/85 to-transparent",
    iconBg: "bg-gradient-to-br from-[#4f46e5]/25 to-[#6366f1]/15 ring-[#4f46e5]/35",
    iconText: "text-[var(--violet)]",
    deltaPill: "border-[#4f46e5]/30 bg-[#4f46e5]/12 text-[var(--violet)]",
    progressBar: "from-[#6366f1] via-[#818cf8] to-[#4f46e5]",
  },
  info: {
    border: "border-sky-500/35",
    aura: "radial-gradient(120% 90% at 0% 0%, rgba(14, 165, 233, 0.16), transparent 62%)",
    topGlow: "from-transparent via-sky-400/75 to-transparent",
    iconBg: "bg-gradient-to-br from-sky-500/22 to-indigo-500/15 ring-sky-500/35",
    iconText: "text-sky-500",
    deltaPill: "border-sky-500/30 bg-sky-500/12 text-sky-500",
    progressBar: "from-sky-400 via-indigo-400 to-sky-500",
  },
  error: {
    border: "border-rose-500/40",
    aura: "radial-gradient(120% 90% at 0% 0%, rgba(244, 63, 94, 0.18), transparent 62%)",
    topGlow: "from-transparent via-rose-400/80 to-transparent",
    iconBg: "bg-gradient-to-br from-rose-500/25 to-orange-500/12 ring-rose-500/35",
    iconText: "text-rose-500",
    deltaPill: "border-rose-500/30 bg-rose-500/12 text-rose-500",
    progressBar: "from-rose-500 via-orange-400 to-rose-500",
  },
};

function ToastToneIcon({ tone }: { tone: StudioToastTone }) {
  if (tone === "credit") {
    return <CreditGemIcon className="h-4.5 w-4.5" />;
  }
  if (tone === "success") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="h-4.5 w-4.5">
        <path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z" strokeLinejoin="round" />
        <path d="M19 15v6M16 18h6" strokeLinecap="round" />
      </svg>
    );
  }
  if (tone === "error") {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5" strokeLinecap="round" />
        <circle cx="12" cy="16.2" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4.5 w-4.5">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" strokeLinecap="round" />
      <circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function StudioToastCard({
  toast,
  onDismiss,
}: {
  toast: StudioToastItem;
  onDismiss: (id: string) => void;
}) {
  const duration = toast.durationMs ?? 6500;
  const [hovered, setHovered] = useState(false);
  const remainingRef = useRef(duration);
  const startedAtRef = useRef(0);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (duration <= 0 || hovered) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismissRef.current(toast.id);
    }, Math.max(120, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [duration, hovered, toast.id]);

  const theme = TONE_THEME[toast.tone];

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ backgroundImage: theme.aura }}
      className={`studio-toast-card animate-toast-bounce pointer-events-auto w-full max-w-[420px] rounded-[22px] border bg-[var(--surface-strong)] p-3.5 text-[var(--ink)] shadow-[0_22px_50px_-16px_rgba(15,23,42,0.42)] transition-transform duration-200 hover:-translate-y-0.5 ${theme.border}`}
    >
      {/* Top specular highlight hairline */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r ${theme.topGlow}`}
      />

      <div className="flex items-start gap-3">
        {/* Artistic Medallion */}
        <div
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl ring-1 shadow-xs ${theme.iconBg} ${theme.iconText}`}
        >
          <ToastToneIcon tone={toast.tone} />
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display text-[13px] font-bold tracking-tight text-[var(--ink)]">
              {toast.title}
            </h4>
            {toast.delta && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tracking-tight ${theme.deltaPill}`}
              >
                {toast.delta}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{toast.message}</p>

          {(toast.balance || toast.meta || toast.actionLabel) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {toast.balance && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink)]">
                  <CreditGemIcon className="h-3 w-3 text-[var(--violet)]" />
                  <span>Balance: {toast.balance}</span>
                </span>
              )}
              {toast.meta && (
                <span className="max-w-full truncate rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                  {toast.meta}
                </span>
              )}
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction?.();
                    onDismiss(toast.id);
                  }}
                  className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#4f46e5] px-2.5 py-0.5 text-[11px] font-semibold text-white shadow-xs transition hover:bg-[#4338ca]"
                >
                  <span>{toast.actionLabel}</span>
                  <span>→</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dismiss button */}
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] text-[var(--muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
        >
          ✕
        </button>
      </div>

      {/* Bottom animated drain bar */}
      {duration > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-[var(--surface-subtle)]"
        >
          <div
            className={`studio-toast-progress h-full w-full bg-gradient-to-r ${theme.progressBar}`}
            style={{ animationDuration: `${duration}ms` }}
          />
        </div>
      )}
    </div>
  );
}

export function StudioToastStack({
  toasts,
  onDismiss,
}: {
  toasts: StudioToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2.5 px-3 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:items-end sm:px-0"
    >
      {toasts.map((toast) => (
        <StudioToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
