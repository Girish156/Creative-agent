import type { Snapshot } from "@/lib/fal";

export const IMAGE_TEMPLATE_CATEGORIES = [
  "All",
  "Portraits & Characters",
  "Product & E-Commerce",
  "Logos & Posters",
  "Anime & 3D Art",
  "Scenes & Worlds",
  "Photo Restyle",
] as const;

export const QUICK_IMAGE_CATEGORIES = [
  "Portraits & Characters",
  "Product & E-Commerce",
  "Logos & Posters",
  "Anime & 3D Art",
  "Scenes & Worlds",
] as const;

export type TemplateIconName =
  | "sparkles"
  | "film"
  | "megaphone"
  | "shopping"
  | "palette"
  | "wand"
  | "camera"
  | "music";

export type WorkflowStepKind = "clarify" | "plan" | "generate" | "assemble";

export type WorkflowStepDef = {
  key: string;
  label: string;
  kind?: WorkflowStepKind;
  description?: string;
};

export type TemplateVariable = {
  key: string;
  label: string;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
};

export type TemplatePresetConfig = {
  aspectRatio?: string;
  style?: string;
  modelPreference?: string;
};

export type AgentTemplate = {
  id: string;
  slug: string;
  title: string;
  category: string;
  description: string;
  previewUrl: string | null;
  tags: string[];
  badge: string;
  gradient: string;
  icon: TemplateIconName;
  promptTemplate: string;
  variables: TemplateVariable[];
  presetConfig: TemplatePresetConfig;
  isSystem: boolean;
  sortOrder: number;
};

export type ProjectAssetType = "character" | "product" | "image" | "video" | "audio" | "script";

export type ProjectAssetMetadata = {
  description?: string;
  prompt?: string;
  dimensions?: string;
  duration?: string;
  mime?: string;
  origin?: "upload" | "generated" | "url" | "manual";
  templateSlug?: string;
  [key: string]: unknown;
};

export type ProjectAsset = {
  id: string;
  projectId: string;
  handle: string;
  assetType: ProjectAssetType;
  storageUrl: string;
  metadata: ProjectAssetMetadata;
  sourceStepId: string | null;
  createdAt: string;
};

export type WorkflowRunStatus = "clarifying" | "running" | "completed" | "failed";
export type WorkflowStepStatus = "pending" | "running" | "completed" | "needs_revision" | "failed";

export type ClarificationQuestion = {
  key: string;
  label: string;
  type: "text" | "image" | "url" | "asset_ref" | "select";
  required: boolean;
  placeholder?: string;
  options?: string[];
};

export type ClarificationPayload = {
  runId: string;
  title: string;
  prompt: string;
  questions: ClarificationQuestion[];
  quickReplies?: string[];
};

export type WorkflowStepRecord = {
  id: string;
  runId: string;
  stepIndex: number;
  stepKey: string;
  title: string;
  status: WorkflowStepStatus;
  inputPayload: Record<string, unknown>;
  outputPayload: {
    summary?: string;
    text?: string;
    artifacts?: Snapshot["artifacts"];
    registeredAssets?: Array<{ id: string; handle: string; assetType: ProjectAssetType; storageUrl: string }>;
    clarification?: ClarificationPayload;
    [key: string]: unknown;
  };
  createdAt: string;
  updatedAt: string;
};

export type WorkflowRunRecord = {
  id: string;
  projectId: string;
  turnKey: string | null;
  templateId: string | null;
  templateTitle?: string | null;
  status: WorkflowRunStatus;
  resolvedInputs: Record<string, unknown>;
  currentStepIndex: number;
  steps: WorkflowStepRecord[];
  createdAt: string;
  updatedAt: string;
};

export type WorkflowStreamEvent =
  | { type: "workflow_run"; run: WorkflowRunRecord }
  | { type: "step_started"; runId: string; step: WorkflowStepRecord }
  | { type: "step_completed"; runId: string; step: WorkflowStepRecord; newAssets?: ProjectAsset[] }
  | { type: "clarification_needed"; runId: string; step?: WorkflowStepRecord; clarification: ClarificationPayload }
  | { type: "snapshot"; snapshot: Snapshot }
  | {
      type: "credits_updated";
      credits: number;
      deducted: number;
      modelName: string;
      breakdown: string;
    }
  | { type: "final_output"; runId: string; run: WorkflowRunRecord; steps: WorkflowStepRecord[]; assets: ProjectAsset[]; snapshot?: Snapshot }
  | { type: "error"; error: string };

