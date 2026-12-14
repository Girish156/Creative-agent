import { fal } from "@/lib/fal";

export async function GET() {
  if (!process.env.FAL_KEY?.trim()) {
    return Response.json({ conversations: [] });
  }
  try {
    const page = await fal.agent.conversations.list({ limit: 25 });
    const conversations = page.data.map((c) => ({
      id: c.id,
      conversationId: c.id,
      title: c.title?.trim() || "Untitled conversation",
    }));
    return Response.json({ conversations });
  } catch {
    return Response.json({ conversations: [] });
  }
}
