"use client";

import { RefreshCw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { sendBookingMessage, type MessageActionState } from "@/actions/Booking/messages";

const initialState: MessageActionState = { status: "idle", message: "" };

export function RefreshMessages() {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  return <button type="button" title="Refresh messages" aria-label="Refresh messages" disabled={refreshing} onClick={() => startTransition(() => router.refresh())} className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-zinc-300 text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"><RefreshCw size={16} aria-hidden="true" className={refreshing ? "animate-spin" : ""} /></button>;
}

export default function MessageComposer({ bookingId }: { bookingId: string }) {
  const [state, formAction, pending] = useActionState(sendBookingMessage.bind(null, bookingId), initialState);
  const [body, setBody] = useState("");
  return <form action={formAction} className="mt-5 space-y-3" aria-busy={pending}>
    <label htmlFor="booking-message-body" className="block text-sm font-medium">Message</label>
    <textarea id="booking-message-body" name="body" required maxLength={4000} rows={3} value={body} onChange={(event) => setBody(event.target.value)} className="block w-full rounded-md border border-zinc-300 bg-white px-3 py-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50" />
    {state.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{state.message}</p>}
    <button type="submit" disabled={pending || !body.trim()} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"><Send size={16} aria-hidden="true" />{pending ? "Sending..." : "Send message"}</button>
  </form>;
}