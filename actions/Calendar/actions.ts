"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { QuoteLineItem } from "@/types/functions";
import { createClient } from "@/utils/supabase/server";

export type CalendarActionState = { status: "idle" | "error" | "success"; message: string };
export type BookingRequestState = { status: "idle" | "error" | "success"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;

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

function parseCalendarDate(value: FormDataEntryValue | null) {
    if (typeof value !== "string" || !datePattern.test(value)) return null;
    const timestamp = Date.parse(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
    return timestamp;
}

function parseMoneyCents(value: FormDataEntryValue | null) {
    if (typeof value !== "string" || !/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return undefined;
    const [whole, fraction = ""] = value.trim().split(".");
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
    return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : undefined;
}

export async function createAvailabilityBlackout(
    businessId: string,
    _previous: CalendarActionState,
    formData: FormData,
): Promise<CalendarActionState> {
    const startDay = parseCalendarDate(formData.get("start_date"));
    const endDay = parseCalendarDate(formData.get("end_date"));
    if (startDay === null || endDay === null || endDay < startDay || endDay - startDay > 365 * 86400000) {
        return { status: "error", message: "Choose a valid date range no longer than one year." };
    }

    const supabase = await authorizeBusinessManager(businessId);
    if (!supabase) return { status: "error", message: "You can't manage availability for this business." };

    const { error } = await supabase.from("availability_blocks").insert({
        business_id: businessId,
        resource_key: "default",
        start_at: new Date(startDay).toISOString(),
        end_at: new Date(endDay + 86400000).toISOString(),
        block_type: "manual_block",
        is_active: true,
    });
    if (error) {
        return {
            status: "error",
            message: error.code === "23P01" ? "These dates overlap an existing booking or blackout." : "Unable to block those dates. Please try again.",
        };
    }

    revalidatePath(`/account/businesses/${businessId}/calendar`);
    return { status: "success", message: "Dates blocked." };
}

export async function removeAvailabilityBlackout(
    businessId: string,
    blockId: string,
    _previous: CalendarActionState,
): Promise<CalendarActionState> {
    void _previous;
    if (!uuidPattern.test(blockId)) return { status: "error", message: "This blackout is unavailable." };
    const supabase = await authorizeBusinessManager(businessId);
    if (!supabase) return { status: "error", message: "You can't manage availability for this business." };

    const { data, error } = await supabase.from("availability_blocks")
        .delete()
        .eq("id", blockId)
        .eq("business_id", businessId)
        .eq("block_type", "manual_block")
        .is("booking_id", null)
        .select("id")
        .maybeSingle();
    if (error || !data) return { status: "error", message: "Unable to remove this blackout." };

    revalidatePath(`/account/businesses/${businessId}/calendar`);
    return { status: "success", message: "Blackout removed." };
}

export async function issueBookingQuote(
    businessId: string,
    bookingId: string,
    _previous: CalendarActionState,
    formData: FormData,
): Promise<CalendarActionState> {
    const title = formData.get("line_item_title");
    const description = formData.get("line_item_description");
    const priceCents = parseMoneyCents(formData.get("unit_price"));
    const depositCents = parseMoneyCents(formData.get("deposit"));
    if (!uuidPattern.test(bookingId) || typeof title !== "string" || typeof description !== "string" || !title.trim() || title.trim().length > 120 || description.trim().length > 1000 || priceCents === undefined || depositCents === undefined || depositCents > priceCents) {
        return { status: "error", message: "Check the quote details and try again." };
    }

    const supabase = await authorizeBusinessManager(businessId);
    if (!supabase) return { status: "error", message: "You can't manage requests for this business." };

    const { data: booking, error: bookingError } = await supabase.from("bookings")
        .select("id, status, offering_id")
        .eq("id", bookingId)
        .eq("business_id", businessId)
        .maybeSingle();
    if (bookingError || !booking) return { status: "error", message: "This request is unavailable." };
    if (booking.status !== "inquiry" && booking.status !== "quoted") {
        return { status: "error", message: "Only open requests can be quoted." };
    }

    const lineItem: QuoteLineItem = {
        title: title.trim(),
        description: description.trim() || null,
        quantity: 1,
        unit_price_cents: priceCents,
        offering_id: booking.offering_id,
    };
    const { error } = await supabase.rpc("issue_booking_quote", {
        p_booking_id: bookingId,
        p_line_items: [lineItem],
        p_deposit_cents: depositCents,
    });
    if (error) return { status: "error", message: "Unable to send this quote. Check the request and try again." };

    revalidatePath(`/account/businesses/${businessId}/calendar`);
    revalidatePath(`/account/bookings/${bookingId}`);
    redirect(`/account/bookings/${bookingId}`);
}

export async function createBookingRequest(
    businessId: string,
    _previous: BookingRequestState,
    formData: FormData,
): Promise<BookingRequestState> {
    const startAt = formData.get("event_start");
    const endAt = formData.get("event_end");
    const notes = formData.get("notes");
    const offeringValue = formData.get("offering_id");
    if (!uuidPattern.test(businessId) || typeof startAt !== "string" || typeof endAt !== "string" || !timestampPattern.test(startAt) || !timestampPattern.test(endAt) || typeof notes !== "string" || notes.length > 1000 || (typeof offeringValue !== "string" && offeringValue !== null)) {
        return { status: "error", message: "Check the request details and try again." };
    }

    const startTime = Date.parse(startAt);
    const endTime = Date.parse(endAt);
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime || endTime - startTime > 7 * 86400000) {
        return { status: "error", message: "Choose a valid event time under seven days long." };
    }
    if (offeringValue && !uuidPattern.test(offeringValue)) return { status: "error", message: "Choose a valid service." };

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "error", message: "Sign in to send a booking request." };

    const { data: business, error: businessError } = await supabase.from("businesses")
        .select("id")
        .eq("id", businessId)
        .eq("is_published", true)
        .is("archived_at", null)
        .maybeSingle();
    if (businessError || !business) return { status: "error", message: "This business is not currently accepting requests." };

    let offeringId: string | null = null;
    if (offeringValue) {
        const { data: offering, error: offeringError } = await supabase.from("offerings")
            .select("id")
            .eq("id", offeringValue)
            .eq("business_id", businessId)
            .eq("is_active", true)
            .maybeSingle();
        if (offeringError || !offering) return { status: "error", message: "That service is no longer available." };
        offeringId = offering.id;
    }

    const { error } = await supabase.rpc("create_booking_inquiry", {
        p_business_id: businessId,
        p_event_start: new Date(startTime).toISOString(),
        p_event_end: new Date(endTime).toISOString(),
        p_offering_id: offeringId,
        p_notes: notes.trim() || null,
        p_lead_source: "marketplace",
    });
    if (error) return { status: "error", message: "Unable to send your request. Please try again." };

    return { status: "success", message: "Request sent. Your date is not confirmed until the business responds." };
}