"use server";

import { revalidatePath } from "next/cache";

import { createAdminClient } from "@/utils/supabase/admin";
import { createStripeClient } from "@/utils/stripe/server";
import { createClient } from "@/utils/supabase/server";

export type ConnectState = {
    status: "idle" | "error" | "success";
    message: string;
    clientSecret?: string;
    transfersEnabled?: boolean;
    accountCreated?: boolean;
};

async function authorizeBusinessManager(businessId: string) {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) return null;

    const { data: membership, error: membershipError } = await supabase.from("business_members")
        .select("role")
        .eq("business_id", businessId)
        .eq("user_id", user.id)
        .maybeSingle();
    if (membershipError || !membership || (membership.role !== "owner" && membership.role !== "manager")) return null;

    const { data: business, error: businessError } = await supabase.from("businesses")
        .select("id, name")
        .eq("id", businessId)
        .is("archived_at", null)
        .maybeSingle();
    if (businessError || !business) return null;

    return { supabase, user, business };
}

function configurationError(): ConnectState {
    return {
        status: "error",
        message: "Stripe onboarding is not configured. Add STRIPE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY, and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY to the server environment.",
    };
}

export async function createConnectAccountSession(businessId: string): Promise<ConnectState> {
    const authorized = await authorizeBusinessManager(businessId);
    console.log(authorized);
    if (!authorized) return { status: "error", message: "You can't manage payments for this business." };
    if (!process.env.STRIPE_SECRET_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) return configurationError();
    if (!authorized.user.email) return { status: "error", message: "Add an email address to your Kinora account before connecting Stripe." };

    try {
        const stripe = createStripeClient();
        const admin = createAdminClient();
        const { data: integration, error: integrationError } = await admin.from("business_integrations")
            .select("stripe_account_id")
            .eq("business_id", businessId)
            .maybeSingle();
        if (integrationError) return { status: "error", message: "Unable to read the business payment setup." };

        let accountId = integration?.stripe_account_id;
        if (!accountId) {
            const account = await stripe.v2.core.accounts.create({
                contact_email: authorized.user.email,
                display_name: authorized.business.name,
                identity: { country: "us" },
                configuration: {
                    recipient: {
                        capabilities: {
                            stripe_balance: { stripe_transfers: { requested: true } },
                        },
                    },
                },
                defaults: {
                    responsibilities: {
                        fees_collector: "application",
                        losses_collector: "application",
                    },
                },
                dashboard: "express",
                metadata: { kinora_business_id: businessId },
                include: ["configuration.recipient", "identity", "defaults", "requirements"],
            }, { idempotencyKey: `kinora-recipient-${businessId}` });
            accountId = account.id;

            const { error: saveError } = await admin.from("business_integrations").upsert({
                business_id: businessId,
                stripe_account_id: accountId,
                stripe_charges_enabled: false,
                stripe_payouts_enabled: false,
                stripe_onboarding_completed: false,
            }, { onConflict: "business_id" });
            if (saveError) return { status: "error", message: "Stripe created the connected account, but Kinora couldn't save it. Please retry setup." };
        }

        const session = await stripe.accountSessions.create({
            account: accountId,
            components: {
                account_onboarding: { enabled: true },
                notification_banner: { enabled: true },
            },
        });
        console.log({ session });
        return { status: "success", message: "", clientSecret: session.client_secret, accountCreated: true };
    } catch {
        return { status: "error", message: "Unable to start Stripe onboarding. Check the Stripe platform setup and try again." };
    }
}

export async function refreshConnectAccountStatus(businessId: string): Promise<ConnectState> {
    const authorized = await authorizeBusinessManager(businessId);

    if (!authorized) return { status: "error", message: "You can't manage payments for this business." };
    if (!process.env.STRIPE_SECRET_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) return configurationError();

    try {
        const stripe = createStripeClient();
        const admin = createAdminClient();
        const { data: integration, error: integrationError } = await admin.from("business_integrations")
            .select("stripe_account_id")
            .eq("business_id", businessId)
            .maybeSingle();
        if (integrationError) {
            return { status: "error", message: "Unable to read the business payment setup." };
        }
        if (!integration?.stripe_account_id) {
            return { status: "success", message: "Stripe onboarding has not been started yet.", transfersEnabled: false, accountCreated: false };
        }

        const account = await stripe.v2.core.accounts.retrieve(integration.stripe_account_id, {
            include: ["configuration.recipient"],
        });
        const transfersEnabled = account.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status === "active";
        const { error: updateError } = await admin.from("business_integrations")
            .update({ stripe_onboarding_completed: transfersEnabled })
            .eq("business_id", businessId);
        if (updateError) return { status: "error", message: "Stripe status was checked, but Kinora couldn't save the result." };

        revalidatePath(`/account/businesses/${businessId}/payments`);
        return {
            status: "success",
            message: transfersEnabled ? "Stripe onboarding is complete and transfers are enabled." : "Stripe is still reviewing or needs more information. Continue in the onboarding form.",
            transfersEnabled,
            accountCreated: true,
        };
    } catch {
        return { status: "error", message: "Unable to refresh Stripe status. Please try again." };
    }
}