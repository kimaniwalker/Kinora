"use client";

import { useActionState, useState } from "react";

import { updateProfile, type ProfileState } from "../../actions/Account/actions";
import Avatar from "@/components/Account/Avatar";

type Profile = {
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
};

const initialState: ProfileState = { status: "idle", message: "" };
const inputClass = "h-12 w-full rounded-md border border-zinc-300 bg-white px-3 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/25 dark:border-zinc-700 dark:bg-zinc-900";

export default function AccountForm({ email, profile, userId }: { email: string; profile: Profile; userId: string }) {
  const [state, formAction, pending] = useActionState(updateProfile, initialState);
  const [fullName, setFullName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url ?? "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  return (
    <form action={formAction} className="space-y-5" aria-busy={pending}>
      <div className="space-y-2">
        <label htmlFor="email" className="block text-sm font-medium">Email</label>
        <input id="email" type="email" value={email} readOnly className={`${inputClass} text-zinc-500 dark:text-zinc-400`} />
      </div>
      <div className="space-y-2">
        <label htmlFor="full_name" className="block text-sm font-medium">Full name</label>
        <input id="full_name" name="full_name" autoComplete="name" maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} />
      </div>
      <div className="space-y-2">
        <label htmlFor="phone" className="block text-sm font-medium">Phone</label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} className={inputClass} />
      </div>
      <Avatar userId={userId} path={avatarUrl} disabled={pending} onUpload={setAvatarUrl} onUploadingChange={setUploadingAvatar} />
      <input type="hidden" name="avatar_url" value={avatarUrl} />
      {avatarUrl !== (profile.avatar_url ?? "") && <p role="status" className="text-sm text-zinc-600 dark:text-zinc-400">Photo uploaded. Save changes to update your profile.</p>}
      <button type="submit" disabled={pending || uploadingAvatar} className="min-h-12 rounded-md bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 disabled:cursor-wait disabled:opacity-70">{pending ? "Saving..." : "Save changes"}</button>
      {state.message && <p role={state.status === "error" ? "alert" : "status"} className={state.status === "error" ? "text-sm text-red-700 dark:text-red-400" : "text-sm text-emerald-800 dark:text-emerald-400"}>{state.message}</p>}
    </form>
  );
}