"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { createBookingRequest, type BookingRequestState } from "@/actions/Calendar/actions";
import type { Offering } from "@/types";

type BookingService = Pick<Offering, "id" | "title" | "pricing_type" | "base_price_cents">;

const initialState: BookingRequestState = { status: "idle", message: "" };
const inputClass = "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";

export default function BookingRequestForm({ businessId, offerings }: { businessId: string; offerings: BookingService[] }) {
  const [result, formAction, pending] = useActionState(createBookingRequest.bind(null, businessId), initialState);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [startIso, setStartIso] = useState("");
  const [endIso, setEndIso] = useState("");

  function toIso(value: string) {
    const date = new Date(value);
    return value && Number.isFinite(date.getTime()) ? date.toISOString() : "";
  }

  return (
    <form action={formAction} className="space-y-5" aria-busy={pending}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="request-start" className="block text-sm font-medium">Event starts</label>
          <input id="request-start" type="datetime-local" required value={start} onChange={(event) => { setStart(event.target.value); setStartIso(toIso(event.target.value)); }} className={inputClass} />
          <input type="hidden" name="event_start" value={startIso} />
        </div>
        <div className="space-y-2">
          <label htmlFor="request-end" className="block text-sm font-medium">Event ends</label>
          <input id="request-end" type="datetime-local" required value={end} onChange={(event) => { setEnd(event.target.value); setEndIso(toIso(event.target.value)); }} className={inputClass} />
          <input type="hidden" name="event_end" value={endIso} />
        </div>
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">Times use your device&apos;s timezone.</p>
      {offerings.length > 0 && <div className="space-y-2">
        <label htmlFor="request-offering" className="block text-sm font-medium">Service</label>
        <select id="request-offering" name="offering_id" defaultValue="" className={inputClass}>
          <option value="">Choose a service (optional)</option>
          {offerings.map((offering) => <option key={offering.id} value={offering.id}>{offering.title}</option>)}
        </select>
      </div>}
      <div className="space-y-2">
        <label htmlFor="request-notes" className="block text-sm font-medium">Notes (optional)</label>
        <textarea id="request-notes" name="notes" maxLength={1000} rows={3} className={`${inputClass} h-auto py-3`} />
      </div>
      {result.message && <p role={result.status === "error" ? "alert" : "status"} className={`text-sm ${result.status === "error" ? "text-red-700 dark:text-red-400" : "text-emerald-800 dark:text-emerald-300"}`}>{result.message}</p>}
      <button type="submit" disabled={pending || !startIso || !endIso} className="min-h-11 rounded-md bg-emerald-800 px-5 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Sending..." : "Request booking"}</button>
    </form>
  );
}

export function SignInToRequest({ businessSlug }: { businessSlug: string }) {
  const next = encodeURIComponent(`/businesses/${businessSlug}#booking-request-heading`);
  return <p className="text-sm text-zinc-600 dark:text-zinc-400">Please <Link href={`/login?next=${next}`} className="font-medium text-emerald-800 underline underline-offset-2 dark:text-emerald-300">sign in</Link> to request a booking.</p>;
}