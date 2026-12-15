"use client";

import type { ProjectAsset } from "@/lib/templates-types";

const TYPE_TONE: Record<string, string> = {
  character: "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]",
  product: "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]",
  image: "border-[#4f46e5]/30 bg-[#4f46e5]/10 text-[var(--ink)]",
  video: "border-[#4f46e5]/30 bg-[#4f46e5]/10 text-[var(--ink)]",
  audio: "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]",
  script: "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]",
};

export function MentionAutocomplete({
  open,
  query,
  assets,
  activeIndex,
  direction = "up",
  onSelect,
  onAddNewAsset,
}: {
  open: boolean;
  query: string;
  assets: ProjectAsset[];
  activeIndex: number;
  direction?: "up" | "down";
  onSelect: (asset: ProjectAsset) => void;
  onAddNewAsset: () => void;
}) {
  if (!open) return null;

  const q = query.trim().toLowerCase();
  const matches = assets.filter(
    (a) =>
      !q ||
      a.handle.toLowerCase().includes(q) ||
      a.assetType.toLowerCase().includes(q) ||
      String(a.metadata?.description || "").toLowerCase().includes(q),
  );

  return (
    <div
      className={`prism-glass-strong absolute left-0 z-50 w-80 overflow-hidden rounded-2xl ${
        direction === "up" ? "bottom-full mb-2 animate-pop-in" : "top-full mt-2 animate-pop-down"
      }`}
    >
      <div className="flex items-center justify-between border-b border-[var(--line)] px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--violet)]">
          Mention Project Asset
        </span>
        <span className="text-[10px] text-[var(--muted)]">↑↓ · Enter</span>
      </div>

      <div className="studio-scroll max-h-56 overflow-y-auto p-1.5">
        {matches.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-[var(--muted)]">
            {assets.length === 0
              ? "No saved assets in this project yet."
              : `No assets matching "@${query}"`}
          </div>
        ) : (
          matches.map((asset, idx) => {
            const isActive = idx === activeIndex;
            const isVisual =
              (asset.assetType === "image" ||
                asset.assetType === "character" ||
                asset.assetType === "product") &&
              /^(?:https?:\/\/|\/api\/media\/)/i.test(asset.storageUrl);
            return (
              <button
                key={asset.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(asset);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                  isActive
                    ? "bg-[#4f46e5]/12 text-[var(--ink)] ring-1 ring-[#4f46e5]/35"
                    : "text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                {isVisual ? (
                  <img
                    src={asset.storageUrl}
                    alt={asset.handle}
                    className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-[var(--line)]"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] text-[11px] font-bold text-[var(--violet)]">
                    @
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-[var(--ink)]">@{asset.handle}</span>
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${
                        TYPE_TONE[asset.assetType] ?? "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]"
                      }`}
                    >
                      {asset.assetType}
                    </span>
                  </div>
                  {asset.metadata?.description && (
                    <p className="truncate text-[10px] text-[var(--muted)]">
                      {String(asset.metadata.description)}
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="border-t border-[var(--line)] p-1.5">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onAddNewAsset();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--violet)] transition hover:border-[#4f46e5]/40 hover:bg-[#4f46e5]/10"
        >
          <span>+ Add Character / Reference Asset</span>
        </button>
      </div>
    </div>
  );
}
