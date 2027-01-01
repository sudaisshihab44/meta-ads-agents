"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const GROUPS = [
  { name: "Manage", items: [["/agency", "Overview"], ["/agency/ask", "Ask Claude"], ["/agency/clients", "Clients"], ["/agency/campaigns", "Campaigns"], ["/agency/connect", "Meta connection"]] },
  { name: "Grow", items: [["/agency/research", "Research"], ["/agency/agents", "Agents and skills"], ["/agency/runs", "Runs"]] },
] as const;

function Links() {
  const path = usePathname();
  return <LinkList path={path} />;
}

function LinkList({ path }: { path: string }) {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1 lg:mt-8 lg:flex-col lg:gap-7">
      {GROUPS.map((g) => (
        <div key={g.name} className="contents lg:flex lg:flex-col lg:gap-1">
          <p className="mb-1 hidden px-3 text-[13px] text-[#b9aed0] lg:block">{g.name}</p>
          {g.items.map(([href, label]) => {
            const active = href === "/agency" ? path === href : path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-[15px] ${active ? "bg-[var(--sun)] font-semibold text-[var(--night)]" : "text-[#efe9f9] hover:bg-[var(--night-soft)]"}`}>
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post">
      <button type="submit" className="min-h-11 whitespace-nowrap text-sm text-[#d9d0ea] underline underline-offset-4 hover:text-white">Sign out</button>
    </form>
  );
}

export function Sidebar({ agency }: { agency: React.ReactNode }) {
  return (
    <aside className="on-night bg-[var(--night)] px-4 py-3 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:py-6">
      <div className="flex items-center justify-between gap-4 pb-2 lg:block lg:px-3 lg:pb-0">
        <Link href="/agency" className="flex items-center gap-2.5 text-lg font-bold">
          {/* The order bar, in miniature. */}
          <span aria-hidden className="flex h-5 w-7 gap-[2px] overflow-hidden rounded-[4px]"><i className="w-1/2 bg-[#7d68b3]" /><i className="w-1/5 bg-[#d0c5ec]" /><i className="flex-1 bg-[var(--sun)]" /></span>
          Control
        </Link>
        <div className="flex min-w-0 items-center gap-4 text-sm text-[#d9d0ea] lg:mt-1"><span className="truncate">{agency}</span><span className="lg:hidden"><SignOut /></span></div>
      </div>
      <Suspense fallback={<LinkList path="" />}><Links /></Suspense>
      <div className="mt-auto hidden px-3 lg:block"><SignOut /></div>
    </aside>
  );
}
