import { getSupabaseServerClient, type ChatRow, type ChatTurnRow } from "@/lib/supabase";
import type { RecentChat, StoredTurn } from "@/lib/catalog";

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
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, chats: [] });
  }

  try {
    const { data: chatRows, error: chatError } = await supabase
      .from("chats")
      .select("id, conversation_id, title, image_model, video_model, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(25);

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

    const turnsByChat = new Map<string, StoredTurn[]>();
    for (const row of (turnRows ?? []) as ChatTurnRow[]) {
      const list = turnsByChat.get(row.chat_id) ?? [];
      list.push({
        key: row.key,
        prompt: row.prompt,
        imageUrl: row.image_url ?? undefined,
        attachment: (row.attachment as StoredTurn["attachment"]) ?? undefined,
        snap: (row.snap as StoredTurn["snap"]) ?? undefined,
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

    const { error: chatError } = await supabase.from("chats").upsert(
      {
        id: chatId,
        conversation_id: body.conversationId ?? null,
        title: (body.title ?? "").trim() || "Untitled creation",
        image_model: body.imageModel ?? null,
        video_model: body.videoModel ?? null,
        updated_at: nowIso,
      },
      { onConflict: "id" },
    );

    if (chatError) {
      return Response.json({ error: chatError.message }, { status: 500 });
    }

    const turns = Array.isArray(body.turns) ? body.turns : [];
    const currentKeys = new Set(turns.map((t) => t.key).filter(Boolean));

    const { data: existingTurnRows } = await supabase
      .from("chat_turns")
      .select("key")
      .eq("chat_id", chatId);

    const staleKeys = ((existingTurnRows ?? []) as Array<{ key: string }>)
      .map((r) => r.key)
      .filter((k) => !currentKeys.has(k));

    if (staleKeys.length > 0) {
      await supabase.from("chat_turns").delete().eq("chat_id", chatId).in("key", staleKeys);
    }

    if (turns.length > 0) {
      const rows = turns.map((t, idx) => ({
        key: t.key,
        chat_id: chatId,
        position: idx,
        prompt: t.prompt,
        image_url: t.imageUrl ?? null,
        attachment: t.attachment ?? null,
        snap: t.snap ?? null,
        error: t.error ?? null,
        updated_at: nowIso,
      }));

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
