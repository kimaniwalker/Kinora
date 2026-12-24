import type Stripe from "stripe";

export type CheckoutPayment = {
    id: string;
    booking_id: string;
    payer_id: string;
    payment_type: "deposit" | "balance";
    currency: string;
    amount_cents: number;
    stripe_destination_account_id: string;
    stripe_checkout_session_id: string | null;
    return_origin: string;
    created_at: string;
};

export function checkoutOrigin(environment: NodeJS.ProcessEnv = process.env) {
    if (!/^(sk|rk)_test_/.test(environment.STRIPE_SECRET_KEY ?? "")) {
        throw new Error("Checkout is available only with Stripe sandbox credentials.");
    }
    if (!environment.STRIPE_WEBHOOK_SECRET || !environment.APP_URL) {
        throw new Error("Sandbox checkout is not configured yet.");
    }
    const url = new URL(environment.APP_URL);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
        throw new Error("APP_URL must be an HTTPS origin, or an HTTP localhost origin.");
    }
    return url.origin;
}

export function checkoutMatchesPayment(session: Stripe.Checkout.Session, payment: CheckoutPayment) {
    return !session.livemode && session.mode === "payment" && session.currency === payment.currency &&
        session.amount_total === payment.amount_cents && session.client_reference_id === payment.id &&
        session.metadata?.kinora_payment_id === payment.id && session.metadata?.kinora_booking_id === payment.booking_id &&
        session.metadata?.kinora_payer_id === payment.payer_id && session.metadata?.kinora_payment_type === payment.payment_type &&
        (!payment.stripe_checkout_session_id || session.id === payment.stripe_checkout_session_id);
}

export function checkoutParameters(payment: CheckoutPayment, origin: string): Stripe.Checkout.SessionCreateParams {
    const metadata = {
        kinora_payment_id: payment.id,
        kinora_booking_id: payment.booking_id,
        kinora_payer_id: payment.payer_id,
        kinora_payment_type: payment.payment_type,
    };
    return {
        mode: "payment",
        integration_identifier: "kinora_checkout_qmzvntka",
        client_reference_id: payment.id,
        metadata,
        line_items: [{
            quantity: 1,
            price_data: {
                currency: payment.currency,
                unit_amount: payment.amount_cents,
                product_data: { name: payment.payment_type === "deposit" ? "Booking deposit" : "Booking balance" },
            },
        }],
        payment_intent_data: {
            metadata,
            application_fee_amount: 0,
            transfer_data: { destination: payment.stripe_destination_account_id },
        },
        success_url: `${origin}/account/bookings/${payment.booking_id}?checkout=returned`,
        cancel_url: `${origin}/account/bookings/${payment.booking_id}?checkout=cancelled`,
    };
}