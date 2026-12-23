import type { Snapshot } from "@/lib/fal";
import type { ClarificationPayload, WorkflowRunRecord } from "@/lib/templates-types";

export type AttachmentRole = "edit" | "reference";

export type AttachmentItem = {
  url: string;
  falUrl?: string;
  mediaId?: string;
  kind: "image" | "video" | "url";
  role?: AttachmentRole;
  name?: string;
  mime?: string;
};

export type StoredTurn = {
  key: string;
  prompt: string;
  imageUrl?: string;
  attachment?: AttachmentItem;
  snap?: Snapshot;
  workflowRun?: WorkflowRunRecord;
  clarification?: ClarificationPayload;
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

export type DbStatus = {
  loaded: boolean;
  configured: boolean;
  error?: string;
};

const MAX_RECENTS = 25;
const EMPTY_RECENTS: RecentChat[] = [];
const INITIAL_DB_STATUS: DbStatus = { loaded: false, configured: false };

let cachedRecents: RecentChat[] = EMPTY_RECENTS;
const listeners = new Set<() => void>();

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
        workflowRun: isRecord(t.workflowRun) ? (t.workflowRun as WorkflowRunRecord) : undefined,
        clarification: isRecord(t.clarification) ? (t.clarification as ClarificationPayload) : undefined,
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
    const chatsRes = await fetch("/api/db/chats");
    const chatsData = await chatsRes.json().catch(() => null);

    const configured = Boolean(chatsData?.configured);
    const error = chatsData?.error;

    if (Array.isArray(chatsData?.chats)) {
      const remoteChats = chatsData.chats
        .map(normalizeRecentChat)
        .filter((c: RecentChat | null): c is RecentChat => c !== null);
      const byId = new Map<string, RecentChat>();
      for (const c of remoteChats) byId.set(c.id, c);
      for (const c of cachedRecents) byId.set(c.id, c);
      const merged = Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
      setRecentsState(merged);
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

export function clearRecentsState() {
  queuedChatPayloads.clear();
  setRecentsState(EMPTY_RECENTS);
}

export function removeRecent(id: string) {
  queuedChatPayloads.delete(id);
  setRecentsState(getRecentsSnapshot().filter((c) => c.id !== id));
  if (typeof window !== "undefined") {
    void fetch(`/api/db/chats/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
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
