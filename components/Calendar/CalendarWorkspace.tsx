"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";

import { createAvailabilityBlackout, removeAvailabilityBlackout, type CalendarActionState } from "@/actions/Calendar/actions";
import { BookingQuoteForm } from "@/components/Booking/BookingActions";
import type { AvailabilityBlock, Booking } from "@/types";

type CalendarBooking = Pick<Booking, "id" | "event_start" | "event_end" | "status" | "notes" | "offering_id" | "created_at">;
type CalendarBlock = Pick<AvailabilityBlock, "id" | "start_at" | "end_at" | "block_type" | "resource_key" | "booking_id" | "expires_at">;

const initialState: CalendarActionState = { status: "idle", message: "" };
const inputClass = "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";

function isoDate(timestamp: string) {
  return timestamp.slice(0, 10);
}

function timeLabel(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(timestamp));
}

function bookingStatus(status: string) {
  return status.replaceAll("_", " ");
}

function BlackoutForm({ businessId }: { businessId: string }) {
  const [state, formAction, pending] = useActionState(createAvailabilityBlackout.bind(null, businessId), initialState);
  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="space-y-2"><label htmlFor="blackout-start" className="block text-sm font-medium">First day</label><input id="blackout-start" name="start_date" type="date" required className={inputClass} /></div>
        <div className="space-y-2"><label htmlFor="blackout-end" className="block text-sm font-medium">Last day</label><input id="blackout-end" name="end_date" type="date" required className={inputClass} /></div>
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"><Plus aria-hidden="true" size={17} />{pending ? "Blocking..." : "Block dates"}</button>
      </div>
      <p className="text-xs text-zinc-500 dark:text-zinc-400">Whole calendar days are stored in UTC. Blackouts cannot overlap another active block.</p>
      {state.message && <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-red-700 dark:text-red-400" : "text-emerald-800 dark:text-emerald-300"}`}>{state.message}</p>}
    </form>
  );
}

function RemoveBlackout({ businessId, blockId }: { businessId: string; blockId: string }) {
  const [state, formAction, pending] = useActionState(removeAvailabilityBlackout.bind(null, businessId, blockId), initialState);
  return <form action={formAction} className="flex items-center gap-3">
    <button type="submit" disabled={pending} aria-label="Remove blackout" title="Remove blackout" className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-300 text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"><Trash2 aria-hidden="true" size={16} /></button>
    {state.message && <span role={state.status === "error" ? "alert" : "status"} className={`text-xs ${state.status === "error" ? "text-red-700 dark:text-red-400" : "text-emerald-800 dark:text-emerald-300"}`}>{state.message}</span>}
  </form>;
}

