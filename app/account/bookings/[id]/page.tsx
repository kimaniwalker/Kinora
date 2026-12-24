import Link from "next/link";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";

import { AcceptBookingQuoteButton, BookingQuoteForm } from "@/components/Booking/BookingActions";
import { BookingCheckout } from "@/components/Booking/BookingCheckout";
import BookingConversation from "@/components/Booking/BookingConversation";
import { createClient } from "@/utils/supabase/server";
import type { Booking, BookingLineItem, BusinessMemberRole, Payment, PaymentRefund } from "@/types";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type LineItem = Pick<BookingLineItem, "id" | "title" | "description" | "quantity" | "unit_price_cents" | "subtotal_cents">;
type PaymentRecord = Pick<Payment, "id" | "payment_type" | "status" | "amount_cents" | "created_at" | "processed_at">;
type RefundRecord = Pick<PaymentRefund, "payment_id" | "amount_cents" | "status">;

function amount(cents: number, currency: string) {
  const safeCurrency = /^[a-z]{3}$/i.test(currency) ? currency.toUpperCase() : "USD";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: safeCurrency }).format(cents / 100);
}

function statusText(status: Booking["status"]) {
  return status.replaceAll("_", " ");
}

function dateTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(timestamp));
}

type BookingPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ checkout?: string | string[]; before?: string | string[] }>;
};

