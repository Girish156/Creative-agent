import { getSessionFromCookies } from "@/lib/auth";
import { fal } from "@/lib/fal";
import { persistMediaBufferToDb } from "@/lib/media-storage";
import { createProjectAsset } from "@/lib/db-workflows";
import { sanitizeAssetHandle } from "@/lib/templates-types";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function POST(req: Request) {
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }
  const session = await getSessionFromCookies();
  const form = await req.formData();
  const file = form.get("file");
  const rawProjectId = form.get("projectId");
  const projectId = typeof rawProjectId === "string" && rawProjectId.trim() ? rawProjectId.trim() : null;
  const skipAssetReg = form.get("skipAssetRegistration") === "true";

  if (!(file instanceof File)) return Response.json({ error: "No file." }, { status: 400 });

  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  if (!isImage && !isVideo) {
    return Response.json({ error: "Only images and videos are supported." }, { status: 400 });
  }
  if (isImage && file.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Image must be under 10 MB." }, { status: 400 });
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    return Response.json({ error: "Video must be under 50 MB." }, { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const falUrl = await fal.storage.upload(file);

    const mediaType = isVideo ? "video" : "image";
    const stored = await persistMediaBufferToDb({
      projectId,
      userId: session?.id ?? null,
      source: "upload",
      mediaType,
      mimeType: file.type,
      fileName: file.name,
      buffer,
      falUrl,
    });

    let asset = null;
    if (projectId && !skipAssetReg) {
      const baseHandle = sanitizeAssetHandle(file.name.replace(/\.[^.]+$/, ""));
      asset = await createProjectAsset({
        projectId,
        userId: session?.id ?? null,
        handle: baseHandle || (isVideo ? "UploadVideo" : "UploadImage"),
        assetType: isVideo ? "video" : "image",
        storageUrl: stored.dbUrl || falUrl,
        metadata: {
          description: `Uploaded ${mediaType}: ${file.name}`,
          fileName: file.name,
          mime: file.type,
          origin: "upload",
          mediaId: stored.id,
          falUrl,
        },
      });
    }

    return Response.json({
      url: stored.dbUrl || falUrl,
      falUrl,
      mediaId: stored.id,
      storedInDb: stored.storedInDb,
      asset,
      kind: mediaType,
      mime: file.type,
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Upload failed. Try again." }, { status: 502 });
  }
}
