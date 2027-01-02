import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { JoinForm, JoinNow } from "@/components/team/join";
import { currentUser } from "@/lib/auth/session";
import { ROLES, roleName } from "@/lib/team/roles";
import { inviteInfo } from "@/lib/team/store";

// The address holds the private link, so it is never passed on to other sites or search engines.
export const metadata: Metadata = { title: "Join the team", referrer: "no-referrer", robots: { index: false, follow: false } };

async function JoinContent({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const [invite, user] = await Promise.all([inviteInfo(token), currentUser()]);
  if (!invite) {
    return (
      <>
        <h1 className="title">This link has ended</h1>
        <p className="mt-2">It was already used, cancelled or is older than 7 days. Ask the person who sent it for a new one.</p>
        <p className="mt-4"><a href="/login" className="link">Already joined? Sign in</a></p>
      </>
    );
  }
  const same = user?.email.toLowerCase() === invite.email;
  return (
    <>
      <h1 className="title break-words">Join {invite.business}</h1>
      <p className="mb-6 mt-2 break-words">{roleName(invite.role)}: {ROLES.find((r) => r.id === invite.role)?.can}</p>
      {!user ? <JoinForm token={token} email={invite.email} /> : same ? <JoinNow token={token} email={invite.email} /> : (
        <>
          <p className="break-words">This link is for <b>{invite.email}</b>, but you are signed in as {user.email}. Sign out, then open the link again.</p>
          <form action="/auth/signout" method="post" className="mt-4"><button type="submit" className="btn">Sign out</button></form>
        </>
      )}
    </>
  );
}

export default function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="login-side flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <p className="title !text-[24px]">Control</p>
      <div className="panel w-full max-w-md p-6 sm:p-8"><Suspense fallback={<p role="status" className="quiet">Opening your invitation…</p>}><JoinContent params={params} /></Suspense></div>
    </main>
  );
}
