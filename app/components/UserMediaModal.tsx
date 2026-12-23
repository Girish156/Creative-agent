"use client";

import { useCallback, useEffect, useState } from "react";
import type { AttachmentItem } from "@/lib/catalog";
import type { UserMediaAssetRecord } from "@/lib/media-storage";
import { Spinner } from "@/app/components/TemplateIcons";

type MediaTab = "uploaded" | "generated";

export function UserMediaModal({
  open,
  onClose,
  onSelectForEdit,
  onSelectForReference,
}: {
  open: boolean;
  onClose: () => void;
  onSelectForEdit: (item: AttachmentItem) => void;
  onSelectForReference: (item: AttachmentItem) => void;
}) {
  const [tab, setTab] = useState<MediaTab>("uploaded");
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UserMediaAssetRecord[]>([]);
  const [generated, setGenerated] = useState<UserMediaAssetRecord[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadMedia = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/media", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not load your media library.");
      }
      setUploaded(Array.isArray(data.uploaded) ? data.uploaded : []);
      setGenerated(Array.isArray(data.generated) ? data.generated : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load media.");
    } finally {
      setHasLoaded(true);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch("/api/media", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Could not load your media library.");
        }
        return data;
      })
      .then((data) => {
        if (!active) return;
        setError(null);
        setUploaded(Array.isArray(data.uploaded) ? data.uploaded : []);
        setGenerated(Array.isArray(data.generated) ? data.generated : []);
        setHasLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load media.");
        setHasLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const loading = refreshing || (open && !hasLoaded && !error);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeItems = tab === "uploaded" ? uploaded : generated;

  async function handleDownload(item: UserMediaAssetRecord) {
    if (downloadingId === item.id) return;
    setDownloadingId(item.id);
    try {
      const extFromMime =
        item.mimeType.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") ||
        (item.mediaType === "video" ? "mp4" : "png");
      const filename =
        item.fileName?.trim() || `${item.source}-${item.mediaType}-${item.id.slice(0, 8)}.${extFromMime}`;
      const downloadUrl = item.url.startsWith("/")
        ? item.url
        : `/api/download?url=${encodeURIComponent(item.url)}&name=${encodeURIComponent(filename)}`;
      const res = await fetch(downloadUrl);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(item.url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingId(null);
    }
  }

  function toAttachment(item: UserMediaAssetRecord, role: "edit" | "reference"): AttachmentItem {
    return {
      url: item.url,
      falUrl: item.falUrl ?? undefined,
      mediaId: item.id,
      kind: item.mediaType === "video" ? "video" : "image",
      role,
      name: item.fileName || (item.mediaType === "video" ? "Video asset" : "Image asset"),
      mime: item.mimeType,
    };
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="My Media Library"
        onClick={(e) => e.stopPropagation()}
        className="prism-glass-strong animate-pop-in flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#4f46e5] to-[#3730a3] text-white shadow-sm">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <circle cx="8.5" cy="9.5" r="1.5" />
                <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-[var(--ink)]">My Media</h2>
              <p className="text-[11px] text-[var(--muted)]">
                Browse your uploaded and generated images & videos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadMedia()}
              disabled={loading}
              className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] transition hover:text-[var(--ink)] disabled:opacity-50"
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close media library"
              className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)] transition hover:text-[var(--ink)]"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Two Options Switcher: Uploaded Media vs Generated Media */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--surface-subtle)]/55 px-4 py-3 sm:px-5">
          <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--surface)] p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setTab("uploaded")}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                tab === "uploaded"
                  ? "bg-[#4f46e5] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <span>Uploaded Media</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  tab === "uploaded"
                    ? "bg-white/20 text-white"
                    : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                }`}
              >
                {uploaded.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab("generated")}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                tab === "generated"
                  ? "bg-[#4f46e5] text-white shadow-sm"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              <span>Generated Media</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  tab === "generated"
                    ? "bg-white/20 text-white"
                    : "bg-[var(--surface-subtle)] text-[var(--muted)]"
                }`}
              >
                {generated.length}
              </span>
            </button>
          </div>

          <span className="text-[11px] text-[var(--muted)]">
            {tab === "uploaded"
              ? "Files you uploaded into chats"
              : "Images and videos created or edited by the agent"}
          </span>
        </div>

        {/* Body */}
        <div className="studio-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {loading && activeItems.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="prism-skeleton h-56 rounded-2xl border border-[var(--line)]"
                />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-400">
              {error}
            </div>
          ) : activeItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-[var(--line)] px-6 py-14 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#4f46e5]/12 text-[var(--violet)]">
                {loading ? (
                  <Spinner />
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5">
                    <rect x="3" y="4" width="18" height="16" rx="3" />
                    <circle cx="8.5" cy="9.5" r="1.5" />
                    <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
              <p className="text-sm font-semibold text-[var(--ink)]">
                {tab === "uploaded" ? "No uploaded media yet" : "No generated media yet"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[var(--muted)]">
                {tab === "uploaded"
                  ? "Use + Media in the composer to upload images or videos and they will appear here."
                  : "Generate or edit an image or video in any canvas and it will be saved here automatically."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {activeItems.map((item) => {
                const isVideo = item.mediaType === "video";
                const isAudio = item.mediaType === "audio";
                const modeLabel =
                  item.source === "upload"
                    ? "Uploaded"
                    : item.mode === "edit"
                      ? "Edited"
                      : item.mode === "reference"
                        ? "Referenced"
                        : "Generated";
                return (
                  <div
                    key={item.id}
                    className="prism-glass flex flex-col overflow-hidden rounded-[22px] border border-[var(--line)] transition hover:border-[#4f46e5]/45"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/10">
                      {isVideo ? (
                        <video
                          src={item.url}
                          controls
                          playsInline
                          className="h-full w-full bg-black object-cover"
                        />
                      ) : isAudio ? (
                        <div className="flex h-full items-center justify-center p-4">
                          <audio src={item.url} controls className="w-full" />
                        </div>
                      ) : (
                        <img
                          src={item.url}
                          alt={item.fileName || "User media"}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        {modeLabel}
                      </span>
                      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-medium uppercase text-white/90 backdrop-blur-xs">
                        {item.mediaType}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--ink)]">
                          {item.fileName || `${modeLabel} ${item.mediaType}`}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--muted)]">
                          {new Date(item.createdAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--line)] pt-2.5 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--muted)] transition hover:text-[var(--violet)]"
                          >
                            Open ↗
                          </a>
                          {(item.mediaType === "image" || item.mediaType === "video") && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectForEdit(toAttachment(item, "edit"));
                                  onClose();
                                }}
                                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
                              >
                                ✎ Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectForReference(toAttachment(item, "reference"));
                                  onClose();
                                }}
                                className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 font-medium text-[var(--ink)] transition hover:border-[#4f46e5]/45 hover:text-[var(--violet)]"
                              >
                                Reference
                              </button>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleDownload(item)}
                          disabled={downloadingId === item.id}
                          className="rounded-full bg-[#4f46e5] px-2.5 py-1 font-semibold text-white shadow-xs transition hover:bg-[#4338ca] disabled:opacity-50"
                        >
                          {downloadingId === item.id ? "Saving…" : "Download"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
