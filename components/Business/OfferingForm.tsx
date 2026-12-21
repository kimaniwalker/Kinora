"use client";

import { useActionState, useState } from "react";

import { createOffering, updateOffering, type OfferingFormState } from "@/actions/Offering/actions";
import OfferingMediaManager from "@/components/Business/OfferingMediaManager";
import type { BusinessMedia, Offering, PricingType } from "@/types";

type OfferingDetails = Pick<Offering, "id" | "title" | "description" | "pricing_type" | "base_price_cents" | "weekend_price_cents" | "deposit_percent" | "is_active">;
type OfferingMedia = Pick<BusinessMedia, "id" | "offering_id" | "storage_path" | "url" | "alt_text" | "caption" | "sort_order">;

const initialState: OfferingFormState = { status: "idle", message: "" };
const inputClass = "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";
const labelClass = "block text-sm font-medium";
const pricingOptions: { value: PricingType; label: string }[] = [
  { value: "flat", label: "Flat rate" },
  { value: "hourly", label: "Hourly" },
  { value: "daily", label: "Daily" },
  { value: "per_person", label: "Per person" },
  { value: "per_item", label: "Per item" },
  { value: "starting_at", label: "Starting at" },
  { value: "custom_quote", label: "Custom quote" },
];

function dollars(cents: number) {
  return (cents / 100).toFixed(2);
}

export default function OfferingForm({
  businessId,
  offering,
  media,
  onCancel,
}: {
  businessId: string;
  offering?: OfferingDetails;
  media: OfferingMedia[];
  onCancel: () => void;
}) {
  const action = offering
    ? updateOffering.bind(null, businessId, offering.id)
    : createOffering.bind(null, businessId);
  const [result, formAction, pending] = useActionState(action, initialState);
  const [fields, setFields] = useState({
    title: offering?.title ?? "",
    description: offering?.description ?? "",
    pricing_type: offering?.pricing_type ?? "flat" as PricingType,
    base_price: offering ? dollars(offering.base_price_cents) : "",
    weekend_price: offering?.weekend_price_cents === null || offering?.weekend_price_cents === undefined ? "" : dollars(offering.weekend_price_cents),
    deposit_percent: (offering?.deposit_percent ?? 25).toString(),
    is_active: offering?.is_active ?? true,
  });

  return (
    <form action={formAction} className="space-y-6" aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-5 disabled:opacity-70">
        <div className="space-y-2">
          <label htmlFor="offering-title" className={labelClass}>Offering name</label>
          <input id="offering-title" name="title" required maxLength={120} value={fields.title} onChange={(event) => setFields({ ...fields, title: event.target.value })} className={inputClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="offering-description" className={labelClass}>Description</label>
          <textarea id="offering-description" name="description" maxLength={2000} rows={4} value={fields.description} onChange={(event) => setFields({ ...fields, description: event.target.value })} className={`${inputClass} h-auto py-3`} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="pricing-type" className={labelClass}>Pricing type</label>
            <select id="pricing-type" name="pricing_type" value={fields.pricing_type} onChange={(event) => setFields({ ...fields, pricing_type: event.target.value as PricingType })} className={inputClass}>
              {pricingOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="base-price" className={labelClass}>Base price (USD)</label>
            <input id="base-price" name="base_price" type="number" min="0" max="21474836.47" step="0.01" required value={fields.base_price} onChange={(event) => setFields({ ...fields, base_price: event.target.value })} className={inputClass} />
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="weekend-price" className={labelClass}>Weekend price (USD, optional)</label>
            <input id="weekend-price" name="weekend_price" type="number" min="0" max="21474836.47" step="0.01" value={fields.weekend_price} onChange={(event) => setFields({ ...fields, weekend_price: event.target.value })} className={inputClass} />
          </div>
          <div className="space-y-2">
            <label htmlFor="deposit-percent" className={labelClass}>Deposit (%)</label>
            <input id="deposit-percent" name="deposit_percent" type="number" min="0" max="100" step="1" required value={fields.deposit_percent} onChange={(event) => setFields({ ...fields, deposit_percent: event.target.value })} className={inputClass} />
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="is_active" checked={fields.is_active} onChange={(event) => setFields({ ...fields, is_active: event.target.checked })} className="h-4 w-4 accent-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" />
          Active and visible on the public profile
        </label>
      </fieldset>
      {offering && <OfferingMediaManager businessId={businessId} offeringId={offering.id} initialMedia={media} />}
      {result.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{result.message}</p>}
      <div className="flex flex-wrap items-center gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <button type="submit" disabled={pending} className="min-h-11 rounded-md bg-emerald-800 px-5 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-70">{pending ? "Saving..." : offering ? "Save offering" : "Create offering"}</button>
        <button type="button" disabled={pending} onClick={onCancel} className="min-h-11 rounded-sm px-3 text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:opacity-60 dark:text-zinc-300 dark:hover:text-white">Cancel</button>
      </div>
    </form>
  );
}