"use client";

import Image from "next/image";
import { useEffect, useState, type ChangeEvent } from "react";

import { createClient } from "@/utils/supabase/browser";

type AvatarProps = {
  userId: string;
  path: string;
  disabled: boolean;
  onUpload: (path: string) => void;
  onUploadingChange: (uploading: boolean) => void;
};

const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export default function Avatar({ userId, path, disabled, onUpload, onUploadingChange }: AvatarProps) {
  const [preview, setPreview] = useState<{ path: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const isLegacyUrl = path.startsWith("https://");

  useEffect(() => {
    if (!path || isLegacyUrl) return;

    let active = true;
    let objectUrl: string | undefined;

    async function downloadAvatar() {
      try {
        const { data, error } = await createClient().storage.from("avatars").download(path);
        if (error || !data) throw new Error("Download failed");
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setPreview({ path, url: objectUrl });
        setDownloadError("");
      } catch {
        if (active) setDownloadError("Unable to load your photo.");
      }
    }

    void downloadAvatar();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, isLegacyUrl]);

  async function uploadAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const extension = extensions[file.type];
    if (!extension || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPEG, PNG, or WebP image up to 5 MB.");
      return;
    }

    setError("");
    setUploading(true);
    onUploadingChange(true);
    try {
      const objectPath = `${userId}/${crypto.randomUUID()}.${extension}`;
      const { data, error } = await createClient().storage.from("avatars").upload(objectPath, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error || !data) throw new Error("Upload failed");
      onUpload(data.path);
    } catch {
      setError("Unable to upload your photo. Please try again.");
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  }

  const imageUrl = isLegacyUrl ? path : preview?.path === path ? preview.url : null;

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">Profile photo</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-zinc-200 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
          {imageUrl ? <Image src={imageUrl} width={96} height={96} unoptimized alt="Your profile photo" className="h-full w-full object-cover" /> : <span aria-hidden="true">No photo</span>}
        </div>
        <div className="space-y-2">
          <label htmlFor="avatar-upload" className={`inline-flex min-h-11 cursor-pointer items-center rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900 ${disabled || uploading ? "pointer-events-none opacity-60" : ""}`}>
            {uploading ? "Uploading..." : "Choose photo"}
            <input id="avatar-upload" type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || uploading} onChange={uploadAvatar} className="sr-only" />
          </label>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">JPEG, PNG or WebP, up to 5 MB</p>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      {!error && downloadError && !isLegacyUrl && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{downloadError}</p>}
      <span className="sr-only" role="status">{uploading ? "Uploading photo" : ""}</span>
    </div>
  );
}