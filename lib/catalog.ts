import type { Snapshot } from "@/lib/fal";

export type AttachmentItem = {
  url: string;
  kind: "image" | "video" | "url";
  name?: string;
  mime?: string;
};

export type StoredTurn = {
  key: string;
  prompt: string;
  imageUrl?: string;
  attachment?: AttachmentItem;
  snap?: Snapshot;
  error?: string;
};

export type RecentChat = {
  id: string;
  conversationId?: string;
  title: string;
  imageModel?: string;
  videoModel?: string;
  turns: StoredTurn[];
  updatedAt: number;
};

export type CatalogIcon =
  | "sparkles"
  | "film"
  | "megaphone"
  | "shopping"
  | "palette"
  | "wand"
  | "camera"
  | "music";

export type SkillItem = {
  id: string;
  title: string;
  category: string;
  description: string;
  badge: string;
  promptPrefix: string;
  starterPrompt: string;
  gradient: string;
  icon: CatalogIcon;
  isCustom?: boolean;
};

export type TemplateItem = {
  id: string;
  title: string;
  category: string;
  description: string;
  badge: string;
  prompt: string;
  gradient: string;
  icon: CatalogIcon;
};

export const CATEGORIES = [
  "All",
  "Story & Scene",
  "Video Ad",
  "UGC & Social",
  "Product & E-Commerce",
  "Logos & Design",
  "Creative Tools",
] as const;

export const SKILLS: SkillItem[] = [
  {
    id: "story-cinematic",
    title: "Cinematic Storyboard",
    category: "Story & Scene",
    description: "Build atmospheric multi-shot scenes with dramatic lighting and cohesive visual storytelling.",
    badge: "Story",
    promptPrefix: "Use cinematic framing, rich atmospheric lighting, and cohesive visual storytelling",
    starterPrompt: "A cozy cabin in a snowy forest at dusk, cinematic photo with warm window glow",
    gradient: "from-sky-950/90 via-indigo-950/70 to-slate-950",
    icon: "film",
  },
  {
    id: "anime-ghibli",
    title: "Stylized Anime & 3D",
    category: "Story & Scene",
    description: "Transform ideas into expressive hand-painted anime frames or polished 3D Pixar-style art.",
    badge: "Animation",
    promptPrefix: "Create an expressive stylized animation frame with rich color palette and depth",
    starterPrompt: "A cute robot watering plants in a sunlit greenhouse, stylized 3D animation",
    gradient: "from-fuchsia-950/90 via-violet-950/70 to-slate-950",
    icon: "sparkles",
  },
  {
    id: "video-ad-director",
    title: "Ad Creative Director",
    category: "Video Ad",
    description: "Craft high-converting product ad visuals with punchy focal composition and clean typography.",
    badge: "Ads",
    promptPrefix: "Design a high-impact commercial ad creative with clean focal composition",
    starterPrompt: "A bold summer promo poster that says 'Summer Sale 50% off' with vibrant tropical colors",
    gradient: "from-rose-950/90 via-pink-950/60 to-slate-950",
    icon: "megaphone",
  },
  {
    id: "ugc-creator",
    title: "UGC & Social Hook",
    category: "UGC & Social",
    description: "Generate authentic creator-style visuals and scroll-stopping social media thumbnails.",
    badge: "Social",
    promptPrefix: "Create an authentic, eye-catching social media visual with natural lifestyle lighting",
    starterPrompt: "Lifestyle unboxing shot of a sleek wireless headphone set on a sunlit wooden desk",
    gradient: "from-teal-950/90 via-emerald-950/60 to-slate-950",
    icon: "camera",
  },
  {
    id: "product-studio",
    title: "Product Studio Pro",
    category: "Product & E-Commerce",
    description: "Place products into editorial studio backdrops with crisp reflections and softbox shadows.",
    badge: "E-Commerce",
    promptPrefix: "Render a clean commercial studio product photograph with crisp lighting and reflections",
    starterPrompt: "Minimalist glass skincare serum bottle on wet volcanic stone with soft warm studio light",
    gradient: "from-cyan-950/90 via-sky-950/70 to-slate-950",
    icon: "shopping",
  },
  {
    id: "brand-logo",
    title: "Logo & Brand Identity",
    category: "Logos & Design",
    description: "Design crisp vector-inspired logos, monograms, and modern brand marks with accurate text.",
    badge: "Design",
    promptPrefix: "Design a clean, scalable brand mark with balanced geometry and crisp typography",
    starterPrompt: "Minimal flat vector logo for a specialty coffee shop called 'Bean There'",
    gradient: "from-emerald-950/90 via-teal-950/60 to-slate-950",
    icon: "palette",
  },
  {
    id: "photo-retouch",
    title: "Smart Photo Editor",
    category: "Creative Tools",
    description: "Restyle backgrounds, change outfits, or relight uploaded reference photos seamlessly.",
    badge: "Edit",
    promptPrefix: "Preserve the key subject while seamlessly applying the requested style and lighting edit",
    starterPrompt: "Attach a photo and ask to transform the background into a golden hour rooftop terrace",
    gradient: "from-indigo-950/90 via-blue-950/70 to-slate-950",
    icon: "wand",
  },
  {
    id: "music-cover",
    title: "Album & Music Visuals",
    category: "UGC & Social",
    description: "Create moody cover art, neon concert visuals, and rhythmic motion-ready frames.",
    badge: "Music",
    promptPrefix: "Create bold album-cover visual art with strong mood, contrast, and texture",
    starterPrompt: "Retro-futuristic synthwave vinyl cover art with chrome skyline reflecting neon sunset",
    gradient: "from-violet-950/90 via-purple-950/60 to-slate-950",
    icon: "music",
  },
];

