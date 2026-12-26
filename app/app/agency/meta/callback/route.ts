import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { currentUserId } from "@/lib/auth/session";
import { appUrl, metaConfig } from "@/lib/meta/config";
import { MetaError } from "@/lib/meta/errors";
import { canEdit, connect } from "@/lib/meta/store";

function done(result: string, extra: string[] = []) {
  const url = appUrl("/agency/connect");
  url.searchParams.set("result", result);
  if (extra.length) url.searchParams.set("extra", extra.join(","));
  const response = NextResponse.redirect(url);
  response.cookies.set("meta_state", "", { path: "/agency/meta", maxAge: 0 });
  response.headers.set("referrer-policy", "no-referrer"); // the address holds a one-time code
  return response;
}

function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

// Facebook sends the browser back here.
export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const expected = request.cookies.get("meta_state")?.value;
  const state = query.get("state");
  if (!expected || !state || !same(expected, state)) return done("start-again");
  if (query.get("error")) return done("cancelled");
  const code = query.get("code");
  const config = metaConfig();
  const userId = await currentUserId();
  if (!code || !config || !userId || !(await canEdit(userId))) return done("not-ready");
  try {
    const check = await connect(userId, config, code);
    return check.access === "too-much" ? done("too-much", check.extra) : done(check.access === "ok" ? "connected" : "missing");
  } catch (error) {
    console.error(error instanceof MetaError ? error.message : "Meta login could not be saved");
    return done("failed");
  }
}
