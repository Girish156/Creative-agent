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
            className="animate-pop-in w-full max-w-md rounded-2xl border border-white/14 bg-[#0b0e18]/95 p-5 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Add Project Asset</h3>
              <button
                type="button"
                onClick={closeAddModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Save a character, product, or visual reference to reuse with <code className="text-teal-300">@Handle</code>.
            </p>

            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">@Handle</label>
                  <input
                    type="text"
                    required
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="e.g. Arun or HeroShoe"
                    className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">Asset Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as ProjectAssetType)}
                    className="w-full rounded-xl border border-white/12 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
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
                  <label className="text-[11px] font-medium text-slate-300">Reference Media (optional)</label>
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
                    className="text-[11px] font-medium text-teal-300 hover:text-teal-200 disabled:opacity-50"
                  >
                    {uploading ? "Uploading…" : "+ Upload File"}
                  </button>
                </div>
                <input
                  type="text"
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... or upload an image/video above"
                  className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Continuity Details / Visual Description
                </label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="e.g. Wearing olive linen jacket, curly dark hair, warm studio rim lighting..."
                  className="w-full resize-none rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeAddModal}
                className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploading || !newHandle.trim()}
                className="rounded-xl bg-gradient-to-r from-teal-300 to-sky-300 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-105 disabled:opacity-40"
              >
                {submitting ? "Saving…" : "Save @Asset"}
              </button>
            </div>
          </form>
        </div>
      )}

      {open && (
        <aside className="flex w-80 shrink-0 flex-col border-l border-white/[0.08] bg-[#090c14]/90 backdrop-blur-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <div>
              <h2 className="text-xs font-semibold tracking-wide text-white">Project Assets</h2>
              <p className="text-[10px] text-slate-400">Type @ in chat to reference</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAddOpen(true)}
                className="rounded-lg border border-teal-400/35 bg-teal-400/15 px-2.5 py-1 text-[11px] font-semibold text-teal-200 hover:bg-teal-300 hover:text-slate-950"
              >
                + Add
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="studio-scroll flex gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2">
            {ASSET_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-medium transition ${
                  filter === f.value
                    ? "bg-teal-400/20 text-teal-200 ring-1 ring-teal-400/35"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="studio-scroll flex-1 space-y-2.5 overflow-y-auto p-3">
            {filteredAssets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-300">No assets yet</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Generated images/videos and uploaded references automatically appear here with @handles.
                </p>
                <button
                  type="button"
                  onClick={() => setAddOpen(true)}
                  className="mt-3 rounded-xl border border-teal-400/30 bg-teal-400/10 px-3 py-1.5 text-[11px] font-medium text-teal-200 hover:bg-teal-400/20"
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
                    className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] p-2.5 transition hover:border-teal-400/35"
                  >
                    {isImg && (
                      <img
                        src={asset.storageUrl}
                        alt={asset.handle}
                        className="mb-2 h-28 w-full rounded-xl object-cover ring-1 ring-white/10"
                      />
                    )}
                    {isVid && (
                      <video
                        src={asset.storageUrl}
                        muted
                        playsInline
                        controls
                        className="mb-2 h-28 w-full rounded-xl bg-black object-cover ring-1 ring-white/10"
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
                            className="w-full rounded-lg border border-teal-400/50 bg-black/50 px-2 py-0.5 text-xs text-white outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingId === asset.id}
                            onClick={() => void saveRename(asset.id)}
                            className="rounded-lg bg-teal-300 px-2 py-0.5 text-[10px] font-semibold text-slate-950"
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
                            className="truncate text-xs font-semibold text-teal-200 hover:text-teal-100"
                          >
                            @{asset.handle}
                          </button>
                          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[9px] uppercase text-slate-300">
                            {asset.assetType}
                          </span>
                        </>
                      )}
                    </div>

                    {(asset.metadata?.description || asset.metadata?.prompt) && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                        {String(asset.metadata.description || asset.metadata.prompt)}
                      </p>
                    )}

                    <div className="mt-2 flex items-center gap-1.5 border-t border-white/[0.06] pt-2 text-[10px]">
                      <button
                        type="button"
                        onClick={() => onInsertHandle(asset.handle)}
                        className="rounded-lg bg-teal-400/12 px-2 py-1 font-medium text-teal-200 hover:bg-teal-300 hover:text-slate-950"
                      >
                        Insert @
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(asset.id);
                          setHandleDraft(asset.handle);
                        }}
                        className="rounded-lg border border-white/10 px-2 py-1 text-slate-300 hover:bg-white/10"
                      >
                        Rename
                      </button>
                      {asset.sourceStepId && (
                        <button
                          type="button"
                          onClick={() => onRegenerateAsset(asset)}
                          className="rounded-lg border border-indigo-400/30 bg-indigo-400/10 px-2 py-1 text-indigo-200 hover:bg-indigo-400/20"
                        >
                          Regen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteAsset(asset.id)}
                        className="ml-auto rounded-lg px-1.5 py-1 text-slate-500 hover:bg-rose-500/20 hover:text-rose-200"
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
