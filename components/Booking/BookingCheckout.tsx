"use client";

import { CreditCard, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useTransition } from "react";

import { startBookingCheckout, type CheckoutState } from "@/actions/Stripe/checkout";

const initialState: CheckoutState = { status: "idle", message: "" };

export function BookingCheckout({ bookingId, label, hasPendingPayment, checkoutReturn }: {
  bookingId: string;
  label: string | null;
  hasPendingPayment: boolean;
  checkoutReturn: string | null;
}) {
  const [state, formAction, pending] = useActionState(startBookingCheckout.bind(null, bookingId), initialState);
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();

  useEffect(() => {
    if (!hasPendingPayment) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") startTransition(() => router.refresh());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasPendingPayment, router]);

  return <div className="mt-5 space-y-3 border-t border-zinc-200 pt-5 dark:border-zinc-800">
    {checkoutReturn === "returned" && hasPendingPayment && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Waiting for Stripe to confirm your payment.</p>}
    {checkoutReturn === "cancelled" && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">You left checkout. You can resume the same payment below.</p>}
    {state.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.message}</p>}
    <div className="flex flex-wrap items-center gap-3">
      {label && <form action={formAction}><button type="submit" disabled={pending} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60"><CreditCard size={16} aria-hidden="true" />{pending ? "Opening checkout..." : label}</button></form>}
      <button type="button" title="Refresh payment status" aria-label="Refresh payment status" disabled={refreshing} onClick={() => startTransition(() => router.refresh())} className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-zinc-300 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-900"><RefreshCw size={16} aria-hidden="true" className={refreshing ? "animate-spin" : ""} /></button>
    </div>
  </div>;
}