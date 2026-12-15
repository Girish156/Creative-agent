import { getSessionFromCookies } from "@/lib/auth";
import {
  fetchRazorpayOrder,
  fetchRazorpayPayment,
  fulfillRazorpayPayment,
  isRazorpayConfigured,
  verifyRazorpayCheckoutSignature,
} from "@/lib/razorpay";

export async function POST(req: Request) {
  const session = await getSessionFromCookies();
  if (!session) {
    return Response.json({ error: "Please log in to verify your payment." }, { status: 401 });
  }

  if (!isRazorpayConfigured()) {
    return Response.json({ error: "Razorpay is not configured on the server." }, { status: 503 });
  }

  const body = (await req.json()) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  const orderId = body.razorpay_order_id?.trim() ?? "";
  const paymentId = body.razorpay_payment_id?.trim() ?? "";
  const signature = body.razorpay_signature?.trim() ?? "";

  if (!orderId || !paymentId || !signature) {
    return Response.json(
      { error: "Incomplete Razorpay payment details. No credits were added." },
      { status: 400 },
    );
  }

  const signatureValid = verifyRazorpayCheckoutSignature({
    orderId,
    paymentId,
    signature,
  });

  if (!signatureValid) {
    return Response.json(
      { error: "Payment signature verification failed. No credits were added." },
      { status: 400 },
    );
  }

  try {
    const [order, payment] = await Promise.all([
      fetchRazorpayOrder(orderId),
      fetchRazorpayPayment(paymentId),
    ]);

    const ownerId = order.notes?.user_id || payment.notes?.user_id;
    if (ownerId && ownerId !== session.id) {
      return Response.json(
        { error: "This payment belongs to a different user account." },
        { status: 403 },
      );
    }

    const result = await fulfillRazorpayPayment({ order, payment });
    if (!result.paid) {
      return Response.json(
        {
          paid: false,
          credits: result.credits,
          error: "Payment was not captured. No credits were added.",
        },
        { status: 402 },
      );
    }

    return Response.json({
      paid: true,
      credits: result.credits,
      added: result.added,
      alreadyProcessed: result.alreadyProcessed,
      packageName: result.packageName,
    });
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Could not verify Razorpay payment.",
      },
      { status: 502 },
    );
  }
}
