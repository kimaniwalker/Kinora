import "server-only";

import type { Business, BusinessMedia } from "@/types";
import { createClient } from "@/utils/supabase/server";

export type MarketplaceParams = { category?: string | string[]; location?: string | string[]; page?: string | string[] };
export type MarketplaceBusiness = Pick<Business, "id" | "name" | "slug" | "business_type" | "category" | "description" | "city" | "state">;
export type MarketplaceMedia = Pick<BusinessMedia, "business_id" | "placement" | "url" | "alt_text">;
export type MarketplaceFilters = { category: string; location: string; page: number };

const pageSize = 12;
const searchPattern = /^[\p{L}\p{M}\p{N} .&'_-]+$/u;

export function parseMarketplaceFilters(params: MarketplaceParams) {
  if ([params.category, params.location, params.page].some(Array.isArray)) return null;
  const category = typeof params.category === "string" ? params.category.trim() : "";
  const location = typeof params.location === "string" ? params.location.trim() : "";
  const locationParts = location.split(",").map((part) => part.trim());
  if (category.length > 100 || location.length > 100 ||
    (category && !searchPattern.test(category)) || locationParts.length > 2 ||
    (location && locationParts.some((part) => !part || !searchPattern.test(part)))) return null;
  const page = typeof params.page === "string" && /^[1-9]\d{0,4}$/.test(params.page) ? Number(params.page) : 1;
  return { category, location, page };
}

function containsPattern(value: string) {
  return `%${value.replaceAll("\\", "\\\\").replaceAll("_", "\\_")}%`;
}

export async function searchMarketplace(filters: MarketplaceFilters) {
  const supabase = await createClient();
  let query = supabase.from("businesses")
    .select("id, name, slug, business_type, category, description, city, state")
    .eq("is_published", true).is("archived_at", null);
  if (filters.category) query = query.ilike("category", containsPattern(filters.category));
  if (filters.location) {
    const parts = filters.location.split(",").map((part) => part.trim());
    if (parts.length === 2) {
      query = query.ilike("city", containsPattern(parts[0])).ilike("state", containsPattern(parts[1]));
    } else {
      const location = containsPattern(parts[0]);
      query = query.or(`city.ilike.${location},state.ilike.${location}`);
    }
  }
  const start = (filters.page - 1) * pageSize;
  const { data, error } = await query.order("name", { ascending: true }).order("id", { ascending: true }).range(start, start + pageSize);
  if (error) return { status: "error" as const };
  const businesses = (data ?? []) as MarketplaceBusiness[];
  const page = businesses.slice(0, pageSize);
  if (!page.length) return { status: "success" as const, businesses: page, media: [] as MarketplaceMedia[], hasNext: false };
  const { data: media, error: mediaError } = await supabase.from("business_media")
    .select("business_id, placement, url, alt_text")
    .in("business_id", page.map((business) => business.id))
    .in("placement", ["cover", "logo"]).eq("media_kind", "image").is("offering_id", null)
    .order("id", { ascending: true });
  if (mediaError) return { status: "error" as const };
  return { status: "success" as const, businesses: page, media: (media ?? []) as MarketplaceMedia[], hasNext: businesses.length > pageSize };
}