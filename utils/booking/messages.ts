import "server-only";

import type { Message } from "@/types";
import { createClient } from "@/utils/supabase/server";

export type BookingMessage = Pick<Message, "id" | "sender_id" | "body" | "created_at">;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestampPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const pageSize = 50;

export async function getBookingMessages(bookingId: string, before: string | string[] | undefined) {
    if (!uuidPattern.test(bookingId) || (before !== undefined && (typeof before !== "string" || !uuidPattern.test(before)))) {
        return { status: "invalid" as const };
    }

    const supabase = await createClient();
    let timestamp: string | undefined;
    if (before) {
        const { data: cursor, error } = await supabase.from("messages").select("id, created_at")
            .eq("booking_id", bookingId).eq("id", before).maybeSingle();
        if (error) return { status: "error" as const };
        if (!cursor || !timestampPattern.test(cursor.created_at) || !Number.isFinite(Date.parse(cursor.created_at))) {
            return { status: "invalid" as const };
        }
        timestamp = cursor.created_at;
    }

    let query = supabase.from("messages").select("id, sender_id, body, created_at").eq("booking_id", bookingId);
    if (before && timestamp) query = query.or(`created_at.lt.${timestamp},and(created_at.eq.${timestamp},id.lt.${before})`);
    const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(pageSize + 1);
    if (error) return { status: "error" as const };
    const messages = (data ?? []) as BookingMessage[];
    const page = messages.slice(0, pageSize);
    return {
        status: "success" as const,
        messages: page.reverse(),
        olderCursor: messages.length > pageSize ? page[0]?.id ?? null : null,
    };
}