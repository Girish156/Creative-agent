import { DEFAULT_MODEL, DEFAULT_VIDEO_MODEL, IMAGE_MODELS, VIDEO_MODELS } from "@/lib/models";

export type BillingCycle = "one_time" | "monthly" | "yearly" | "custom";

export type CreditPlan = {
  id: string;
  cycle: Exclude<BillingCycle, "custom">;
  name: string;
  credits: number;
  creditsLabel: string;
  priceInr: number;
  intervalLabel: string;
  perCreditInr: number;
  popular?: boolean;
};

export type CreditBillingUnit = "image" | "mp" | "second";

export type ModelCreditRate = {
  key: string;
  name: string;
  kind: "image" | "video";
  unit: CreditBillingUnit;
  cost: number;
  rateLabel: string;
};

export type GeneratedMediaSpec = {
  mediaType: "image" | "video" | "audio";
  width?: number;
  height?: number;
  durationSeconds?: number;
};

export const CREDIT_PLANS: CreditPlan[] = [
  // One-time packs
  {
    id: "ot-80",
    cycle: "one_time",
    name: "Starter Pack · 80 Credits",
    credits: 80,
    creditsLabel: "80 credits",
    priceInr: 169,
    intervalLabel: "one-time",
    perCreditInr: 2.11,
  },
  {
    id: "ot-150",
    cycle: "one_time",
    name: "Creator Pack · 150 Credits",
    credits: 150,
    creditsLabel: "150 credits",
    priceInr: 249,
    intervalLabel: "one-time",
    perCreditInr: 1.66,
    popular: true,
  },
  {
    id: "ot-500",
    cycle: "one_time",
    name: "Studio Pack · 500 Credits",
    credits: 500,
    creditsLabel: "500 credits",
    priceInr: 649,
    intervalLabel: "one-time",
    perCreditInr: 1.3,
  },
  {
    id: "ot-800",
    cycle: "one_time",
    name: "Atelier Pro · 800 Credits",
    credits: 800,
    creditsLabel: "800 credits",
    priceInr: 999,
    intervalLabel: "one-time",
    perCreditInr: 1.25,
  },

  // Monthly packs
  {
    id: "mo-80",
    cycle: "monthly",
    name: "Monthly Starter · 80 Credits",
    credits: 80,
    creditsLabel: "80 credits",
    priceInr: 139,
    intervalLabel: "/ month",
    perCreditInr: 1.74,
  },
  {
    id: "mo-150",
    cycle: "monthly",
    name: "Monthly Creator · 150 Credits",
    credits: 150,
    creditsLabel: "150 credits",
    priceInr: 199,
    intervalLabel: "/ month",
    perCreditInr: 1.33,
    popular: true,
  },
  {
    id: "mo-500",
    cycle: "monthly",
    name: "Monthly Studio · 500 Credits",
    credits: 500,
    creditsLabel: "500 credits",
    priceInr: 529,
    intervalLabel: "/ month",
    perCreditInr: 1.06,
  },
  {
    id: "mo-800",
    cycle: "monthly",
    name: "Monthly Atelier · 800 Credits",
    credits: 800,
    creditsLabel: "800 credits",
    priceInr: 809,
    intervalLabel: "/ month",
    perCreditInr: 1.01,
  },

  // Yearly packs (22% OFF)
  {
    id: "yr-960",
    cycle: "yearly",
    name: "Yearly Starter · 960 Credits",
    credits: 960,
    creditsLabel: "960 credits (80/mo)",
    priceInr: 1301,
    intervalLabel: "/ year",
    perCreditInr: 1.36,
  },
  {
    id: "yr-1800",
    cycle: "yearly",
    name: "Yearly Creator · 1,800 Credits",
    credits: 1800,
    creditsLabel: "1,800 credits (150/mo)",
    priceInr: 1863,
    intervalLabel: "/ year",
    perCreditInr: 1.04,
    popular: true,
  },
  {
    id: "yr-6000",
    cycle: "yearly",
    name: "Yearly Studio · 6,000 Credits",
    credits: 6000,
    creditsLabel: "6,000 credits (500/mo)",
    priceInr: 4951,
    intervalLabel: "/ year",
    perCreditInr: 0.83,
  },
  {
    id: "yr-9600",
    cycle: "yearly",
    name: "Yearly Atelier · 9,600 Credits",
    credits: 9600,
    creditsLabel: "9,600 credits (800/mo)",
    priceInr: 7572,
    intervalLabel: "/ year",
    perCreditInr: 0.79,
  },
];

