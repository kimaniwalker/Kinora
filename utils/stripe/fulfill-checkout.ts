import "server-only";

import type Stripe from "stripe";

import { checkoutMatchesPayment, type CheckoutPayment } from "@/utils/stripe/checkout";
import { createStripeClient } from "@/utils/stripe/server";
import { createAdminClient } from "@/utils/supabase/admin";

const checkoutEvents = new Set([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
]);

export async function fulfillCheckout(event: Stripe.Event) {
    if (event.livemode || event.account || !checkoutEvents.has(event.type)) return;
    const eventSession = event.data.object as Stripe.Checkout.Session;
    const paymentId = eventSession.metadata?.kinora_payment_id;
    if (!paymentId) return;

    const admin = createAdminClient();
    const { data: payment, error: paymentError } = await admin.from("payments")
        .select("id, booking_id, payer_id, payment_type, currency, amount_cents, stripe_checkout_session_id, created_at")
        .eq("id", paymentId).maybeSingle();
    const { data: checkout, error: checkoutError } = await admin.from("payment_checkouts")
        .select("stripe_destination_account_id").eq("payment_id", paymentId).maybeSingle();
    if (paymentError || checkoutError || !payment || !checkout) throw new Error("Checkout reservation unavailable.");

    const stripe = createStripeClient();
    const session = await stripe.checkout.sessions.retrieve(eventSession.id, { expand: ["payment_intent.latest_charge"] });
    if (!checkoutMatchesPayment(session, { ...payment, ...checkout } as CheckoutPayment)) throw new Error("Checkout does not match reservation.");
    const intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
    const destination = typeof intent?.transfer_data?.destination === "string"
        ? intent.transfer_data.destination : intent?.transfer_data?.destination?.id;
    if (intent && (intent.livemode || intent.currency !== payment.currency || intent.amount !== payment.amount_cents ||
        destination !== checkout.stripe_destination_account_id || (intent.application_fee_amount ?? 0) !== 0 ||
        intent.metadata.kinora_payment_id !== payment.id || intent.metadata.kinora_booking_id !== payment.booking_id ||
        intent.metadata.kinora_payer_id !== payment.payer_id || intent.metadata.kinora_payment_type !== payment.payment_type)) {
        throw new Error("PaymentIntent does not match reservation.");
    }
    let outcome: "pending" | "succeeded" | "failed" = "pending";
    const charge = typeof intent?.latest_charge === "object" ? intent.latest_charge : null;
    if (session.payment_status === "paid") {
        if (session.status !== "complete" || intent?.status !== "succeeded" || intent.amount_received !== payment.amount_cents ||
            !charge?.paid || !charge.captured || charge.amount !== payment.amount_cents || charge.currency !== payment.currency) {
            throw new Error("Paid checkout is missing a matching successful charge.");
        }
        outcome = "succeeded";
    } else if (session.status === "expired" || (event.type === "checkout.session.async_payment_failed" &&
        session.status === "complete" && intent && ["requires_payment_method", "canceled"].includes(intent.status))) {
        outcome = "failed";
    }
    const transferId = typeof charge?.transfer === "string" ? charge.transfer : charge?.transfer?.id ?? null;
    const { error } = await admin.rpc("reconcile_booking_checkout", {
        p_event_id: event.id,
        p_event_type: event.type,
        p_payment_id: payment.id,
        p_session_id: session.id,
        p_payment_intent_id: intent?.id ?? null,
        p_charge_id: charge?.id ?? null,
        p_transfer_id: transferId,
        p_amount_cents: session.amount_total,
        p_currency: session.currency,
        p_destination_account_id: checkout.stripe_destination_account_id,
        p_outcome: outcome,
    });
    if (error) throw new Error("Checkout reconciliation failed.");
}