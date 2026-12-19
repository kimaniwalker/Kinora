import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import BusinessForm from "@/components/Business/BusinessForm";
import { createClient } from "@/utils/supabase/server";

async function CreateBusinessForm() {
  await io();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");
  return <BusinessForm />;
}

export default function NewBusinessPage() {
  return (
    <main className="min-h-svh bg-zinc-50 px-6 py-10 font-sans text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50 sm:px-10">
      <div className="mx-auto max-w-2xl">
        <Link href="/account/businesses" className="mb-8 inline-flex items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 dark:text-zinc-300 dark:hover:text-white"><ArrowLeft aria-hidden="true" size={16} />Businesses</Link>
        <h1 className="mb-8 text-2xl font-semibold">Create a business</h1>
        <Suspense fallback={<p role="status" className="text-sm">Loading...</p>}><CreateBusinessForm /></Suspense>
      </div>
    </main>
  );
}