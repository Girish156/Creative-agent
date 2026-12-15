import { getSupabaseServerClient } from "@/lib/supabase";
import { ensureChatExists } from "@/lib/db-workflows";

const MEDIA_BUCKET = "creative-media";
const MAX_DB_BASE64_BYTES = 5 * 1024 * 1024; // 5 MB stored directly in Postgres
const MAX_REMOTE_FETCH_BYTES = 25 * 1024 * 1024;

let bucketChecked = false;

export type StoredMediaResult = {
  id: string | null;
  dbUrl: string;
  publicUrl: string | null;
  falUrl: string | null;
  storagePath: string | null;
  storedInDb: boolean;
  width?: number;
  height?: number;
  durationSeconds?: number;
};

function extractImageDimensions(buf: Buffer): { width: number; height: number } | undefined {
  if (buf.length < 24) return undefined;

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }

  // WebP
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP" && buf.length >= 30) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === "VP8 " && buf.length >= 30) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      if (width > 0 && height > 0) return { width, height };
    } else if (chunk === "VP8L" && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      if (width > 0 && height > 0) return { width, height };
    }
  }

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = buf[i + 1];
      if (
        marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3 ||
        marker === 0xc5 || marker === 0xc6 || marker === 0xc7 ||
        marker === 0xc9 || marker === 0xca || marker === 0xcb ||
        marker === 0xcd || marker === 0xce || marker === 0xcf
      ) {
        const height = buf.readUInt16BE(i + 5);
        const width = buf.readUInt16BE(i + 7);
        if (width > 0 && height > 0) return { width, height };
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(i + 2);
      if (len < 2) break;
      i += 2 + len;
    }
  }

  return undefined;
}

function extractMp4DurationSeconds(buf: Buffer): number | undefined {
  const idx = buf.indexOf("mvhd", 0, "ascii");
  if (idx < 4 || idx + 28 >= buf.length) return undefined;
  const contentStart = idx + 4;
  const version = buf[contentStart];
  if (version === 0 && contentStart + 20 <= buf.length) {
    const timescale = buf.readUInt32BE(contentStart + 12);
    const duration = buf.readUInt32BE(contentStart + 16);
    if (timescale > 0 && duration > 0) return duration / timescale;
  } else if (version === 1 && contentStart + 32 <= buf.length) {
    const timescale = buf.readUInt32BE(contentStart + 20);
    const duration = Number(buf.readBigUInt64BE(contentStart + 24));
    if (timescale > 0 && duration > 0) return duration / timescale;
  }
  return undefined;
}

function extFromMime(mimeType: string, fallback = "bin"): string {
  const sub = mimeType.split("/")[1]?.split(";")[0]?.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!sub) return fallback;
  if (sub === "jpeg") return "jpg";
  return sub;
}

async function ensurePublicBucket() {
  const supabase = getSupabaseServerClient();
  if (!supabase || bucketChecked) return;
  try {
    const { data: buckets } = await supabase.storage.listBuckets();
    const exists = (buckets ?? []).some((b) => b.name === MEDIA_BUCKET);
    if (!exists) {
      await supabase.storage.createBucket(MEDIA_BUCKET, { public: true });
    }
    bucketChecked = true;
  } catch {
    // Non-fatal; Postgres base64 storage still works even without Storage bucket
  }
}

