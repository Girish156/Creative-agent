import { clearSessionCookieHeader } from "@/lib/auth";

export async function POST() {
  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": clearSessionCookieHeader(),
        "Cache-Control": "no-store",
      },
    },
  );
}
