"use client";

import { useRef, useState } from "react";
import type { AttachmentItem } from "@/lib/catalog";

interface BeforeAfterProps {
  beforeUrl: string;
  afterUrl: string;
  mime: string;
  mediaType: string | null;
  mediaId?: string;
  falUrl?: string;
  sourceAssetId?: string;
  onEdit?: (item: AttachmentItem) => void;
}

export function BeforeAfter({
  beforeUrl,
  afterUrl,
  mime,
  mediaType,
  mediaId,
  falUrl,
  onEdit,
}: BeforeAfterProps) {
  const [position, setPosition] = useState(50);
  const [videoView, setVideoView] = useState<"split" | "after" | "before">("split");
  const [downloading, setDownloading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const kind: "image" | "video" =
    mediaType === "video" || mime.startsWith("video/") ? "video" : "image";

  const updatePointerPosition = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    setPosition(Math.round(pct));
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(afterUrl);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      const extFromMime = mime.split("/")[1]?.split(";")[0] || (kind === "video" ? "mp4" : "png");
      a.download = `edited-${kind}-${Date.now()}.${extFromMime}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      const a = document.createElement("a");
      a.href = afterUrl;
      a.download = `edited-${kind}-${Date.now()}`;
      a.target = "_blank";
      a.rel = "noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloading(false);
    }
  };

  const handleEditThis = () => {
    if (!onEdit) return;
    onEdit({
      url: afterUrl,
      falUrl,
      mediaId,
      kind,
      role: "edit",
      name: kind === "video" ? "Edited video" : "Edited image",
      mime,
    });
  };

  return (
    <div className="animate-spring-pop prism-glass group overflow-hidden rounded-[26px] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/45 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2 text-[11px] font-semibold">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#4f46e5]/15 px-2.5 py-0.5 text-[var(--violet)]">
            Before / After Edit
          </span>
          <span className="text-[var(--muted)]">
            {kind === "image" ? "Drag slider to compare original vs edited result" : "Compare original and edited video"}
          </span>
        </div>
        {kind === "video" && (
          <div className="flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5">
            {(["split", "after", "before"] as const).map((view) => (
              <button
                key={view}
                type="button"
                onClick={() => setVideoView(view)}
                className={`rounded-full px-2.5 py-0.5 capitalize transition ${
                  videoView === view
                    ? "bg-[#4f46e5] text-white"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {view === "split" ? "Side by Side" : view}
              </button>
            ))}
          </div>
        )}
      </div>

      {kind === "image" ? (
        <div
          ref={containerRef}
          onPointerDown={(e) => {
            updatePointerPosition(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) updatePointerPosition(e.clientX);
          }}
          className="relative aspect-[16/10] max-h-[420px] w-full select-none overflow-hidden bg-black/5 cursor-ew-resize"
        >
          {/* After image (base layer) */}
          <img
            src={afterUrl}
            alt="Edited result"
            className="h-full w-full object-contain bg-black/10"
            draggable={false}
          />

          {/* Before image (clipped left side) */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          >
            <img
              src={beforeUrl}
              alt="Original source"
              className="h-full w-full object-contain bg-black/10"
              draggable={false}
            />
          </div>

          {/* Badges */}
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
            Before
          </span>
          <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-[#4f46e5]/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
            After
          </span>

          {/* Vertical divider + handle */}
          <div
            className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.45)]"
            style={{ left: `${position}%` }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/80 bg-[#4f46e5] text-[11px] font-bold text-white shadow-lg">
              ↔
            </div>
          </div>

          {/* Accessible range overlay */}
          <input
            type="range"
            min={0}
            max={100}
            value={position}
            aria-label="Before and after comparison slider"
            onChange={(e) => setPosition(Number(e.target.value))}
            className="sr-only"
          />
        </div>
      ) : (
        <div className={videoView === "split" ? "grid gap-2 p-2 sm:grid-cols-2" : "p-2"}>
          {(videoView === "split" || videoView === "before") && (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                Before
              </span>
              <video src={beforeUrl} controls className="max-h-80 w-full bg-black object-contain" />
            </div>
          )}
          {(videoView === "split" || videoView === "after") && (
            <div className="relative overflow-hidden rounded-2xl bg-black">
              <span className="absolute left-2.5 top-2.5 z-10 rounded-full bg-[#4f46e5]/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                After
              </span>
              <video src={afterUrl} controls className="max-h-80 w-full bg-black object-contain" />
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-3.5 py-2.5 text-xs">
        <a
          href={afterUrl}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[var(--muted)] transition hover:text-[var(--violet)]"
        >
          Open ↗
        </a>
        <div className="flex items-center gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={handleEditThis}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--ink)] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
            >
              <span>✎ Edit</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-3 py-1 font-semibold text-white shadow-xs transition hover:-translate-y-0.5 hover:bg-[#4338ca] disabled:opacity-50"
          >
            <span>{downloading ? "Downloading…" : "Download"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
