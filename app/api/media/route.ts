import { getSessionFromCookies } from "@/lib/auth";
import { listUserMediaAssets } from "@/lib/media-storage";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Authentication required." }, { status: 401 });
  }

  const all = await listUserMediaAssets(session.id);
  const uploaded = all.filter((item) => item.source === "upload");
  const generated = all.filter((item) => item.source === "generated");

  return Response.json(
    { uploaded, generated, all },
    { headers: { "Cache-Control": "no-store" } },
  );
}
