"use client";

import { useState } from "react";
import type { AuthUser } from "@/lib/auth";
import { Spinner, SparklesIcon } from "@/app/components/TemplateIcons";

export function AuthModal({
  open,
  reason,
  pendingPrompt,
  initialError,
  onClose,
  onSuccess,
}: {
  open: boolean;
  reason: "create" | "manual";
  pendingPrompt?: string;
  initialError?: string | null;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);

  if (!open) return null;

  const displayError = error ?? initialError ?? null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          email: email.trim(),
          password,
          ...(mode === "signup" && name.trim() ? { name: name.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.user) {
        throw new Error(data?.error || "Authentication failed.");
      }
      onSuccess(data.user as AuthUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="prism-glass-strong animate-pop-in max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[24px] p-5 sm:rounded-[28px] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4f46e5] to-[#3730a3] text-white shadow-md">
              <SparklesIcon className="h-5 w-5" />
            </span>
            <div>
              <h2 id="auth-modal-title" className="font-display text-base font-bold text-[var(--ink)]">
                {reason === "create" ? "Log in to continue" : "Log in to Creative Agent"}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {reason === "create"
                  ? "Sign in first, then click Generate to run your prompt."
                  : "Access creations, templates, and credits."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--muted)] transition hover:text-[var(--ink)]"
          >
            ✕
          </button>
        </div>

        {reason === "create" && pendingPrompt?.trim() && (
          <div className="mt-4 rounded-2xl border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-3.5 py-2.5 text-xs text-[var(--ink)]">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--violet)]">
              Ready to create
            </span>
            <p className="mt-0.5 line-clamp-2 text-[var(--ink)]">{pendingPrompt}</p>
          </div>
        )}

        {/* Mode Toggle */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setError(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "signin"
                ? "bg-[var(--surface-strong)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--line)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
              mode === "signup"
                ? "bg-[var(--surface-strong)] text-[var(--ink)] shadow-xs ring-1 ring-[var(--line)]"
                : "text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            Create account
          </button>
        </div>

        {displayError && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-[var(--ink)]">
            {displayError}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off" className="mt-4 space-y-3">
          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">Name</label>
              <input
                type="text"
                autoComplete="off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">Email</label>
            <input
              type="email"
              required
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">Password</label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] py-2 pr-9 pl-3 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-1.5 my-auto flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                {showPassword ? (
                  <EyeOffIcon className="h-3.5 w-3.5" />
                ) : (
                  <EyeIcon className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="prism-create-btn mt-2 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Spinner className="h-3.5 w-3.5 border-white/30 border-t-white" />
                <span>{mode === "signup" ? "Creating account…" : "Signing in…"}</span>
              </>
            ) : (
              <span>
                {mode === "signup"
                  ? reason === "create"
                    ? "Sign up & Continue →"
                    : "Create Account"
                  : reason === "create"
                    ? "Log in & Continue →"
                    : "Log in"}
              </span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  );
}

function EyeOffIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M3 3l18 18" strokeLinecap="round" />
      <path d="M10.6 5.7A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.8 16.8 0 0 1-3.2 4.1M6.6 7.8C4 9.7 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.5 0 2.9-.4 4.1-1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" strokeLinecap="round" />
    </svg>
  );
}
