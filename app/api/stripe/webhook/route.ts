import { fulfillCheckout } from "@/utils/stripe/fulfill-checkout";
import { checkoutOrigin } from "@/utils/stripe/checkout";
import { createStripeClient } from "@/utils/stripe/server";

export async function POST(request: Request) {
    const signature = request.headers.get("stripe-signature");
    if (!signature) return Response.json({ error: "Missing Stripe signature." }, { status: 400 });

    let stripe;
    let secret: string;
    try {
        checkoutOrigin();
        stripe = createStripeClient();
        secret = process.env.STRIPE_WEBHOOK_SECRET!;
    } catch {
        return Response.json({ error: "Sandbox webhook is not configured." }, { status: 503 });
    }
    let event;
    try {
        event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
    } catch {
        return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });
    }
    try {
        await fulfillCheckout(event);
    } catch {
        return Response.json({ error: "Payment processing must be retried." }, { status: 500 });
    }
    return Response.json({ received: true });
}