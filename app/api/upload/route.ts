import { fal } from "@/lib/fal";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export async function POST(req: Request) {
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ error: "Server is missing FAL_KEY." }, { status: 500 });
  }
  const form = await req.formData();
  const file = form.get("file");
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
    const url = await fal.storage.upload(file);
    return Response.json({
      url,
      kind: isVideo ? "video" : "image",
      mime: file.type,
    });
  } catch (err) {
    console.error(err);
    return Response.json({ error: "Upload failed. Try again." }, { status: 502 });
  }
}
