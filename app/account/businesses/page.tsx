import Link from "next/link";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Plus, ArrowUpRight, Building2 } from "lucide-react";

import { createClient } from "@/utils/supabase/server";

async function BusinessList({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await io();
  const requestedPage = (await searchParams).page;
  const page = typeof requestedPage === "string" && /^[1-9][0-9]{0,5}$/.test(requestedPage) ? Number(requestedPage) : 1;
  const pageSize = 20;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase.from("business_members")
    .select("business_id, role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize);

  if (membershipError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load your businesses. Please try again later.</p>;
  if (!memberships?.length && page === 1) return <div className="border-t border-zinc-200 py-12 dark:border-zinc-800"><Building2 aria-hidden="true" size={24} className="mb-4 text-emerald-700 dark:text-emerald-400" /><h2 className="text-base font-semibold">No businesses yet</h2><p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Your businesses will appear here.</p></div>;

  const currentMemberships = memberships?.slice(0, pageSize) ?? [];
  const hasNext = (memberships?.length ?? 0) > pageSize;

  const { data: businesses, error } = currentMemberships.length ? await supabase.from("businesses")
    .select("id, name, slug, business_type, category, city, state, is_published")
    .in("id", currentMemberships.map((membership) => membership.business_id))
    .is("archived_at", null)
    .order("name", { ascending: true })
    .order("id", { ascending: true }) : { data: [], error: null };

  if (error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load your businesses. Please try again later.</p>;

  const roles = new Map(currentMemberships.map((membership) => [membership.business_id, membership.role]));
  return (
    <>
    {!businesses?.length && <p className="border-t border-zinc-200 py-8 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">No active businesses on this page.</p>}
    <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {businesses?.map((business) => {
        const role = roles.get(business.id);
        const canEdit = role === "owner" || role === "manager";
        return (
          <li key={business.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div className="min-w-0 space-y-1">
              <h2 className="wrap-break-word text-base font-semibold">{business.name}</h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{business.category} <span aria-hidden="true">&middot;</span> {business.city}, {business.state}</p>
              <p className="text-xs capitalize text-zinc-500 dark:text-zinc-400">{business.business_type} <span aria-hidden="true">&middot;</span> {role} <span aria-hidden="true">&middot;</span> {business.is_published ? "Published" : "Draft"}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {business.is_published && <Link href={`/businesses/${business.slug}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950">View public profile <ArrowUpRight aria-hidden="true" size={16} /></Link>}
              {canEdit && <Link href={`/account/businesses/${business.id}`} aria-label={`Edit ${business.name}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900">Edit <ArrowUpRight aria-hidden="true" size={16} /></Link>}
            </div>
          </li>
        );
      })}
    </ul>
    {(page > 1 || hasNext) && <nav aria-label="Business pages" className="mt-5 flex items-center gap-5 text-sm font-medium">
      {page > 1 && <Link className="hover:underline" href={`/account/businesses?page=${page - 1}`}>Previous</Link>}
      <span className="text-zinc-500">Page {page}</span>
      {hasNext && <Link className="hover:underline" href={`/account/businesses?page=${page + 1}`}>Next</Link>}
    </nav>}
    </>
  );
}

export default function BusinessesPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  return (
    <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Account</p><h1 className="text-2xl font-semibold">Businesses</h1></div>
          <Link href="/account/businesses/new" className="inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"><Plus aria-hidden="true" size={17} />Create business</Link>
        </div>
        <Suspense fallback={<p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading businesses...</p>}><BusinessList searchParams={searchParams} /></Suspense>
      </div>
    </main>
  );
}