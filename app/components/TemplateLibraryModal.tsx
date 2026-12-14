"use client";

import { useMemo, useState } from "react";
import {
  IMAGE_TEMPLATE_CATEGORIES,
  type AgentTemplate,
} from "@/lib/templates-types";
import { RenderTemplateIcon, SparklesIcon } from "@/app/components/TemplateIcons";

export function TemplateLibraryModal({
  open,
  initialCategory = "All",
  templates,
  activeTemplateId,
  onClose,
  onSelectTemplate,
}: {
  open: boolean;
  initialCategory?: string;
  templates: AgentTemplate[];
  activeTemplateId?: string | null;
  onClose: () => void;
  onSelectTemplate: (template: AgentTemplate) => void;
}) {
  const [category, setCategory] = useState<string>(initialCategory);
  const [query, setQuery] = useState("");

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [templates, category, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Image Templates Library"
        onClick={(e) => e.stopPropagation()}
        className="animate-pop-in flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/14 bg-[#0a0d17]/95 shadow-[0_32px_90px_-16px_rgba(0,0,0,0.9)] backdrop-blur-2xl"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-indigo-400/35 bg-indigo-400/15 text-indigo-200">
              <SparklesIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">Image Templates</h2>
              <p className="text-[11px] text-slate-400">
                {templates.length} presets for portraits, products, logos, posters, anime, and worlds
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search image templates…"
              className="w-48 rounded-xl border border-white/12 bg-black/40 px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-teal-400/60 sm:w-64"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body: Sidebar Categories + Grid */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="studio-scroll flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.07] p-3 md:w-56 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
            {IMAGE_TEMPLATE_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? "bg-indigo-400/15 text-indigo-200 ring-1 ring-indigo-400/35"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </aside>

          <div className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-5">
            {filteredTemplates.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500">
                No image templates match your filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTemplates.map((tpl) => {
                  const isActive = activeTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border bg-white/[0.025] transition hover:-translate-y-0.5 ${
                        isActive
                          ? "border-indigo-400/70 shadow-[0_14px_36px_-14px_rgba(129,140,248,0.5)]"
                          : "border-white/[0.09] hover:border-indigo-300/45"
                      }`}
                    >
                      <div>
                        <div className={`relative h-28 overflow-hidden bg-gradient-to-br ${tpl.gradient} p-3.5 flex flex-col justify-between`}>
                          {tpl.previewUrl && (
                            <img
                              src={tpl.previewUrl}
                              alt={tpl.title}
                              className="absolute inset-0 h-full w-full object-cover opacity-50 transition group-hover:scale-105"
                            />
                          )}
                          <div className="relative z-10 flex items-center justify-between">
                            <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[10px] font-medium text-slate-100 backdrop-blur-md">
                              {tpl.badge}
                            </span>
                            {tpl.presetConfig?.aspectRatio && (
                              <span className="rounded-full border border-white/15 bg-black/45 px-2 py-0.5 text-[10px] text-indigo-200">
                                {tpl.presetConfig.aspectRatio}
                              </span>
                            )}
                          </div>
                          <div className="relative z-10 flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-black/40 text-indigo-200">
                              <RenderTemplateIcon icon={tpl.icon} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-white">{tpl.title}</div>
                              <div className="text-[10px] text-slate-300/85">{tpl.category}</div>
                            </div>
                          </div>
                        </div>

                        <div className="p-3.5">
                          <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">{tpl.description}</p>
                          {tpl.variables.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1">
                              {tpl.variables.map((v) => (
                                <span
                                  key={v.key}
                                  className="rounded-md border border-indigo-400/25 bg-indigo-400/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-200"
                                >
                                  {`{{${v.key}}}`}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-white/[0.06] px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTemplate(tpl);
                            onClose();
                          }}
                          className="w-full rounded-xl bg-gradient-to-r from-indigo-400/25 to-teal-400/25 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-indigo-300/35 transition hover:from-teal-300 hover:to-indigo-300 hover:text-slate-950"
                        >
                          {isActive ? "Selected ✓" : "Use Template"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
