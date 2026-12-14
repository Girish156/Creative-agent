"use client";

import type { ProjectAsset } from "@/lib/templates-types";

const TYPE_TONE: Record<string, string> = {
  character: "border-fuchsia-400/35 bg-fuchsia-400/15 text-fuchsia-200",
  product: "border-amber-400/35 bg-amber-400/15 text-amber-200",
  image: "border-teal-400/35 bg-teal-400/15 text-teal-200",
  video: "border-indigo-400/35 bg-indigo-400/15 text-indigo-200",
  audio: "border-rose-400/35 bg-rose-400/15 text-rose-200",
  script: "border-sky-400/35 bg-sky-400/15 text-sky-200",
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
      className={`absolute left-0 z-50 w-80 overflow-hidden rounded-2xl border border-white/14 bg-[#0b0f1b]/95 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.9)] backdrop-blur-2xl ${
        direction === "up" ? "bottom-full mb-2 animate-pop-in" : "top-full mt-2 animate-pop-down"
      }`}
    >
      <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-teal-300/85">
          Mention Project Asset
        </span>
        <span className="text-[10px] text-slate-500">↑↓ · Enter</span>
      </div>

      <div className="studio-scroll max-h-56 overflow-y-auto p-1.5">
        {matches.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs text-slate-400">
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
                    ? "bg-teal-400/18 text-white ring-1 ring-teal-400/35"
                    : "text-slate-300 hover:bg-white/[0.06]"
                }`}
              >
                {isVisual ? (
                  <img
                    src={asset.storageUrl}
                    alt={asset.handle}
                    className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-[11px] font-bold text-teal-200">
                    @
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-white">@{asset.handle}</span>
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${
                        TYPE_TONE[asset.assetType] ?? "border-white/15 bg-white/10 text-slate-300"
                      }`}
                    >
                      {asset.assetType}
                    </span>
                  </div>
                  {asset.metadata?.description && (
                    <p className="truncate text-[10px] text-slate-400">
                      {String(asset.metadata.description)}
                    </p>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>

      <div className="border-t border-white/[0.07] p-1.5">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onAddNewAsset();
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-teal-400/30 bg-teal-400/10 px-3 py-1.5 text-xs font-medium text-teal-200 transition hover:bg-teal-400/20"
        >
          <span>+ Add Character / Reference Asset</span>
        </button>
      </div>
    </div>
  );
}
