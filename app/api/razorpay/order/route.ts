import { getSessionFromCookies } from "@/lib/auth";
import {
  type BillingCycle,
  createRazorpayOrder,
  getRazorpayConfig,
  isRazorpayConfigured,
  resolvePlanSelection,
} from "@/lib/razorpay";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Please log in before purchasing credits." }, { status: 401 });
  }

  if (!isRazorpayConfigured()) {
    return Response.json(
      {
        error:
          "Razorpay is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env.local and restart the server.",
        missingRazorpayKey: true,
      },
      { status: 503 },
    );
  }

  const body = (await req.json()) as {
    planId?: string;
    billingCycle?: BillingCycle;
    customAmount?: number;
  };

  const plan = resolvePlanSelection({
    planId: body.planId,
    billingCycle: body.billingCycle,
    customAmount: body.customAmount,
  });

  if (!plan) {
    return Response.json({ error: "Invalid plan or credit amount selected." }, { status: 400 });
  }

  try {
    const order = await createRazorpayOrder({
      userId: session.id,
      email: session.email,
      plan,
    });
    const { keyId } = getRazorpayConfig();

    return Response.json({
      keyId,
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      planName: plan.name,
      credits: plan.credits,
      userEmail: session.email,
      userName: session.name || session.email.split("@")[0],
    });
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Could not create Razorpay payment order.",
      },
      { status: 502 },
    );
  }
}