export const CUSTOM_CREDIT_PRICE_INR = 2;
export const MIN_CUSTOM_CREDITS = 50;
export const MAX_CUSTOM_CREDITS = 20000;

export function roundCredits(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function formatCredits(value: number): string {
  const rounded = roundCredits(Math.max(0, value));
  if (Number.isInteger(rounded)) return rounded.toLocaleString();
  return rounded.toLocaleString(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  });
}

export const MODEL_CREDIT_RATES: Record<string, ModelCreditRate> = {
  "fal-ai/nano-banana-2": {
    key: "fal-ai/nano-banana-2",
    name: "Nano Banana 2",
    kind: "image",
    unit: "image",
    cost: 80,
    rateLabel: "80 credits/image",
  },
  "fal-ai/nano-banana-pro": {
    key: "fal-ai/nano-banana-pro",
    name: "Nano Banana Pro",
    kind: "image",
    unit: "image",
    cost: 150,
    rateLabel: "150 credits/image",
  },
  "fal-ai/nano-banana": {
    key: "fal-ai/nano-banana",
    name: "Nano Banana",
    kind: "image",
    unit: "image",
    cost: 39.8,
    rateLabel: "39.8 credits/image",
  },
  "fal-ai/z-image/turbo": {
    key: "fal-ai/z-image/turbo",
    name: "Z Image Turbo",
    kind: "image",
    unit: "mp",
    cost: 5,
    rateLabel: "5 credits/MP",
  },
  "fal-ai/flux/schnell": {
    key: "fal-ai/flux/schnell",
    name: "FLUX.1 Schnell",
    kind: "image",
    unit: "mp",
    cost: 3,
    rateLabel: "3 credits/MP",
  },
  "minimax/h3-max-turbo/text-to-video": {
    key: "minimax/h3-max-turbo/text-to-video",
    name: "H3 Max Turbo",
    kind: "video",
    unit: "second",
    cost: 15,
    rateLabel: "15 credits/sec",
  },
  "minimax/h3-max/text-to-video": {
    key: "minimax/h3-max/text-to-video",
    name: "H3 Max",
    kind: "video",
    unit: "second",
    cost: 30,
    rateLabel: "30 credits/sec",
  },
  "fal-ai/kling-video/v2.5-turbo/pro/text-to-video": {
    key: "fal-ai/kling-video/v2.5-turbo/pro/text-to-video",
    name: "Kling 2.5 Turbo Pro",
    kind: "video",
    unit: "second",
    cost: 70,
    rateLabel: "70 credits/sec",
  },
  "fal-ai/kling-video/v3/pro/text-to-video": {
    key: "fal-ai/kling-video/v3/pro/text-to-video",
    name: "Kling 3 Pro",
    kind: "video",
    unit: "second",
    cost: 140,
    rateLabel: "140 credits/sec",
  },
};

