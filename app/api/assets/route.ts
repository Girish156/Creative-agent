import { createProjectAsset, listProjectAssets } from "@/lib/db-workflows";
import type { ProjectAssetMetadata, ProjectAssetType } from "@/lib/templates-types";

const VALID_TYPES = new Set<ProjectAssetType>([
  "character",
  "product",
  "image",
  "video",
  "audio",
  "script",
]);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId")?.trim();
  if (!projectId) {
    return Response.json({ error: "projectId is required." }, { status: 400 });
  }
  const assets = await listProjectAssets(projectId);
  return Response.json({ assets });
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    projectId?: string;
    handle?: string;
    assetType?: ProjectAssetType;
    storageUrl?: string;
    metadata?: ProjectAssetMetadata;
    sourceStepId?: string | null;
    titleHint?: string;
  };

  const projectId = body.projectId?.trim();
  const handle = body.handle?.trim();
  const assetType = body.assetType;
  const storageUrl = body.storageUrl?.trim() || (assetType === "script" || assetType === "character" || assetType === "product" ? "inline://metadata" : "");

  if (!projectId || !handle || !assetType || !VALID_TYPES.has(assetType)) {
    return Response.json(
      { error: "projectId, handle, and valid assetType are required." },
      { status: 400 },
    );
  }

  if (!storageUrl) {
    return Response.json({ error: "storageUrl is required for media assets." }, { status: 400 });
  }

  const asset = await createProjectAsset({
    projectId,
    handle,
    assetType,
    storageUrl,
    metadata: body.metadata ?? {},
    sourceStepId: body.sourceStepId ?? null,
    titleHint: body.titleHint,
  });

  if (!asset) {
    return Response.json(
      { error: "Could not save project asset. Ensure Supabase migrations are applied." },
      { status: 500 },
    );
  }

  return Response.json({ asset }, { status: 201 });
}