export const TEMPLATES: TemplateItem[] = [
  {
    id: "tpl-cozy-cabin",
    title: "Snowy Forest Cabin",
    category: "Story & Scene",
    description: "Warm dusk cabin scene surrounded by snow-covered pines and cinematic atmosphere.",
    badge: "Story",
    prompt: "A cozy cabin in a snowy forest at dusk, cinematic photo",
    gradient: "from-sky-950/90 via-slate-900 to-indigo-950",
    icon: "film",
  },
  {
    id: "tpl-summer-poster",
    title: "Tropical Sale Poster",
    category: "Video Ad",
    description: "High-contrast promotional poster template with crisp headline typography.",
    badge: "Ad Poster",
    prompt: "A poster that says 'Summer Sale 50% off' with bright tropical colors",
    gradient: "from-rose-950/90 via-fuchsia-950/60 to-slate-950",
    icon: "megaphone",
  },
  {
    id: "tpl-coffee-logo",
    title: "Cafe Brand Logo",
    category: "Logos & Design",
    description: "Clean minimalist emblem ready for packaging, signage, and social avatars.",
    badge: "Logo",
    prompt: "Logo for a coffee shop called 'Bean There', minimal, flat",
    gradient: "from-emerald-950/90 via-cyan-950/50 to-slate-950",
    icon: "palette",
  },
  {
    id: "tpl-pixar-robot",
    title: "3D Robot Gardener",
    category: "Story & Scene",
    description: "Charming 3D character render with soft cinematic depth of field.",
    badge: "3D Style",
    prompt: "A cute robot watering plants, pixar style",
    gradient: "from-indigo-950/90 via-sky-950/60 to-slate-950",
    icon: "sparkles",
  },
  {
    id: "tpl-ugc-skincare",
    title: "UGC Beauty Showcase",
    category: "UGC & Social",
    description: "Editorial close-up product frame tailored for skincare and beauty campaigns.",
    badge: "UGC",
    prompt: "Aesthetic close-up of a frosted glass vitamin C serum bottle on travertine stone, morning sunlight shadows, editorial skincare photography",
    gradient: "from-pink-950/90 via-rose-950/50 to-slate-950",
    icon: "camera",
  },
  {
    id: "tpl-sneaker-drop",
    title: "Sneaker Launch Ad",
    category: "Product & E-Commerce",
    description: "Dynamic floating product shot with dramatic rim lighting and dark studio backdrop.",
    badge: "Product",
    prompt: "Futuristic running sneaker suspended mid-air with dramatic cyan and violet rim lighting, crisp droplets, dark studio commercial photography",
    gradient: "from-cyan-950/90 via-indigo-950/60 to-slate-950",
    icon: "shopping",
  },
  {
    id: "tpl-neon-cyber",
    title: "Neon Street Motion",
    category: "Creative Tools",
    description: "Rain-slicked cyberpunk alley scene ideal for short video loops and reels.",
    badge: "Motion",
    prompt: "Rainy Tokyo side street at night with glowing neon signs reflecting on wet asphalt, cinematic 35mm film grain, moody atmosphere",
    gradient: "from-fuchsia-950/90 via-cyan-950/50 to-slate-950",
    icon: "wand",
  },
  {
    id: "tpl-music-visualizer",
    title: "Synthwave Cover Art",
    category: "UGC & Social",
    description: "Vibrant retro-electronic visual built for music promos and visualizers.",
    badge: "Music",
    prompt: "Minimalist surreal desert monolith under twin pastel moons, dreamy synthwave album art, ultra crisp detail",
    gradient: "from-violet-950/90 via-indigo-950/60 to-slate-950",
    icon: "music",
  },
];

