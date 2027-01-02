"use server";

import { currentUser } from "@/lib/auth/session";
import { acceptInvite, type JoinResult } from "@/lib/team/store";

// The email comes from the sign-in service, so a link made for someone else cannot be used.
export async function joinAction(token: string): Promise<JoinResult | "failed"> {
  try {
    const user = await currentUser();
    return user ? await acceptInvite(user, String(token)) : "signed-out";
  } catch (error) {
    console.error("joining failed:", error instanceof Error ? error.message : error);
    return "failed";
  }
}