export default function CalendarWorkspace({
  businessId,
  businessName,
  month,
  bookings,
  blocks,
  requests,
}: {
  businessId: string;
  businessName: string;
  month: string;
  bookings: CalendarBooking[];
  blocks: CalendarBlock[];
  requests: CalendarBooking[];
}) {
  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  const monthDate = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - monthDate.getUTCDay()));
  const cellCount = Math.ceil((monthDate.getUTCDay() + daysInMonth) / 7) * 7;
  const days = Array.from({ length: cellCount }, (_, index) => new Date(gridStart.getTime() + index * 86400000));
  const previousMonth = new Date(Date.UTC(year, monthIndex - 1, 1)).toISOString().slice(0, 7);
  const nextMonth = new Date(Date.UTC(year, monthIndex + 1, 1)).toISOString().slice(0, 7);
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(monthDate);

  return (
    <main className="min-h-svh bg-zinc-50 px-5 py-8 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <Link href={`/account/businesses/${businessId}`} className="mb-6 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />{businessName}</Link>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Business workspace</p><h1 className="text-2xl font-semibold">Calendar</h1></div>
          <nav aria-label="Calendar sections" className="flex gap-4 text-sm font-medium"><a href="#availability" className="min-h-11 content-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white">Availability</a><a href="#requests" className="min-h-11 content-center text-zinc-600 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white">Requests{requests.length > 0 && ` (${requests.length})`}</a></nav>
        </div>

        <section id="calendar" aria-labelledby="calendar-heading" className="mb-12">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="calendar-heading" className="text-lg font-semibold">{monthLabel} <span className="ml-2 text-xs font-normal text-zinc-500">UTC</span></h2>
            <nav aria-label="Calendar month" className="flex items-center gap-2">
              <Link href={`/account/businesses/${businessId}/calendar?month=${previousMonth}`} aria-label="Previous month" className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-300 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><ChevronLeft aria-hidden="true" size={18} /></Link>
              <Link href={`/account/businesses/${businessId}/calendar?month=${nextMonth}`} aria-label="Next month" className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-zinc-300 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><ChevronRight aria-hidden="true" size={18} /></Link>
            </nav>
          </div>
          <div className="grid grid-cols-7 border-l border-t border-zinc-200 dark:border-zinc-800">
            {(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const).map((day) => <div key={day} className="border-b border-r border-zinc-200 px-2 py-2 text-center text-xs font-semibold text-zinc-500 dark:border-zinc-800">{day}</div>)}
            {days.map((day) => {
              const dayKey = day.toISOString().slice(0, 10);
              const inMonth = day.getUTCMonth() === monthIndex;
              const dayStart = day.getTime();
              const dayEnd = dayStart + 86400000;
              const dayBookings = bookings.filter((booking) => Date.parse(booking.event_start) < dayEnd && Date.parse(booking.event_end) > dayStart);
              const dayBlocks = blocks.filter((block) => Date.parse(block.start_at) < dayEnd && Date.parse(block.end_at) > dayStart && (block.block_type !== "tentative_hold" || !block.expires_at || Date.parse(block.expires_at) > Date.now()));
              return <div key={dayKey} className={`min-h-24 border-b border-r border-zinc-200 p-1.5 sm:min-h-28 sm:p-2 dark:border-zinc-800 ${inMonth ? "bg-white dark:bg-zinc-950" : "bg-zinc-100/70 text-zinc-400 dark:bg-zinc-900/40 dark:text-zinc-600"}`}>
                <span className="text-xs font-medium">{day.getUTCDate()}</span>
                <div className="mt-1 space-y-1">
                  {dayBlocks.map((block) => <p key={block.id} title={block.block_type === "manual_block" ? "Blackout" : block.block_type} className="truncate rounded-sm bg-amber-100 px-1 py-0.5 text-[10px] font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-200">{block.block_type === "manual_block" ? "Blackout" : block.block_type === "booked" ? "Reserved" : "Hold"}</p>)}
                  {dayBookings.slice(0, 2).map((booking) => <p key={booking.id} title={`${bookingStatus(booking.status)} ${timeLabel(booking.event_start)} UTC`} className="truncate rounded-sm bg-emerald-100 px-1 py-0.5 text-[10px] font-medium capitalize text-emerald-950 dark:bg-emerald-950 dark:text-emerald-200">{bookingStatus(booking.status)} · {timeLabel(booking.event_start)}</p>)}
                  {dayBookings.length > 2 && <p className="px-1 text-[10px] text-zinc-500">+{dayBookings.length - 2} more</p>}
                </div>
              </div>;
            })}
          </div>
        </section>

        <section id="availability" aria-labelledby="availability-heading" className="mb-12 scroll-mt-5 border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <h2 id="availability-heading" className="mb-5 text-lg font-semibold">Availability and blackout dates</h2>
          <BlackoutForm businessId={businessId} />
          <ul className="mt-6 divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {blocks.filter((block) => block.block_type === "manual_block").length ? blocks.filter((block) => block.block_type === "manual_block").map((block) => {
              const startDate = isoDate(block.start_at);
              const lastDate = new Date(Date.parse(block.end_at) - 86400000).toISOString().slice(0, 10);
              return <li key={block.id} className="flex flex-wrap items-center justify-between gap-4 py-3"><p className="text-sm">{startDate}{lastDate !== startDate && ` – ${lastDate}`}</p><RemoveBlackout businessId={businessId} blockId={block.id} /></li>;
            }) : <li className="py-4 text-sm text-zinc-600 dark:text-zinc-400">No blackout dates this month.</li>}
          </ul>
        </section>

        <section id="requests" aria-labelledby="requests-heading" className="scroll-mt-5 border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <h2 id="requests-heading" className="mb-5 text-lg font-semibold">Customer booking requests</h2>
          {requests.length ? <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{requests.map((booking) => <li key={booking.id} className="py-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold">{booking.status === "inquiry" ? "New request" : "Quote sent"} <span className="font-normal text-zinc-500">· {isoDate(booking.event_start)} · {timeLabel(booking.event_start)}–{timeLabel(booking.event_end)} UTC</span></p><p className="mt-1 text-xs text-zinc-500">Request {booking.id.slice(0, 8)} · Received {new Date(booking.created_at).toLocaleDateString()}</p>{booking.notes && <p className="mt-3 whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">{booking.notes}</p>}<Link href={`/account/bookings/${booking.id}`} className="mt-3 inline-flex min-h-10 items-center text-sm font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:text-emerald-300 dark:hover:text-emerald-100">Booking details</Link></div><span className="rounded-sm bg-emerald-100 px-2 py-1 text-xs font-medium capitalize text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{bookingStatus(booking.status)}</span></div><BookingQuoteForm businessId={businessId} booking={booking} /></li>)}</ul> : <p className="border-y border-zinc-200 py-6 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">No open booking requests.</p>}
        </section>
      </div>
    </main>
  );
}