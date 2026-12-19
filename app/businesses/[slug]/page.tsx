import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";

import type { Business, BusinessMedia } from "@/types";
import { createClient } from "@/utils/supabase/server";

type PublicBusiness = Pick<Business, "id" | "name" | "slug" | "business_type" | "category" | "description" | "city" | "state">;
type PublicMedia = Pick<BusinessMedia, "id" | "placement" | "media_kind" | "url" | "alt_text" | "caption" | "sort_order">;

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
    .select("id, placement, media_kind, url, alt_text, caption, sort_order")
    .eq("business_id", business.id)
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  return {
    business: business as PublicBusiness,
    media: (mediaError ? [] : media ?? []) as PublicMedia[],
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

  const { business, media } = page;
  const logo = media.find((item) => item.placement === "logo" && item.media_kind === "image");
  const cover = media.find((item) => item.placement === "cover" && item.media_kind === "image");
  const gallery = media.filter((item) => item.placement === "gallery" && item.media_kind === "image");

  return (
    <main className="min-h-svh bg-white text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="mx-auto flex min-h-16 max-w-5xl items-center px-5 sm:px-8">
        <Link href="/" className="inline-flex items-center gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">
          <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-800 text-sm font-bold text-white">K</span>
          <span className="text-base font-semibold">Kinora</span>
        </Link>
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