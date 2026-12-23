"use client";

import type { AgentSkill } from "@/lib/templates-types";
import { RenderTemplateIcon } from "@/app/components/TemplateIcons";

export function SkillDetailsModal({
  skill,
  isActive,
  onClose,
  onSelectSkill,
}: {
  skill: AgentSkill | null;
  isActive: boolean;
  onClose: () => void;
  onSelectSkill: (skill: AgentSkill | null) => void;
}) {
  if (!skill) return null;

  const configEntries = Object.entries(skill.defaultConfig ?? {}).filter(
    ([, v]) => typeof v === "string" && v.trim().length > 0,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${skill.name} skill details`}
        onClick={(e) => e.stopPropagation()}
        className="prism-glass-strong animate-pop-in flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[26px]"
      >
        {/* Top Preview Banner */}
        <div className="relative h-44 shrink-0 overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 sm:h-52">
          {skill.previewUrl && (
            <img
              src={skill.previewUrl}
              alt={skill.name}
              className="h-full w-full object-cover object-center"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20" />

          <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
              <RenderTemplateIcon icon={skill.icon} className="h-3.5 w-3.5 text-indigo-300" />
              <span>{skill.category}</span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close skill details"
              className="rounded-full border border-white/20 bg-slate-950/70 px-2.5 py-1 text-xs text-white/90 backdrop-blur-md transition hover:bg-slate-900"
            >
              ✕
            </button>
          </div>

          <div className="absolute inset-x-5 bottom-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200">
              Skill Ruleset
            </div>
            <h3 className="font-display mt-0.5 text-xl font-bold text-white drop-shadow-sm">
              {skill.name}
            </h3>
          </div>
        </div>

        {/* Scrollable Details Body */}
        <div className="studio-scroll flex-1 space-y-4 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-[var(--muted)] sm:text-sm">
            {skill.description}
          </p>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3.5">
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Agent System Direction
            </div>
            <p className="text-xs leading-relaxed text-[var(--ink)]">
              {skill.systemInstruction}
            </p>
          </div>

          {skill.rules.length > 0 && (
            <div className="rounded-2xl border border-[#4f46e5]/25 bg-[#4f46e5]/8 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--violet)]">
                  Rules Enforced on Generation ({skill.rules.length})
                </span>
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink)]">
                {skill.rules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#4f46e5] text-[9px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {skill.workflowSteps.length > 0 && (
            <div>
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Workflow Execution Steps
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {skill.workflowSteps.map((st, idx) => (
                  <span
                    key={st.key}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)]"
                  >
                    <span className="text-[10px] font-bold text-[var(--violet)]">{idx + 1}.</span>
                    <span>{st.label}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {configEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {configEntries.map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] text-[var(--muted)]"
                >
                  {k}: <strong className="text-[var(--ink)]">{String(v)}</strong>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/45"
          >
            Close
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSkill(isActive ? null : skill);
              onClose();
            }}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition ${isActive
              ? "border border-rose-500/40 bg-rose-500/10 text-rose-500 hover:bg-rose-500/18"
              : "bg-[#4f46e5] text-white shadow-sm hover:bg-[#4338ca]"
              }`}
          >
            {isActive ? "Remove Skill from Chat" : "Select Skill in Chat →"}
          </button>
        </div>
      </div>
    </div>
  );
}
