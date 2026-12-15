import {
  fetchRazorpayOrder,
  fetchRazorpayPayment,
  fulfillRazorpayPayment,
  getRazorpayConfig,
  type RazorpayPayment,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";

export async function POST(req: Request) {
  const { webhookSecret } = getRazorpayConfig();
  const rawBody = await req.text();

  if (!webhookSecret) {
    return Response.json(
      { error: "RAZORPAY_WEBHOOK_SECRET is not configured." },
      { status: 503 },
    );
  }

  const sigHeader = req.headers.get("x-razorpay-signature");
  if (!verifyRazorpayWebhookSignature(rawBody, sigHeader, webhookSecret)) {
    return Response.json({ error: "Invalid Razorpay webhook signature." }, { status: 400 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: RazorpayPayment };
      order?: { entity?: { id?: string } };
    };
  };
  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return Response.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  if (event.event === "payment.captured" || event.event === "order.paid") {
    const paymentEntity = event.payload?.payment?.entity;
    const paymentId = paymentEntity?.id;
    const orderId = paymentEntity?.order_id || event.payload?.order?.entity?.id;

    if (paymentId && orderId) {
      try {
        const [order, payment] = await Promise.all([
          fetchRazorpayOrder(orderId),
          fetchRazorpayPayment(paymentId),
        ]);
        await fulfillRazorpayPayment({ order, payment });
      } catch (err) {
        return Response.json(
          { error: err instanceof Error ? err.message : "Failed to fulfill Razorpay webhook." },
          { status: 500 },
        );
      }
    }
  }

  return Response.json({ received: true });
}
