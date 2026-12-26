import { NextResponse, type NextRequest } from "next/server";
import { appOrigin } from "@/lib/app-origin";
import { safeNextPath } from "@/lib/auth/next-path";
import { serverSupabase } from "@/lib/auth/supabase";

// The email link lands here with a one-time code, which becomes a session cookie.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = appOrigin(url.origin);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));
  if (!code) return NextResponse.redirect(new URL("/login?error=missing_code", origin));

  const supabase = await serverSupabase();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?error=link_invalid", origin));
  return NextResponse.redirect(new URL(next, origin));
}
