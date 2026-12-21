import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import OfferingWorkspace, { type OfferingWorkspaceRow } from "@/components/Business/OfferingWorkspace";
import { createClient } from "@/utils/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type OfferingsPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
};

async function OfferingsContent({ params, searchParams }: OfferingsPageProps) {
  await io();
  const { id } = await params;
  const requestedEditId = (await searchParams).edit;
  const initialEditOfferingId = typeof requestedEditId === "string" && uuidPattern.test(requestedEditId) ? requestedEditId : undefined;
  if (!uuidPattern.test(id)) notFound();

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

  const { data: offerings, error } = await supabase.from("offerings")
    .select("id, title, description, pricing_type, base_price_cents, weekend_price_cents, deposit_percent, is_active")
    .eq("business_id", id)
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: true });
  if (error) return <p role="alert" className="p-8 text-sm text-red-700 dark:text-red-400">Unable to load offerings. Check the offerings table&apos;s Data API access and try again.</p>;

  const offeringIds = (offerings ?? []).map((offering) => offering.id);
  const { data: media, error: mediaError } = offeringIds.length ? await supabase.from("business_media")
    .select("id, offering_id, storage_path, url, alt_text, caption, sort_order")
    .eq("business_id", id)
    .in("offering_id", offeringIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true }) : { data: [], error: null };
  if (mediaError) return <p role="alert" className="p-8 text-sm text-red-700 dark:text-red-400">Unable to load offering photos. Check business media Data API access and try again.</p>;

  return <OfferingWorkspace key={initialEditOfferingId ?? "offerings-list"} businessId={business.id} businessName={business.name} offerings={(offerings ?? []) as OfferingWorkspaceRow[]} media={media ?? []} initialEditOfferingId={initialEditOfferingId} />;
}

export default function OfferingsPage(props: OfferingsPageProps) {
  return <Suspense fallback={<main className="min-h-svh p-8 text-sm text-zinc-600 dark:text-zinc-400">Loading offerings...</main>}><OfferingsContent {...props} /></Suspense>;
}