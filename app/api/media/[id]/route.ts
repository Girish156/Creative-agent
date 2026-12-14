import { loadMediaAssetById } from "@/lib/media-storage";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const media = await loadMediaAssetById(id);
  if (!media) {
    return Response.json({ error: "Media not found." }, { status: 404 });
  }

  if (media.data_base64) {
    const buffer = Buffer.from(media.data_base64, "base64");
    return new Response(buffer, {
      headers: {
        "Content-Type": media.mime_type || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        ...(media.file_name ? { "Content-Disposition": `inline; filename="${media.file_name}"` } : {}),
      },
    });
  }

  const redirectTarget = media.public_url || media.fal_url;
  if (redirectTarget) {
    return Response.redirect(redirectTarget, 302);
  }

  return Response.json({ error: "Media bytes unavailable." }, { status: 404 });
}
