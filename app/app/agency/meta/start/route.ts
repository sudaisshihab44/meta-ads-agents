import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/auth/session";
import { appUrl, dialogUrl, metaConfig } from "@/lib/meta/config";
import { canEdit } from "@/lib/meta/store";

// POST only, from the Connect button. Sends the browser to Facebook with a one-time value to check on return.
export async function POST() {
  const userId = await currentUserId();
  const config = metaConfig();
  if (!userId) return NextResponse.redirect(appUrl("/login?next=/agency/connect"), 303);
  if (!config || !(await canEdit(userId))) return NextResponse.redirect(appUrl("/agency/connect?result=not-ready"), 303);
  const state = randomBytes(32).toString("base64url");
  const response = NextResponse.redirect(dialogUrl(config, state), 303);
  response.cookies.set("meta_state", state, { httpOnly: true, sameSite: "lax", secure: appUrl("/").protocol === "https:", path: "/agency/meta", maxAge: 600 });
  return response;
}
