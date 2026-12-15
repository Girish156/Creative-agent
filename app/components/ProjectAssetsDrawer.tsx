"use client";

import { useMemo, useRef, useState } from "react";
import { sanitizeAssetHandle, type ProjectAsset, type ProjectAssetType } from "@/lib/templates-types";
import { Spinner } from "@/app/components/TemplateIcons";

const ASSET_FILTERS: Array<{ label: string; value: "all" | ProjectAssetType }> = [
  { label: "All", value: "all" },
  { label: "Characters", value: "character" },
  { label: "Products", value: "product" },
  { label: "Images", value: "image" },
  { label: "Videos", value: "video" },
  { label: "Scripts", value: "script" },
];

export function ProjectAssetsDrawer({
  open,
  projectId,
  assets,
  onClose,
  onAssetsChange,
  onInsertHandle,
  onRegenerateAsset,
  openAddModalTrigger,
  onCloseAddModalTrigger,
}: {
  open: boolean;
  projectId: string | undefined;
  assets: ProjectAsset[];
  onClose: () => void;
  onAssetsChange: (next: ProjectAsset[]) => void;
  onInsertHandle: (handle: string) => void;
  onRegenerateAsset: (asset: ProjectAsset) => void;
  openAddModalTrigger: boolean;
  onCloseAddModalTrigger: () => void;
}) {
  const [filter, setFilter] = useState<"all" | ProjectAssetType>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [handleDraft, setHandleDraft] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  // Add new asset form state
  const [addOpen, setAddOpen] = useState(false);
  const [newHandle, setNewHandle] = useState("");
  const [newType, setNewType] = useState<ProjectAssetType>("character");
  const [newUrl, setNewUrl] = useState("");
  const [newFalUrl, setNewFalUrl] = useState<string | null>(null);
  const [newMediaId, setNewMediaId] = useState<string | null>(null);
  const [newDescription, setNewDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const showAddModal = addOpen || openAddModalTrigger;

  const closeAddModal = () => {
    setAddOpen(false);
    onCloseAddModalTrigger();
    setNewHandle("");
    setNewUrl("");
    setNewFalUrl(null);
    setNewMediaId(null);
    setNewDescription("");
  };

  const filteredAssets = useMemo(
    () => (filter === "all" ? assets : assets.filter((a) => a.assetType === filter)),
    [assets, filter],
  );

  async function handleFileUpload(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (projectId) fd.append("projectId", projectId);
      fd.append("skipAssetRegistration", "true");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      setNewUrl(data.url);
      setNewFalUrl(data.falUrl ?? null);
      setNewMediaId(data.mediaId ?? null);
      if (!newHandle.trim()) {
        setNewHandle(sanitizeAssetHandle(file.name.replace(/\.[^.]+$/, "")));
      }
      if (data.kind === "video") setNewType("video");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submitNewAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) {
      alert("Start or select a project chat first before saving assets.");
      return;
    }
    const cleanHandle = sanitizeAssetHandle(newHandle);
    if (!cleanHandle) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          handle: cleanHandle,
          assetType: newType,
          storageUrl: newUrl.trim() || "inline://metadata",
          metadata: {
            description: newDescription.trim(),
            origin: newUrl.trim() ? "upload" : "manual",
            ...(newFalUrl ? { falUrl: newFalUrl } : {}),
            ...(newMediaId ? { mediaId: newMediaId } : {}),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create asset");
      onAssetsChange([data.asset, ...assets]);
      closeAddModal();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not save asset");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveRename(assetId: string) {
    const clean = sanitizeAssetHandle(handleDraft);
    if (!clean) {
      setEditingId(null);
      return;
    }
    setSavingId(assetId);
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(assetId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rename failed");
      onAssetsChange(assets.map((a) => (a.id === assetId ? data.asset : a)));
      setEditingId(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not rename handle");
    } finally {
      setSavingId(null);
    }
  }

  async function deleteAsset(assetId: string) {
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(assetId)}`, { method: "DELETE" });
      if (!res.ok) return;
      onAssetsChange(assets.filter((a) => a.id !== assetId));
    } catch {
      // Ignore transient network errors
    }
  }

  return (
    <>
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={closeAddModal}
        >
          <form
            onSubmit={submitNewAsset}
            onClick={(e) => e.stopPropagation()}
            className="prism-glass-strong animate-pop-in w-full max-w-md rounded-[26px] p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">Add Project Asset</h3>
              <button
                type="button"
                onClick={closeAddModal}
                className="rounded-full p-1 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Save a character, product, or visual reference to reuse with <code className="font-semibold text-[var(--violet)]">@Handle</code>.
            </p>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">@Handle</label>
                  <input
                    type="text"
                    required
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="e.g. Arun or HeroShoe"
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--violet)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">Asset Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as ProjectAssetType)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--violet)]"
                  >
                    <option value="character">Character</option>
                    <option value="product">Product</option>
                    <option value="image">Image</option>
                    <option value="video">Video</option>
                    <option value="audio">Audio</option>
                    <option value="script">Script / Brand Note</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-[var(--ink)]">Reference Media (optional)</label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,video/*"
                    hidden
                    onChange={(e) => handleFileUpload(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="text-[11px] font-semibold text-[var(--violet)] hover:underline disabled:opacity-50"
                  >
                    {uploading ? "Uploading…" : "+ Upload File"}
                  </button>
                </div>
                <input
                  type="text"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... or upload an image/video above"
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--violet)]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--ink)]">
                  Continuity Details / Visual Description
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="e.g. Wearing olive linen jacket, curly dark hair, warm studio rim lighting..."
                  className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--ink)] outline-none focus:border-[var(--violet)]"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeAddModal}
                className="rounded-full border border-[var(--line)] px-3 py-1.5 text-xs text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploading || !newHandle.trim()}
                className="prism-create-btn rounded-full px-4 py-1.5 text-xs font-semibold disabled:opacity-40"
              >
                {submitting ? "Saving…" : "Save @Asset"}
              </button>
            </div>
          </form>
        </div>
      )}

      {open && (
        <aside className="prism-glass flex w-80 shrink-0 flex-col border-y-0 border-r-0">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <div>
              <h2 className="font-display text-xs font-bold tracking-wide text-[var(--ink)]">Project Assets</h2>
              <p className="text-[10px] text-[var(--muted)]">Type @ in chat to reference</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--violet)] hover:bg-[var(--violet)] hover:text-white"
              >
                + Add
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="studio-scroll flex gap-1 overflow-x-auto border-b border-[var(--line)] px-3 py-2">
            {ASSET_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition ${
                  filter === f.value
                    ? "bg-[var(--ink)] text-[var(--bg)]"
                    : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="studio-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
            {filteredAssets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--line)] px-4 py-8 text-center">
                <p className="text-xs font-medium text-[var(--ink)]">No assets yet</p>
                <p className="mt-1 text-[11px] text-[var(--muted)]">
                  Generated images/videos and uploaded references automatically appear here with @handles.
                </p>
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="mt-3 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--violet)] hover:border-[#4f46e5]/45 hover:bg-[#4f46e5]/10"
                >
                  + Create Character / Product
                </button>
              </div>
            ) : (
              filteredAssets.map((asset) => {
                const isImg =
                  (asset.assetType === "image" ||
                    asset.assetType === "character" ||
                    asset.assetType === "product") &&
                  /^(?:https?:\/\/|\/api\/media\/)/i.test(asset.storageUrl);
                const isVid =
                  asset.assetType === "video" &&
                  /^(?:https?:\/\/|\/api\/media\/)/i.test(asset.storageUrl);
                const isEditing = editingId === asset.id;

                return (
                  <div
                    key={asset.id}
                    className="group overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-2.5 transition hover:border-[#4f46e5]/45"
                  >
                    {isImg && (
                      <img
                        src={asset.storageUrl}
                        alt={asset.handle}
                        className="mb-2 h-28 w-full rounded-xl object-cover ring-1 ring-[var(--line)]"
                      />
                    )}
                    {isVid && (
                      <video
                        src={asset.storageUrl}
                        muted
                        playsInline
                        controls
                        className="mb-2 h-28 w-full rounded-xl bg-black object-cover ring-1 ring-[var(--line)]"
                      />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1">
                          <input
                            type="text"
                            value={handleDraft}
                            onChange={(e) => setHandleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") void saveRename(asset.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            autoFocus
                            className="w-full rounded-lg border border-[var(--violet)] bg-[var(--surface-strong)] px-2 py-0.5 text-xs text-[var(--ink)] outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingId === asset.id}
                            onClick={() => void saveRename(asset.id)}
                            className="rounded-lg bg-[var(--violet)] px-2 py-0.5 text-[10px] font-semibold text-white"
                          >
                            {savingId === asset.id ? <Spinner className="h-3 w-3" /> : "Save"}
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onInsertHandle(asset.handle)}
                            title="Insert @handle into chat"
                            className="truncate text-xs font-semibold text-[var(--violet)] hover:underline"
                          >
                            @{asset.handle}
                          </button>
                          <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[9px] uppercase text-[var(--muted)]">
                            {asset.assetType}
                          </span>
                        </>
                      )}
                    </div>

                    {(asset.metadata?.description || asset.metadata?.prompt) && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--muted)]">
                        {String(asset.metadata.description || asset.metadata.prompt)}
                      </p>
                    )}

                    <div className="mt-2 flex items-center gap-1.5 border-t border-[var(--line)] pt-2 text-[10px]">
                      <button
                        type="button"
                        onClick={() => onInsertHandle(asset.handle)}
                        className="rounded-full bg-[#4f46e5]/10 px-2 py-1 font-semibold text-[var(--violet)] hover:bg-[var(--violet)] hover:text-white"
                      >
                        Insert @
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(asset.id);
                          setHandleDraft(asset.handle);
                        }}
                        className="rounded-full border border-[var(--line)] px-2 py-1 text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                      >
                        Rename
                      </button>
                      {asset.sourceStepId && (
                        <button
                          type="button"
                          onClick={() => onRegenerateAsset(asset)}
                          className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2 py-1 text-[var(--ink)] hover:border-[#4f46e5]/45"
                        >
                          Regen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteAsset(asset.id)}
                        className="ml-auto rounded-full px-1.5 py-1 text-[var(--muted)] hover:bg-rose-500/10 hover:text-rose-500"
                        title="Delete asset"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}
    </>
  );
}
