import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";

import BookingRequestForm, { SignInToRequest } from "@/components/Calendar/BookingRequestForm";
import type { Business, BusinessMedia, Offering } from "@/types";
import { createClient } from "@/utils/supabase/server";

type PublicBusiness = Pick<Business, "id" | "name" | "slug" | "business_type" | "category" | "description" | "city" | "state">;
type PublicMedia = Pick<BusinessMedia, "id" | "offering_id" | "placement" | "media_kind" | "url" | "alt_text" | "caption" | "sort_order">;
type PublicOffering = Pick<Offering, "id" | "title" | "description" | "pricing_type" | "base_price_cents" | "weekend_price_cents" | "deposit_percent">;

const getPublicBusiness = cache(async (slug: string) => {
  await io();
  const supabase = await createClient();
  const { data: business, error } = await supabase.from("businesses")
    .select("id, name, slug, business_type, category, description, city, state")
    .eq("slug", slug)
    .eq("is_published", true)
    .is("archived_at", null)
    .maybeSingle();

  if (error || !business) return null;

  const { data: media, error: mediaError } = await supabase.from("business_media")
    .select("id, offering_id, placement, media_kind, url, alt_text, caption, sort_order")
    .eq("business_id", business.id)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  const { data: offerings, error: offeringsError } = await supabase.from("offerings")
    .select("id, title, description, pricing_type, base_price_cents, weekend_price_cents, deposit_percent")
    .eq("business_id", business.id)
    .eq("is_active", true)
    .order("title", { ascending: true })
    .order("id", { ascending: true });

  return {
    business: business as PublicBusiness,
    media: (mediaError ? [] : media ?? []) as PublicMedia[],
    offerings: (offeringsError ? [] : offerings ?? []) as PublicOffering[],
  };
});

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicBusiness(slug);
  if (!page) return { title: "Business not found | Kinora" };

  const description = page.business.description || `${page.business.category} in ${page.business.city}, ${page.business.state}`;
  const cover = page.media.find((item) => item.placement === "cover" && item.media_kind === "image");
  return {
    title: `${page.business.name} | Kinora`,
    description,
    openGraph: {
      title: page.business.name,
      description,
      type: "website",
      ...(cover ? { images: [cover.url] } : {}),
    },
  };
}