export type DbStatus = {
  loaded: boolean;
  configured: boolean;
  error?: string;
};

const MAX_RECENTS = 25;
const EMPTY_RECENTS: RecentChat[] = [];
const EMPTY_SKILLS: SkillItem[] = [];
const INITIAL_DB_STATUS: DbStatus = { loaded: false, configured: false };

let cachedRecents: RecentChat[] = EMPTY_RECENTS;
const listeners = new Set<() => void>();

let cachedSkills: SkillItem[] = EMPTY_SKILLS;
const skillListeners = new Set<() => void>();

let cachedActiveChatId: string | undefined | null = null;
const activeChatListeners = new Set<() => void>();

let cachedDbStatus: DbStatus = INITIAL_DB_STATUS;
const dbStatusListeners = new Set<() => void>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeRecentChat(item: unknown): RecentChat | null {
  if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim()) return null;
  const rawTurns = Array.isArray(item.turns) ? item.turns : [];
  const turns: StoredTurn[] = rawTurns
    .filter((t): t is Record<string, unknown> => isRecord(t) && typeof t.key === "string" && typeof t.prompt === "string")
    .map((t) => {
      const rawSnap = isRecord(t.snap) ? t.snap : undefined;
      const snap = rawSnap
        ? ({
            ...rawSnap,
            operations: Array.isArray(rawSnap.operations) ? rawSnap.operations : [],
            artifacts: Array.isArray(rawSnap.artifacts) ? rawSnap.artifacts : [],
            pendingInputs: Array.isArray(rawSnap.pendingInputs) ? rawSnap.pendingInputs : [],
          } as StoredTurn["snap"])
        : undefined;
      return {
        key: t.key as string,
        prompt: t.prompt as string,
        imageUrl: typeof t.imageUrl === "string" ? t.imageUrl : undefined,
        attachment:
          isRecord(t.attachment) && typeof t.attachment.url === "string"
            ? (t.attachment as AttachmentItem)
            : undefined,
        snap,
        error: typeof t.error === "string" ? t.error : undefined,
      };
    });

  return {
    id: item.id,
    conversationId: typeof item.conversationId === "string" ? item.conversationId : undefined,
    title: typeof item.title === "string" && item.title.trim() ? item.title : "Untitled creation",
    imageModel: typeof item.imageModel === "string" ? item.imageModel : undefined,
    videoModel: typeof item.videoModel === "string" ? item.videoModel : undefined,
    turns,
    updatedAt: typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
  };
}

