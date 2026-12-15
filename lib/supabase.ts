import dns from "node:dns";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Prefer IPv4 on networks with NAT64 IPv6 DNS (e.g. mobile hotspots) so server fetches don't hang
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore in non-Node runtimes
}

export type ChatRow = {
  id: string;
  user_id?: string | null;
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

export function hasSupabaseAdminKey(): boolean {
  const { key } = getSupabaseConfig();
  if (!key) return false;
  if (key.startsWith("sb_secret_")) return true;
  if (key.startsWith("sb_publishable_")) return false;
  const parts = key.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
        role?: string;
      };
      return payload.role === "service_role";
    } catch {
      return false;
    }
  }
  return false;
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
