import { appOrigin } from "../app-origin";

// Server only. Settings come from .env.local and are never sent to the browser.
export const META_VERSION = "v27.0"; // checked against Meta's docs on 26 Dec 2026

export interface MetaConfig { appId: string; appSecret: string; configId: string; key: Buffer }

export function metaConfig(): MetaConfig | null {
  const { META_APP_ID: appId, META_APP_SECRET: appSecret, META_LOGIN_CONFIG_ID: configId, TOKEN_ENCRYPTION_KEY } = process.env;
  if (!appId || !appSecret || !configId || !TOKEN_ENCRYPTION_KEY) return null;
  const key = Buffer.from(TOKEN_ENCRYPTION_KEY, "base64");
  return key.length === 32 ? { appId, appSecret, configId, key } : null;
}

// A pretend Meta may be used for testing, but only one running on this computer.
function hosts(): { graph: string; dialog: string } {
  const test = process.env.META_TEST_URL;
  if (test && new URL(test).hostname === "127.0.0.1") return { graph: new URL(test).origin, dialog: new URL(test).origin };
  return { graph: "https://graph.facebook.com", dialog: "https://www.facebook.com" };
}
export const graphUrl = (path: string) => new URL(`/${META_VERSION}/${path}`, hosts().graph);

// Fixed by settings, not taken from the request, so a forged host name cannot redirect the login.
export const appUrl = (path: string) => new URL(path, appOrigin("http://localhost:3000"));
export const redirectUri = () => appUrl("/agency/meta/callback").toString();

// The permissions live in the login configuration in the Meta app. No scope is sent from here.
export function dialogUrl(config: MetaConfig, state: string): URL {
  const url = new URL(`/${META_VERSION}/dialog/oauth`, hosts().dialog);
  url.search = new URLSearchParams({ client_id: config.appId, redirect_uri: redirectUri(), config_id: config.configId, response_type: "code", state }).toString();
  return url;
}
