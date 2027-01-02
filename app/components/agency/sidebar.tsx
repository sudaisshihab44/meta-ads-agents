"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useLayoutEffect, useRef } from "react";

const GROUPS = [
  { name: "Manage", items: [["/agency", "Overview"], ["/agency/ask", "Ask Claude"], ["/agency/business", "My business"], ["/agency/campaigns", "Campaigns"], ["/agency/connect", "Meta connection"]] },
  { name: "Grow", items: [["/agency/research", "Research"], ["/agency/agents", "Agents and skills"], ["/agency/runs", "Runs"]] },
  { name: "People", items: [["/agency/team", "Team"]] },
] as const;

const ICONS: Record<string, string> = {
  "/agency": "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  "/agency/ask": "M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5",
  "/agency/business": "M4 9l1.5-5h13L20 9M5 9v11h14V9M4 9h16M10 20v-6h4v6",
  "/agency/campaigns": "M4 20V11M10 20V5M16 20v-7M21 20H3",
  "/agency/connect": "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  "/agency/research": "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21",
  "/agency/agents": "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 20c0-4 2-6 5.5-6s5.5 2 5.5 6M16 11a2.5 2.5 0 1 0 0-5M17 14c3 .3 4.5 2.3 4.5 6",
  "/agency/team": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.5 3-7 8-7s8 2.5 8 7",
  "/agency/runs": "M4 6l2 2 3-4M4 16l2 2 3-4M13 6h7M13 16h7",
};

function Links() {
  const path = usePathname();
  return <LinkList path={path} />;
}

function LinkList({ path }: { path: string }) {
  const nav = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const put = () => {
      const on = nav.current?.querySelector<HTMLElement>("[aria-current]"), m = marker.current;
      if (!nav.current || !m) return;
      nav.current.dataset.marked = String(Boolean(on));
      if (on) { m.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`; m.style.width = `${on.offsetWidth}px`; m.style.height = `${on.offsetHeight}px`; }
      if (on && nav.current.scrollWidth > nav.current.clientWidth) nav.current.scrollLeft = on.offsetLeft - (nav.current.clientWidth - on.offsetWidth) / 2;
    };
    put();
    const ready = requestAnimationFrame(() => { if (nav.current) nav.current.dataset.slide = "true"; }); // the first time it is simply there
    const watch = new ResizeObserver(put);
    watch.observe(nav.current!);
    return () => { cancelAnimationFrame(ready); watch.disconnect(); };
  }, [path]);
  return (
    <nav ref={nav} aria-label="Main" className="nav relative flex gap-1 lg:mt-8 lg:flex-col lg:gap-6">
      <span ref={marker} aria-hidden className="nav-marker" />
      {GROUPS.map((g) => (
        <div key={g.name} className="contents lg:flex lg:flex-col lg:gap-1">
          <p className="mb-1 hidden px-3 text-[13px] text-[#b9aed0] lg:block">{g.name}</p>
          {g.items.map(([href, label]) => {
            const active = href === "/agency" ? path === href : path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`nav-link ${active ? "nav-on" : ""}`}>
                <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[href]} /></svg>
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
        <Link href="/agency" className="flex items-center gap-2.5 font-[family-name:var(--font-display)] text-xl font-bold">
          {/* The order bar, in miniature. */}
          <span aria-hidden className="flex h-5 w-7 gap-[2px] overflow-hidden rounded-[4px]"><i className="w-1/2 bg-[#7d68b3]" /><i className="w-1/5 bg-[#d0c5ec]" /><i className="flex-1 bg-[var(--sun)]" /></span>
          Control
        </Link>
        <div className="flex min-w-0 items-center gap-4 text-sm text-[#d9d0ea] lg:mt-1"><span className="min-h-5 truncate lg:block">{agency}</span><span className="lg:hidden"><SignOut /></span></div>
      </div>
      <Suspense fallback={<LinkList path="" />}><Links /></Suspense>
      <div className="mt-auto hidden px-3 lg:block"><SignOut /></div>
    </aside>
  );
}
