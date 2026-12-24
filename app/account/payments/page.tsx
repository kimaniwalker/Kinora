import { Suspense } from "react";

import PaymentHistory from "@/components/Payment/PaymentHistory";

async function CustomerHistory({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  return <PaymentHistory scope={{ kind: "customer" }} page={page} basePath="/account/payments" />;
}

export default function PaymentsPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  return <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10"><div className="mx-auto max-w-4xl"><header className="mb-8"><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Account</p><h1 className="text-2xl font-semibold">Payment history</h1></header><Suspense fallback={<p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Loading payments...</p>}><CustomerHistory searchParams={searchParams} /></Suspense></div></main>;
}