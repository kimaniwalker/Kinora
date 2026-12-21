import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowUpRight, CalendarDays } from "lucide-react";

import { createClient } from "@/utils/supabase/server";
import type { Booking } from "@/types";

type CustomerBooking = Pick<Booking, "id" | "business_id" | "event_start" | "event_end" | "status" | "total_cents" | "deposit_cents" | "created_at">;

function statusLabel(status: Booking["status"]) {
  return status.replaceAll("_", " ");
}

function money(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

async function CustomerBookings() {
  await io();
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: bookings, error } = await supabase.from("bookings")
    .select("id, business_id, event_start, event_end, status, total_cents, deposit_cents, created_at")
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(100);
  if (error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load your booking requests.</p>;
  if (!bookings?.length) return <div className="border-t border-zinc-200 py-10 dark:border-zinc-800"><CalendarDays aria-hidden="true" size={24} className="mb-4 text-emerald-700 dark:text-emerald-400" /><h2 className="text-base font-semibold">No booking requests yet</h2><p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Requests you send to businesses will show up here.</p></div>;

  const businessIds = [...new Set(bookings.map((booking) => booking.business_id))];
  const { data: businesses, error: businessError } = await supabase.from("businesses")
    .select("id, name")
    .in("id", businessIds);
  if (businessError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load your booking requests.</p>;
  const names = new Map((businesses ?? []).map((business) => [business.id, business.name]));

  return <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{(bookings as CustomerBooking[]).map((booking) => <li key={booking.id} className="flex flex-wrap items-center justify-between gap-4 py-5"><div className="min-w-0 space-y-1"><h2 className="wrap-break-word text-base font-semibold">{names.get(booking.business_id) ?? "Business"}</h2><p className="text-sm text-zinc-600 dark:text-zinc-400">{new Date(booking.event_start).toLocaleString()} <span aria-hidden="true">·</span> {money(booking.total_cents)} total</p><p className="text-xs capitalize text-zinc-500 dark:text-zinc-400">{statusLabel(booking.status)} <span aria-hidden="true">·</span> Deposit {money(booking.deposit_cents)}</p></div><Link href={`/account/bookings/${booking.id}`} aria-label={`View booking with ${names.get(booking.business_id) ?? "business"}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900">Details <ArrowUpRight aria-hidden="true" size={16} /></Link></li>)}</ul>;
}

export default function BookingsPage() {
  return <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10"><div className="mx-auto max-w-4xl"><div className="mb-8"><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Account</p><h1 className="text-2xl font-semibold">Bookings</h1></div><Suspense fallback={<p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading bookings...</p>}><CustomerBookings /></Suspense></div></main>;
}