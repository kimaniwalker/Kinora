import "server-only";

import Stripe from "stripe";

export function createStripeClient() {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) throw new Error("Stripe server credentials are not configured.");
    return new Stripe(secretKey);
}