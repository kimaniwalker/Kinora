import Link from "next/link";
import { ArrowLeft, CalendarDays, ClipboardList, CreditCard } from "lucide-react";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import BusinessForm from "@/components/Business/BusinessForm";
import BusinessMediaManager from "@/components/Business/BusinessMediaManager";
import type { BusinessMedia } from "@/types";
import { createClient } from "@/utils/supabase/server";

async function EditBusinessForm({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase.from("business_members")
    .select("role").eq("business_id", id).eq("user_id", user.id).maybeSingle();
  if (membershipError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load this business. Please try again later.</p>;
  if (!membership || !["owner", "manager"].includes(membership.role)) notFound();

  const { data: business, error } = await supabase.from("businesses")
    .select("id, name, slug, category, description, city, state, business_type, service_radius_miles, capacity_max, is_published")
    .eq("id", id).is("archived_at", null).maybeSingle();
  if (error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load this business. Please try again later.</p>;
  if (!business) notFound();

  const { data: media, error: mediaError } = await supabase.from("business_media")
    .select("id, business_id, offering_id, placement, media_kind, storage_path, url, alt_text, caption, sort_order, is_featured, uploaded_by, created_at, updated_at")
    .eq("business_id", id)
    .is("offering_id", null)
    .order("placement", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  return (
    <div className="space-y-10">
      <div className="flex justify-end">
        <Link href={`/account/businesses/${id}/payments`} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><CreditCard aria-hidden="true" size={17} />Payments and contracts</Link>
        <Link href={`/account/businesses/${id}/calendar`} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><CalendarDays aria-hidden="true" size={17} />Calendar</Link>
        <Link href={`/account/businesses/${id}/offerings`} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><ClipboardList aria-hidden="true" size={17} />Service offerings</Link>
      </div>
      <BusinessForm business={business} />
      {mediaError ? (
        <p role="alert" className="border-t border-zinc-200 pt-7 text-sm text-red-700 dark:border-zinc-800 dark:text-red-400">Unable to load business media. Check the media table&apos;s Data API access and try again.</p>
      ) : (
        <BusinessMediaManager businessId={business.id} initialMedia={(media ?? []) as BusinessMedia[]} />
      )}
    </div>
  );
}

export default function EditBusinessPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10">
      <div className="mx-auto max-w-2xl">
        <Link href="/account/businesses" className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />Businesses</Link>
        <h1 className="mb-8 text-2xl font-semibold">Edit business</h1>
        <Suspense fallback={<p role="status" className="text-sm">Loading business...</p>}><EditBusinessForm params={params} /></Suspense>
      </div>
    </main>
  );
}