async function BookingDetailsContent({ params, searchParams }: BookingPageProps) {
  await io();
  const { id } = await params;
  const query = await searchParams;
  const checkoutReturn = typeof query.checkout === "string" && ["returned", "cancelled"].includes(query.checkout) ? query.checkout : null;
  if (!uuidPattern.test(id)) notFound();

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: booking, error: bookingError } = await supabase.from("bookings")
    .select("id, business_id, customer_id, offering_id, status, currency, event_start, event_end, subtotal_cents, total_cents, deposit_cents, notes, created_at")
    .eq("id", id)
    .maybeSingle();
  if (bookingError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load this booking.</p>;
  if (!booking) notFound();

  const isCustomer = booking.customer_id === user.id;
  const { data: membership, error: membershipError } = await supabase.from("business_members")
    .select("role")
    .eq("business_id", booking.business_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load this booking.</p>;
  const role = membership?.role as BusinessMemberRole | undefined;
  const isParticipant = isCustomer || role !== undefined;
  if (!isParticipant) notFound();
  const canQuote = role === "owner" || role === "manager";

  const [businessResult, lineItemsResult, paymentsResult] = await Promise.all([
    supabase.from("businesses").select("name").eq("id", booking.business_id).maybeSingle(),
    supabase.from("booking_line_items").select("id, title, description, quantity, unit_price_cents, subtotal_cents").eq("booking_id", id).order("id", { ascending: true }),
    supabase.from("payments").select("id, payment_type, status, amount_cents, created_at, processed_at").eq("booking_id", id).order("created_at", { ascending: true }).order("id", { ascending: true }),
  ]);
  if (lineItemsResult.error || paymentsResult.error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load booking details and payment records.</p>;

  const payments = (paymentsResult.data ?? []) as PaymentRecord[];
  const paymentIds = payments.map((payment) => payment.id);
  const refundsResult = paymentIds.length ? await supabase.from("payment_refunds")
    .select("payment_id, amount_cents, status")
    .in("payment_id", paymentIds) : { data: [], error: null };
  if (refundsResult.error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load payment adjustments.</p>;

  const refunds = (refundsResult.data ?? []) as RefundRecord[];
  const refundedByPayment = new Map<string, number>();
  for (const refund of refunds) if (refund.status === "succeeded") refundedByPayment.set(refund.payment_id, (refundedByPayment.get(refund.payment_id) ?? 0) + refund.amount_cents);
  const netPaid = (payment: PaymentRecord) => {
    if (payment.status !== "succeeded" && payment.status !== "partially_refunded") return 0;
    return Math.max(0, payment.amount_cents - (refundedByPayment.get(payment.id) ?? 0));
  };
  const depositPaid = payments.filter((payment) => payment.payment_type === "deposit").reduce((sum, payment) => sum + netPaid(payment), 0);
  const balancePaid = payments.filter((payment) => payment.payment_type !== "deposit").reduce((sum, payment) => sum + netPaid(payment), 0);
  const balanceDue = Math.max(0, booking.total_cents - depositPaid - balancePaid);
  const depositDue = Math.min(balanceDue, Math.max(0, booking.deposit_cents - depositPaid));
  const pendingPayment = payments.find((payment) => payment.status === "pending");
  const canPay = isCustomer && ["deposit_pending", "confirmed", "completed"].includes(booking.status) && booking.currency === "usd";
  const checkoutLabel = pendingPayment ? `Resume ${pendingPayment.payment_type.replaceAll("_", " ")} checkout` :
    balanceDue > 0 ? `Pay ${depositDue > 0 ? "deposit" : "balance"} ${amount(depositDue || balanceDue, booking.currency)}` : null;
  const businessName = businessResult.data?.name ?? "Business";

  return <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10"><div className="mx-auto max-w-3xl">
    <Link href={isCustomer ? "/account/bookings" : `/account/businesses/${booking.business_id}/calendar`} className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />{isCustomer ? "My bookings" : "Business calendar"}</Link>
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Booking · {id.slice(0, 8)}</p><h1 className="text-2xl font-semibold">{businessName}</h1><p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{dateTime(booking.event_start)} to {dateTime(booking.event_end)}</p></div><span className="rounded-sm bg-emerald-100 px-2.5 py-1.5 text-sm font-medium capitalize text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{statusText(booking.status)}</span></header>

    <a href="#booking-messages" className="mb-6 inline-flex min-h-10 items-center text-sm font-medium text-emerald-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:text-emerald-300">Messages</a>

    <section aria-labelledby="booking-status-heading" className="mb-8 border-y border-zinc-200 py-6 dark:border-zinc-800"><h2 id="booking-status-heading" className="mb-4 text-lg font-semibold">Status</h2><ol className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">{(["inquiry", "quoted", "deposit_pending", "confirmed"] as const).map((step) => <li key={step} className={`rounded-md border p-3 capitalize ${booking.status === step ? "border-emerald-700 bg-emerald-50 font-semibold text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100" : "border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400"}`}>{statusText(step)}</li>)}</ol>{booking.status === "completed" && <p className="mt-3 text-sm font-medium">Completed</p>}{["cancelled", "rejected", "expired"].includes(booking.status) && <p className="mt-3 text-sm font-medium capitalize">{statusText(booking.status)}</p>}</section>

    {booking.notes && <section aria-label="Request notes" className="mb-8 border-b border-zinc-200 pb-6 dark:border-zinc-800"><h2 className="mb-2 text-sm font-semibold">Request notes</h2><p className="whitespace-pre-line text-sm text-zinc-700 dark:text-zinc-300">{booking.notes}</p></section>}

    {lineItemsResult.data?.length ? <section aria-labelledby="quote-heading" className="mb-8 border-b border-zinc-200 pb-6 dark:border-zinc-800"><h2 id="quote-heading" className="mb-4 text-lg font-semibold">Quote</h2><ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{(lineItemsResult.data as LineItem[]).map((item) => <li key={item.id} className="flex justify-between gap-4 py-3"><div><p className="text-sm font-medium">{item.title} × {item.quantity}</p>{item.description && <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{item.description}</p>}</div><p className="text-sm font-semibold">{amount(item.subtotal_cents ?? item.unit_price_cents * item.quantity, booking.currency)}</p></li>)}</ul><dl className="mt-4 grid grid-cols-2 gap-2 text-sm"><dt className="text-zinc-600 dark:text-zinc-400">Total</dt><dd className="text-right font-semibold">{amount(booking.total_cents, booking.currency)}</dd><dt className="text-zinc-600 dark:text-zinc-400">Deposit requested</dt><dd className="text-right">{amount(booking.deposit_cents, booking.currency)}</dd></dl>{isCustomer && booking.status === "quoted" && <div className="mt-5 border-t border-zinc-200 pt-5 dark:border-zinc-800"><h3 className="mb-3 text-sm font-semibold">Approve quote</h3><AcceptBookingQuoteButton bookingId={id} /></div>}</section> : canQuote && (booking.status === "inquiry" || booking.status === "quoted") ? <section aria-labelledby="quote-heading" className="mb-8 border-b border-zinc-200 pb-6 dark:border-zinc-800"><h2 id="quote-heading" className="mb-4 text-lg font-semibold">Create quote</h2><BookingQuoteForm businessId={booking.business_id} booking={booking} /></section> : <section className="mb-8 border-b border-zinc-200 pb-6 dark:border-zinc-800"><h2 className="mb-2 text-lg font-semibold">Quote</h2><p className="text-sm text-zinc-600 dark:text-zinc-400">No quote has been provided yet.</p>{isCustomer && booking.status === "quoted" && <AcceptBookingQuoteButton bookingId={id} />}</section>}

    <section aria-labelledby="payments-heading" className="border-b border-zinc-200 pb-6 dark:border-zinc-800"><h2 id="payments-heading" className="mb-4 text-lg font-semibold">Deposit and balance</h2><dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><dt className="text-zinc-600 dark:text-zinc-400">Total</dt><dd className="text-right font-medium">{amount(booking.total_cents, booking.currency)}</dd><dt className="text-zinc-600 dark:text-zinc-400">Deposit due</dt><dd className="text-right">{amount(Math.max(0, booking.deposit_cents - depositPaid), booking.currency)} <span className="text-xs text-zinc-500">of {amount(booking.deposit_cents, booking.currency)}</span></dd><dt className="text-zinc-600 dark:text-zinc-400">Deposit received</dt><dd className="text-right">{amount(depositPaid, booking.currency)}</dd><dt className="text-zinc-600 dark:text-zinc-400">Balance received</dt><dd className="text-right">{amount(balancePaid, booking.currency)}</dd><dt className="font-semibold">Remaining</dt><dd className="text-right font-semibold">{amount(balanceDue, booking.currency)}</dd></dl>
      {payments.length ? <ul className="mt-5 divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{payments.map((payment) => <li key={payment.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="capitalize">{payment.payment_type.replaceAll("_", " ")} · <span className="text-zinc-500">{payment.status.replaceAll("_", " ")}</span></span><span>{amount(payment.amount_cents, booking.currency)}</span></li>)}</ul> : <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">No payments have been recorded.</p>}
      {canPay && <BookingCheckout bookingId={id} label={checkoutLabel} hasPendingPayment={!!pendingPayment} checkoutReturn={checkoutReturn} />}
      <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">Sandbox payments only. Payment status is confirmed by Stripe.</p>
    </section>
    <BookingConversation bookingId={id} customerId={booking.customer_id} currentUserId={user.id} businessName={businessName} before={query.before} />
  </div></main>;
}

export default function BookingDetailsPage(props: BookingPageProps) {
  return <Suspense fallback={<main className="min-h-svh p-8 text-sm text-zinc-600 dark:text-zinc-400">Loading booking...</main>}><BookingDetailsContent {...props} /></Suspense>;
}