export const IMAGE_MODELS = [
  { id: "fal-ai/flux/schnell", label: "Fast · FLUX schnell", edit: "Nano Banana 2.1 Edit" },
  { id: "fal-ai/flux/dev", label: "Balanced · FLUX dev", edit: "Nano Banana 2.1 Edit" },
  { id: "google/nano-banana-2.1", label: "Best · Nano Banana 2.1", edit: "Nano Banana 2.1 Edit" },
  { id: "openai/gpt-image-2", label: "Text & logos · GPT Image 2", edit: "GPT Image 2 Edit" },
] as const;

export const VIDEO_MODELS = [
  {
    id: "fal-ai/kling-video/v3/pro/text-to-video",
    label: "Cinematic · Kling v3 Pro",
    imageToVideo: "fal-ai/kling-video/v3/pro/image-to-video",
  },
  {
    id: "fal-ai/veo3.1",
    label: "Audio + Video · Veo 3.1",
    imageToVideo: "fal-ai/kling-video/v3/standard/image-to-video",
  },
  {
    id: "minimax/h3-max/text-to-video",
    label: "Smooth · MiniMax H3 Max",
    imageToVideo: "minimax/h3-max/image-to-video",
  },
  {
    id: "alibaba/wan-3.0/text-to-video",
    label: "Fast · Wan 3.0",
    imageToVideo: "alibaba/happy-wan/image-to-video",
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
