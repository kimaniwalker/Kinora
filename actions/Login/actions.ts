"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/utils/supabase/server";

type AuthResult =
    | { success: false; message: string }
    | { success: true; authenticated: boolean; message: string };

function readCredentials(formData: FormData) {
    const email = formData.get("email");
    const password = formData.get("password");

    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        password.length === 0 ||
        password.length > 1024
    ) {
        return null;
    }

    return { email: email.trim(), password };
}

export async function login(formData: FormData): Promise<AuthResult> {
    const credentials = readCredentials(formData);

    if (!credentials) {
        return { success: false, message: "Enter a valid email address and password." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(credentials);

    if (error || !data.session) {
        return { success: false, message: "Unable to log in. Check your credentials and confirm your email." };
    }

    revalidatePath("/", "layout");
    return { success: true, authenticated: true, message: "You are logged in." };
}

export async function signup(formData: FormData): Promise<AuthResult> {
    const credentials = readCredentials(formData);

    if (!credentials) {
        return { success: false, message: "Enter a valid email address and password." };
    }

    if (credentials.password.length < 8) {
        return { success: false, message: "Use at least 8 characters for your new password." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp(credentials);

    if (error) {
        return { success: false, message: "Unable to sign up. Try another email or a stronger password, or try again later." };
    }

    if (data.session) {
        revalidatePath("/", "layout");
        return { success: true, authenticated: true, message: "Your account is ready." };
    }

    return {
        success: true,
        authenticated: false,
        message: "Check your email to confirm your account, then return here to log in.",
    };
}