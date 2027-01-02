import Link from "next/link";
import type { Tone } from "@/components/board/pin";
import { Art, type ArtName } from "./art";

export const Loading = ({ what }: { what: string }) => <p role="status" className="loading quiet">Loading {what}…</p>;

export function PageHead({ title, tone = "lilac", art, back, children }: { title: string; tone?: Tone; art?: ArtName; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="head bleed" data-tone={tone}>
      <div className="min-w-0">
        {back && <Link href={back.href} className="mb-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">{back.label}</Link>}
        <h1 className="title break-words">{title}</h1>
        {children && <p className="mt-2 max-w-[62ch] text-[#3a3148]">{children}</p>}
      </div>
      {art && <Art name={art} />}
    </header>
  );
}
