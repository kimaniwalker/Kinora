import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import CalendarWorkspace from "@/components/Calendar/CalendarWorkspace";
import type { AvailabilityBlock, Booking } from "@/types";
import { createClient } from "@/utils/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

type CalendarPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
};

async function CalendarContent({ params, searchParams }: CalendarPageProps) {
  await io();
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const requestedMonth = (await searchParams).month;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const month = typeof requestedMonth === "string" && monthPattern.test(requestedMonth) ? requestedMonth : currentMonth;
  const [year, monthNumber] = month.split("-").map(Number);
  const rangeStart = new Date(Date.UTC(year, monthNumber - 1, 1)).toISOString();
  const rangeEnd = new Date(Date.UTC(year, monthNumber, 1)).toISOString();

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase.from("business_members")
    .select("role")
    .eq("business_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) return <p role="alert" className="p-8 text-sm text-red-700 dark:text-red-400">Unable to load this business workspace.</p>;
  if (!membership || (membership.role !== "owner" && membership.role !== "manager")) notFound();

  const { data: business, error: businessError } = await supabase.from("businesses")
    .select("id, name")
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  if (businessError) return <p role="alert" className="p-8 text-sm text-red-700 dark:text-red-400">Unable to load this business workspace.</p>;
  if (!business) notFound();

  const [bookingResult, blockResult, requestResult] = await Promise.all([
    supabase.from("bookings")
      .select("id, event_start, event_end, status, notes, offering_id, created_at")
      .eq("business_id", id)
      .lt("event_start", rangeEnd)
      .gt("event_end", rangeStart)
      .order("event_start", { ascending: true })
      .order("id", { ascending: true })
      .limit(200),
    supabase.from("availability_blocks")
      .select("id, start_at, end_at, block_type, resource_key, booking_id, expires_at")
      .eq("business_id", id)
      .eq("is_active", true)
      .lt("start_at", rangeEnd)
      .gt("end_at", rangeStart)
      .order("start_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(200),
    supabase.from("bookings")
      .select("id, event_start, event_end, status, notes, offering_id, created_at")
      .eq("business_id", id)
      .in("status", ["inquiry", "quoted"])
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(50),
  ]);

  if (bookingResult.error || blockResult.error || requestResult.error) {
    return <p role="alert" className="p-8 text-sm text-red-700 dark:text-red-400">Unable to load calendar data. Please check the bookings and availability Data API access.</p>;
  }

  return <CalendarWorkspace
    businessId={business.id}
    businessName={business.name}
    month={month}
    bookings={(bookingResult.data ?? []) as Pick<Booking, "id" | "event_start" | "event_end" | "status" | "notes" | "offering_id" | "created_at">[]}
    blocks={(blockResult.data ?? []) as Pick<AvailabilityBlock, "id" | "start_at" | "end_at" | "block_type" | "resource_key" | "booking_id" | "expires_at">[]}
    requests={(requestResult.data ?? []) as Pick<Booking, "id" | "event_start" | "event_end" | "status" | "notes" | "offering_id" | "created_at">[]}
  />;
}

export default function CalendarPage(props: CalendarPageProps) {
  return <Suspense fallback={<main className="min-h-svh p-8 text-sm text-zinc-600 dark:text-zinc-400">Loading calendar...</main>}><CalendarContent {...props} /></Suspense>;
}