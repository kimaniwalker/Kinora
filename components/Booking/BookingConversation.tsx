import Link from "next/link";
import { MessageSquare } from "lucide-react";

import MessageComposer, { RefreshMessages } from "@/components/Booking/MessageComposer";
import { getBookingMessages } from "@/utils/booking/messages";

function dateTime(timestamp: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(timestamp));
}

export default async function BookingConversation({ bookingId, customerId, currentUserId, businessName, before }: {
  bookingId: string;
  customerId: string;
  currentUserId: string;
  businessName: string;
  before: string | string[] | undefined;
}) {
  const result = await getBookingMessages(bookingId, before);
  const latestUrl = `/account/bookings/${bookingId}#booking-messages`;
  return <section id="booking-messages" aria-labelledby="messages-heading" className="scroll-mt-5 py-7">
    <div className="mb-5 flex items-center justify-between gap-4"><div className="flex items-center gap-2"><MessageSquare size={19} aria-hidden="true" className="text-emerald-700 dark:text-emerald-400" /><h2 id="messages-heading" className="text-lg font-semibold">Messages</h2></div><RefreshMessages /></div>
    {result.status === "error" ? <p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load messages. Please try again.</p> : result.status === "invalid" ? <p role="alert" className="text-sm text-red-700 dark:text-red-400">These messages are unavailable. <Link href={latestUrl} className="underline underline-offset-2">View latest messages</Link>.</p> : <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">{result.olderCursor ? <Link href={`/account/bookings/${bookingId}?before=${encodeURIComponent(result.olderCursor)}#booking-messages`} className="inline-flex min-h-10 items-center underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">Older messages</Link> : <span />}{before && <Link href={latestUrl} className="inline-flex min-h-10 items-center underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">Latest messages</Link>}</div>
      {result.messages.length ? <ol aria-label="Conversation" className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">{result.messages.map((message) => <li key={message.id} className="py-4"><div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><p className="text-sm font-semibold">{message.sender_id === currentUserId ? "You" : message.sender_id === customerId ? "Customer" : `${businessName} team`}</p><time dateTime={message.created_at} className="text-xs text-zinc-500 dark:text-zinc-400">{dateTime(message.created_at)} UTC</time></div><p className="mt-2 whitespace-pre-wrap wrap-break-word text-sm text-zinc-700 dark:text-zinc-300">{message.body}</p></li>)}</ol> : <p className="border-y border-zinc-200 py-6 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">No messages yet.</p>}
    </>}
    {result.status === "success" && <MessageComposer bookingId={bookingId} />}
  </section>;
}