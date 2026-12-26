import { createHmac } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";

// A pretend Meta for tests. It refuses unsigned calls and records everything it is asked.
export const FAKE = { appId: "1111", appSecret: "fake-secret", configId: "2222", token: "LONG-FAKE-TOKEN" };

export function startFakeMeta(port = 0) {
  const state = { permissions: ["ads_read", "public_profile"], failWith: null as null | { status: number; code: number }, calls: [] as { method: string; path: string }[], url: "", refuseRevoke: false };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url!, "http://127.0.0.1");
    const q = url.searchParams;
    const path = url.pathname.replace(/^\/v\d+\.0\//, "");
    state.calls.push({ method: req.method!, path });
    const send = (status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    const bad = (code: number, status = 400) => send(status, { error: { code, message: "pretend error with LONG-FAKE-TOKEN inside" } });
    if (path === "dialog/oauth") {
      const back = new URL(q.get("redirect_uri")!);
      back.searchParams.set("code", "ONE-TIME");
      back.searchParams.set("state", q.get("state")!);
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (path === "oauth/access_token") {
      if (q.get("client_id") !== FAKE.appId || q.get("client_secret") !== FAKE.appSecret) return bad(1);
      if (q.get("fb_exchange_token") === "SHORT") return send(200, { access_token: FAKE.token, expires_in: 5_183_944 });
      return q.get("code") === "ONE-TIME" && q.get("redirect_uri")?.endsWith("/agency/meta/callback") ? send(200, { access_token: "SHORT", expires_in: 3600 }) : bad(100);
    }
    const token = req.headers.authorization?.replace("Bearer ", "") ?? "";
    const time = q.get("appsecret_time") ?? "0";
    const proof = createHmac("sha256", FAKE.appSecret).update(`${token}|${time}`).digest("hex");
    if (token !== FAKE.token || q.get("appsecret_proof") !== proof || Math.abs(Date.now() / 1000 - Number(time)) > 300) return bad(190, 401);
    if (state.failWith) return bad(state.failWith.code, state.failWith.status);
    if (path === "me/permissions" && req.method === "DELETE") return state.refuseRevoke ? bad(2, 500) : send(200, { success: true });
    if (req.method !== "GET") return bad(200, 403);
    if (path === "me/permissions") return send(200, { data: [...state.permissions.map((permission) => ({ permission, status: "granted" })), { permission: "ads_management", status: "declined" }].slice(0, state.permissions.includes("ads_management") ? -1 : undefined) });
    if (path === "me") return send(200, { id: "9", name: "Test Person" });
    if (path === "me/adaccounts") return send(200, { data: [{ account_id: "501", name: "Test Skincare INR", currency: "INR", timezone_name: "Asia/Kolkata" }, { account_id: "502", name: "Test Tokyo", currency: "JPY", timezone_name: "Asia/Tokyo" }] });
    const next = { paging: { cursors: { after: "PAGE2" }, next: "https://example.invalid/?access_token=never-follow" } };
    if (/^act_\d+\/campaigns$/.test(path)) {
      return q.get("after") === "PAGE2"
        ? send(200, { data: [{ id: "c3", name: "<b>Old</b> sale", effective_status: "PAUSED", lifetime_budget: "900000" }] })
        : send(200, { data: [{ id: "c1", name: "Summer serum", effective_status: "ACTIVE", daily_budget: "150000" }, { id: "c2", name: "Combo offer", effective_status: "ACTIVE" }], ...next });
    }
    if (/^act_\d+\/adsets$/.test(path)) return send(200, { data: [{ campaign_id: "c2", effective_status: "ACTIVE", daily_budget: "40000" }, { campaign_id: "c2", effective_status: "ACTIVE", daily_budget: "20000" }] });
    if (/^act_\d+\/insights$/.test(path)) {
      const range = JSON.parse(q.get("time_range")!) as { since: string; until: string };
      const data = [];
      for (let t = Date.parse(range.since), i = 0; t <= Date.parse(range.until); t += 86_400_000, i++) {
        const date_start = new Date(t).toISOString().slice(0, 10);
        data.push({ campaign_id: "c1", campaign_name: "Summer serum", date_start, spend: `${1000 + i * 10}.50`, impressions: "9000", inline_link_clicks: "120",
          actions: [{ action_type: "link_click", value: "120" }, { action_type: "omni_purchase", value: "4" }, { action_type: "purchase", value: "4" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "4" }],
          action_values: [{ action_type: "omni_purchase", value: "4000.00" }, { action_type: "purchase", value: "4000.00" }] });
        data.push({ campaign_id: "c2", campaign_name: "Combo offer", date_start, spend: "500", impressions: "3000", actions: i % 3 ? [] : [{ action_type: "purchase", value: "1" }] });
      }
      data.push({ campaign_id: "gone", campaign_name: "Deleted one", date_start: range.since, spend: "77", impressions: "10" });
      return send(200, { data });
    }
    return bad(100);
  });
  return new Promise<typeof state & { stop: () => Promise<void> }>((resolve) => server.listen(port, "127.0.0.1", () => {
    state.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    resolve(Object.assign(state, { stop: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }) }));
  }));
}
