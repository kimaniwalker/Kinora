import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";

import PaymentHistory from "@/components/Payment/PaymentHistory";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

async function BusinessHistory({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { page } = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return <><Link href={`/account/businesses/${id}/payments`} className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />Payments and contracts</Link><header className="mb-8"><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Business</p><h1 className="text-2xl font-semibold">Payment history</h1></header><PaymentHistory scope={{ kind: "business", businessId: id }} page={page} basePath={`/account/businesses/${id}/payments/history`} /></>;
}

export default function BusinessPaymentHistoryPage(props: PageProps) {
  return <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10"><div className="mx-auto max-w-4xl"><Suspense fallback={<p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading payments...</p>}><BusinessHistory {...props} /></Suspense></div></main>;
}