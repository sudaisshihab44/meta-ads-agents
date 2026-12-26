import { NextResponse, type NextRequest } from "next/server";
import { appOrigin } from "@/lib/app-origin";
import { serverSupabase } from "@/lib/auth/supabase";

// POST only, so a link elsewhere cannot sign someone out.
export async function POST(request: NextRequest) {
  const supabase = await serverSupabase();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", appOrigin(request.url)), { status: 303 });
}
