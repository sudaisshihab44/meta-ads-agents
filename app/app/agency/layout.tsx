import { Suspense } from "react";
import { Sidebar } from "@/components/agency/sidebar";
import { currentUserId } from "@/lib/auth/session";
import { agencyName } from "@/lib/research/load";

async function AgencyName() {
  const userId = await currentUserId();
  return <>{(userId && (await agencyName(userId))) || "Not on a team yet"}</>;
}

export default function AgencyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lg:flex">
      <Sidebar agency={<Suspense fallback={null}><AgencyName /></Suspense>} />
      <main className="page min-w-0 flex-1"><div>{children}</div></main>
    </div>
  );
}
