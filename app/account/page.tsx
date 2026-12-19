import { Suspense } from "react";
import { AccountDetails } from "@/components/Account/AccountDetails";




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
