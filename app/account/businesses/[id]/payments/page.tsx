import Link from "next/link";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import ConnectOnboarding from "@/components/Stripe/ConnectOnboarding";
import { createClient } from "@/utils/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function PaymentsContent({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase.from("business_members")
    .select("role")
    .eq("business_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load payment setup.</p>;
  if (!membership || (membership.role !== "owner" && membership.role !== "manager")) notFound();

  const { data: business, error } = await supabase.from("businesses")
    .select("id, name")
    .eq("id", id)
    .is("archived_at", null)
    .maybeSingle();
  if (error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load payment setup.</p>;
  if (!business) notFound();

  const configured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
  return <><Link href={`/account/businesses/${id}/payments/history`} className="mb-6 inline-flex min-h-11 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><ReceiptText aria-hidden="true" size={17} />Payment history</Link><ConnectOnboarding businessId={business.id} publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""} configured={configured} /></>;
}

export default function PaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  return <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10"><div className="mx-auto max-w-3xl"><Link href="/account/businesses" className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />Businesses</Link><h1 className="mb-8 text-2xl font-semibold">Payments and contracts</h1><Suspense fallback={<p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading Stripe setup...</p>}><PaymentsContent params={params} /></Suspense></div></main>;
}