export async function persistMediaBufferToDb(input: {
  projectId?: string | null;
  userId?: string | null;
  turnKey?: string | null;
  source: "upload" | "generated";
  mediaType: "image" | "video" | "audio" | "file";
  mimeType: string;
  fileName?: string | null;
  buffer: Buffer;
  falUrl?: string | null;
}): Promise<StoredMediaResult> {
  const dims = input.mediaType === "image" ? extractImageDimensions(input.buffer) : undefined;
  const durationSeconds =
    input.mediaType === "video" ? extractMp4DurationSeconds(input.buffer) : undefined;

  const fallbackUrl = input.falUrl ?? "";
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return {
      id: null,
      dbUrl: fallbackUrl,
      publicUrl: null,
      falUrl: input.falUrl ?? null,
      storagePath: null,
      storedInDb: false,
      ...(dims ?? {}),
      ...(durationSeconds ? { durationSeconds } : {}),
    };
  }

  const projectId = input.projectId?.trim() || null;
  if (projectId) {
    await ensureChatExists(supabase, projectId, undefined, input.userId);
  }

  const id = crypto.randomUUID();
  const ext = extFromMime(input.mimeType, input.mediaType === "video" ? "mp4" : "png");
  const folder = projectId || "unassigned";
  const storagePath = `${folder}/${input.source}-${id}.${ext}`;

  let publicUrl: string | null = null;
  try {
    await ensurePublicBucket();
    const { error: uploadErr } = await supabase.storage
      .from(MEDIA_BUCKET)
      .upload(storagePath, input.buffer, {
        contentType: input.mimeType,
        upsert: true,
      });

    if (!uploadErr) {
      const { data: pubData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(storagePath);
      publicUrl = pubData?.publicUrl ?? null;
    }
  } catch {
    // Fall back to Postgres base64 storage
  }

  const includeBase64 = input.buffer.byteLength <= MAX_DB_BASE64_BYTES;
  const dataBase64 = includeBase64 ? input.buffer.toString("base64") : null;

  try {
    const { error: insertErr } = await supabase.from("media_assets").insert({
      id,
      project_id: projectId,
      user_id: input.userId ?? null,
      turn_key: input.turnKey ?? null,
      source: input.source,
      media_type: input.mediaType,
      mime_type: input.mimeType,
      file_name: input.fileName ?? `${input.source}-${id}.${ext}`,
      size_bytes: input.buffer.byteLength,
      fal_url: input.falUrl ?? null,
      storage_bucket: publicUrl ? MEDIA_BUCKET : null,
      storage_path: publicUrl ? storagePath : null,
      public_url: publicUrl,
      data_base64: dataBase64,
    });

    if (!insertErr) {
      const dbUrl = publicUrl || (dataBase64 ? `/api/media/${id}` : fallbackUrl);
      return {
        id,
        dbUrl,
        publicUrl,
        falUrl: input.falUrl ?? null,
        storagePath: publicUrl ? storagePath : null,
        storedInDb: true,
        ...(dims ?? {}),
        ...(durationSeconds ? { durationSeconds } : {}),
      };
    }
  } catch {
    // Non-fatal if migration hasn't been applied yet
  }

  return {
    id: null,
    dbUrl: publicUrl || fallbackUrl,
    publicUrl,
    falUrl: input.falUrl ?? null,
    storagePath: publicUrl ? storagePath : null,
    storedInDb: Boolean(publicUrl),
    ...(dims ?? {}),
    ...(durationSeconds ? { durationSeconds } : {}),
  };
}

export async function persistRemoteMediaUrlToDb(input: {
  url: string;
  projectId?: string | null;
  userId?: string | null;
  turnKey?: string | null;
  source: "upload" | "generated";
  mediaType: "image" | "video" | "audio" | "file";
  mimeType: string;
  fileName?: string | null;
}): Promise<StoredMediaResult> {
  try {
    const res = await fetch(input.url, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) {
      return {
        id: null,
        dbUrl: input.url,
        publicUrl: null,
        falUrl: input.url,
        storagePath: null,
        storedInDb: false,
      };
    }

    const contentLength = Number(res.headers.get("content-length") || "0");
    if (contentLength > MAX_REMOTE_FETCH_BYTES) {
      // Save metadata pointer row in DB without buffering oversized video
      const supabase = getSupabaseServerClient();
      if (supabase) {
        const id = crypto.randomUUID();
        if (input.projectId) await ensureChatExists(supabase, input.projectId, undefined, input.userId);
        const { error } = await supabase.from("media_assets").insert({
          id,
          project_id: input.projectId ?? null,
          user_id: input.userId ?? null,
          turn_key: input.turnKey ?? null,
          source: input.source,
          media_type: input.mediaType,
          mime_type: input.mimeType,
          file_name: input.fileName ?? null,
          size_bytes: contentLength,
          fal_url: input.url,
        });
        if (!error) {
          return {
            id,
            dbUrl: input.url,
            publicUrl: null,
            falUrl: input.url,
            storagePath: null,
            storedInDb: true,
          };
        }
      }
      return {
        id: null,
        dbUrl: input.url,
        publicUrl: null,
        falUrl: input.url,
        storagePath: null,
        storedInDb: false,
      };
    }

    const ab = await res.arrayBuffer();
    const buffer = Buffer.from(ab);
    const resolvedMime =
      res.headers.get("content-type")?.split(";")[0]?.trim() || input.mimeType;

    return await persistMediaBufferToDb({
      projectId: input.projectId,
      userId: input.userId,
      turnKey: input.turnKey,
      source: input.source,
      mediaType: input.mediaType,
      mimeType: resolvedMime,
      fileName: input.fileName,
      buffer,
      falUrl: input.url,
    });
  } catch {
    return {
      id: null,
      dbUrl: input.url,
      publicUrl: null,
      falUrl: input.url,
      storagePath: null,
      storedInDb: false,
    };
  }
}

export async function loadMediaAssetById(id: string) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("media_assets")
    .select("id, mime_type, file_name, public_url, fal_url, data_base64")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) return null;
  return data as {
    id: string;
    mime_type: string;
    file_name: string | null;
    public_url: string | null;
    fal_url: string | null;
    data_base64: string | null;
  };
}
