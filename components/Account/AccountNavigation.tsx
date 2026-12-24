"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, CalendarDays, House, ReceiptText, UserRound } from "lucide-react";

const links = [
  { href: "/", label: "Home", Icon: House },
  { href: "/account", label: "Account", Icon: UserRound },
  { href: "/account/bookings", label: "Bookings", Icon: CalendarDays },
  { href: "/account/payments", label: "Payments", Icon: ReceiptText },
  { href: "/account/businesses", label: "Businesses", Icon: Building2 },
];

export default function AccountNavigation() {
  const pathname = usePathname();
  return (
    <ul className="flex flex-wrap gap-1 md:flex-col">
      {links.map(({ href, label, Icon }) => {
        const active = pathname === href || (href !== "/" && href !== "/account" && pathname.startsWith(`${href}/`));
        return (
          <li key={href}>
            <Link href={href} aria-current={pathname === href ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 md:w-full ${active ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"}`}>
              <Icon aria-hidden="true" size={19} strokeWidth={1.8} /><span>{label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}