export const BUILTIN_IMAGE_TEMPLATES: AgentTemplate[] = [
  {
    id: "00000000-0000-4000-8000-000000000201",
    slug: "tpl-editorial-portrait",
    title: "Editorial Studio Portrait",
    category: "Portraits & Characters",
    description: "High-fashion magazine portrait with sculpted studio lighting, crisp skin texture, and shallow depth of field.",
    previewUrl: "/templates/tpl-editorial-portrait.jpg",
    tags: ["3:4", "Portrait", "Studio Light"],
    badge: "Portrait",
    gradient: "from-rose-950/90 via-pink-950/60 to-slate-950",
    icon: "camera",
    promptTemplate:
      "Editorial studio portrait photograph of {{subject}}, wearing {{wardrobe}}, lit by {{lighting_style}}, shot on 85mm f/1.4 lens against a {{backdrop_tone}} seamless backdrop, ultra-detailed skin and fabric textures.",
    variables: [
      { key: "subject", label: "Subject / @Character", placeholder: "e.g. a confident architect or @Arun", defaultValue: "a creative director with expressive eyes", required: true },
      { key: "wardrobe", label: "Wardrobe", placeholder: "e.g. tailored charcoal wool coat", defaultValue: "tailored olive linen blazer", required: false },
      { key: "lighting_style", label: "Lighting", placeholder: "sculpted softbox key with warm rim light", defaultValue: "sculpted softbox key with warm rim light", required: false },
      { key: "backdrop_tone", label: "Backdrop", placeholder: "textured warm charcoal", defaultValue: "textured warm charcoal", required: false },
    ],
    presetConfig: { aspectRatio: "3:4", style: "editorial-portrait" },
    isSystem: true,
    sortOrder: 10,
  },
  {
    id: "00000000-0000-4000-8000-000000000202",
    slug: "tpl-pixar-3d-character",
    title: "3D Stylized Character",
    category: "Portraits & Characters",
    description: "Expressive 3D animated film character render with soft subsurface scattering and charming storytelling props.",
    previewUrl: "/templates/tpl-pixar-3d-character.jpg",
    tags: ["1:1", "3D Render", "Character"],
    badge: "3D Character",
    gradient: "from-indigo-950/90 via-sky-950/60 to-slate-950",
    icon: "sparkles",
    promptTemplate:
      "Stylized 3D animated character render of {{character_concept}} in {{action_pose}}, set inside {{environment}}, soft Pixar-inspired cinematic lighting, rich tactile materials, shallow depth of field.",
    variables: [
      { key: "character_concept", label: "Character", placeholder: "e.g. a cute brass-and-ceramic garden robot", defaultValue: "a cute brass-and-ceramic garden robot", required: true },
      { key: "action_pose", label: "Action / Pose", placeholder: "e.g. watering glowing succulents", defaultValue: "watering glowing succulents", required: true },
      { key: "environment", label: "Setting", placeholder: "e.g. a sunlit glass greenhouse", defaultValue: "a sunlit glass greenhouse", required: false },
    ],
    presetConfig: { aspectRatio: "1:1", style: "stylized-3d" },
    isSystem: true,
    sortOrder: 20,
  },
  {
    id: "00000000-0000-4000-8000-000000000203",
    slug: "tpl-luxury-stone-product",
    title: "Luxury Stone Product Shot",
    category: "Product & E-Commerce",
    description: "Commercial hero product photograph staged on natural stone with water droplets and crisp studio reflections.",
    previewUrl: "/templates/tpl-luxury-stone-product.jpg",
    tags: ["1:1", "Commercial", "Product"],
    badge: "Product Photo",
    gradient: "from-cyan-950/90 via-indigo-950/60 to-slate-950",
    icon: "shopping",
    promptTemplate:
      "Commercial studio product photograph of {{product_name}} resting on {{surface_material}}, illuminated with {{lighting_style}}, subtle condensation droplets, crisp label legibility, clean negative space.",
    variables: [
      { key: "product_name", label: "Product / @Handle", placeholder: "e.g. frosted glass vitamin C serum bottle", defaultValue: "frosted glass vitamin C serum bottle", required: true },
      { key: "surface_material", label: "Surface Material", placeholder: "travertine and dark basalt stone", defaultValue: "travertine and dark basalt stone", required: false },
      { key: "lighting_style", label: "Lighting", placeholder: "crisp morning sunlight with softbox fill", defaultValue: "crisp morning sunlight with softbox fill", required: false },
    ],
    presetConfig: { aspectRatio: "1:1", style: "commercial-studio" },
    isSystem: true,
    sortOrder: 30,
  },
  {
    id: "00000000-0000-4000-8000-000000000204",
    slug: "tpl-sneaker-floating-ad",
    title: "Dynamic Floating Product",
    category: "Product & E-Commerce",
    description: "High-energy suspended product shot with dramatic rim lighting, atmospheric mist, and droplet accents.",
    previewUrl: "/templates/tpl-sneaker-floating-ad.jpg",
    tags: ["3:4", "Hero Shot", "Rim Light"],
    badge: "Studio Hero",
    gradient: "from-teal-950/90 via-cyan-950/70 to-slate-950",
    icon: "shopping",
    promptTemplate:
      "Dynamic floating commercial product photograph of {{product_name}} suspended mid-air with {{accent_lighting}} rim lighting, {{dynamic_elements}}, ultra-sharp texture against a {{background_mood}} backdrop.",
    variables: [
      { key: "product_name", label: "Product", placeholder: "e.g. futuristic carbon-knit running sneaker", defaultValue: "futuristic carbon-knit running sneaker", required: true },
      { key: "accent_lighting", label: "Rim Light Color", placeholder: "cyan and violet", defaultValue: "cyan and violet", required: false },
      { key: "dynamic_elements", label: "Dynamic FX", placeholder: "crisp suspended water droplets", defaultValue: "crisp suspended water droplets", required: false },
      { key: "background_mood", label: "Backdrop", placeholder: "matte dark slate studio", defaultValue: "matte dark slate studio", required: false },
    ],
    presetConfig: { aspectRatio: "3:4", style: "dynamic-product" },
    isSystem: true,
    sortOrder: 40,
  },
  {
    id: "00000000-0000-4000-8000-000000000205",
    slug: "tpl-minimal-brand-logo",
    title: "Modern Vector Brand Logo",
    category: "Logos & Posters",
    description: "Clean scalable flat vector logo and brand mark with balanced geometry and crisp rendered typography.",
    previewUrl: "/templates/tpl-minimal-brand-logo.jpg",
    tags: ["1:1", "Vector", "Typography"],
    badge: "Logo Design",
    gradient: "from-emerald-950/90 via-teal-950/60 to-slate-950",
    icon: "palette",
    promptTemplate:
      "Minimalist flat vector logo design for a {{industry}} brand named '{{brand_name}}', incorporating {{symbol_motif}}, balanced geometric proportions, {{color_palette}} palette on a clean {{bg_color}} background, crisp typography.",
    variables: [
      { key: "brand_name", label: "Brand Name", placeholder: "e.g. Bean There", defaultValue: "Bean There", required: true },
      { key: "industry", label: "Industry / Vibe", placeholder: "e.g. specialty coffee shop", defaultValue: "specialty coffee shop", required: true },
      { key: "symbol_motif", label: "Icon Motif", placeholder: "e.g. minimalist coffee bean monogram", defaultValue: "minimalist coffee bean monogram", required: false },
      { key: "color_palette", label: "Colors", placeholder: "deep forest green and cream", defaultValue: "deep forest green and cream", required: false },
      { key: "bg_color", label: "Background", placeholder: "clean off-white", defaultValue: "clean off-white", required: false },
    ],
    presetConfig: { aspectRatio: "1:1", style: "flat-vector-logo", modelPreference: "openai/gpt-image-2" },
    isSystem: true,
    sortOrder: 50,
  },
  {
    id: "00000000-0000-4000-8000-000000000206",
    slug: "tpl-promo-poster-typography",
    title: "Bold Promotional Poster",
    category: "Logos & Posters",
    description: "Eye-catching graphic design poster with bold headline typography, vibrant color contrast, and clean layout.",
    previewUrl: "/templates/tpl-promo-poster-typography.jpg",
    tags: ["3:4", "Poster", "Typography"],
    badge: "Poster Art",
    gradient: "from-rose-950/90 via-fuchsia-950/60 to-slate-950",
    icon: "megaphone",
    promptTemplate:
      "High-impact graphic design promotional poster that clearly displays the headline '{{headline_text}}', featuring {{visual_subject}} in a {{color_theme}} palette, bold Swiss-inspired layout and crisp readable typography.",
    variables: [
      { key: "headline_text", label: "Headline Text", placeholder: "e.g. Summer Sale 50% Off", defaultValue: "Summer Sale 50% Off", required: true },
      { key: "visual_subject", label: "Hero Graphic", placeholder: "e.g. vibrant tropical botanicals", defaultValue: "vibrant tropical botanicals and geometric sun", required: true },
      { key: "color_theme", label: "Color Theme", placeholder: "coral, turquoise, and sunlit gold", defaultValue: "coral, turquoise, and sunlit gold", required: false },
    ],
    presetConfig: { aspectRatio: "3:4", style: "graphic-poster", modelPreference: "openai/gpt-image-2" },
    isSystem: true,
    sortOrder: 60,
  },
  {
    id: "00000000-0000-4000-8000-000000000207",
    slug: "tpl-handpainted-anime-art",
    title: "Hand-Painted Anime Scene",
    category: "Anime & 3D Art",
    description: "Luminous hand-painted anime illustration with volumetric sunbeams and lush environmental detail.",
    previewUrl: "/templates/tpl-handpainted-anime-art.jpg",
    tags: ["16:9", "Anime", "Illustration"],
    badge: "Anime Art",
    gradient: "from-fuchsia-950/90 via-violet-950/70 to-slate-950",
    icon: "sparkles",
    promptTemplate:
      "Lush hand-painted anime illustration of {{character_and_action}} in {{scenic_world}}, towering cumulus clouds, golden hour volumetric light rays, painterly watercolor textures and rich atmospheric depth.",
    variables: [
      { key: "character_and_action", label: "Subject & Action", placeholder: "e.g. a young traveler at a cliffside train stop", defaultValue: "a young traveler gazing from a hillside train stop", required: true },
      { key: "scenic_world", label: "World Setting", placeholder: "e.g. coastal cliffs overlooking a shimmering sea", defaultValue: "overgrown coastal cliffs overlooking a shimmering sea", required: true },
    ],
    presetConfig: { aspectRatio: "16:9", style: "handpainted-anime" },
    isSystem: true,
    sortOrder: 70,
  },
  {
    id: "00000000-0000-4000-8000-000000000208",
    slug: "tpl-isometric-3d-diorama",
    title: "Isometric 3D Diorama",
    category: "Anime & 3D Art",
    description: "Tactile miniature isometric 3D cutaway scene with matte clay, brushed glass, and soft ambient occlusion.",
    previewUrl: "/templates/tpl-isometric-3d-diorama.jpg",
    tags: ["1:1", "Isometric", "3D Diorama"],
    badge: "Isometric 3D",
    gradient: "from-sky-950/90 via-teal-950/60 to-slate-950",
    icon: "sparkles",
    promptTemplate:
      "Clean isometric 3D miniature diorama of {{scene_subject}}, crafted with {{material_finish}} textures, tiny storytelling details, soft global illumination against a clean {{backdrop_color}} studio background.",
    variables: [
      { key: "scene_subject", label: "Diorama Subject", placeholder: "e.g. a cozy nocturnal bookshop and rooftop garden", defaultValue: "a cozy nocturnal bookshop and rooftop garden", required: true },
      { key: "material_finish", label: "Material Style", placeholder: "matte clay and warm glowing glass", defaultValue: "matte clay and warm glowing glass", required: false },
      { key: "backdrop_color", label: "Backdrop", placeholder: "soft slate indigo", defaultValue: "soft slate indigo", required: false },
    ],
    presetConfig: { aspectRatio: "1:1", style: "isometric-diorama" },
    isSystem: true,
    sortOrder: 80,
  },
  {
    id: "00000000-0000-4000-8000-000000000209",
    slug: "tpl-cinematic-landscape",
    title: "Atmospheric Cabin & Landscape",
    category: "Scenes & Worlds",
    description: "Widescreen cinematic environment photograph with dramatic twilight color grading and rich atmospheric mist.",
    previewUrl: "/templates/tpl-cinematic-landscape.jpg",
    tags: ["16:9", "Landscape", "35mm Photo"],
    badge: "Environment",
    gradient: "from-sky-950/90 via-slate-900 to-indigo-950",
    icon: "film",
    promptTemplate:
      "Cinematic wide-angle photograph of {{location_subject}} during {{time_weather}}, warm interior glow contrasting cool atmospheric tones, shot on 35mm film with natural depth and crisp environmental realism.",
    variables: [
      { key: "location_subject", label: "Location / Architecture", placeholder: "e.g. a cozy timber cabin in a snowy pine forest", defaultValue: "a cozy timber cabin in a snowy pine forest", required: true },
      { key: "time_weather", label: "Time & Weather", placeholder: "dusk twilight with gentle snowfall", defaultValue: "dusk twilight with gentle snowfall", required: false },
    ],
    presetConfig: { aspectRatio: "16:9", style: "cinematic-photo" },
    isSystem: true,
    sortOrder: 90,
  },
  {
    id: "00000000-0000-4000-8000-000000000210",
    slug: "tpl-neon-cyberpunk-street",
    title: "Neon Rainy Street Photography",
    category: "Scenes & Worlds",
    description: "Moody urban night scene with glowing neon signage, wet asphalt reflections, and 35mm film grain.",
    previewUrl: "/templates/tpl-neon-cyberpunk-street.jpg",
    tags: ["16:9", "Night", "Cyberpunk"],
    badge: "Urban Night",
    gradient: "from-fuchsia-950/90 via-cyan-950/50 to-slate-950",
    icon: "wand",
    promptTemplate:
      "Atmospheric night street photograph of {{street_setting}} after heavy rain, glowing {{neon_colors}} neon reflections shimmering across wet asphalt, moody mist, subtle 35mm anamorphic lens flare.",
    variables: [
      { key: "street_setting", label: "Street / Subject", placeholder: "e.g. a narrow Tokyo side street with storefronts", defaultValue: "a narrow Tokyo side street with glowing storefronts", required: true },
      { key: "neon_colors", label: "Neon Palette", placeholder: "cyan and magenta", defaultValue: "cyan and magenta", required: false },
    ],
    presetConfig: { aspectRatio: "16:9", style: "neon-night" },
    isSystem: true,
    sortOrder: 100,
  },
  {
    id: "00000000-0000-4000-8000-000000000211",
    slug: "tpl-album-cover-surreal",
    title: "Surreal Cover Artwork",
    category: "Logos & Posters",
    description: "Dreamy high-concept album, book, or playlist cover image with striking minimalist symbolism.",
    previewUrl: "/templates/tpl-album-cover-surreal.jpg",
    tags: ["1:1", "Cover Art", "Surreal"],
    badge: "Cover Art",
    gradient: "from-violet-950/90 via-indigo-950/60 to-slate-950",
    icon: "music",
    promptTemplate:
      "Minimalist surreal cover artwork featuring {{focal_object}} in {{dreamscape_setting}}, {{color_mood}} palette, ultra-crisp fine-art composition with balanced negative space.",
    variables: [
      { key: "focal_object", label: "Focal Symbol", placeholder: "e.g. a chrome monolith reflecting twin moons", defaultValue: "a chrome monolith reflecting twin pastel moons", required: true },
      { key: "dreamscape_setting", label: "Dreamscape", placeholder: "e.g. a mirror-still twilight salt flat", defaultValue: "a mirror-still twilight desert salt flat", required: true },
      { key: "color_mood", label: "Color Mood", placeholder: "iridescent violet and teal", defaultValue: "iridescent violet and teal", required: false },
    ],
    presetConfig: { aspectRatio: "1:1", style: "surreal-cover" },
    isSystem: true,
    sortOrder: 110,
  },
  {
    id: "00000000-0000-4000-8000-000000000212",
    slug: "tpl-environment-restyle",
    title: "Golden Hour Photo Restyle",
    category: "Photo Restyle",
    description: "Keep your uploaded or @mentioned subject intact while transforming its background, lighting, and atmosphere.",
    previewUrl: "/templates/tpl-environment-restyle.jpg",
    tags: ["Continuity", "Relight", "@Asset"],
    badge: "Restyle",
    gradient: "from-emerald-950/90 via-cyan-950/50 to-slate-950",
    icon: "wand",
    promptTemplate:
      "Transform the environment around {{subject_ref}} into {{new_location}} at {{time_of_day}}, preserving exact subject identity, clothing, and textures while matching physically accurate edge lighting.",
    variables: [
      { key: "subject_ref", label: "Subject or @Handle", placeholder: "e.g. @HeroProduct or attached portrait", defaultValue: "the attached subject", required: true },
      { key: "new_location", label: "New Location", placeholder: "e.g. a sunlit rooftop terrace overlooking the sea", defaultValue: "a sunlit rooftop terrace overlooking the sea", required: true },
      { key: "time_of_day", label: "Time / Lighting", placeholder: "golden hour", defaultValue: "golden hour", required: false },
    ],
    presetConfig: { style: "continuity-relight" },
    isSystem: true,
    sortOrder: 120,
  },
];

export function sanitizeAssetHandle(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^@+/, "")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.slice(0, 32) || "Asset";
}

export function extractMentionHandles(text: string): string[] {
  const matches = text.matchAll(/@([A-Za-z0-9_-]{1,32})/g);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const h = m[1];
    if (h && !seen.has(h.toLowerCase())) {
      seen.add(h.toLowerCase());
      result.push(h);
    }
  }
  return result;
}

export function interpolateTemplate(
  template: AgentTemplate,
  variables: Record<string, string>,
): string {
  return template.promptTemplate.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const provided = variables[key]?.trim();
    if (provided) return provided;
    const def = template.variables.find((v) => v.key === key);
    return def?.defaultValue?.trim() || def?.placeholder || key;
  });
}
