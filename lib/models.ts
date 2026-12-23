export const IMAGE_MODELS = [
  { id: "fal-ai/flux/schnell", label: "Fast · FLUX.1 Schnell", edit: "Text-to-image only", supportsEdit: false },
  { id: "fal-ai/z-image/turbo", label: "Turbo · Z Image Turbo", edit: "Text-to-image only", supportsEdit: false },
  { id: "fal-ai/nano-banana", label: "Standard · Nano Banana", edit: "Nano Banana Edit", supportsEdit: true },
  { id: "fal-ai/nano-banana-2", label: "Best · Nano Banana 2", edit: "Nano Banana 2 Edit", supportsEdit: true },
  { id: "fal-ai/nano-banana-pro", label: "Pro · Nano Banana Pro", edit: "Nano Banana Pro Edit", supportsEdit: true },
] as const;

export const VIDEO_MODELS = [
  {
    id: "minimax/h3-max-turbo/text-to-video",
    label: "Turbo · H3 Max Turbo",
    imageToVideo: "minimax/h3-max-turbo/image-to-video",
    supportsEdit: false,
  },
  {
    id: "minimax/h3-max/text-to-video",
    label: "Smooth · H3 Max",
    imageToVideo: "minimax/h3-max/image-to-video",
    supportsEdit: false,
  },
  {
    id: "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
    label: "Pro · Kling 2.5 Turbo Pro",
    imageToVideo: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
    supportsEdit: false,
  },
  {
    id: "fal-ai/kling-video/v3/pro/text-to-video",
    label: "Cinematic · Kling 3 Pro",
    imageToVideo: "fal-ai/kling-video/v3/pro/image-to-video",
    supportsEdit: false,
  },
] as const;

export type ImageModelId = (typeof IMAGE_MODELS)[number]["id"];
export type VideoModelId = (typeof VIDEO_MODELS)[number]["id"];

export const DEFAULT_MODEL: ImageModelId = "fal-ai/flux/schnell";
export const DEFAULT_EDIT_IMAGE_MODEL: ImageModelId = "fal-ai/nano-banana-2";
export const DEFAULT_VIDEO_MODEL: VideoModelId = "fal-ai/kling-video/v3/pro/text-to-video";

export function modelSupportsEdit(imageModelId?: string | null, videoModelId?: string | null): boolean {
  if (videoModelId && !imageModelId) {
    return Boolean(VIDEO_MODELS.find((x) => x.id === videoModelId)?.supportsEdit);
  }
  const targetId = imageModelId || DEFAULT_MODEL;
  return Boolean(IMAGE_MODELS.find((x) => x.id === targetId)?.supportsEdit);
}

export function describeModelLabel(imageModelId?: string | null, videoModelId?: string | null): string {
  if (videoModelId && !imageModelId) {
    return VIDEO_MODELS.find((x) => x.id === videoModelId)?.label.split(" · ")[1] ?? videoModelId;
  }
  const targetId = imageModelId || DEFAULT_MODEL;
  return IMAGE_MODELS.find((x) => x.id === targetId)?.label.split(" · ")[1] ?? targetId;
}

export const editModelFor = (modelId: string) =>
  (IMAGE_MODELS.find((x) => x.id === modelId) ?? IMAGE_MODELS[3]).edit;

export const imageToVideoModelFor = (videoModelId: string) =>
  (VIDEO_MODELS.find((x) => x.id === videoModelId) ?? VIDEO_MODELS[0]).imageToVideo;
