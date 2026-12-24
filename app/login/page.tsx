import type { Metadata } from "next";
import { Suspense } from "react";

import LoginPage from "@/components/Login";
import { bookingReturnPath } from "@/utils/marketplace/return-path";

export const metadata: Metadata = {
	title: "Your account | Kinora",
};

async function LoginContent({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
	const { next } = await searchParams;
	return <LoginPage returnTo={bookingReturnPath(next)} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
	return <Suspense fallback={<main className="min-h-svh p-8 text-sm text-zinc-600 dark:text-zinc-400">Loading sign in...</main>}><LoginContent searchParams={searchParams} /></Suspense>;
}
