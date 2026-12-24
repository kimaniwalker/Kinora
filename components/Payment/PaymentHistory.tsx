import Link from "next/link";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ReceiptText } from "lucide-react";

import { getPaymentHistory } from "@/utils/payments/history";

type HistoryScope = { kind: "customer" } | { kind: "business"; businessId: string };

function amount(cents: number, currency: string) {
  const safeCurrency = /^[a-z]{3}$/i.test(currency) ? currency.toUpperCase() : "USD";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: safeCurrency }).format(cents / 100);
}

function dateTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(timestamp));
}

export default async function PaymentHistory({ scope, page, basePath }: {
  scope: HistoryScope;
  page: string | string[] | undefined;
  basePath: string;
}) {
  await io();
  const result = await getPaymentHistory(scope, page);
  if (result.status === "unauthenticated") redirect("/login");
  if (result.status === "forbidden") notFound();
  if (result.status !== "success") return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load payment history. Please try again.</p>;

  const buttonClass = "inline-flex min-h-11 items-center gap-1 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900";
  return <section aria-label="Payment history">
    {result.payments.length ? <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{result.payments.map((payment) => <li key={payment.id} className="py-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2"><h2 className="wrap-break-word text-base font-semibold">{scope.kind === "customer" ? payment.bookings.businesses?.name ?? "Business" : `Booking ${payment.booking_id.slice(0, 8)}`}</h2><span className="rounded-sm bg-zinc-100 px-2 py-1 text-xs font-medium capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">{payment.status.replaceAll("_", " ")}</span></div>
          <p className="text-sm capitalize text-zinc-600 dark:text-zinc-400">{payment.payment_type.replaceAll("_", " ")} <span aria-hidden="true">·</span> {dateTime(payment.created_at)} UTC</p>
          {payment.processed_at && <p className="text-xs text-zinc-500 dark:text-zinc-400">Processed {dateTime(payment.processed_at)} UTC</p>}
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Event {dateTime(payment.bookings.event_start)} UTC</p>
        </div>
        <p className="text-base font-semibold tabular-nums">{amount(payment.amount_cents, payment.currency)}</p>
      </div>
      {payment.payment_refunds.length > 0 && <div className="mt-4 border-l-2 border-zinc-200 pl-3 dark:border-zinc-700"><h3 className="mb-2 text-xs font-semibold uppercase text-zinc-500 dark:text-zinc-400">Refunds</h3><ul className="space-y-2">{payment.payment_refunds.slice(0, 20).map((refund) => <li key={refund.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"><span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400"><ArrowDownLeft size={14} aria-hidden="true" /><span className="capitalize">{refund.status}</span> <span aria-hidden="true">·</span> {dateTime(refund.created_at)} UTC</span><span className="tabular-nums">{amount(refund.amount_cents, payment.currency)}</span></li>)}</ul>{payment.payment_refunds.length > 20 && <p className="mt-2 text-xs text-zinc-500">Additional refunds are not shown.</p>}</div>}
      <Link href={`/account/bookings/${payment.booking_id}`} className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:text-emerald-300 dark:hover:text-emerald-100">Booking details <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </li>)}</ul> : <div className="border-y border-zinc-200 py-10 dark:border-zinc-800"><ReceiptText aria-hidden="true" size={24} className="mb-4 text-emerald-700 dark:text-emerald-400" /><h2 className="text-base font-semibold">No payments found</h2>{result.page > 1 && <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">There are no payments on this page.</p>}</div>}
    {(result.page > 1 || result.hasNext) && <nav aria-label="Payment history pages" className="mt-5 flex items-center justify-between gap-3"><div>{result.page > 1 && <Link href={`${basePath}?page=${result.page - 1}`} className={buttonClass}><ChevronLeft size={16} aria-hidden="true" />Previous</Link>}</div><span className="text-sm text-zinc-500">Page {result.page}</span><div>{result.hasNext && <Link href={`${basePath}?page=${result.page + 1}`} className={buttonClass}>Next<ChevronRight size={16} aria-hidden="true" /></Link>}</div></nav>}
  </section>;
}