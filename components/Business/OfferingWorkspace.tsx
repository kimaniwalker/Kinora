"use client";

import { useState } from "react";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import Link from "next/link";

import OfferingForm from "@/components/Business/OfferingForm";
import type { BusinessMedia, Offering } from "@/types";

export type OfferingWorkspaceRow = Pick<Offering, "id" | "title" | "description" | "pricing_type" | "base_price_cents" | "weekend_price_cents" | "deposit_percent" | "is_active">;
type OfferingWorkspaceMedia = Pick<BusinessMedia, "id" | "offering_id" | "storage_path" | "url" | "alt_text" | "caption" | "sort_order">;

const pricingLabels: Record<Offering["pricing_type"], string> = {
  flat: "Flat rate",
  hourly: "Hourly",
  daily: "Daily",
  per_person: "Per person",
  per_item: "Per item",
  starting_at: "Starting at",
  custom_quote: "Custom quote",
};

function priceLabel(offering: OfferingWorkspaceRow) {
  if (offering.pricing_type === "custom_quote") return "Custom quote";
  const amount = `$${(offering.base_price_cents / 100).toFixed(2)}`;
  const unit = offering.pricing_type === "flat" || offering.pricing_type === "starting_at" ? "" : ` / ${pricingLabels[offering.pricing_type].toLowerCase().replace("per ", "")}`;
  return `${amount}${unit}`;
}

export default function OfferingWorkspace({
  businessId,
  businessName,
  offerings,
  media,
  initialEditOfferingId,
}: {
  businessId: string;
  businessName: string;
  offerings: OfferingWorkspaceRow[];
  media: OfferingWorkspaceMedia[];
  initialEditOfferingId?: string;
}) {
  const [editing, setEditing] = useState<OfferingWorkspaceRow | null | "new">(() =>
    offerings.find((offering) => offering.id === initialEditOfferingId) ?? null,
  );

  return (
    <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <Link href={`/account/businesses/${businessId}`} className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />{businessName}</Link>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">Business workspace</p>
            <h1 className="text-2xl font-semibold">Service offerings</h1>
          </div>
          {editing === null && <button type="button" onClick={() => setEditing("new")} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"><Plus aria-hidden="true" size={17} />Create offering</button>}
        </div>

        {editing !== null ? (
          <section aria-labelledby="offering-form-heading" className="border-t border-zinc-200 pt-6 dark:border-zinc-800">
            <h2 id="offering-form-heading" className="mb-6 text-lg font-semibold">{editing === "new" ? "New offering" : `Edit ${editing.title}`}</h2>
            <OfferingForm businessId={businessId} offering={editing === "new" ? undefined : editing} media={editing === "new" ? [] : media.filter((item) => item.offering_id === editing.id)} onCancel={() => setEditing(null)} />
          </section>
        ) : offerings.length ? (
          <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {offerings.map((offering) => (
              <li key={offering.id} className="flex flex-wrap items-start justify-between gap-4 py-5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="wrap-break-word text-base font-semibold">{offering.title}</h2>
                    <span className={`rounded-sm px-2 py-1 text-xs font-medium ${offering.is_active ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>{offering.is_active ? "Active" : "Inactive"}</span>
                  </div>
                  <p className="text-sm text-zinc-700 dark:text-zinc-300">{priceLabel(offering)}{offering.weekend_price_cents !== null && ` · Weekends $${(offering.weekend_price_cents / 100).toFixed(2)}`} <span className="text-zinc-500">· {offering.deposit_percent}% deposit · {pricingLabels[offering.pricing_type]}</span></p>
                  {offering.description && <p className="max-w-2xl whitespace-pre-line text-sm text-zinc-600 dark:text-zinc-400">{offering.description}</p>}
                </div>
                <button type="button" onClick={() => setEditing(offering)} aria-label={`Edit ${offering.title}`} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900"><Pencil aria-hidden="true" size={15} />Edit</button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="border-t border-zinc-200 py-10 dark:border-zinc-800">
            <h2 className="text-base font-semibold">No offerings yet</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Create a service to show clients what you offer.</p>
            <button type="button" onClick={() => setEditing("new")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"><Plus aria-hidden="true" size={17} />Create offering</button>
          </div>
        )}
      </div>
    </main>
  );
}