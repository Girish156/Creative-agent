export const IMAGE_MODELS = [
  { id: "fal-ai/flux/schnell", label: "Fast · FLUX.1 Schnell", edit: "Nano Banana 2 Edit" },
  { id: "fal-ai/z-image/turbo", label: "Turbo · Z Image Turbo", edit: "Nano Banana 2 Edit" },
  { id: "fal-ai/nano-banana", label: "Standard · Nano Banana", edit: "Nano Banana Edit" },
  { id: "fal-ai/nano-banana-2", label: "Best · Nano Banana 2", edit: "Nano Banana 2 Edit" },
  { id: "fal-ai/nano-banana-pro", label: "Pro · Nano Banana Pro", edit: "Nano Banana Pro Edit" },
] as const;

export const VIDEO_MODELS = [
  {
    id: "minimax/h3-max-turbo/text-to-video",
    label: "Turbo · H3 Max Turbo",
    imageToVideo: "minimax/h3-max-turbo/image-to-video",
  },
  {
    id: "minimax/h3-max/text-to-video",
    label: "Smooth · H3 Max",
    imageToVideo: "minimax/h3-max/image-to-video",
  },
  {
    id: "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
    label: "Pro · Kling 2.5 Turbo Pro",
    imageToVideo: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
  },
  {
    id: "fal-ai/kling-video/v3/pro/text-to-video",
    label: "Cinematic · Kling 3 Pro",
    imageToVideo: "fal-ai/kling-video/v3/pro/image-to-video",
  },
] as const;

export type ImageModelId = (typeof IMAGE_MODELS)[number]["id"];
export type VideoModelId = (typeof VIDEO_MODELS)[number]["id"];

export const DEFAULT_MODEL: ImageModelId = "fal-ai/flux/schnell";
export const DEFAULT_VIDEO_MODEL: VideoModelId = "fal-ai/kling-video/v3/pro/text-to-video";

export const editModelFor = (modelId: string) =>
  (IMAGE_MODELS.find((x) => x.id === modelId) ?? IMAGE_MODELS[0]).edit;

export const imageToVideoModelFor = (videoModelId: string) =>
  (VIDEO_MODELS.find((x) => x.id === videoModelId) ?? VIDEO_MODELS[0]).imageToVideo;
