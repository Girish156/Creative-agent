import { getSessionFromCookies, getUserOwnedConversationIds } from "@/lib/auth";
import { fal } from "@/lib/fal";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ conversations: [] });
  }

  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ conversations: [] });
  }
  try {
    const ownedConvIds = await getUserOwnedConversationIds(session.id);
    if (ownedConvIds.size === 0) {
      return Response.json({ conversations: [] });
    }
    const page = await fal.agent.conversations.list({ limit: 25 });
    const conversations = page.data
      .filter((c) => ownedConvIds.has(c.id))
      .map((c) => ({
        id: c.id,
        conversationId: c.id,
        title: c.title?.trim() || "Untitled conversation",
      }));
    return Response.json({ conversations });
  } catch {
    return Response.json({ conversations: [] });
  }
}
