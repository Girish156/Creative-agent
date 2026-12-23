"use client";

import { useMemo, useState } from "react";
import {
  IMAGE_SKILL_CATEGORIES,
  VIDEO_SKILL_CATEGORIES,
  type AgentSkill,
  type MediaScope,
} from "@/lib/templates-types";
import { RenderTemplateIcon, SparklesIcon } from "@/app/components/TemplateIcons";

export function SkillPickerModal({
  open,
  mediaType,
  skills,
  activeSkillId,
  onMediaTypeChange,
  onClose,
  onSelectSkill,
}: {
  open: boolean;
  mediaType: MediaScope;
  skills: AgentSkill[];
  activeSkillId?: string | null;
  onMediaTypeChange: (next: MediaScope) => void;
  onClose: () => void;
  onSelectSkill: (skill: AgentSkill | null) => void;
}) {
  const [category, setCategory] = useState<string>("All");
  const [query, setQuery] = useState("");

  const categories = mediaType === "video" ? VIDEO_SKILL_CATEGORIES : IMAGE_SKILL_CATEGORIES;
  const activeCategory = (categories as readonly string[]).includes(category) ? category : "All";

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    return skills.filter((s) => {
      if (s.mediaType !== mediaType) return false;
      if (activeCategory !== "All" && s.category !== activeCategory) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.rules.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [skills, mediaType, activeCategory, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Creative Skills (Rule Sets)"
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
              <h2 className="font-display text-sm font-bold text-[var(--ink)]">Creative Skills (Rules Mode)</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Select an {mediaType} skill to attach its rules &amp; workflow steps in chat without changing your prompt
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
              placeholder={`Search ${mediaType} skills…`}
              className="min-w-0 flex-1 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)] sm:w-52 sm:flex-none"
            />
            {activeSkillId && (
              <button
                type="button"
                onClick={() => {
                  onSelectSkill(null);
                  onClose();
                }}
                className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)]"
              >
                Reset to Auto
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--ink)]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Body: Sidebar Categories + Rule Cards */}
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
            {filteredSkills.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center text-center text-xs text-[var(--muted)]">
                <p>No {mediaType} skills match &ldquo;{query}&rdquo; in {activeCategory}.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategory("All");
                    setQuery("");
                  }}
                  className="mt-2 rounded-full border border-[var(--line)] px-3 py-1 text-[var(--ink)] hover:border-[var(--violet)]"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {filteredSkills.map((skill) => {
                  const isActive = skill.id === activeSkillId;
                  return (
                    <div
                      key={skill.id}
                      className={`flex flex-col justify-between rounded-[22px] border p-4 transition ${isActive
                        ? "border-[#4f46e5] bg-[#4f46e5]/8 shadow-md ring-1 ring-[#4f46e5]/35"
                        : "border-[var(--line)] bg-[var(--surface)] hover:border-[#4f46e5]/45"
                        }`}
                    >
                      <div>
                        {skill.previewUrl && (
                          <div className="relative mb-3 h-28 overflow-hidden rounded-2xl border border-[var(--line)] bg-slate-900">
                            <img
                              src={skill.previewUrl}
                              alt={skill.name}
                              loading="lazy"
                              className="h-full w-full object-cover object-center"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                          </div>
                        )}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#4f46e5]/12 text-[var(--violet)]">
                              <RenderTemplateIcon icon={skill.icon} className="h-4 w-4" />
                            </span>
                            <div>
                              <h3 className="text-sm font-bold text-[var(--ink)]">{skill.name}</h3>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--violet)]">
                                {skill.category}
                              </span>
                            </div>
                          </div>
                          {isActive && (
                            <span className="rounded-full bg-[#4f46e5] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                              Selected
                            </span>
                          )}
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed text-[var(--muted)]">
                          {skill.description}
                        </p>

                        {skill.rules.length > 0 && (
                          <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-2.5">
                            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                              Rules enforced during generation
                            </div>
                            <ul className="space-y-1 text-[11px] leading-snug text-[var(--ink)]">
                              {skill.rules.map((rule, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="mt-[2px] text-[10px] font-bold text-[var(--violet)]">•</span>
                                  <span>{rule}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
                        <div className="flex flex-wrap items-center gap-1 text-[10px] text-[var(--muted)]">
                          {skill.workflowSteps.slice(0, 4).map((st, idx) => (
                            <span key={st.key} className="inline-flex items-center gap-1">
                              {idx > 0 && <span className="opacity-45">→</span>}
                              <span>{st.label}</span>
                            </span>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onSelectSkill(isActive ? null : skill);
                            onClose();
                          }}
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${isActive
                            ? "border border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-rose-500/45 hover:text-rose-500"
                            : "bg-[#4f46e5] text-white shadow-xs hover:bg-[#4338ca]"
                            }`}
                        >
                          {isActive ? "Remove Skill" : "Select Skill"}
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
