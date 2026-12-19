"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/utils/supabase/server";

export type ProfileState = { status: "idle" | "success" | "error"; message: string };

export async function updateProfile(_previous: ProfileState, formData: FormData): Promise<ProfileState> {
    const fullName = formData.get("full_name");
    const phone = formData.get("phone");
    const avatarUrl = formData.get("avatar_url");

    if (
        typeof fullName !== "string" || fullName.trim().length > 120 ||
        typeof phone !== "string" || phone.trim().length > 40 ||
        typeof avatarUrl !== "string" || avatarUrl.trim().length > 2048
    ) {
        return { status: "error", message: "Please check your profile details and try again." };
    }

    const normalizedAvatarUrl = avatarUrl.trim();
    if (normalizedAvatarUrl.startsWith("https://")) {
        try {
            if (new URL(normalizedAvatarUrl).protocol !== "https:") {
                return { status: "error", message: "Enter a valid HTTPS avatar URL." };
            }
        } catch {
            return { status: "error", message: "Enter a valid HTTPS avatar URL." };
        }
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        return { status: "error", message: "Your session has expired. Please log in again." };
    }

    if (normalizedAvatarUrl && !normalizedAvatarUrl.startsWith("https://")) {
        const prefix = `${user.id}/`;
        const filename = normalizedAvatarUrl.slice(prefix.length);
        if (!normalizedAvatarUrl.startsWith(prefix) || !/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
            return { status: "error", message: "Please choose a valid profile photo." };
        }
    }

    const { data, error } = await supabase
        .from("profiles")
        .update({
            full_name: fullName.trim(),
            phone: phone.trim() || null,
            avatar_url: normalizedAvatarUrl || null,
        })
        .eq("id", user.id)
        .select("id")
        .maybeSingle();

    if (error || !data) {
        return { status: "error", message: "Unable to save your profile. Please try again." };
    }

    revalidatePath("/account");
    return { status: "success", message: "Profile saved." };
}