import {
  getSessionFromCookies,
  getUserOwnedChatIds,
  isMissingUserIdColumnError,
  removeUserOwnedChatId,
} from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const supabase = getSupabaseServerClient();
  if (!supabase) {
    return Response.json({ configured: false, ok: false }, { status: 200 });
  }

  try {
    let { error } = await supabase
      .from("chats")
      .delete()
      .eq("id", id)
      .eq("user_id", session.id);

    if (error && isMissingUserIdColumnError(error)) {
      const ownedIds = await getUserOwnedChatIds(session.id);
      if (!ownedIds.includes(id)) {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      const retry = await supabase.from("chats").delete().eq("id", id);
      error = retry.error;
    }

    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
    await removeUserOwnedChatId(session.id, id);
    return Response.json({ configured: true, ok: true });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to delete chat." },
      { status: 500 },
    );
  }
}