async function PublicBusinessDetails({ params }: PageProps) {
  const { slug } = await params;
  const page = await getPublicBusiness(slug);
  if (!page) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const { business, media, offerings } = page;
  const logo = media.find((item) => item.placement === "logo" && item.media_kind === "image");
  const cover = media.find((item) => item.placement === "cover" && item.media_kind === "image");
  const gallery = media.filter((item) => item.placement === "gallery" && item.media_kind === "image" && item.offering_id === null);

  return (
    <main className="min-h-svh bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-800 text-sm font-bold text-white">K</span>
          <span className="text-base font-semibold">Kinora</span>
        </Link>
        <Link href="/#results" className="inline-flex min-h-10 items-center text-sm font-medium text-zinc-700 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-emerald-300">Browse businesses</Link>
      </header>

      <div className="mx-auto max-w-5xl px-5 pb-16 sm:px-8">
        <div className="relative aspect-video overflow-hidden rounded-md bg-emerald-950 sm:aspect-[2.4/1]">
          {cover && <Image src={cover.url} alt={cover.alt_text || `${business.name} cover photo`} fill priority unoptimized className="object-cover" sizes="(max-width: 1024px) 100vw, 1024px" />}
        </div>

        <section className="relative -mt-10 flex flex-wrap items-end gap-5 sm:-mt-12">
          {logo && <Image src={logo.url} alt={logo.alt_text || `${business.name} logo`} width={96} height={96} unoptimized className="h-24 w-24 rounded-md border-4 border-white bg-white object-cover dark:border-zinc-950 dark:bg-zinc-900" />}
          <div className="min-w-0 flex-1 pb-1">
            <p className="mb-1 text-sm font-medium capitalize text-emerald-800 dark:text-emerald-300">{business.category} <span aria-hidden="true">&middot;</span> {business.business_type}</p>
            <h1 className="wrap-break-word text-3xl font-semibold">{business.name}</h1>
            <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400"><MapPin aria-hidden="true" size={16} />{business.city}, {business.state}</p>
          </div>
        </section>

        {business.description && <section aria-label="About" className="mt-10 max-w-3xl border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <p className="whitespace-pre-line text-base leading-7 text-zinc-700 dark:text-zinc-300">{business.description}</p>
        </section>}

        {offerings.length > 0 && <section aria-labelledby="offerings-heading" className="mt-10 border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <h2 id="offerings-heading" className="mb-5 text-lg font-semibold">Services</h2>
          <ul className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {offerings.map((offering) => {
              const pricingLabel = offering.pricing_type === "custom_quote"
                ? "Custom quote"
                : `$${(offering.base_price_cents / 100).toFixed(2)}${offering.pricing_type === "flat" || offering.pricing_type === "starting_at" ? "" : ` / ${offering.pricing_type.replace("per_", "")}`}`;
              return <li key={offering.id} className="flex flex-wrap justify-between gap-3 py-5">
                <div className="min-w-0 flex-1">
                  <h3 className="wrap-break-word text-base font-semibold">{offering.title}</h3>
                  {offering.description && <p className="mt-1 whitespace-pre-line text-sm text-zinc-600 dark:text-zinc-400">{offering.description}</p>}
                  {media.some((item) => item.offering_id === offering.id && item.media_kind === "image") && <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {media.filter((item) => item.offering_id === offering.id && item.media_kind === "image").map((item) => <li key={item.id} className="relative aspect-4/3 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-900"><Image src={item.url} alt={item.alt_text || item.caption || `${offering.title} photo`} fill unoptimized className="object-cover" sizes="(max-width: 640px) 50vw, 33vw" /></li>)}
                  </ul>}
                </div>
                <p className="text-sm font-semibold">{pricingLabel}{offering.weekend_price_cents !== null && <span className="block text-xs font-normal text-zinc-600 dark:text-zinc-400">Weekends ${((offering.weekend_price_cents ?? 0) / 100).toFixed(2)}</span>}</p>
              </li>;
            })}
          </ul>
        </section>}

        <section aria-labelledby="booking-request-heading" className="mt-10 border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <h2 id="booking-request-heading" className="mb-2 text-lg font-semibold">Request a booking</h2>
          <p className="mb-5 text-sm text-zinc-600 dark:text-zinc-400">A request is not a confirmed booking. The business will review your dates and send a quote.</p>
          {user ? <BookingRequestForm businessId={business.id} offerings={offerings} /> : <SignInToRequest businessSlug={business.slug} />}
        </section>

        {gallery.length > 0 && <section aria-labelledby="gallery-heading" className="mt-10 border-t border-zinc-200 pt-7 dark:border-zinc-800">
          <h2 id="gallery-heading" className="mb-5 text-lg font-semibold">Gallery</h2>
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {gallery.map((item) => (
              <li key={item.id} className="overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-900">
                <div className="relative aspect-4/3">
                  <Image src={item.url} alt={item.alt_text || item.caption || `${business.name} gallery photo`} fill unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover" />
                </div>
                {item.caption && <p className="px-3 py-2 text-sm text-zinc-600 dark:text-zinc-400">{item.caption}</p>}
              </li>
            ))}
          </ul>
        </section>}
      </div>
    </main>
  );
}

export default function PublicBusinessPage({ params }: PageProps) {
  return <Suspense fallback={<main className="mx-auto min-h-svh w-full max-w-5xl px-5 py-12 text-sm text-zinc-600 dark:text-zinc-400 sm:px-8">Loading business profile...</main>}><PublicBusinessDetails params={params} /></Suspense>;
}