import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/utils/supabase/server";

export async function POST(request: NextRequest) {
    const origin = request.headers.get("origin");

    if (!origin || origin !== request.nextUrl.origin) {
        return new NextResponse("Forbidden", { status: 403, headers: { "Cache-Control": "private, no-store" } });
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });

    if (error) {
        return new NextResponse("Unable to sign out completely. Please try again.", { status: 500, headers: { "Cache-Control": "private, no-store" } });
    }

    const response = NextResponse.redirect(new URL("/login", request.url), 303);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
}