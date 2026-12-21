"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { PricingType } from "@/types";
import { createClient } from "@/utils/supabase/server";

export type OfferingFormState = { status: "idle" | "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pricingTypes: PricingType[] = ["flat", "hourly", "daily", "per_person", "per_item", "custom_quote", "starting_at"];

function parseCents(value: FormDataEntryValue | null, optional: boolean) {
    if (typeof value !== "string") return undefined;
    const normalized = value.trim();
    if (!normalized && optional) return null;
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return undefined;

    const [whole, fraction = ""] = normalized.split(".");
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : undefined;
}

function parseOffering(formData: FormData) {
    const title = formData.get("title");
    const description = formData.get("description");
    const pricingType = formData.get("pricing_type");
    const depositPercent = formData.get("deposit_percent");

    if (typeof title !== "string" || typeof description !== "string" || typeof pricingType !== "string" || typeof depositPercent !== "string") return null;

    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    if (!normalizedTitle || normalizedTitle.length > 120 || normalizedDescription.length > 2000 || !pricingTypes.includes(pricingType as PricingType)) return null;

    const basePriceCents = parseCents(formData.get("base_price"), false);
    const weekendPriceCents = parseCents(formData.get("weekend_price"), true);
    if (basePriceCents === undefined || weekendPriceCents === undefined) return null;
    if (!/^(?:0|[1-9]\d*)$/.test(depositPercent)) return null;
    const deposit = Number(depositPercent);
    if (!Number.isSafeInteger(deposit) || deposit < 0 || deposit > 100) return null;

    return {
        title: normalizedTitle,
        description: normalizedDescription || null,
        pricing_type: pricingType as PricingType,
        base_price_cents: basePriceCents,
        weekend_price_cents: weekendPriceCents,
        deposit_percent: deposit,
        is_active: formData.get("is_active") === "on",
    };
}

async function authorizeBusinessManager(businessId: string) {
    if (!uuidPattern.test(businessId)) return null;

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return null;

    const { data: membership, error } = await supabase.from("business_members")
        .select("role")
        .eq("business_id", businessId)
        .eq("user_id", user.id)
        .maybeSingle();
    if (error || !membership || (membership.role !== "owner" && membership.role !== "manager")) return null;

    const { data: business, error: businessError } = await supabase.from("businesses")
        .select("id")
        .eq("id", businessId)
        .is("archived_at", null)
        .maybeSingle();
    if (businessError || !business) return null;

    return supabase;
}

function saveError(): OfferingFormState {
    return { status: "error", message: "Unable to save this offering. Please check the details and try again." };
}

export async function createOffering(businessId: string, _previous: OfferingFormState, formData: FormData): Promise<OfferingFormState> {
    const fields = parseOffering(formData);
    if (!fields || formData.get("is_active") !== "on" && formData.get("is_active") !== null) {
        return { status: "error", message: "Check the offering details and try again." };
    }

    const supabase = await authorizeBusinessManager(businessId);
    if (!supabase) return { status: "error", message: "You can't manage offerings for this business." };

    const offeringId = randomUUID();
    const { error } = await supabase.from("offerings").insert({ id: offeringId, business_id: businessId, ...fields });
    if (error) return saveError();

    revalidatePath(`/account/businesses/${businessId}/offerings`);
    redirect(`/account/businesses/${businessId}/offerings?edit=${offeringId}`);
}

export async function updateOffering(businessId: string, offeringId: string, _previous: OfferingFormState, formData: FormData): Promise<OfferingFormState> {
    const fields = parseOffering(formData);
    if (!uuidPattern.test(offeringId) || !fields || formData.get("is_active") !== "on" && formData.get("is_active") !== null) {
        return { status: "error", message: "Check the offering details and try again." };
    }

    const supabase = await authorizeBusinessManager(businessId);
    if (!supabase) return { status: "error", message: "You can't manage offerings for this business." };

    const { data, error } = await supabase.from("offerings")
        .update(fields)
        .eq("id", offeringId)
        .eq("business_id", businessId)
        .select("id")
        .maybeSingle();
    if (error) return saveError();
    if (!data) return { status: "error", message: "This offering is unavailable or no longer belongs to this business." };

    revalidatePath(`/account/businesses/${businessId}/offerings`);
    redirect(`/account/businesses/${businessId}/offerings`);
}