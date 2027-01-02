import { connection } from "next/server";
import { serverSupabase } from "./supabase";

// The signed-in Supabase user, or null. Uses getUser (checked with the auth server), not getSession.
export async function currentUser(): Promise<{ id: string; email: string } | null> {
  await connection(); // Supabase reads the clock, which Next.js only allows once a real request is in progress
  const supabase = await serverSupabase();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? "" };
}

export async function currentUserId(): Promise<string | null> {
  return (await currentUser())?.id ?? null;
}
