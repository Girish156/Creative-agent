import { createFalClient, type AgentResponseView } from "@fal-ai/client";

export const fal = createFalClient({ credentials: process.env.FAL_KEY });

function readNumericField(obj: unknown, key: string): number | undefined {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return undefined;
  const val = (obj as Record<string, unknown>)[key];
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : undefined;
}

export type SnapshotArtifactFile = {
  url: string;
  mime: string;
  mediaId?: string | null;
  falUrl?: string;
  mode?: "generate" | "reference" | "edit";
  sourceAssetId?: string | null;
  sourceUrl?: string | null;
};

export type SnapshotArtifact = {
  id: string;
  mediaType: "image" | "video" | "audio" | "3d" | null;
  width?: number;
  height?: number;
  durationSeconds?: number;
  files: SnapshotArtifactFile[];
};

export function toSnapshot(r: AgentResponseView) {
  const artifacts: SnapshotArtifact[] = r.artifacts.map((a) => {
    const width = readNumericField(a.metadata, "width") ?? readNumericField(a.data, "width");
    const height = readNumericField(a.metadata, "height") ?? readNumericField(a.data, "height");
    const durationSeconds =
      readNumericField(a.metadata, "duration") ??
      readNumericField(a.metadata, "duration_seconds") ??
      readNumericField(a.data, "duration");
    return {
      id: a.id,
      mediaType: a.media_type ?? null,
      ...(width !== undefined ? { width } : {}),
      ...(height !== undefined ? { height } : {}),
      ...(durationSeconds !== undefined ? { durationSeconds } : {}),
      files: (a.files ?? []).map((f) => ({ url: f.url, mime: f.mime_type })),
    };
  });

  return {
    id: r.id,
    conversationId: r.fal.conversation_id,
    status: r.status,
    phase: r.fal.phase,
    text: r.output_text,
    error: r.error,
    activity: r.fal.activities?.findLast((a) => a.status === "running")?.label ?? null,
    operations: r.output
      .filter((o) => o.type === "fal.operation")
      .map((o) => ({ id: o.id, name: o.name, status: o.status, progress: o.progress ?? null })),
    artifacts,
    pendingInputs: r.pending_inputs.filter((p) => p.status === "pending"),
  };
}

export type Snapshot = ReturnType<typeof toSnapshot>;
