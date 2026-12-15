import { getSessionFromCookies, getUserCreditsBalance } from "@/lib/auth";
import { getSupabaseServerClient } from "@/lib/supabase";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const credits = await getUserCreditsBalance(session.id, session.email);
  const supabase = getSupabaseServerClient();
  let transactions: unknown[] = [];

  if (supabase) {
    try {
      const { data } = await supabase
        .from("credit_transactions")
        .select("id, amount, package_name, price_usd, balance_after, created_at")
        .eq("user_id", session.id)
        .order("created_at", { ascending: false })
        .limit(10);
      if (Array.isArray(data)) transactions = data;
    } catch {
      // Ignore if table not yet migrated
    }
  }

  return Response.json({ credits, transactions });
}

export async function POST() {
  return Response.json(
    {
      error: "Direct credit top-ups are disabled. Complete payment through Razorpay Checkout first.",
    },
    { status: 403 },
  );
}
