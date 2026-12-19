import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import AccountForm from "../../components/Account/AccountForm";

import { createClient } from "@/utils/supabase/server";


async function AccountDetails() {
	await io();
	const supabase = await createClient();
	const { data: { user }, error: authError } = await supabase.auth.getUser();

	if (authError || !user) {
		redirect("/login");
	}

	const { data: profile, error } = await supabase
		.from("profiles")
		.select("full_name, phone, avatar_url")
		.eq("id", user.id)
		.maybeSingle();

	return (
		<>
			<div className="mb-8 flex items-center justify-between gap-4">
				<div>
					<p className="mb-3 text-lg font-semibold">Kinora</p>
					<h1 className="text-2xl font-semibold">Your account</h1>
				</div>
				<form action="/auth/signout" method="post">
					<button type="submit" className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 dark:border-zinc-700 dark:hover:bg-zinc-900">Sign out</button>
				</form>
			</div>
			{error || !profile ? (
				<p role="alert" className="text-sm text-red-700 dark:text-red-400">Unable to load your profile. Please refresh the page or try again later.</p>
			) : (
				<AccountForm email={user.email ?? ""} profile={profile} userId={user.id} />
			)}
		</>
	);
}

export default function AccountPage() {
	return (
		<main className="flex min-h-svh justify-center bg-zinc-50 px-6 py-12 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
			<section className="w-full max-w-lg">
				<Suspense fallback={<p role="status">Loading account...</p>}>
					<AccountDetails />
				</Suspense>
			</section>
		</main>
	);
}