function normalizeSavedSkill(item: unknown): SkillItem | null {
  if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") return null;
  const promptText =
    typeof item.starterPrompt === "string"
      ? item.starterPrompt
      : typeof item.promptPrefix === "string"
        ? item.promptPrefix
        : "";
  if (!promptText) return null;
  return {
    id: item.id,
    title: item.title || "Custom Recipe",
    category: typeof item.category === "string" && item.category ? item.category : "Creative Tools",
    description: typeof item.description === "string" ? item.description : promptText,
    badge: typeof item.badge === "string" ? item.badge : "Saved",
    promptPrefix: typeof item.promptPrefix === "string" ? item.promptPrefix : promptText,
    starterPrompt: promptText,
    gradient:
      typeof item.gradient === "string" && item.gradient
        ? item.gradient
        : "from-teal-950/90 via-cyan-950/70 to-slate-950",
    icon: typeof item.icon === "string" ? (item.icon as CatalogIcon) : "sparkles",
    isCustom: Boolean(item.isCustom ?? true),
  };
}

function setDbStatus(next: DbStatus) {
  cachedDbStatus = next;
  dbStatusListeners.forEach((l) => l());
}

export function subscribeDbStatus(listener: () => void) {
  dbStatusListeners.add(listener);
  return () => {
    dbStatusListeners.delete(listener);
  };
}

export function getDbStatusSnapshot(): DbStatus {
  return cachedDbStatus;
}

export function getDbStatusServerSnapshot(): DbStatus {
  return INITIAL_DB_STATUS;
}

function setRecentsState(next: RecentChat[]) {
  cachedRecents = next.slice(0, MAX_RECENTS);
  listeners.forEach((l) => l());
}

function setSkillsState(next: SkillItem[]) {
  cachedSkills = next;
  skillListeners.forEach((l) => l());
}

// Coalesced per-chat sync to Supabase so rapid streaming ticks never race out of order
const queuedChatPayloads = new Map<string, RecentChat>();
const inFlightChatSyncs = new Set<string>();

async function flushChatToSupabase(chatId: string) {
  if (typeof window === "undefined" || inFlightChatSyncs.has(chatId)) return;
  inFlightChatSyncs.add(chatId);
  try {
    while (queuedChatPayloads.has(chatId)) {
      const payload = queuedChatPayloads.get(chatId)!;
      queuedChatPayloads.delete(chatId);
      const res = await fetch("/api/db/chats", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const msg = await res.json().catch(() => null);
        setDbStatus({
          loaded: true,
          configured: cachedDbStatus.configured,
          error: msg?.error ?? "Failed to sync chat to Supabase.",
        });
      }
    }
  } catch {
    // Ignore transient network errors while streaming
  } finally {
    inFlightChatSyncs.delete(chatId);
    if (queuedChatPayloads.has(chatId)) {
      void flushChatToSupabase(chatId);
    }
  }
}

export async function loadFromSupabase() {
  if (typeof window === "undefined") return;
  try {
    const [chatsRes, skillsRes] = await Promise.all([
      fetch("/api/db/chats"),
      fetch("/api/db/skills"),
    ]);

    const chatsData = await chatsRes.json().catch(() => null);
    const skillsData = await skillsRes.json().catch(() => null);

    const configured = Boolean(chatsData?.configured ?? skillsData?.configured);
    const error = chatsData?.error || skillsData?.error;

    if (Array.isArray(chatsData?.chats)) {
      const remoteChats = chatsData.chats
        .map(normalizeRecentChat)
        .filter((c: RecentChat | null): c is RecentChat => c !== null);
      // Merge with any in-session chats created before hydration finished
      const byId = new Map<string, RecentChat>();
      for (const c of remoteChats) byId.set(c.id, c);
      for (const c of cachedRecents) byId.set(c.id, c);
      const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      setRecentsState(merged);
    }

    if (Array.isArray(skillsData?.skills)) {
      const remoteSkills = skillsData.skills
        .map(normalizeSavedSkill)
        .filter((s: SkillItem | null): s is SkillItem => s !== null);
      const byId = new Map<string, SkillItem>();
      for (const s of cachedSkills) byId.set(s.id, s);
      for (const s of remoteSkills) {
        if (!byId.has(s.id)) byId.set(s.id, s);
      }
      setSkillsState(Array.from(byId.values()));
    }

    setDbStatus({ loaded: true, configured, error });
  } catch (err) {
    setDbStatus({
      loaded: true,
      configured: false,
      error: err instanceof Error ? err.message : "Could not reach Supabase API.",
    });
  }
}

