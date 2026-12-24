import "server-only";

import { createClient } from "@/utils/supabase/server";
import type { Booking, Payment, PaymentRefund } from "@/types";

export const PAYMENT_HISTORY_PAGE_SIZE = 20;

type HistoryBooking = Pick<Booking, "id" | "business_id" | "event_start"> & {
    businesses: { name: string } | null;
};

export type HistoryPayment = Pick<Payment, "id" | "booking_id" | "payment_type" | "status" | "currency" | "amount_cents" | "created_at" | "processed_at"> & {
    bookings: HistoryBooking;
    payment_refunds: Pick<PaymentRefund, "id" | "amount_cents" | "status" | "created_at">[];
};

type HistoryScope = { kind: "customer" } | { kind: "business"; businessId: string };
type HistoryResult =
    | { status: "unauthenticated" | "forbidden" | "error" }
    | { status: "success"; payments: HistoryPayment[]; hasNext: boolean; page: number };

export function paymentHistoryPage(value: string | string[] | undefined) {
    if (typeof value !== "string" || !/^[1-9]\d{0,4}$/.test(value)) return 1;
    return Number(value);
}

export async function getPaymentHistory(scope: HistoryScope, requestedPage: string | string[] | undefined): Promise<HistoryResult> {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { status: "unauthenticated" };

    if (scope.kind === "business") {
        const { data: membership, error } = await supabase.from("business_members").select("role")
            .eq("business_id", scope.businessId).eq("user_id", user.id).maybeSingle();
        if (error) return { status: "error" };
        if (!membership || !["owner", "manager"].includes(membership.role)) return { status: "forbidden" };
    }

    const page = paymentHistoryPage(requestedPage);
    const offset = (page - 1) * PAYMENT_HISTORY_PAGE_SIZE;
    let query = supabase.from("payments").select(
        "id, booking_id, payment_type, status, currency, amount_cents, created_at, processed_at, bookings!inner(id, business_id, event_start, businesses(name)), payment_refunds(id, amount_cents, status, created_at)",
    );
    query = scope.kind === "customer"
        ? query.eq("payer_id", user.id).eq("bookings.customer_id", user.id)
        : query.eq("bookings.business_id", scope.businessId);
    const { data, error } = await query
        .order("created_at", { ascending: false }).order("id", { ascending: false })
        .order("created_at", { referencedTable: "payment_refunds", ascending: false })
        .order("id", { referencedTable: "payment_refunds", ascending: false })
        .limit(21, { referencedTable: "payment_refunds" })
        .range(offset, offset + PAYMENT_HISTORY_PAGE_SIZE);
    if (error) return { status: "error" };
    const payments = (data ?? []) as unknown as HistoryPayment[];
    return { status: "success", payments: payments.slice(0, PAYMENT_HISTORY_PAGE_SIZE), hasNext: payments.length > PAYMENT_HISTORY_PAGE_SIZE, page };
}