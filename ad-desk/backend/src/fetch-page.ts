import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";

// Reads a public web page as text. It must never reach this computer or a private network,
// so the address is checked at connection time and again after every redirect.
const blocked = new net.BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(ip, bits, "ipv4");

export function isPublic(ip: string): boolean {
  if (net.isIPv4(ip)) return !blocked.check(ip, "ipv4");
  // Only ordinary global IPv6 addresses. This leaves out loopback, local, mapped and NAT64 ranges.
  return net.isIPv6(ip) && /^[23]/.test(ip) && !/^2002:|^2001:0{0,4}:/i.test(ip);
}

export class PageError extends Error {}
const MAX_BYTES = 2_000_000;

const lookup: net.LookupFunction = (host, options, done) => {
  dns.lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error, "", 0);
    if (!found.length || found.some((a) => !isPublic(a.address))) return done(new PageError("That address is not a public website."), "", 0);
    if (options.all) (done as any)(null, found); else done(null, found[0].address, found[0].family);
  });
};

function get(url: URL, signal: AbortSignal): Promise<{ status: number; location?: string; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(url, { lookup, signal, headers: { "user-agent": "ad-desk/1.0", accept: "text/html" } }, (res) => {
      const chunks: Buffer[] = []; let size = 0;
      const finish = () => resolve({ status: res.statusCode ?? 0, location: res.headers.location, type: res.headers["content-type"] ?? "", body: Buffer.concat(chunks).toString("utf8") });
      res.on("data", (c: Buffer) => { chunks.push(c); size += c.length; if (size > MAX_BYTES) { finish(); res.destroy(); } });
      res.on("end", finish); res.on("error", reject);
    });
    req.on("error", reject);
  });
}

const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&apos;/g, "'").replace(/&amp;/g, "&");

export function htmlToText(html: string): string {
  const meta = [...html.matchAll(/<meta[^>]+(?:name|property)=["'](description|og:title|og:description|theme-color)["'][^>]*content=["']([^"']*)["']/gi)].map((m) => `${m[1]}: ${m[2]}`);
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  const colours = [...new Set(html.match(/#[0-9a-f]{6}\b/gi) ?? [])].slice(0, 12).join(", ");
  const fonts = [...new Set([...html.matchAll(/font-family:\s*([^;}"']{3,60})/gi)].map((m) => m[1].trim()))].slice(0, 6).join(" | ");
  const body = html.replace(/<(script|style|svg|noscript|template)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<head[\s\S]*?<\/head>/i, " ")
    .replace(/<h([1-3])[^>]*>/gi, "\n[heading] ").replace(/<\/(p|div|li|h\d|section|tr)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ");
  const text = decode(body).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
  return decode([`title: ${title}`, ...meta, colours && `colours in the page code: ${colours}`, fonts && `fonts in the page code: ${fonts}`].filter(Boolean).join("\n")) + `\n\n${text.slice(0, 24_000)}`;
}

export async function fetchPage(address: string, outer?: AbortSignal): Promise<string> {
  const signal = AbortSignal.any([AbortSignal.timeout(20_000), ...(outer ? [outer] : [])]);
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(address) ? address : `https://${address}`); } catch { throw new PageError("That web address is not valid."); }
  try {
    for (let hop = 0; hop < 5; hop++) {
      if (!/^https?:$/.test(url.protocol)) throw new PageError("Only http and https pages can be read.");
      const host = url.hostname.replace(/^\[|\]$/g, "");
      if (net.isIP(host) && !isPublic(host)) throw new PageError("That address is not a public website.");
      const res = await get(url, signal);
      if (res.status >= 300 && res.status < 400 && res.location) { url = new URL(res.location, url); continue; }
      if (res.status !== 200) throw new PageError(`The website answered with an error (${res.status}).`);
      if (!/html|text/.test(res.type)) throw new PageError("That address is not a web page.");
      return htmlToText(res.body);
    }
    throw new PageError("That address redirects too many times.");
  } catch (error) {
    if (error instanceof PageError || outer?.aborted) throw error;
    throw new PageError(`The website could not be read (${(error as NodeJS.ErrnoException).code ?? "timed out"}).`);
  }
}
