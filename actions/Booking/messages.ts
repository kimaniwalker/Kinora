"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/utils/supabase/server";

export type MessageActionState = { status: "idle" | "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function sendBookingMessage(
    bookingId: string,
    previous: MessageActionState,
    formData: FormData,
): Promise<MessageActionState> {
    void previous;
    if (!uuidPattern.test(bookingId)) return { status: "error", message: "This conversation is unavailable." };

    const rawBody = formData.get("body");
    if (typeof rawBody !== "string" || rawBody.length > 4000 || rawBody.includes("\0") || !rawBody.trim()) {
        return { status: "error", message: "Enter a message of up to 4,000 characters." };
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "error", message: "Sign in to send a message." };

    const { data: booking, error: bookingError } = await supabase.from("bookings")
        .select("customer_id, business_id").eq("id", bookingId).maybeSingle();
    if (bookingError || !booking) return { status: "error", message: "This conversation is unavailable." };

    if (booking.customer_id !== user.id) {
        const { data: membership, error: membershipError } = await supabase.from("business_members")
            .select("role").eq("business_id", booking.business_id).eq("user_id", user.id).maybeSingle();
        if (membershipError || !membership || !["owner", "manager", "staff"].includes(membership.role)) {
            return { status: "error", message: "This conversation is unavailable." };
        }
    }

    const { error } = await supabase.from("messages").insert({
        booking_id: bookingId,
        sender_id: user.id,
        body: rawBody.trim(),
    });
    if (error) return { status: "error", message: "Unable to send your message. Please try again." };

    revalidatePath(`/account/bookings/${bookingId}`);
    redirect(`/account/bookings/${bookingId}#booking-messages`);
}