export function resolveModelCreditRate(modelIdOrName?: string | null, fallbackKind: "image" | "video" = "image"): ModelCreditRate {
  const raw = (modelIdOrName || "").toLowerCase().trim();
  if (raw && MODEL_CREDIT_RATES[raw]) {
    return MODEL_CREDIT_RATES[raw];
  }

  if (raw.includes("nano-banana-pro")) return MODEL_CREDIT_RATES["fal-ai/nano-banana-pro"];
  if (raw.includes("nano-banana-2")) return MODEL_CREDIT_RATES["fal-ai/nano-banana-2"];
  if (raw.includes("nano-banana")) return MODEL_CREDIT_RATES["fal-ai/nano-banana"];
  if (raw.includes("z-image")) return MODEL_CREDIT_RATES["fal-ai/z-image/turbo"];
  if (raw.includes("schnell") || raw.includes("flux")) return MODEL_CREDIT_RATES["fal-ai/flux/schnell"];
  if (raw.includes("gpt-image")) return MODEL_CREDIT_RATES["fal-ai/nano-banana-2"];

  if (raw.includes("kling") && (raw.includes("v3") || raw.includes("3"))) {
    return MODEL_CREDIT_RATES["fal-ai/kling-video/v3/pro/text-to-video"];
  }
  if (raw.includes("kling") && (raw.includes("2.5") || raw.includes("turbo"))) {
    return MODEL_CREDIT_RATES["fal-ai/kling-video/v2.5-turbo/pro/text-to-video"];
  }
  if (raw.includes("kling")) {
    return MODEL_CREDIT_RATES["fal-ai/kling-video/v3/pro/text-to-video"];
  }
  if ((raw.includes("h3") || raw.includes("hailuo") || raw.includes("minimax")) && raw.includes("turbo")) {
    return MODEL_CREDIT_RATES["minimax/h3-max-turbo/text-to-video"];
  }
  if (raw.includes("h3") || raw.includes("hailuo") || raw.includes("minimax")) {
    return MODEL_CREDIT_RATES["minimax/h3-max/text-to-video"];
  }
  if (raw.includes("wan")) return MODEL_CREDIT_RATES["minimax/h3-max-turbo/text-to-video"];
  if (raw.includes("veo")) return MODEL_CREDIT_RATES["fal-ai/kling-video/v2.5-turbo/pro/text-to-video"];

  return fallbackKind === "video"
    ? MODEL_CREDIT_RATES[DEFAULT_VIDEO_MODEL]
    : MODEL_CREDIT_RATES[DEFAULT_MODEL];
}

export function extractRequestedVideoSeconds(prompt?: string, fallbackSeconds = 5): number {
  if (!prompt) return fallbackSeconds;
  const match = prompt.match(/\b(\d{1,2})\s*(?:-|to)?\s*(?:sec(?:ond)?s?|s)\b/i);
  if (!match) return fallbackSeconds;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 60) return fallbackSeconds;
  return parsed;
}

export function estimateGenerationCredits(params: {
  imageModel?: string | null;
  videoModel?: string | null;
  prompt?: string;
}): {
  requiredCredits: number;
  rate: ModelCreditRate;
  estimatedUnits: number;
} {
  const isVideo = Boolean(params.videoModel && !params.imageModel);
  const rate = resolveModelCreditRate(
    isVideo ? params.videoModel : params.imageModel,
    isVideo ? "video" : "image",
  );

  if (rate.unit === "image") {
    return { requiredCredits: roundCredits(rate.cost), rate, estimatedUnits: 1 };
  }
  if (rate.unit === "mp") {
    return { requiredCredits: roundCredits(rate.cost * 1), rate, estimatedUnits: 1 };
  }

  const seconds = extractRequestedVideoSeconds(params.prompt, 5);
  return {
    requiredCredits: roundCredits(rate.cost * seconds),
    rate,
    estimatedUnits: seconds,
  };
}

