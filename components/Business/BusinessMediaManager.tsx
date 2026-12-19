"use client";

import Image from "next/image";
import { useState, type ChangeEvent } from "react";
import { Trash2, Upload } from "lucide-react";

import type { BusinessMedia, BusinessMediaPlacement } from "@/types";
import { createClient } from "@/utils/supabase/browser";

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const maximumFileSize = 5 * 1024 * 1024;
const uploadAccept = "image/jpeg,image/png,image/webp";
const uploadLabel: Record<BusinessMediaPlacement, string> = {
  logo: "Logo",
  cover: "Cover photo",
  gallery: "Gallery photos",
};

export default function BusinessMediaManager({
  businessId,
  initialMedia,
}: {
  businessId: string;
  initialMedia: BusinessMedia[];
}) {
  const [media, setMedia] = useState(initialMedia);
  const [uploadingPlacement, setUploadingPlacement] = useState<BusinessMediaPlacement | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function uploadFiles(event: ChangeEvent<HTMLInputElement>, placement: BusinessMediaPlacement) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (!files.length) return;

    if (placement !== "gallery" && media.some((item) => item.placement === placement)) {
      setError(`Remove the current ${uploadLabel[placement].toLowerCase()} before uploading a replacement.`);
      setMessage("");
      return;
    }
    if (files.some((file) => !extensions[file.type] || file.size === 0 || file.size > maximumFileSize)) {
      setError("Choose JPEG, PNG, or WebP images up to 5 MB each.");
      setMessage("");
      return;
    }

    setError("");
    setMessage("");
    setUploadingPlacement(placement);
    try {
      const supabase = createClient();
      const bucket = supabase.storage.from("public-media");
      let nextSortOrder = media.filter((item) => item.placement === placement).length;

      for (const file of files) {
        const id = crypto.randomUUID();
        const storagePath = `${businessId}/${placement}-${id}.${extensions[file.type]}`;
        const { data: uploaded, error: uploadError } = await bucket.upload(storagePath, file, {
          contentType: file.type,
          upsert: false,
        });
        if (uploadError || !uploaded) throw new Error("Upload failed");

        const url = bucket.getPublicUrl(uploaded.path).data.publicUrl;
        const row = {
          id,
          business_id: businessId,
          placement,
          media_kind: "image" as const,
          storage_path: uploaded.path,
          url,
          sort_order: nextSortOrder,
        };
        const { error: insertError } = await supabase.from("business_media").insert(row);
        if (insertError) {
          await bucket.remove([uploaded.path]);
          throw new Error("Unable to attach image to business");
        }

        const timestamp = new Date().toISOString();
        setMedia((current) => [...current, {
          ...row,
          offering_id: null,
          alt_text: null,
          caption: null,
          is_featured: false,
          uploaded_by: null,
          created_at: timestamp,
          updated_at: timestamp,
        }]);
        nextSortOrder += 1;
      }

      setMessage(files.length === 1 ? `${uploadLabel[placement]} uploaded.` : `${files.length} gallery photos uploaded.`);
    } catch {
      setError("Unable to upload the image. Check your connection and try again.");
    } finally {
      setUploadingPlacement(null);
    }
  }

  async function removeMedia(item: BusinessMedia) {
    setError("");
    setMessage("");
    setRemovingId(item.id);
    try {
      const supabase = createClient();
      const { data, error: deleteError } = await supabase.from("business_media")
        .delete()
        .eq("id", item.id)
        .eq("business_id", businessId)
        .select("id")
        .maybeSingle();
      if (deleteError || !data) throw new Error("Unable to remove media record");

      setMedia((current) => current.filter((entry) => entry.id !== item.id));
      const { error: storageError } = await supabase.storage.from("public-media").remove([item.storage_path]);
      if (storageError) {
        setError("The image was removed from the business, but its stored file could not be deleted.");
      } else {
        setMessage(`${uploadLabel[item.placement]} removed.`);
      }
    } catch {
      setError("Unable to remove this image. Please try again.");
    } finally {
      setRemovingId(null);
    }
  }

  function renderUploader(placement: BusinessMediaPlacement, multiple = false) {
    const occupied = placement !== "gallery" && media.some((item) => item.placement === placement);
    const disabled = uploadingPlacement !== null || removingId !== null || occupied;
    return (
      <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-medium hover:bg-zinc-100 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900 ${disabled ? "pointer-events-none opacity-60" : ""}`}>
        <Upload aria-hidden="true" size={16} />
        {uploadingPlacement === placement ? "Uploading..." : occupied ? "Remove current image to replace" : `Upload ${uploadLabel[placement].toLowerCase()}`}
        <input
          type="file"
          accept={uploadAccept}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => void uploadFiles(event, placement)}
          className="sr-only"
        />
      </label>
    );
  }

  return (
    <section aria-labelledby="business-media-heading" className="space-y-6 border-t border-zinc-200 pt-7 dark:border-zinc-800">
      <div>
        <h2 id="business-media-heading" className="text-lg font-semibold">Business media</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">JPEG, PNG, or WebP, up to 5 MB each. Uploaded files are publicly accessible.</p>
      </div>

      {(["logo", "cover"] as const).map((placement) => {
        const item = media.find((entry) => entry.placement === placement);
        return (
          <div key={placement} className="space-y-3">
            <h3 className="text-sm font-medium">{uploadLabel[placement]}</h3>
            <div className="flex flex-wrap items-center gap-4">
              {item && <Image src={item.url} alt={item.alt_text || `${uploadLabel[placement]} for business`} width={placement === "logo" ? 96 : 240} height={placement === "logo" ? 96 : 120} unoptimized className={`bg-zinc-100 object-cover dark:bg-zinc-900 ${placement === "logo" ? "h-24 w-24 rounded-md" : "h-24 w-48 rounded-md"}`} />}
              {renderUploader(placement)}
              {item && <button type="button" title={`Remove ${uploadLabel[placement].toLowerCase()}`} aria-label={`Remove ${uploadLabel[placement].toLowerCase()}`} onClick={() => void removeMedia(item)} disabled={uploadingPlacement !== null || removingId !== null} className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-zinc-300 text-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"><Trash2 aria-hidden="true" size={17} /></button>}
            </div>
          </div>
        );
      })}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-medium">Gallery</h3>
          {renderUploader("gallery", true)}
        </div>
        {media.filter((item) => item.placement === "gallery").length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {media.filter((item) => item.placement === "gallery").map((item) => (
              <li key={item.id} className="relative aspect-4/3 overflow-hidden rounded-md bg-zinc-100 dark:bg-zinc-900">
                <Image src={item.url} alt={item.alt_text || "Business gallery photo"} fill unoptimized className="object-cover" />
                <button type="button" title="Remove gallery photo" aria-label="Remove gallery photo" onClick={() => void removeMedia(item)} disabled={uploadingPlacement !== null || removingId !== null} className="absolute right-2 top-2 inline-flex h-10 w-10 items-center justify-center rounded-md bg-white/95 text-zinc-800 shadow-sm hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:opacity-60 dark:bg-zinc-950/95 dark:text-zinc-100"><Trash2 aria-hidden="true" size={17} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-zinc-600 dark:text-zinc-400">No gallery photos yet.</p>}
      </div>

      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {message && <p role="status" className="text-sm text-emerald-800 dark:text-emerald-300">{message}</p>}
    </section>
  );
}