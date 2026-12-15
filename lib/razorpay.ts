import crypto from "node:crypto";
import { addUserCredits, getUserCreditsBalance } from "@/lib/auth";
import { resolvePlanSelection } from "@/lib/pricing";
import { getSupabaseServerClient } from "@/lib/supabase";

export * from "@/lib/pricing";

export function getRazorpayConfig() {
  const keyId = (
    process.env.RAZORPAY_KEY_ID ??
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ??
    ""
  ).trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? "").trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET ?? "").trim();
  return {
    keyId,
    keySecret,
    webhookSecret,
    configured: Boolean(keyId && keySecret),
  };
}

export function isRazorpayConfigured(): boolean {
  return getRazorpayConfig().configured;
}

function getRazorpayAuthHeader(): string {
  const { keyId, keySecret } = getRazorpayConfig();
  if (!keyId || !keySecret) {
    throw new Error(
      "Razorpay is not configured on the server (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).",
    );
  }
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
}

export type RazorpayOrder = {
  id: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt?: string;
  status: "created" | "attempted" | "paid";
  notes?: Record<string, string>;
};

export type RazorpayPayment = {
  id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  order_id: string | null;
  captured?: boolean;
  email?: string;
  notes?: Record<string, string>;
};

export async function createRazorpayOrder(params: {
  userId: string;
  email: string;
  plan: NonNullable<ReturnType<typeof resolvePlanSelection>>;
}): Promise<RazorpayOrder> {
  const amountPaise = Math.max(100, Math.round(params.plan.priceInr * 100));
  const shortUser = params.userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10);
  const receipt = `cr_${shortUser}_${Date.now().toString(36)}`.slice(0, 40);

  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: getRazorpayAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: "INR",
      receipt,
      payment_capture: 1,
      notes: {
        user_id: params.userId,
        email: params.email,
        plan_id: params.plan.planId,
        package_name: params.plan.name,
        billing_cycle: params.plan.cycle,
        credits_amount: String(params.plan.credits),
        price_inr: String(params.plan.priceInr),
      },
    }),
  });

  const data = (await res.json()) as RazorpayOrder & {
    error?: { description?: string; reason?: string };
  };
  if (!res.ok || !data?.id) {
    throw new Error(
      data?.error?.description || data?.error?.reason || "Could not create Razorpay order.",
    );
  }
  return data;
}

export async function fetchRazorpayOrder(orderId: string): Promise<RazorpayOrder> {
  const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
    headers: { Authorization: getRazorpayAuthHeader() },
    cache: "no-store",
  });
  const data = (await res.json()) as RazorpayOrder & {
    error?: { description?: string };
  };
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || "Could not retrieve Razorpay order.");
  }
  return data;
}

export async function fetchRazorpayPayment(paymentId: string): Promise<RazorpayPayment> {
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: { Authorization: getRazorpayAuthHeader() },
    cache: "no-store",
  });
  const data = (await res.json()) as RazorpayPayment & {
    error?: { description?: string };
  };
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || "Could not retrieve Razorpay payment.");
  }
  return data;
}

export async function captureRazorpayPayment(
  paymentId: string,
  amountPaise: number,
  currency = "INR",
): Promise<RazorpayPayment> {
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`,
    {
      method: "POST",
      headers: {
        Authorization: getRazorpayAuthHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: amountPaise, currency }),
    },
  );
  const data = (await res.json()) as RazorpayPayment & {
    error?: { description?: string };
  };
  if (!res.ok || !data?.id) {
    throw new Error(data?.error?.description || "Could not capture Razorpay payment.");
  }
  return data;
}

export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret || !params.orderId || !params.paymentId || !params.signature) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${params.orderId}|${params.paymentId}`, "utf8")
    .digest("hex");

  try {
    const a = Buffer.from(params.signature, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");
  try {
    const a = Buffer.from(signatureHeader, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

const fulfilledPaymentsInMemory = new Set<string>();

async function isRazorpayPaymentAlreadyFulfilled(
  paymentId: string,
  userId: string,
): Promise<boolean> {
  if (fulfilledPaymentsInMemory.has(paymentId)) return true;

  const supabase = getSupabaseServerClient();
  if (!supabase) return false;

  try {
    const { data, error } = await supabase
      .from("credit_transactions")
      .select("id")
      .eq("razorpay_payment_id", paymentId)
      .maybeSingle();
    if (!error && data) {
      fulfilledPaymentsInMemory.add(paymentId);
      return true;
    }
  } catch {
    // Column might not exist yet if 20261214000004 migration hasn't run
  }

  try {
    const { data: adminUser } = await supabase.auth.admin.getUserById(userId);
    const list = adminUser?.user?.user_metadata?.fulfilled_razorpay_payments;
    if (Array.isArray(list) && list.includes(paymentId)) {
      fulfilledPaymentsInMemory.add(paymentId);
      return true;
    }
  } catch {
    // Non-fatal
  }

  return false;
}

export async function fulfillRazorpayPayment(params: {
  order: RazorpayOrder;
  payment: RazorpayPayment;
}): Promise<{
  paid: boolean;
  credits: number;
  added: number;
  alreadyProcessed: boolean;
  packageName?: string;
}> {
  const { order } = params;
  let { payment } = params;

  const userId = order.notes?.user_id || payment.notes?.user_id || "";
  const email = order.notes?.email || payment.notes?.email || payment.email || undefined;
  const creditsAmount = Number(order.notes?.credits_amount ?? payment.notes?.credits_amount ?? 0);
  const packageName = order.notes?.package_name || "Razorpay Credit Purchase";
  const billingCycle = order.notes?.billing_cycle || "one_time";
  const priceInr = Number(order.notes?.price_inr ?? order.amount / 100);

  if (!userId || !Number.isFinite(creditsAmount) || creditsAmount <= 0) {
    throw new Error("Invalid Razorpay order metadata.");
  }

  if (payment.order_id && payment.order_id !== order.id) {
    throw new Error("Payment does not match the specified Razorpay order.");
  }

  if (payment.status === "authorized") {
    payment = await captureRazorpayPayment(payment.id, order.amount, order.currency || "INR");
  }

  // CRITICAL: Only grant credits when Razorpay confirms payment is captured
  if (payment.status !== "captured") {
    const current = await getUserCreditsBalance(userId, email);
    return {
      paid: false,
      credits: current,
      added: 0,
      alreadyProcessed: false,
      packageName,
    };
  }

  const already = await isRazorpayPaymentAlreadyFulfilled(payment.id, userId);
  if (already) {
    const current = await getUserCreditsBalance(userId, email);
    return {
      paid: true,
      credits: current,
      added: 0,
      alreadyProcessed: true,
      packageName,
    };
  }

  fulfilledPaymentsInMemory.add(payment.id);

  const nextBalance = await addUserCredits({
    userId,
    email,
    amount: creditsAmount,
    packageName,
    priceInr,
    razorpayOrderId: order.id,
    razorpayPaymentId: payment.id,
    billingCycle,
  });

  return {
    paid: true,
    credits: nextBalance,
    added: Math.round(creditsAmount),
    alreadyProcessed: false,
    packageName,
  };
}
