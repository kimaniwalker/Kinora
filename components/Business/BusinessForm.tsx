"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { createBusiness, updateBusiness, type BusinessFormState } from "@/actions/Business/actions";
import type { Business } from "@/types/tables";

type BusinessDetails = Pick<Business, "id" | "name" | "slug" | "category" | "description" | "city" | "state" | "business_type" | "service_radius_miles" | "capacity_max" | "is_published">;

const initialState: BusinessFormState = { status: "idle", message: "" };
const inputClass = "h-11 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-950 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";
const labelClass = "block text-sm font-medium";

export default function BusinessForm({ business }: { business?: BusinessDetails }) {
  const action = business ? updateBusiness.bind(null, business.id) : createBusiness;
  const [result, formAction, pending] = useActionState(action, initialState);
  const [fields, setFields] = useState({
    name: business?.name ?? "",
    slug: business?.slug ?? "",
    category: business?.category ?? "",
    description: business?.description ?? "",
    city: business?.city ?? "Birmingham",
    state: business?.state ?? "AL",
    service_radius_miles: business?.service_radius_miles?.toString() ?? "",
    capacity_max: business?.capacity_max?.toString() ?? "",
    business_type: business?.business_type ?? "contractor",
    is_published: business?.is_published ?? false,
  });

  return (
    <form action={formAction} className="space-y-7" aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-5 disabled:opacity-70">
        <div className="space-y-2">
          <label htmlFor="name" className={labelClass}>Business name</label>
          <input id="name" name="name" required maxLength={120} value={fields.name} onChange={(event) => setFields({ ...fields, name: event.target.value })} className={inputClass} />
        </div>
        <div className="space-y-2">
          <label htmlFor="slug" className={labelClass}>Business URL</label>
          <input id="slug" name="slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="your-business-name" value={fields.slug} onChange={(event) => setFields({ ...fields, slug: event.target.value })} className={inputClass} aria-describedby="slug-hint" />
          <p id="slug-hint" className="text-xs text-zinc-500 dark:text-zinc-400">Lowercase letters, numbers, and hyphens.</p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="business_type" className={labelClass}>Business type</label>
            {business ? (
              <p id="business_type" className="flex h-11 items-center text-sm capitalize">{business.business_type}</p>
            ) : (
              <select id="business_type" name="business_type" value={fields.business_type} onChange={(event) => setFields({ ...fields, business_type: event.target.value as "contractor" | "venue" })} className={inputClass}>
                <option value="contractor">Contractor</option>
                <option value="venue">Venue</option>
              </select>
            )}
          </div>
          <div className="space-y-2">
            <label htmlFor="category" className={labelClass}>Category</label>
            <input id="category" name="category" required maxLength={100} placeholder="e.g. photographer" value={fields.category} onChange={(event) => setFields({ ...fields, category: event.target.value })} className={inputClass} />
          </div>
        </div>
        <div className="space-y-2">
          <label htmlFor="description" className={labelClass}>Description</label>
          <textarea id="description" name="description" maxLength={2000} rows={4} value={fields.description} onChange={(event) => setFields({ ...fields, description: event.target.value })} className={`${inputClass} h-auto py-3`} />
        </div>
        {business && <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="is_published" checked={fields.is_published} onChange={(event) => setFields({ ...fields, is_published: event.target.checked })} className="h-4 w-4 accent-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700" />
          Publish business profile
        </label>}
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="city" className={labelClass}>City</label>
            <input id="city" name="city" required maxLength={100} value={fields.city} onChange={(event) => setFields({ ...fields, city: event.target.value })} className={inputClass} />
          </div>
          <div className="space-y-2">
            <label htmlFor="state" className={labelClass}>State</label>
            <input id="state" name="state" required maxLength={100} value={fields.state} onChange={(event) => setFields({ ...fields, state: event.target.value })} className={inputClass} />
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="service_radius_miles" className={labelClass}>Service radius in miles</label>
            <input id="service_radius_miles" name="service_radius_miles" type="number" min="1" max="2147483647" step="1" value={fields.service_radius_miles} onChange={(event) => setFields({ ...fields, service_radius_miles: event.target.value })} className={inputClass} />
          </div>
          <div className="space-y-2">
            <label htmlFor="capacity_max" className={labelClass}>Maximum capacity</label>
            <input id="capacity_max" name="capacity_max" type="number" min="1" max="2147483647" step="1" value={fields.capacity_max} onChange={(event) => setFields({ ...fields, capacity_max: event.target.value })} className={inputClass} />
          </div>
        </div>
      </fieldset>
      {result.message && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{result.message}</p>}
      <div className="flex flex-wrap items-center gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
        <button type="submit" disabled={pending} className="min-h-11 rounded-md bg-emerald-800 px-5 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-70">{pending ? "Saving..." : business ? "Save changes" : "Create business"}</button>
        <Link href="/account/businesses" className="rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white">Cancel</Link>
      </div>
    </form>
  );
}