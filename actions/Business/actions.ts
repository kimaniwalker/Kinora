"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/utils/supabase/server";

export type BusinessFormState = { status: "idle" | "error"; message: string };

const businessIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseBusiness(formData: FormData) {
    const name = formData.get("name");
    const slug = formData.get("slug");
    const category = formData.get("category");
    const description = formData.get("description");
    const city = formData.get("city");
    const state = formData.get("state");
    const radius = formData.get("service_radius_miles");
    const capacity = formData.get("capacity_max");

    if ([name, slug, category, description, city, state, radius, capacity].some((value) => typeof value !== "string")) return null;
    if (typeof name !== "string" || typeof slug !== "string" || typeof category !== "string" || typeof description !== "string" || typeof city !== "string" || typeof state !== "string" || typeof radius !== "string" || typeof capacity !== "string") return null;

    const normalized = {
        name: name.trim(),
        slug: slug.trim(),
        category: category.trim(),
        description: description.trim(),
        city: city.trim(),
        state: state.trim(),
    };

    if (!normalized.name || normalized.name.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized.slug) || normalized.slug.length > 100 || !normalized.category || normalized.category.length > 100 || normalized.description.length > 2000 || !normalized.city || normalized.city.length > 100 || !normalized.state || normalized.state.length > 100) return null;

    function parsePositiveInteger(value: string) {
        if (!value.trim()) return null;
        if (!/^[0-9]+$/.test(value.trim())) return undefined;
        const number = Number(value.trim());
        return Number.isSafeInteger(number) && number > 0 && number <= 2147483647 ? number : undefined;
    }

    const serviceRadius = parsePositiveInteger(radius);
    const maxCapacity = parsePositiveInteger(capacity);
    if (serviceRadius === undefined || maxCapacity === undefined) return null;

    return {
        ...normalized,
        description: normalized.description || null,
        service_radius_miles: serviceRadius,
        capacity_max: maxCapacity,
    };
}

function saveError(code?: string): BusinessFormState {
    return {
        status: "error",
        message: code === "23505" ? "That business URL is already in use. Choose another." : "Unable to save this business. Please try again.",
    };
}

export async function createBusiness(_previous: BusinessFormState, formData: FormData): Promise<BusinessFormState> {
    const fields = parseBusiness(formData);
    const businessType = formData.get("business_type");
    if (!fields || (businessType !== "contractor" && businessType !== "venue")) {
        return { status: "error", message: "Check the business details and try again." };
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "error", message: "Your session has expired. Please log in again." };

    const businessId = randomUUID();
    const { error } = await supabase.from("businesses").insert({
        ...fields,
        id: businessId,
        owner_id: user.id,
        business_type: businessType,
        is_published: false,
    });
    if (error) return saveError(error.code);

    revalidatePath("/account/businesses");
    redirect(`/account/businesses/${businessId}`);
}

export async function updateBusiness(businessId: string, _previous: BusinessFormState, formData: FormData): Promise<BusinessFormState> {
    const fields = parseBusiness(formData);
    if (!businessIdPattern.test(businessId) || !fields) {
        return { status: "error", message: "Check the business details and try again." };
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "error", message: "Your session has expired. Please log in again." };

    const { data: membership, error: membershipError } = await supabase
        .from("business_members")
        .select("role")
        .eq("business_id", businessId)
        .eq("user_id", user.id)
        .maybeSingle();
    if (membershipError || !membership || !["owner", "manager"].includes(membership.role)) {
        return { status: "error", message: "You can't edit this business." };
    }

    const { data, error } = await supabase.from("businesses")
        .update({ ...fields, is_published: formData.get("is_published") === "on" })
        .eq("id", businessId)
        .is("archived_at", null)
        .select("id")
        .maybeSingle();
    if (error) return saveError(error.code);
    if (!data) return { status: "error", message: "Unable to save this business. It may no longer be available." };

    revalidatePath("/account/businesses");
    redirect("/account/businesses");
}