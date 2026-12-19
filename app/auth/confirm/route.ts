import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/utils/supabase/server";

function invalidConfirmation() {
    return NextResponse.json(
        { error: "This confirmation link is invalid or has expired. Please request a new confirmation email." },
        {
            status: 400,
            headers: {
                "Cache-Control": "private, no-store",
                "Referrer-Policy": "no-referrer",
            },
        },
    );
}

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const tokenHash = searchParams.get("token_hash");
    const type = searchParams.get("type");

    if (!tokenHash?.trim() || type !== "email") {
        return invalidConfirmation();
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type,
    });

    if (error || !data.session) {
        return invalidConfirmation();
    }

    const response = NextResponse.redirect(new URL("/account", request.url), 303);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
}
