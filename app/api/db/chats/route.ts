import {
  getSessionFromCookies,
  getUserOwnedChatIds,
  isMissingUserIdColumnError,
  recordUserOwnedChatId,
} from "@/lib/auth";
import { getSupabaseServerClient, type ChatRow, type ChatTurnRow } from "@/lib/supabase";
import { listWorkflowRunsForProject } from "@/lib/db-workflows";
import type { RecentChat, StoredTurn } from "@/lib/catalog";
import type { WorkflowRunRecord } from "@/lib/templates-types";

type ChatPayload = {
  id?: string;
  conversationId?: string;
  title?: string;
  imageModel?: string;
  videoModel?: string;
  updatedAt?: number;
  turns?: StoredTurn[];
};

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ configured: true, chats: [] });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, chats: [] });
  }

  try {
    let chatRows: unknown[] | null = null;
    let chatError: { code?: string; message: string } | null = null;

    const scopedRes = await supabase
      .from("chats")
      .select("id, user_id, conversation_id, title, image_model, video_model, created_at, updated_at")
      .eq("user_id", session.id)
      .order("updated_at", { ascending: false })
      .limit(25);

    chatRows = scopedRes.data;
    chatError = scopedRes.error;

    if (chatError && isMissingUserIdColumnError(chatError)) {
      const ownedIds = await getUserOwnedChatIds(session.id);
      if (ownedIds.length === 0) {
        return Response.json({ configured: true, chats: [] });
      }
      const fallbackRes = await supabase
        .from("chats")
        .select("id, conversation_id, title, image_model, video_model, created_at, updated_at")
        .in("id", ownedIds)
        .order("updated_at", { ascending: false })
        .limit(25);
      chatRows = fallbackRes.data;
      chatError = fallbackRes.error;
    }

    if (chatError) {
      return Response.json({ configured: true, chats: [], error: chatError.message }, { status: 500 });
    }

    const typedChats = (chatRows ?? []) as ChatRow[];
    if (typedChats.length === 0) {
      return Response.json({ configured: true, chats: [] });
    }

    const chatIds = typedChats.map((c) => c.id);
    const { data: turnRows, error: turnError } = await supabase
      .from("chat_turns")
      .select("key, chat_id, position, prompt, image_url, attachment, snap, error")
      .in("chat_id", chatIds)
      .order("position", { ascending: true });

    if (turnError) {
      return Response.json({ configured: true, chats: [], error: turnError.message }, { status: 500 });
    }

    const runsList = await Promise.all(chatIds.map((id) => listWorkflowRunsForProject(id)));
    const runsByChatAndTurn = new Map<string, WorkflowRunRecord>();
    for (const runs of runsList) {
      for (const r of runs) {
        if (r.turnKey) {
          runsByChatAndTurn.set(`${r.projectId}:${r.turnKey}`, r);
        }
      }
    }

    const turnsByChat = new Map<string, StoredTurn[]>();
    for (const row of (turnRows ?? []) as ChatTurnRow[]) {
      const list = turnsByChat.get(row.chat_id) ?? [];
      list.push({
        key: row.key,
        prompt: row.prompt,
        imageUrl: row.image_url ?? undefined,
        attachment: (row.attachment as StoredTurn["attachment"]) ?? undefined,
        snap: (row.snap as StoredTurn["snap"]) ?? undefined,
        workflowRun: runsByChatAndTurn.get(`${row.chat_id}:${row.key}`),
        error: row.error ?? undefined,
      });
      turnsByChat.set(row.chat_id, list);
    }

    const chats: RecentChat[] = typedChats.map((c) => ({
      id: c.id,
      conversationId: c.conversation_id ?? undefined,
      title: c.title || "Untitled creation",
      imageModel: c.image_model ?? undefined,
      videoModel: c.video_model ?? undefined,
      turns: turnsByChat.get(c.id) ?? [],
      updatedAt: Date.parse(c.updated_at) || Date.now(),
    }));

    return Response.json({ configured: true, chats });
  } catch (err) {
    return Response.json(
      { configured: true, chats: [], error: err instanceof Error ? err.message : "Failed to load chats." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Please log in to save chats." }, { status: 401 });
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, ok: false }, { status: 200 });
  }

  try {
    const body = (await req.json()) as ChatPayload;
    const chatId = typeof body.id === "string" ? body.id.trim() : "";
    if (!chatId) {
      return Response.json({ error: "Chat id is required." }, { status: 400 });
    }

    const nowIso = new Date(
      typeof body.updatedAt === "number" && Number.isFinite(body.updatedAt) ? body.updatedAt : Date.now(),
    ).toISOString();

    const { data: existingRow, error: existingErr } = await supabase
      .from("chats")
      .select("id, user_id")
      .eq("id", chatId)
      .maybeSingle();

    if (!existingErr && existingRow) {
      const ownerId = (existingRow as { user_id?: string | null }).user_id;
      if (ownerId && ownerId !== session.id) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      if (!ownerId) {
        const ownedIds = await getUserOwnedChatIds(session.id);
        if (!ownedIds.includes(chatId)) {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
      }
    }

    const basePayload = {
      id: chatId,
      conversation_id: body.conversationId ?? null,
      title: (body.title ?? "").trim() || "Untitled creation",
      image_model: body.imageModel ?? null,
      video_model: body.videoModel ?? null,
      updated_at: nowIso,
    };

    let { error: chatError } = await supabase
      .from("chats")
      .upsert({ ...basePayload, user_id: session.id }, { onConflict: "id" });

    if (chatError && isMissingUserIdColumnError(chatError)) {
      const { data: legacyExisting } = await supabase
        .from("chats")
        .select("id")
        .eq("id", chatId)
        .maybeSingle();
      if (legacyExisting) {
        const ownedIds = await getUserOwnedChatIds(session.id);
        if (!ownedIds.includes(chatId)) {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
      }
      const retry = await supabase.from("chats").upsert(basePayload, { onConflict: "id" });
      chatError = retry.error;
    }

    if (chatError) {
      return Response.json({ error: chatError.message }, { status: 500 });
    }

    await recordUserOwnedChatId(session.id, chatId);

    const turns = Array.isArray(body.turns) ? body.turns : [];
    const currentKeys = new Set(turns.map((t) => t.key).filter(Boolean));

    const { data: existingTurnRows } = await supabase
      .from("chat_turns")
      .select("key, snap, error")
      .eq("chat_id", chatId);

    const existingTurnByKey = new Map<
      string,
      { snap: Record<string, unknown> | null; error: string | null }
    >();
    for (const r of (existingTurnRows ?? []) as Array<{
      key: string;
      snap: Record<string, unknown> | null;
      error: string | null;
    }>) {
      existingTurnByKey.set(r.key, { snap: r.snap ?? null, error: r.error ?? null });
    }

    const staleKeys = Array.from(existingTurnByKey.keys()).filter((k) => !currentKeys.has(k));

    if (staleKeys.length > 0) {
      await supabase.from("chat_turns").delete().eq("chat_id", chatId).in("key", staleKeys);
    }

    if (turns.length > 0) {
      const rows = turns.map((t, idx) => {
        const existing = existingTurnByKey.get(t.key);
        const existingPhase = (existing?.snap as { phase?: string } | null)?.phase;
        const incomingPhase = (t.snap as { phase?: string } | undefined)?.phase;
        const keepServerFinished =
          existingPhase === "finished" && incomingPhase !== "finished";

        return {
          key: t.key,
          chat_id: chatId,
          position: idx,
          prompt: t.prompt,
          image_url: t.imageUrl ?? null,
          attachment: t.attachment ?? null,
          snap: keepServerFinished ? existing?.snap : (t.snap ?? null),
          error: keepServerFinished ? existing?.error : (t.error ?? null),
          updated_at: nowIso,
        };
      });

      const { error: turnsError } = await supabase.from("chat_turns").upsert(rows, { onConflict: "key" });
      if (turnsError) {
        return Response.json({ error: turnsError.message }, { status: 500 });
      }
    }

    return Response.json({ configured: true, ok: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to save chat." },
      { status: 500 },
    );
  }
}