export function subscribeRecents(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRecentsSnapshot(): RecentChat[] {
  return cachedRecents;
}

export function getRecentsServerSnapshot(): RecentChat[] {
  return EMPTY_RECENTS;
}

export function upsertRecent(chat: RecentChat) {
  const prev = getRecentsSnapshot();
  const idx = prev.findIndex((c) => c.id === chat.id);
  const next =
    idx === -1
      ? [chat, ...prev]
      : prev.map((c, i) => (i === idx ? chat : c)).sort((a, b) => b.updatedAt - a.updatedAt);
  setRecentsState(next);
  queuedChatPayloads.set(chat.id, chat);
  void flushChatToSupabase(chat.id);
}

export function removeRecent(id: string) {
  queuedChatPayloads.delete(id);
  setRecentsState(getRecentsSnapshot().filter((c) => c.id !== id));
  if (typeof window !== "undefined") {
    void fetch(`/api/db/chats/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  }
}

export function subscribeSavedSkills(listener: () => void) {
  skillListeners.add(listener);
  return () => {
    skillListeners.delete(listener);
  };
}

export function getSavedSkillsSnapshot(): SkillItem[] {
  return cachedSkills;
}

export function getSavedSkillsServerSnapshot(): SkillItem[] {
  return EMPTY_SKILLS;
}

export function saveCustomSkill(input: {
  title: string;
  category: string;
  prompt: string;
  description?: string;
}) {
  const cleanTitle = input.title.trim() || "Custom Recipe";
  const cleanPrompt = input.prompt.trim();
  const skill: SkillItem = {
    id: `custom-${crypto.randomUUID()}`,
    title: cleanTitle,
    category: input.category || "Creative Tools",
    description: input.description?.trim() || cleanPrompt,
    badge: "Saved",
    promptPrefix: cleanPrompt,
    starterPrompt: cleanPrompt,
    gradient: "from-teal-950/90 via-cyan-950/70 to-slate-950",
    icon: "sparkles",
    isCustom: true,
  };
  setSkillsState([skill, ...getSavedSkillsSnapshot()]);
  if (typeof window !== "undefined") {
    void fetch("/api/db/skills", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(skill),
    }).catch(() => {});
  }
  return skill;
}

export function removeCustomSkill(id: string) {
  setSkillsState(getSavedSkillsSnapshot().filter((s) => s.id !== id));
  if (typeof window !== "undefined") {
    void fetch(`/api/db/skills/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  }
}

export function subscribeActiveChatId(listener: () => void) {
  activeChatListeners.add(listener);
  return () => {
    activeChatListeners.delete(listener);
  };
}

export function getActiveChatIdSnapshot(): string | undefined {
  if (cachedActiveChatId === null) {
    if (typeof window === "undefined") return undefined;
    try {
      const param = new URLSearchParams(window.location.search).get("chat")?.trim();
      cachedActiveChatId = param || undefined;
    } catch {
      cachedActiveChatId = undefined;
    }
  }
  return cachedActiveChatId;
}

export function getActiveChatIdServerSnapshot(): string | undefined {
  return undefined;
}

export function setStoredActiveChatId(id: string | undefined) {
  cachedActiveChatId = id;
  if (typeof window !== "undefined") {
    try {
      const url = new URL(window.location.href);
      if (id) {
        url.searchParams.set("chat", id);
      } else {
        url.searchParams.delete("chat");
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch {
      // Ignore history errors
    }
  }
  activeChatListeners.forEach((l) => l());
}
