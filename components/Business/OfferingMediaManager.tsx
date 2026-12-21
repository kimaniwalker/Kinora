"use client";

import Image from "next/image";
import { useState, type ChangeEvent } from "react";
import { Trash2, Upload } from "lucide-react";

import type { BusinessMedia } from "@/types";
import { createClient } from "@/utils/supabase/browser";

type OfferingMedia = Pick<BusinessMedia, "id" | "offering_id" | "storage_path" | "url" | "alt_text" | "caption" | "sort_order">;

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const maximumFileSize = 5 * 1024 * 1024;

export default function OfferingMediaManager({
  businessId,
  offeringId,
  initialMedia,
}: {
  businessId: string;
  offeringId: string;
  initialMedia: OfferingMedia[];
}) {
  const [media, setMedia] = useState(initialMedia);
  const [uploading, setUploading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function uploadFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;

    if (files.some((file) => !extensions[file.type] || file.size === 0 || file.size > maximumFileSize)) {
      setError("Choose JPEG, PNG, or WebP images up to 5 MB each.");
      setMessage("");
      return;
    }

    setError("");
    setMessage("");
    setUploading(true);
    try {
      const supabase = createClient();
      const bucket = supabase.storage.from("public-media");
      let nextSortOrder = media.length;

      for (const file of files) {
        const id = crypto.randomUUID();
        const storagePath = `${businessId}/offering-${offeringId}-${id}.${extensions[file.type]}`;
        const { data: uploaded, error: uploadError } = await bucket.upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });
        if (uploadError || !uploaded) throw new Error("Upload failed");

        const url = bucket.getPublicUrl(uploaded.path).data.publicUrl;
        const row = {
          id,
          business_id: businessId,
          offering_id: offeringId,
          placement: "gallery" as const,
          media_kind: "image" as const,
          storage_path: uploaded.path,
          url,
          sort_order: nextSortOrder,
        };
        const { error: insertError } = await supabase.from("business_media").insert(row);
        if (insertError) {
          await bucket.remove([uploaded.path]);
          throw new Error("Unable to attach image to offering");
        }

        setMedia((current) => [...current, {
          ...row,
          alt_text: null,
          caption: null,
        }]);
        nextSortOrder += 1;
      }

      setMessage(files.length === 1 ? "Offering image uploaded." : `${files.length} offering images uploaded.`);
    } catch {
      setError("Unable to upload the image. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  async function removeMedia(item: OfferingMedia) {
    setError("");
    setMessage("");
    setRemovingId(item.id);
    try {
      const supabase = createClient();
      const { data, error: deleteError } = await supabase.from("business_media")
        .delete()
        .eq("id", item.id)
        .eq("business_id", businessId)
        .eq("offering_id", offeringId)
        .select("id")
        .maybeSingle();
      if (deleteError || !data) throw new Error("Unable to remove media record");

      setMedia((current) => current.filter((entry) => entry.id !== item.id));
      const { error: storageError } = await supabase.storage.from("public-media").remove([item.storage_path]);
      if (storageError) {
        setError("The image was removed from the offering, but its stored file could not be deleted.");
      } else {
        setMessage("Offering image removed.");
      }
    } catch {
      setError("Unable to remove this image. Please try again.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <section aria-labelledby="offering-media-heading" className="space-y-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
      <div>
        <h3 id="offering-media-heading" className="text-base font-semibold">Offering photos</h3>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">JPEG, PNG, or WebP, up to 5 MB each. Uploaded files are publicly accessible.</p>
      </div>
      <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900 ${(uploading || removingId) ? "pointer-events-none opacity-60" : ""}`}>
        <Upload aria-hidden="true" size={16} />{uploading ? "Uploading..." : "Upload photos"}
        <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading || removingId !== null} onChange={(event) => void uploadFiles(event)} className="sr-only" />
      </label>
      {media.length ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {media.map((item) => (
            <li key={item.id} className="relative aspect-4/3 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-900">
              <Image src={item.url} alt={item.alt_text || "Offering photo"} fill unoptimized className="object-cover" />
              <button type="button" title="Remove offering photo" aria-label="Remove offering photo" onClick={() => void removeMedia(item)} disabled={uploading || removingId !== null} className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-md bg-white/95 text-zinc-800 shadow-sm hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:bg-zinc-950/95 dark:text-zinc-100"><Trash2 aria-hidden="true" size={17} /></button>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-zinc-600 dark:text-zinc-400">No offering photos yet.</p>}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    </section>
  );
}