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
    <div className="mb-2.5 rounded-2xl border border-indigo-400/30 bg-[#0d1120]/90 p-3 text-xs shadow-[0_12px_36px_-14px_rgba(129,140,248,0.4)] backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-indigo-400/35 bg-indigo-400/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
            Image Template
          </span>
          <span className="font-semibold text-white">{template.title}</span>
          {template.presetConfig?.aspectRatio && (
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300">
              {template.presetConfig.aspectRatio}
            </span>
          )}
          {template.presetConfig?.style && (
            <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-300">
              {template.presetConfig.style}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClear}
          className="rounded-lg px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/10 hover:text-white"
        >
          ✕ Clear
        </button>
      </div>

      {template.variables.length > 0 && (
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {template.variables.map((v) => (
            <label key={v.key} className="block">
              <span className="mb-1 flex items-center gap-1 text-[10px] font-medium text-slate-300">
                <span>{v.label}</span>
                {v.required && <span className="text-rose-400">*</span>}
              </span>
              <input
                type="text"
                value={values[v.key] ?? ""}
                onChange={(e) => onChange({ ...values, [v.key]: e.target.value })}
                placeholder={v.placeholder || v.defaultValue || v.key}
                className="w-full rounded-xl border border-white/12 bg-black/45 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-teal-400/60"
              />
            </label>
          ))}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
        <p className="min-w-0 flex-1 truncate text-[11px] text-slate-400" title={hydrated}>
          Preview: <span className="text-slate-200">{hydrated}</span>
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onApplyToPrompt(hydrated)}
            className="rounded-xl border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10"
          >
            Fill Prompt
          </button>
          <button
            type="button"
            onClick={() => onLaunchNow(hydrated)}
            className="rounded-xl bg-gradient-to-r from-teal-300 to-indigo-300 px-3 py-1 text-[11px] font-semibold text-slate-950 hover:brightness-105"
          >
            Generate Image ↗
          </button>
        </div>
      </div>
    </div>
  );
}
