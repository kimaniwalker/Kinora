import Link from "next/link";
import { Suspense } from "react";
import type { ReactNode } from "react";
import AccountNavigation from "@/components/Account/AccountNavigation";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-1 flex-col bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 md:flex-row">
      <aside className="shrink-0 border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 md:sticky md:top-0 md:flex md:h-svh md:w-60 md:flex-col md:border-r md:border-b-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:block md:px-6 md:pt-7 md:pb-8">
          <Link href="/" className="inline-flex shrink-0 items-center gap-2.5 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700" aria-label="Kinora home">
            <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-800 text-sm font-bold text-white">K</span>
            <span className="text-lg font-semibold">Kinora</span>
          </Link>
          <nav aria-label="Main navigation" className="min-w-0 md:mt-10">
            <Suspense fallback={null}><AccountNavigation /></Suspense>
          </nav>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}