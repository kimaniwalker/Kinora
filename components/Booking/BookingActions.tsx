"use client";

import { useActionState } from "react";

import { acceptBookingQuote, type BookingActionState } from "@/actions/Booking/actions";
import { issueBookingQuote, type CalendarActionState } from "@/actions/Calendar/actions";
import type { Booking } from "@/types";

export type BookingActionDetails = Pick<Booking, "id" | "status" | "offering_id">;

const calendarState: CalendarActionState = { status: "idle", message: "" };
const bookingState: BookingActionState = { status: "idle", message: "" };
const inputClass = "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";

export function BookingQuoteForm({ businessId, booking }: { businessId: string; booking: BookingActionDetails }) {
  const [state, formAction, pending] = useActionState(issueBookingQuote.bind(null, businessId, booking.id), calendarState);
  return <form action={formAction} className="mt-4 grid gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800 sm:grid-cols-2">
    <div className="space-y-2 sm:col-span-2"><label htmlFor={`quote-title-${booking.id}`} className="block text-sm font-medium">Quote item</label><input id={`quote-title-${booking.id}`} name="line_item_title" required maxLength={120} defaultValue="Service" className={inputClass} /></div>
    <div className="space-y-2"><label htmlFor={`quote-price-${booking.id}`} className="block text-sm font-medium">Price (USD)</label><input id={`quote-price-${booking.id}`} name="unit_price" type="number" min="0" max="21474836.47" step="0.01" required className={inputClass} /></div>
    <div className="space-y-2"><label htmlFor={`quote-deposit-${booking.id}`} className="block text-sm font-medium">Deposit (USD)</label><input id={`quote-deposit-${booking.id}`} name="deposit" type="number" min="0" max="21474836.47" step="0.01" defaultValue="0" required className={inputClass} /></div>
    <div className="space-y-2 sm:col-span-2"><label htmlFor={`quote-description-${booking.id}`} className="block text-sm font-medium">Details (optional)</label><textarea id={`quote-description-${booking.id}`} name="line_item_description" maxLength={1000} rows={2} className={`${inputClass} h-auto py-3`} /></div>
    {state.message && <p role={state.status === "error" ? "alert" : "status"} className={`text-sm sm:col-span-2 ${state.status === "error" ? "text-red-700 dark:text-red-400" : "text-emerald-800 dark:text-emerald-300"}`}>{state.message}</p>}
    <button type="submit" disabled={pending} className="min-h-11 justify-self-start rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60">{pending ? "Sending..." : booking.status === "quoted" ? "Update quote" : "Send quote"}</button>
  </form>;
}

export function AcceptBookingQuoteButton({ bookingId }: { bookingId: string }) {
  const [state, formAction, pending] = useActionState(acceptBookingQuote.bind(null, bookingId), bookingState);
  return <form action={formAction} className="space-y-3">
    {state.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.message}</p>}
    <button type="submit" disabled={pending} className="min-h-11 rounded-md bg-emerald-800 px-5 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60">{pending ? "Accepting..." : "Accept quote"}</button>
  </form>;
}