const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?)$/i;

const EXT_FROM_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
};

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawUrl = searchParams.get("url");
  if (!rawUrl) {
    return Response.json({ error: "Missing url parameter." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return Response.json({ error: "Invalid url." }, { status: 400 });
  }

  if (parsed.protocol !== "https:" || PRIVATE_HOST_RE.test(parsed.hostname)) {
    return Response.json({ error: "Unsupported download URL." }, { status: 400 });
  }

  try {
    const upstream = await fetch(parsed.toString());
    if (!upstream.ok || !upstream.body) {
      return Response.json({ error: `Failed to fetch media (${upstream.status}).` }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type")?.split(";")[0]?.trim() || "application/octet-stream";
    const pathExt = parsed.pathname.split(".").pop()?.toLowerCase();
    const validPathExt = pathExt && /^[a-z0-9]{2,5}$/.test(pathExt) ? pathExt : undefined;
    const ext = EXT_FROM_MIME[contentType] ?? validPathExt ?? "bin";

    const rawName = searchParams.get("name")?.replace(/[^a-zA-Z0-9._-]/g, "");
    const filename = rawName && rawName.includes(".") ? rawName : `creative-agent-${Date.now()}.${ext}`;

    return new Response(upstream.body, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Download failed." }, { status: 502 });
  }
}
