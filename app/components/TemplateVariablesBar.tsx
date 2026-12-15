"use client";

import { interpolateTemplate, type AgentTemplate } from "@/lib/templates-types";

export function TemplateVariablesBar({
  template,
  values,
  onChange,
  onApplyToPrompt,
  onLaunchNow,
  onClear,
}: {
  template: AgentTemplate;
  values: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onApplyToPrompt: (hydratedPrompt: string) => void;
  onLaunchNow: (hydratedPrompt: string) => void;
  onClear: () => void;
}) {
  const hydrated = interpolateTemplate(template, values);

  return (
    <div className="prism-glass mb-2.5 rounded-2xl p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--violet)]">
            Image Template
          </span>
          <span className="font-semibold text-[var(--ink)]">{template.title}</span>
          {template.presetConfig?.aspectRatio && (
            <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">
              {template.presetConfig.aspectRatio}
            </span>
          )}
          {template.presetConfig?.style && (
            <span className="rounded-md bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--muted)]">
              {template.presetConfig.style}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-lg px-2 py-0.5 text-[11px] text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
        >
          ✕ Clear
        </button>
      </div>

      {template.variables.length > 0 && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {template.variables.map((v) => (
            <label key={v.key} className="block">
              <span className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-[var(--ink)]">
                <span>{v.label}</span>
                {v.required && <span className="text-[var(--violet)]">*</span>}
              </span>
              <input
                type="text"
                value={values[v.key] ?? ""}
                onChange={(e) => onChange({ ...values, [v.key]: e.target.value })}
                placeholder={v.placeholder || v.defaultValue || v.key}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
              />
            </label>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2">
        <p className="min-w-0 flex-1 truncate text-[11px] text-[var(--muted)]" title={hydrated}>
          Preview: <span className="text-[var(--ink)]">{hydrated}</span>
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onApplyToPrompt(hydrated)}
            className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[#4f46e5]/45"
          >
            Fill Prompt
          </button>
          <button
            type="button"
            onClick={() => onLaunchNow(hydrated)}
            className="prism-create-btn rounded-full px-3 py-1 text-[11px] font-semibold"
          >
            Generate Image ↗
          </button>
        </div>
      </div>
    </div>
  );
}
