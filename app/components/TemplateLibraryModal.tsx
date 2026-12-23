"use client";

import { useMemo, useState } from "react";
import {
  IMAGE_TEMPLATE_CATEGORIES,
  VIDEO_TEMPLATE_CATEGORIES,
  type AgentTemplate,
  type MediaScope,
} from "@/lib/templates-types";
import { RenderTemplateIcon, SparklesIcon } from "@/app/components/TemplateIcons";
import { Tilt3DPanel } from "@/app/components/Tilt3DCard";

export function TemplateLibraryModal({
  open,
  initialCategory = "All",
  mediaType,
  templates,
  activeTemplateId,
  onMediaTypeChange,
  onClose,
  onSelectTemplate,
}: {
  open: boolean;
  initialCategory?: string;
  mediaType: MediaScope;
  templates: AgentTemplate[];
  activeTemplateId?: string | null;
  onMediaTypeChange: (next: MediaScope) => void;
  onClose: () => void;
  onSelectTemplate: (template: AgentTemplate) => void;
}) {
  const [category, setCategory] = useState<string>(initialCategory);
  const [query, setQuery] = useState("");

  const categories = mediaType === "video" ? VIDEO_TEMPLATE_CATEGORIES : IMAGE_TEMPLATE_CATEGORIES;
  const activeCategory = (categories as readonly string[]).includes(category) ? category : "All";

  const scopedCount = useMemo(
    () => templates.filter((t) => t.mediaType === mediaType).length,
    [templates, mediaType],
  );

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => {
      if (t.mediaType !== mediaType) return false;
      if (activeCategory !== "All" && t.category !== activeCategory) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
      );
    });
  }, [templates, mediaType, activeCategory, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Templates Library"
        onClick={(e) => e.stopPropagation()}
        className="prism-glass-strong animate-pop-in flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] sm:rounded-[28px]"
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#3730a3] text-white shadow-sm">
              <SparklesIcon className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--ink)]">Templates</h2>
              <p className="text-[11px] text-[var(--muted)]">
                {scopedCount} {mediaType === "video" ? "video" : "image"} presets ready to customize
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-0.5 text-xs font-semibold">
              {(["image", "video"] as const).map((mode) => {
                const active = mediaType === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onMediaTypeChange(mode);
                      setCategory("All");
                    }}
                    className={`rounded-full px-3 py-1 capitalize transition ${active
                      ? "bg-[#4f46e5] text-white shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${mediaType} templates…`}
              className="min-w-0 flex-1 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)] sm:w-56 sm:flex-none"
            />
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body: Sidebar Categories + Grid */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="studio-scroll flex shrink-0 gap-1 overflow-x-auto border-b border-[var(--line)] p-3 md:w-56 md:flex-col md:overflow-y-auto md:border-r md:border-b-0">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`shrink-0 rounded-full px-3 py-2 text-left text-xs font-semibold transition ${active
                    ? "bg-[var(--ink)] text-[var(--bg)] shadow-xs"
                    : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                    }`}
                >
                  {cat}
                </button>
              );
            })}
          </aside>

          <div className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-5">
            {filteredTemplates.length === 0 ? (
              <div className="py-16 text-center text-xs text-[var(--muted)]">
                No templates match your filter.
              </div>
            ) : (
              <div className="ca-grid grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredTemplates.map((tpl, idx) => {
                  const isActive = activeTemplateId === tpl.id;
                  return (
                    <Tilt3DPanel
                      key={tpl.id}
                      maxTilt={8}
                      scale={1.03}
                      style={{ animationDelay: `${Math.min(idx, 11) * 45}ms` }}
                      className={`ca-card group relative flex flex-col justify-between rounded-[22px] border bg-[var(--surface)] transition-[box-shadow] hover:shadow-lg ${isActive
                        ? "border-[#4f46e5] shadow-[0_14px_36px_-14px_rgba(79,70,229,0.35)]"
                        : "border-[var(--line)] hover:border-[#4f46e5]/45"
                        }`}
                    >
                      <div>
                        <div className="relative flex h-32 flex-col justify-between overflow-hidden rounded-t-[21px] bg-gradient-to-br from-slate-800/30 via-slate-900/20 to-indigo-950/30 p-3.5">
                          {tpl.previewUrl && (
                            <>
                              <img
                                src={tpl.previewUrl}
                                alt={tpl.title}
                                loading="lazy"
                                className="absolute inset-0 h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105"
                              />
                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-slate-950/15" />
                            </>
                          )}
                          <div className="relative z-10 flex items-center justify-between">
                            <span className="rounded-full border border-[var(--line)] bg-[var(--surface-strong)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--ink)]">
                              {tpl.badge}
                            </span>
                            {tpl.presetConfig?.aspectRatio && (
                              <span className="rounded-full bg-[var(--surface-strong)] px-2 py-0.5 text-[10px] font-medium text-[var(--violet)]">
                                {tpl.presetConfig.aspectRatio}
                              </span>
                            )}
                          </div>
                          <div className="relative z-10 flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] text-[var(--violet)]">
                              <RenderTemplateIcon icon={tpl.icon} className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className={`truncate text-xs font-bold ${tpl.previewUrl ? "text-white drop-shadow-sm" : "text-[var(--ink)]"}`}>{tpl.title}</div>
                              <div className={`text-[10px] ${tpl.previewUrl ? "text-white/80" : "text-[var(--muted)]"}`}>{tpl.category}</div>
                            </div>
                          </div>
                        </div>

                        <div className="p-3.5">
                          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--muted)]">{tpl.description}</p>
                          {tpl.variables.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {tpl.variables.map((v) => (
                                <span
                                  key={v.key}
                                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink)]"
                                >
                                  {v.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-[var(--line)] px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTemplate(tpl);
                            onClose();
                          }}
                          className="prism-create-btn w-full rounded-full px-3 py-1.5 text-xs font-semibold transition hover:brightness-105"
                        >
                          {isActive ? "Selected ✓" : "Use Template"}
                        </button>
                      </div>
                    </Tilt3DPanel>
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
