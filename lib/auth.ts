import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseConfig, getSupabaseServerClient } from "@/lib/supabase";

export const SESSION_COOKIE_NAME = "creative_atelier_session";

export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  provider?: string;
  credits: number;
};

type SessionPayload = {
  id: string;
  email: string;
  name?: string;
  provider?: string;
  exp: number;
};

function getSigningSecret(): string {
  const { key } = getSupabaseConfig();
  return key || process.env.FAL_KEY || "creative-atelier-local-secret";
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const full: SessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 days
  };
  const encoded = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.id || !parsed.email || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

export function setSessionCookieHeader(token: string): string {
  const maxAge = 60 * 60 * 24 * 14;
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

function roundCredits(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export async function getUserCreditsBalance(userId: string, email?: string): Promise<number> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return 0;

  let sqlBalance: number | null = null;
  try {
    const { data, error } = await supabase
      .from("user_credits")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();

    if (!error && data) {
      sqlBalance = roundCredits(Number((data as { balance: number }).balance ?? 0));
    }

    if (!error && !data) {
      // Initialize credits row to 0 on first login
      const { data: inserted } = await supabase
        .from("user_credits")
        .upsert(
          { user_id: userId, email: email ?? null, balance: 0 },
          { onConflict: "user_id" },
        )
        .select("balance")
        .single();
      if (inserted) sqlBalance = roundCredits(Number((inserted as { balance: number }).balance ?? 0));
    }
  } catch {
    // Fall back to auth.users metadata if user_credits migration is not yet applied
  }

  try {
    const { data: adminUser } = await supabase.auth.admin.getUserById(userId);
    const rawMeta = adminUser?.user?.user_metadata?.credits;
    const metaCredits =
      typeof rawMeta === "number" && Number.isFinite(rawMeta) ? roundCredits(rawMeta) : null;

    if (sqlBalance !== null && metaCredits !== null) {
      // Preserve fractional balance stored in metadata if DB column is still integer
      return Math.abs(sqlBalance - metaCredits) < 1 ? metaCredits : sqlBalance;
    }
    if (sqlBalance !== null) return sqlBalance;
    if (metaCredits !== null) return metaCredits;
  } catch {
    if (sqlBalance !== null) return sqlBalance;
  }

  return 0;
}

export async function addUserCredits(params: {
  userId: string;
  email?: string;
  amount: number;
  packageName?: string;
  priceUsd?: number;
  priceInr?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  billingCycle?: string;
  responseId?: string;
}): Promise<number> {
  const current = await getUserCreditsBalance(params.userId, params.email);
  const delta = roundCredits(params.amount);
  const nextBalance = Math.max(0, roundCredits(current + delta));
  const supabase = getSupabaseServerClient();
  if (!supabase) return nextBalance;

  try {
    const { data: existingMeta } = await supabase.auth.admin.getUserById(params.userId);
    const prevSettled = Array.isArray(existingMeta?.user?.user_metadata?.settled_response_ids)
      ? (existingMeta.user.user_metadata.settled_response_ids as string[])
      : [];
    if (params.responseId && prevSettled.includes(params.responseId)) {
      return current;
    }

    const prevPayments = Array.isArray(
      existingMeta?.user?.user_metadata?.fulfilled_razorpay_payments,
    )
      ? (existingMeta.user.user_metadata.fulfilled_razorpay_payments as string[])
      : [];
    const nextPayments = params.razorpayPaymentId
      ? Array.from(new Set([...prevPayments, params.razorpayPaymentId])).slice(-50)
      : prevPayments;
    const nextSettled = params.responseId
      ? Array.from(new Set([...prevSettled, params.responseId])).slice(-100)
      : prevSettled;

    await supabase.auth.admin.updateUserById(params.userId, {
      user_metadata: {
        ...(existingMeta?.user?.user_metadata ?? {}),
        credits: nextBalance,
        ...(params.razorpayPaymentId ? { fulfilled_razorpay_payments: nextPayments } : {}),
        ...(params.responseId ? { settled_response_ids: nextSettled } : {}),
      },
    });
  } catch {
    // Non-fatal
  }

  try {
    let { error: upsertErr } = await supabase.from("user_credits").upsert(
      {
        user_id: params.userId,
        email: params.email ?? null,
        balance: nextBalance,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

    if (upsertErr && /integer/i.test(upsertErr.message)) {
      // Graceful fallback if integer -> numeric(12,2) migration wasn't run yet
      const intBalance = Math.max(0, Math.round(nextBalance));
      const retry = await supabase.from("user_credits").upsert(
        {
          user_id: params.userId,
          email: params.email ?? null,
          balance: intBalance,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
      upsertErr = retry.error;
    }

    if (!upsertErr) {
      const txPayload: Record<string, unknown> = {
        user_id: params.userId,
        amount: delta,
        package_name: params.packageName ?? "Credit Top-Up",
        price_usd: params.priceUsd ?? null,
        balance_after: nextBalance,
      };
      if (params.razorpayPaymentId) {
        txPayload.razorpay_order_id = params.razorpayOrderId ?? null;
        txPayload.razorpay_payment_id = params.razorpayPaymentId;
        txPayload.billing_cycle = params.billingCycle ?? "one_time";
        txPayload.payment_status = "paid";
        txPayload.price_inr = params.priceInr ?? null;
      }

      const { error: txErr } = await supabase.from("credit_transactions").insert(txPayload);
      if (txErr) {
        const intDelta = Math.round(delta);
        const intBal = Math.max(0, Math.round(nextBalance));
        await supabase.from("credit_transactions").insert({
          user_id: params.userId,
          amount: intDelta,
          package_name: params.packageName ?? "Credit Top-Up",
          price_usd: params.priceUsd ?? params.priceInr ?? null,
          balance_after: intBal,
        });
      }
    }
  } catch {
    // Table may not be migrated yet; user_metadata already persisted
  }

  return nextBalance;
}

export async function deductUserCredits(params: {
  userId: string;
  email?: string;
  amount: number;
  modelName: string;
  detail?: string;
  responseId?: string;
}): Promise<{ balance: number; deducted: number }> {
  const charge = Math.max(0, roundCredits(params.amount));
  if (charge <= 0) {
    const current = await getUserCreditsBalance(params.userId, params.email);
    return { balance: current, deducted: 0 };
  }

  const label = params.detail
    ? `Usage · ${params.modelName} (${params.detail})`
    : `Usage · ${params.modelName}`;

  const balance = await addUserCredits({
    userId: params.userId,
    email: params.email,
    amount: -charge,
    packageName: label,
    responseId: params.responseId,
  });

  return { balance, deducted: charge };
}

const MAX_OWNED_CHAT_IDS = 200;

export function isMissingUserIdColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === "42703" || /user_id/i.test(err.message ?? "");
}

export async function getUserOwnedChatIds(userId: string): Promise<string[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase || !userId) return [];
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    const raw = data?.user?.user_metadata?.owned_chat_ids;
    if (!Array.isArray(raw)) return [];
    return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  } catch {
    return [];
  }
}

export async function recordUserOwnedChatId(userId: string | null | undefined, chatId: string): Promise<void> {
  const cleanId = chatId.trim();
  if (!userId || !cleanId) return;
  const supabase = getSupabaseServerClient();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    const meta = data?.user?.user_metadata ?? {};
    const prev = Array.isArray(meta.owned_chat_ids)
      ? (meta.owned_chat_ids as unknown[]).filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    if (prev[0] === cleanId) return;
    const next = [cleanId, ...prev.filter((id) => id !== cleanId)].slice(0, MAX_OWNED_CHAT_IDS);
    await supabase.auth.admin.updateUserById(userId, {
      user_metadata: { ...meta, owned_chat_ids: next },
    });
  } catch {
    // Non-fatal
  }
}

export async function removeUserOwnedChatId(userId: string | null | undefined, chatId: string): Promise<void> {
  const cleanId = chatId.trim();
  if (!userId || !cleanId) return;
  const supabase = getSupabaseServerClient();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    const meta = data?.user?.user_metadata ?? {};
    const prev = Array.isArray(meta.owned_chat_ids)
      ? (meta.owned_chat_ids as unknown[]).filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
    if (!prev.includes(cleanId)) return;
    const next = prev.filter((id) => id !== cleanId);
    await supabase.auth.admin.updateUserById(userId, {
      user_metadata: { ...meta, owned_chat_ids: next },
    });
  } catch {
    // Non-fatal
  }
}

export async function getUserOwnedConversationIds(userId: string): Promise<Set<string>> {
  const owned = new Set<string>();
  const supabase = getSupabaseServerClient();
  if (!supabase || !userId) return owned;

  try {
    const { data, error } = await supabase
      .from("chats")
      .select("conversation_id")
      .eq("user_id", userId)
      .not("conversation_id", "is", null)
      .limit(200);

    if (!error) {
      for (const row of (data ?? []) as Array<{ conversation_id: string | null }>) {
        if (row.conversation_id) owned.add(row.conversation_id);
      }
      return owned;
    }

    if (isMissingUserIdColumnError(error)) {
      const chatIds = await getUserOwnedChatIds(userId);
      if (chatIds.length === 0) return owned;
      const { data: fallbackRows } = await supabase
        .from("chats")
        .select("conversation_id")
        .in("id", chatIds)
        .not("conversation_id", "is", null);
      for (const row of (fallbackRows ?? []) as Array<{ conversation_id: string | null }>) {
        if (row.conversation_id) owned.add(row.conversation_id);
      }
    }
  } catch {
    // Return empty set on failure so nothing leaks
  }
  return owned;
}
