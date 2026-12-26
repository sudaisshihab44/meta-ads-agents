import Link from "next/link";

const TABS = [
  { href: "/portal", label: "Home" },
  { href: "/portal/work", label: "Work" },
  { href: "/portal/reports", label: "Reports" },
  { href: "/portal/messages", label: "Messages" },
];

// Client portal: mobile-first, 390 px wide, bottom tabs.
export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[390px] flex-col bg-white">
      <header className="border-b border-[#e4e2ea] px-4 py-3 font-bold text-[var(--accent)]">Control</header>
      <div className="flex-1 p-4">{children}</div>
      <nav aria-label="Client" className="sticky bottom-0 flex justify-around border-t border-[#e4e2ea] bg-white py-2 text-sm">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className="px-2 py-1">{t.label}</Link>
        ))}
      </nav>
    </div>
  );
}
