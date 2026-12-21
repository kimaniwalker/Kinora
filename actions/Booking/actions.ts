"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/utils/supabase/server";

export type BookingActionState = { status: "idle" | "error"; message: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function acceptBookingQuote(
    bookingId: string,
    _previous: BookingActionState,
    _formData: FormData,
): Promise<BookingActionState> {
    void _previous;
    void _formData;
    if (!uuidPattern.test(bookingId)) return { status: "error", message: "This quote is unavailable." };

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "error", message: "Sign in to accept this quote." };

    const { data: booking, error: bookingError } = await supabase.from("bookings")
        .select("customer_id, status")
        .eq("id", bookingId)
        .maybeSingle();
    if (bookingError || !booking || booking.customer_id !== user.id) {
        return { status: "error", message: "This quote is unavailable." };
    }
    if (booking.status !== "quoted") {
        return { status: "error", message: "Only an open quote can be accepted." };
    }

    const { error } = await supabase.rpc("accept_booking_quote", { p_booking_id: bookingId });
    if (error) return { status: "error", message: "Unable to accept this quote. Please refresh and try again." };

    revalidatePath("/account/bookings");
    revalidatePath(`/account/bookings/${bookingId}`);
    redirect(`/account/bookings/${bookingId}`);
}