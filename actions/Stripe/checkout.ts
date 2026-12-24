"use server";

import { redirect } from "next/navigation";

import { checkoutMatchesPayment, checkoutOrigin, checkoutParameters, type CheckoutPayment } from "@/utils/stripe/checkout";
import { createStripeClient } from "@/utils/stripe/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";

export type CheckoutState = { status: "idle" | "error"; message: string };

export async function startBookingCheckout(bookingId: string, previousState: CheckoutState): Promise<CheckoutState> {
    void previousState;
    const unavailable = (message: string): CheckoutState => ({ status: "error", message });
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return unavailable("Sign in to pay for your booking.");
    const { data: booking, error: bookingError } = await supabase.from("bookings")
        .select("id, business_id, customer_id, status, currency")
        .eq("id", bookingId).eq("customer_id", user.id).maybeSingle();
    if (bookingError || !booking || booking.customer_id !== user.id) return unavailable("This booking is unavailable.");
    if (!["deposit_pending", "confirmed", "completed"].includes(booking.status) || booking.currency !== "usd") {
        return unavailable("Accept a USD quote before starting checkout.");
    }

    let origin: string;
    try { origin = checkoutOrigin(); }
    catch { return unavailable("Sandbox checkout is not configured yet. Contact Kinora support."); }

    let checkoutUrl: string;
    try {
        const admin = createAdminClient();
        const stripe = createStripeClient();
        const { data: integration, error: integrationError } = await admin.from("business_integrations")
            .select("stripe_account_id").eq("business_id", booking.business_id).maybeSingle();
        if (integrationError) return unavailable("Unable to check the business payment account. Try again.");
        if (!integration?.stripe_account_id) return unavailable("This business has not connected its payment account yet.");
        const account = await stripe.v2.core.accounts.retrieve(integration.stripe_account_id, { include: ["configuration.recipient"] });
        if (account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status !== "active") {
            return unavailable("This business cannot receive payments yet. Its Stripe setup must be completed first.");
        }

        const { data: reservation, error: reserveError } = await admin.rpc("reserve_booking_checkout", {
            p_booking_id: booking.id,
            p_customer_id: user.id,
            p_destination_account_id: integration.stripe_account_id,
            p_return_origin: origin,
        });
        console.log(reserveError, reservation)
        if (reserveError || !reservation) {
            if (reserveError?.code === "23P01") return unavailable("This booking's time is no longer available. Contact the business before paying.");
            return unavailable("Checkout could not be reserved. The booking may be settled, unavailable, or require payment review.");
        }
        const payment = reservation as CheckoutPayment;
        if (!payment.stripe_checkout_session_id && Date.now() - new Date(payment.created_at).getTime() > 23 * 60 * 60 * 1000) {
            return unavailable("An earlier checkout needs review before another payment can be started. Contact Kinora support.");
        }
        const session = payment.stripe_checkout_session_id
            ? await stripe.checkout.sessions.retrieve(payment.stripe_checkout_session_id)
            : await stripe.checkout.sessions.create(checkoutParameters(payment, payment.return_origin), { idempotencyKey: `kinora-checkout-${payment.id}` });
        if (!checkoutMatchesPayment(session, payment)) return unavailable("Checkout needs payment review. Contact Kinora support.");
        const { error: saveError } = await admin.from("payments").update({ stripe_checkout_session_id: session.id })
            .eq("id", payment.id).eq("status", "pending").is("stripe_checkout_session_id", null);
        if (saveError) return unavailable("Checkout could not be saved. Try again to resume the same payment.");
        if (session.status !== "open" || !session.url) return unavailable("Stripe is updating this payment. Refresh the booking shortly before trying again.");
        const url = new URL(session.url);
        if (url.protocol !== "https:" || url.hostname !== "checkout.stripe.com") return unavailable("Checkout returned an unexpected address.");
        checkoutUrl = session.url;
    } catch {
        return unavailable("Unable to open Stripe Checkout. Try again to resume your payment, or contact Kinora support.");
    }
    redirect(checkoutUrl);
}