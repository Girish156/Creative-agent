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

  return (
    <div className="space-y-3">
      <div className="prism-glass overflow-hidden rounded-[22px]">
        {/* Card Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#4f46e5]" />
            <span className="text-xs font-semibold text-[var(--ink)]">
              {run.skillName && run.templateTitle
                ? `${run.skillName} · ${run.templateTitle}`
                : run.skillName || run.templateTitle || "Creative Workflow"}
            </span>
          </div>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium capitalize ${RUN_STATUS_STYLE[run.status] ?? "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]"
              }`}
          >
            {run.status === "running" ? "In Progress" : run.status}
          </span>
        </div>

        {/* Stepper Pills */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[var(--line)] bg-[var(--surface-subtle)] p-2.5 sm:grid-cols-4">
          {run.steps.map((step) => {
            const isExpanded = expandedStepId === step.id;
            const icon =
              step.status === "completed" ? (
                <span className="text-emerald-500">✓</span>
              ) : step.status === "running" ? (
                <Spinner className="h-3 w-3" />
              ) : step.status === "failed" ? (
                <span className="text-rose-500">!</span>
              ) : step.status === "needs_revision" ? (
                <span className="text-amber-500">?</span>
              ) : (
                <span className="text-[var(--muted)]">{step.stepIndex + 1}</span>
              );

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setExpandedStepId(isExpanded ? null : step.id)}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition ${isExpanded
                  ? "border-[#4f46e5] bg-[#4f46e5]/12 text-[var(--ink)]"
                  : step.status === "completed"
                    ? "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[#4f46e5]/40"
                    : step.status === "running"
                      ? "border-[#4f46e5]/40 bg-[#4f46e5]/10 text-[var(--ink)]"
                      : "border-transparent bg-transparent text-[var(--muted)] hover:text-[var(--ink)]"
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
