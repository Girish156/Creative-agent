"use client";

import { useState } from "react";
import type {
  ClarificationPayload,
  WorkflowRunRecord,
  WorkflowStepRecord,
} from "@/lib/templates-types";
import { Spinner } from "@/app/components/TemplateIcons";

const RUN_STATUS_STYLE: Record<string, string> = {
  clarifying: "border-amber-400/35 bg-amber-400/15 text-amber-200",
  running: "border-sky-400/35 bg-sky-400/15 text-sky-200",
  completed: "border-emerald-400/35 bg-emerald-400/15 text-emerald-200",
  failed: "border-rose-400/35 bg-rose-400/15 text-rose-200",
};

export function WorkflowStepTracker({
  run,
  clarification,
  interactive,
  busy,
  onSubmitClarification,
  onReviseStep,
  onInsertAssetHandle,
}: {
  run: WorkflowRunRecord;
  clarification?: ClarificationPayload;
  interactive: boolean;
  busy: boolean;
  onSubmitClarification: (answers: Record<string, string>) => void;
  onReviseStep: (step: WorkflowStepRecord, instruction: string) => void;
  onInsertAssetHandle?: (handle: string) => void;
}) {
  const [expandedStepId, setExpandedStepId] = useState<string | null>(() => {
    const active = run.steps.find((s) => s.status === "running" || s.status === "needs_revision");
    return active?.id ?? run.steps[run.steps.length - 1]?.id ?? null;
  });
  const [revisingStepId, setRevisingStepId] = useState<string | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-gradient-to-r from-teal-300 to-indigo-300" />
            <span className="text-xs font-semibold text-white">
              {run.templateTitle || "Image Generation Workflow"}
            </span>
          </div>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${
              RUN_STATUS_STYLE[run.status] ?? "border-white/15 bg-white/10 text-slate-300"
            }`}
          >
            {run.status === "running" ? "In Progress" : run.status}
          </span>
        </div>

        {/* Stepper Pills */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-white/[0.06] bg-black/20 p-2.5 sm:grid-cols-4">
          {run.steps.map((step) => {
            const isExpanded = expandedStepId === step.id;
            const icon =
              step.status === "completed" ? (
                <span className="text-emerald-300">✓</span>
              ) : step.status === "running" ? (
                <Spinner className="h-3 w-3" />
              ) : step.status === "failed" ? (
                <span className="text-rose-300">!</span>
              ) : step.status === "needs_revision" ? (
                <span className="text-amber-300">?</span>
              ) : (
                <span className="text-slate-500">{step.stepIndex + 1}</span>
              );

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${
                  isExpanded
                    ? "border-teal-400/50 bg-teal-400/12 text-white"
                    : step.status === "completed"
                      ? "border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.07]"
                      : step.status === "running"
                        ? "border-sky-400/40 bg-sky-400/10 text-sky-100"
                        : "border-white/[0.05] bg-transparent text-slate-500 hover:text-slate-300"
                }`}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center text-[10px] font-bold">
                  {icon}
                </span>
                <span className="truncate font-medium">{step.title}</span>
              </button>
            );
          })}
        </div>

        {/* Expanded Step Details */}
        {run.steps.map((step) => {
          if (step.id !== expandedStepId) return null;
          const summary = step.outputPayload?.summary;
          const text = step.outputPayload?.text;
          const regAssets = Array.isArray(step.outputPayload?.registeredAssets)
            ? step.outputPayload.registeredAssets
            : [];
          const isRevisingThis = revisingStepId === step.id;

          return (
            <div key={`detail-${step.id}`} className="space-y-2.5 px-3.5 py-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-100">{step.title}</span>
                  {summary && <p className="mt-0.5 text-[11px] text-slate-400">{summary}</p>}
                </div>

                {step.status === "completed" && !busy && (
                  <button
                    type="button"
                    onClick={() => {
                      setRevisingStepId(isRevisingThis ? null : step.id);
                      setRevisionNote("");
                    }}
                    className="rounded-lg border border-indigo-400/35 bg-indigo-400/12 px-2.5 py-1 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-400/25"
                  >
                    {isRevisingThis ? "Cancel" : "↻ Revise this step"}
                  </button>
                )}
              </div>

              {text && (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/30 p-2.5 text-[11px] leading-relaxed whitespace-pre-wrap text-slate-300">
                  {text}
                </div>
              )}

              {regAssets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500">Saved Assets:</span>
                  {regAssets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onInsertAssetHandle?.(a.handle)}
                      className="inline-flex items-center gap-1 rounded-full border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 text-[11px] font-medium text-teal-200 hover:bg-teal-300 hover:text-slate-950"
                    >
                      <span>@{a.handle}</span>
                      <span className="text-[9px] opacity-75">({a.assetType})</span>
                    </button>
                  ))}
                </div>
              )}

              {isRevisingThis && (
                <div className="flex flex-col gap-2 rounded-xl border border-indigo-400/30 bg-indigo-950/20 p-2.5 sm:flex-row">
                  <input
                    type="text"
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onReviseStep(step, revisionNote);
                        setRevisingStepId(null);
                      }
                    }}
                    placeholder="What should change in this step? (leave blank to regenerate variation)"
                    className="flex-1 rounded-lg border border-white/12 bg-black/40 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-indigo-400/60"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onReviseStep(step, revisionNote);
                      setRevisingStepId(null);
                    }}
                    className="shrink-0 rounded-lg bg-gradient-to-r from-indigo-300 to-teal-300 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-105"
                  >
                    Regenerate Step ↗
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Structured Clarification Gate Card */}
      {clarification && run.status === "clarifying" && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-950/15 p-4 text-xs backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-200">{clarification.title} · Quick Clarification</span>
            <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
              Clarify Gate
            </span>
          </div>
          <p className="mt-1 text-slate-300">{clarification.prompt}</p>

          <div className="mt-3 space-y-3">
            {clarification.questions.map((q) => (
              <div key={q.key}>
                <label className="mb-1 block text-[11px] font-medium text-slate-200">
                  {q.label} {q.required && <span className="text-rose-400">*</span>}
                </label>
                {q.options && q.options.length > 0 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {q.options.map((opt) => {
                      const active = clarifyAnswers[q.key] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={!interactive || busy}
                          onClick={() => setClarifyAnswers((prev) => ({ ...prev, [q.key]: opt }))}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            active
                              ? "border-teal-300 bg-teal-300 text-slate-950"
                              : "border-white/12 bg-white/[0.04] text-slate-200 hover:border-teal-400/40"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
                {q.type !== "select" && (
                  <input
                    type="text"
                    disabled={!interactive || busy}
                    value={clarifyAnswers[q.key] ?? ""}
                    onChange={(e) => setClarifyAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))}
                    placeholder={q.placeholder || "Enter details…"}
                    className="w-full rounded-xl border border-white/12 bg-black/45 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-teal-400/60"
                  />
                )}
              </div>
            ))}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={!interactive || busy}
                onClick={() => onSubmitClarification(clarifyAnswers)}
                className="rounded-xl bg-gradient-to-r from-teal-300 to-sky-300 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-105 disabled:opacity-40"
              >
                Continue Workflow →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
