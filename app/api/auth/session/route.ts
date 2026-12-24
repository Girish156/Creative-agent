import { getSessionFromCookies, getUserCreditsBalance } from "@/lib/auth";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }

  const credits = await getUserCreditsBalance(session.id, session.email);
  return Response.json(
    {
      user: {
        id: session.id,
        email: session.email,
        name: session.name,
        provider: session.provider,
        credits,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
