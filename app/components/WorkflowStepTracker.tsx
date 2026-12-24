"use client";

import { useState } from "react";
import {
  Button,
  Buttons,
  Card,
  CardHeader,
  FormControl,
  Input,
  Label,
  RadioGroup,
  RadioItem,
  Tag,
} from "@openuidev/react-ui";
import type {
  ClarificationPayload,
  WorkflowRunRecord,
  WorkflowStepRecord,
} from "@/lib/templates-types";
import { Spinner } from "@/app/components/TemplateIcons";
import { OpenUIScope } from "@/app/components/OpenUITheme";

const RUN_STATUS_STYLE: Record<string, string> = {
  clarifying: "border-amber-500/40 bg-amber-500/12 text-[var(--ink)]",
  running: "border-[#4f46e5]/35 bg-[#4f46e5]/12 text-[var(--ink)]",
  completed: "border-emerald-500/40 bg-emerald-500/12 text-[var(--ink)]",
  failed: "border-rose-500/40 bg-rose-500/12 text-[var(--ink)]",
};

export function WorkflowStepTracker({
  run,
  clarification,
  themeMode = "light",
  interactive,
  busy,
  onSubmitClarification,
  onReviseStep,
  onInsertAssetHandle,
}: {
  run: WorkflowRunRecord;
  clarification?: ClarificationPayload;
  themeMode?: "light" | "dark";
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

  const totalSteps = Math.max(1, run.steps.length);
  const completedCount = run.steps.filter((s) => s.status === "completed").length;
  const progressPct =
    run.status === "completed"
      ? 100
      : Math.max(
          8,
          Math.round(
            ((completedCount + (run.steps.some((s) => s.status === "running") ? 0.5 : 0)) /
              totalSteps) *
              100,
          ),
        );

  return (
    <div className="space-y-3">
      <div className="prism-glass animate-fade-up overflow-hidden rounded-[22px] shadow-[0_18px_40px_-24px_rgba(79,70,229,0.45)]">
        {/* Step-by-step animated progress rail */}
        <div className="h-1 w-full bg-[var(--surface-subtle)]">
          <div
            className={`h-full transition-all duration-500 ease-out ${
              run.status === "failed"
                ? "bg-rose-500"
                : run.status === "completed"
                  ? "bg-gradient-to-r from-[#4f46e5] via-indigo-400 to-emerald-400"
                  : "bg-gradient-to-r from-[#4f46e5] via-[#6366f1] to-sky-400"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                run.status === "completed"
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]"
                  : run.status === "running"
                    ? "animate-ping bg-[#4f46e5]"
                    : "bg-[#4f46e5]"
              }`}
            />
            <span className="text-xs font-semibold text-[var(--ink)]">
              {run.skillName && run.templateTitle
                ? `${run.skillName} · ${run.templateTitle}`
                : run.skillName || run.templateTitle || "Step-by-Step Workflow"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-medium text-[var(--muted)]">
              {completedCount}/{totalSteps} steps
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${RUN_STATUS_STYLE[run.status] ?? "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]"
                }`}
            >
              {run.status === "running" ? "In Progress" : run.status}
            </span>
          </div>
        </div>

        {/* Stepper Pills */}
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--line)] bg-[var(--surface-subtle)] p-2.5 sm:grid-cols-4">
          {run.steps.map((step) => {
            const isExpanded = expandedStepId === step.id;
            const badgeStyle =
              step.status === "completed"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.22)]"
                : step.status === "running"
                  ? "border-[#4f46e5]/50 bg-[#4f46e5]/18 text-[var(--violet)]"
                  : step.status === "failed"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-500"
                    : step.status === "needs_revision"
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                      : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]";
            const icon =
              step.status === "completed" ? (
                <span>✓</span>
              ) : step.status === "running" ? (
                <Spinner className="h-3 w-3" />
              ) : step.status === "failed" ? (
                <span>!</span>
              ) : step.status === "needs_revision" ? (
                <span>?</span>
              ) : (
                <span>{step.stepIndex + 1}</span>
              );

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] transition-all duration-200 hover:-translate-y-0.5 ${isExpanded
                  ? "border-[#4f46e5] bg-[#4f46e5]/12 text-[var(--ink)] shadow-[0_10px_24px_-16px_rgba(79,70,229,0.55)]"
                  : step.status === "completed"
                    ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[#4f46e5]/40"
                    : step.status === "running"
                      ? "border-[#4f46e5]/40 bg-[#4f46e5]/10 text-[var(--ink)]"
                      : "border-transparent bg-transparent text-[var(--muted)] hover:border-[var(--line)] hover:text-[var(--ink)]"
                  }`}
              >
                <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${badgeStyle}`}>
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
                  <span className="font-semibold text-[var(--ink)]">{step.title}</span>
                  {summary && <p className="mt-0.5 text-[11px] text-[var(--muted)]">{summary}</p>}
                </div>

                {step.status === "completed" && !busy && (
                  <button
                    type="button"
                    onClick={() => {
                      setRevisingStepId(isRevisingThis ? null : step.id);
                      setRevisionNote("");
                    }}
                    className="rounded-full border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-2.5 py-1 text-[11px] font-semibold text-[var(--violet)] transition hover:bg-[#4f46e5]/20"
                  >
                    {isRevisingThis ? "Cancel" : "↻ Revise this step"}
                  </button>
                )}
              </div>

              {text && (
                <div className="max-h-40 overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-2.5 text-[11px] leading-relaxed whitespace-pre-wrap text-[var(--ink)]">
                  {text}
                </div>
              )}

              {regAssets.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Saved Assets:</span>
                  {regAssets.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onInsertAssetHandle?.(a.handle)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-2 py-0.5 text-[11px] font-semibold text-[var(--violet)] hover:bg-[var(--violet)] hover:text-white"
                    >
                      <span>@{a.handle}</span>
                      <span className="text-[9px] opacity-75">({a.assetType})</span>
                    </button>
                  ))}
                </div>
              )}

              {isRevisingThis && (
                <div className="flex flex-col gap-2 rounded-xl border border-[#4f46e5]/30 bg-[#4f46e5]/8 p-2.5 sm:flex-row">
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
                    className="flex-1 rounded-full border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onReviseStep(step, revisionNote);
                      setRevisingStepId(null);
                    }}
                    className="prism-create-btn shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold hover:brightness-105"
                  >
                    Regenerate Step ↗
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Structured Clarification Gate Card (OpenUI) */}
      {clarification && run.status === "clarifying" && (
        <OpenUIScope themeMode={themeMode}>
          <Card variant="card" width="full">
            <CardHeader
              title={`${clarification.title} · Clarification`}
              subtitle={clarification.prompt}
              actions={[
                <Tag key="openui" text="OpenUI" variant="warning" size="sm" />,
              ]}
            />
            <div className="mt-3 space-y-4">
              {clarification.quickReplies && clarification.quickReplies.length > 0 && clarification.questions.length === 1 && (
                <div className="space-y-2">
                  <Label>{clarification.questions[0].label}</Label>
                  <Buttons variant="horizontal">
                    {clarification.quickReplies.map((choice, idx) => (
                      <Button
                        key={choice}
                        variant={idx === 0 ? "primary" : "secondary"}
                        size="small"
                        disabled={!interactive || busy}
                        onClick={() =>
                          onSubmitClarification({
                            [clarification.questions[0].key]: choice,
                          })
                        }
                      >
                        {choice}
                      </Button>
                    ))}
                  </Buttons>
                </div>
              )}

              {!(clarification.quickReplies && clarification.quickReplies.length > 0 && clarification.questions.length === 1) && (
                <>
                  {clarification.questions.map((q) => (
                    <FormControl key={q.key}>
                      <Label required={q.required}>{q.label}</Label>
                      {q.options && q.options.length > 0 && (
                        <RadioGroup
                          variant="card"
                          value={clarifyAnswers[q.key] ?? ""}
                          disabled={!interactive || busy}
                          onValueChange={(val) =>
                            setClarifyAnswers((prev) => ({ ...prev, [q.key]: val }))
                          }
                        >
                          {q.options.map((opt) => (
                            <RadioItem
                              key={opt}
                              value={opt}
                              label={opt}
                              description=""
                              disabled={!interactive || busy}
                            />
                          ))}
                        </RadioGroup>
                      )}
                      {q.type !== "select" && (
                        <Input
                          disabled={!interactive || busy}
                          value={clarifyAnswers[q.key] ?? ""}
                          maxLength={2000}
                          placeholder={q.placeholder || "Enter details…"}
                          onChange={(e) =>
                            setClarifyAnswers((prev) => ({
                              ...prev,
                              [q.key]: e.target.value,
                            }))
                          }
                        />
                      )}
                    </FormControl>
                  ))}

                  <Buttons variant="horizontal">
                    <Button
                      variant="primary"
                      size="small"
                      disabled={!interactive || busy}
                      onClick={() => onSubmitClarification(clarifyAnswers)}
                    >
                      Continue Workflow
                    </Button>
                  </Buttons>
                </>
              )}
            </div>
          </Card>
        </OpenUIScope>
      )}
    </div>
  );
}
