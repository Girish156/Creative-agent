import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type ChatRow = {
  id: string;
  conversation_id: string | null;
  title: string;
  image_model: string | null;
  video_model: string | null;
  created_at: string;
  updated_at: string;
};

export type ChatTurnRow = {
  key: string;
  chat_id: string;
  position: number;
  prompt: string;
  image_url: string | null;
  attachment: unknown;
  snap: unknown;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type SavedSkillRow = {
  id: string;
  title: string;
  category: string;
  description: string;
  badge: string;
  prompt_prefix: string;
  starter_prompt: string;
  gradient: string;
  icon: string;
  created_at: string;
};

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const dashMatch = trimmed.match(/^https?:\/\/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dashMatch) {
    return `https://${dashMatch[1]}.supabase.co`;
  }
  return trimmed;
}

export function getSupabaseConfig() {
  const rawUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const url = normalizeSupabaseUrl(rawUrl);
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SECRET_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
    ""
  ).trim();
  return { url, key, configured: Boolean(url && key) };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig().configured;
}

export function getSupabaseServerClient(): SupabaseClient | null {
  const { url, key, configured } = getSupabaseConfig();
  if (!configured) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