export function computeActualGenerationCredits(params: {
  artifacts: GeneratedMediaSpec[];
  operationNames?: string[];
  requestedImageModel?: string | null;
  requestedVideoModel?: string | null;
  prompt?: string;
}): {
  credits: number;
  rate: ModelCreditRate;
  breakdown: string;
} {
  const hasVideo = params.artifacts.some((a) => a.mediaType === "video");
  const fallbackKind: "image" | "video" = hasVideo || params.requestedVideoModel ? "video" : "image";

  const matchedOp = (params.operationNames ?? []).find((name) => {
    const r = name.toLowerCase();
    return (
      r.includes("nano-banana") ||
      r.includes("z-image") ||
      r.includes("flux") ||
      r.includes("gpt-image") ||
      r.includes("kling") ||
      r.includes("h3") ||
      r.includes("hailuo") ||
      r.includes("minimax") ||
      r.includes("veo") ||
      r.includes("wan")
    );
  });

  const rate = resolveModelCreditRate(
    matchedOp ?? (fallbackKind === "video" ? params.requestedVideoModel : params.requestedImageModel),
    fallbackKind,
  );

  const relevantArtifacts = params.artifacts.filter((a) =>
    fallbackKind === "video" ? a.mediaType === "video" : a.mediaType !== "video",
  );
  const items = relevantArtifacts.length > 0 ? relevantArtifacts : params.artifacts;

  if (items.length === 0) {
    return { credits: 0, rate, breakdown: "No media generated" };
  }

  if (rate.unit === "image") {
    const count = items.length;
    const total = roundCredits(rate.cost * count);
    return {
      credits: total,
      rate,
      breakdown: `${count} image${count === 1 ? "" : "s"} × ${formatCredits(rate.cost)} cr`,
    };
  }

  if (rate.unit === "mp") {
    let totalMp = 0;
    for (const item of items) {
      const mp =
        item.width && item.height && item.width > 0 && item.height > 0
          ? Math.max(0.25, (item.width * item.height) / 1_000_000)
          : 1;
      totalMp += mp;
    }
    const roundedMp = Math.round(totalMp * 100) / 100;
    const total = roundCredits(rate.cost * roundedMp);
    return {
      credits: total,
      rate,
      breakdown: `${roundedMp} MP × ${formatCredits(rate.cost)} cr/MP`,
    };
  }

  let totalSeconds = 0;
  const fallbackSecs = extractRequestedVideoSeconds(params.prompt, 5);
  for (const item of items) {
    const secs =
      item.durationSeconds && item.durationSeconds > 0
        ? Math.max(1, Math.round(item.durationSeconds * 10) / 10)
        : fallbackSecs;
    totalSeconds += secs;
  }
  const roundedSecs = Math.round(totalSeconds * 10) / 10;
  const total = roundCredits(rate.cost * roundedSecs);
  return {
    credits: total,
    rate,
    breakdown: `${roundedSecs}s × ${formatCredits(rate.cost)} cr/s`,
  };
}

export const MODEL_CREDIT_HIGHLIGHTS = [
  {
    label: "FLUX.1 Schnell & Z Image Turbo fast renders",
    detail: "3–5 cr / MP",
  },
  {
    label: "Nano Banana, Nano Banana 2 & Nano Banana Pro",
    detail: "39.8–150 cr / img",
  },
  {
    label: "H3 Max Turbo & H3 Max video generation",
    detail: "15–30 cr / sec",
  },
  {
    label: "Kling 2.5 Turbo Pro & Kling 3 Pro cinema clips",
    detail: "70–140 cr / sec",
  },
  {
    label: "UPI, Cards, Netbanking via Razorpay · Added only after paid confirmation",
    detail: "Instant top-up",
  },
] as const;

export const ALL_PLAN_MODEL_BADGES = [
  ...IMAGE_MODELS.map((m) => ({
    id: m.id,
    name: m.label.split("·").pop()?.trim() || m.label,
    kind: "image" as const,
  })),
  ...VIDEO_MODELS.map((m) => ({
    id: m.id,
    name: m.label.split("·").pop()?.trim() || m.label,
    kind: "video" as const,
  })),
];

export function resolvePlanSelection(params: {
  planId?: string;
  billingCycle?: BillingCycle;
  customAmount?: number;
}): {
  planId: string;
  cycle: BillingCycle;
  name: string;
  credits: number;
  priceInr: number;
} | null {
  if (params.billingCycle === "custom" || params.planId === "custom") {
    const raw = Math.round(Number(params.customAmount));
    if (!Number.isFinite(raw) || raw < MIN_CUSTOM_CREDITS || raw > MAX_CUSTOM_CREDITS) {
      return null;
    }
    const priceInr = Number((raw * CUSTOM_CREDIT_PRICE_INR).toFixed(2));
    return {
      planId: "custom",
      cycle: "custom",
      name: `Custom Top-Up · ${raw} Credits`,
      credits: raw,
      priceInr,
    };
  }

  const plan = CREDIT_PLANS.find((p) => p.id === params.planId);
  if (!plan) return null;

  return {
    planId: plan.id,
    cycle: plan.cycle,
    name: plan.name,
    credits: plan.credits,
    priceInr: plan.priceInr,
  };
}
