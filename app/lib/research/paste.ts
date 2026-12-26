import { createHash } from "node:crypto";
import { CompetitorAdSchema, type CompetitorAd } from "./types";

// Turns text copied from the Meta Ad Library, or typed by hand, into ads. Pasted text is only
// ever stored and shown as plain text. Anything missing is reported, never guessed.

export const MAX_ADS = 50;
export const MAX_PASTE = 100_000;
const MAX_BODY = 5_000;
const DAY = 86_400_000;

const LIBRARY_ID = /^\s*Library ID:?\s*(\d{6,20})\s*$/i;
const STARTED = /Started running on\s+([^\n·]+)/i;
const LIBRARY_LINK = /https?:\/\/(?:www\.)?facebook\.com\/ads\/library\/?\?\S*?\bid=(\d{6,20})\S*/i;
const SEPARATOR = /^\s*-{3,}\s*$/;
// Labels the Ad Library page adds around every ad.
const PAGE_LABEL = /^(active|inactive|platforms|categories|sponsored|open drop-?down|see ad details|see summary details|this ad has multiple versions|\d+ ads? use this creative and text|low impression count|\u200b)$/i;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// "Dec 12, 2026", "12 Dec 2026" or "2026-12-12", as midnight UTC. Null when it is not a real date.
export function parseDay(text: string): number | null {
  const value = text.trim();
  let year: number, month: number, day: number;
  let m;
  if ((m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/))) [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  else if ((m = value.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/))) [year, month, day] = [Number(m[3]), MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), Number(m[2])];
  else if ((m = value.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/))) [year, month, day] = [Number(m[3]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()), Number(m[1])];
  else return null;
  if (month < 0 || year < 2004) return null; // Facebook did not exist before 2004.
  const date = new Date(Date.UTC(year, month, day));
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date.getTime() : null;
}

function splitAds(text: string): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const byLibraryId = lines.some((l) => LIBRARY_ID.test(l));
  const blocks: string[][] = [[]];
  for (const line of lines) {
    if (SEPARATOR.test(line)) { blocks.push([]); continue; }
    if (byLibraryId && LIBRARY_ID.test(line) && blocks[blocks.length - 1].some((l) => LIBRARY_ID.test(l))) blocks.push([]);
    blocks[blocks.length - 1].push(line);
  }
  return blocks.map((b) => b.join("\n").trim()).filter(Boolean);
}

function cleanBody(block: string, pageName: string): string {
  const lines = block.split("\n").map((l) => l.trim());
  const sponsored = lines.findIndex((l) => /^sponsored$/i.test(l));
  const kept = (sponsored >= 0 ? lines.slice(sponsored + 1) : lines)
    .filter((l) => !PAGE_LABEL.test(l) && !LIBRARY_ID.test(l) && !/^Started running on\b/i.test(l))
    .map((l) => l.replace(LIBRARY_LINK, "").trim());
  if (sponsored < 0 && kept[0]?.toLowerCase() === pageName.toLowerCase()) kept.shift();
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export interface PasteResult { ads: CompetitorAd[]; problems: string[] }

export function parsePastedAds(input: { text: string; fallbackDate?: string; pageId: string; pageName: string; nowMs: number }): PasteResult {
  const problems: string[] = [];
  if (input.text.length > MAX_PASTE) return { ads: [], problems: ["That is too much text for one go. Paste fewer ads at a time."] };
  const blocks = splitAds(input.text);
  if (blocks.length === 0) return { ads: [], problems: ["Paste at least one ad."] };
  if (blocks.length > MAX_ADS) return { ads: [], problems: [`Paste up to ${MAX_ADS} ads at a time. This has ${blocks.length}.`] };

  const fallback = input.fallbackDate ? parseDay(input.fallbackDate) : null;
  const ads = new Map<string, CompetitorAd>();
  blocks.forEach((block, i) => {
    const label = blocks.length === 1 ? "The ad" : `Ad ${i + 1}`;
    const body = cleanBody(block, input.pageName);
    if (!body) { problems.push(`${label} has no text. Paste its wording too.`); return; }
    if (body.length > MAX_BODY) { problems.push(`${label} is longer than ${MAX_BODY} characters. Put --- on its own line between ads.`); return; }
    const written = block.match(STARTED)?.[1];
    const start = written ? parseDay(written) : fallback;
    if (start === null) {
      problems.push(written ? `${label} has a start date I could not read.` : `${label} has no start date. Fill in the date box, or include the "Started running on" line.`);
      return;
    }
    if (start > input.nowMs + DAY) { problems.push(`${label} has a start date in the future.`); return; }
    const libraryId = block.split("\n").map((l) => l.match(LIBRARY_ID)?.[1]).find(Boolean) ?? block.match(LIBRARY_LINK)?.[1];
    const adId = libraryId ?? `manual-${createHash("sha256").update(`${input.pageId}\n${body}`).digest("hex").slice(0, 24)}`;
    ads.set(adId, CompetitorAdSchema.parse({
      adId,
      pageId: input.pageId,
      pageName: input.pageName,
      linkTitle: "",
      bodyText: body,
      deliveryStartMs: start,
      // Without a library ID, link to the page's list of ads rather than inventing an ad link.
      snapshotUrl: libraryId ? `https://www.facebook.com/ads/library/?id=${libraryId}` : `https://www.facebook.com/ads/library/?view_all_page_id=${input.pageId}`,
      source: "manual",
    }));
  });
  return { ads: problems.length ? [] : [...ads.values()], problems };
}

// Accepts a page ID, or a Facebook address that contains one. Page names in an address are not IDs.
export function parsePageId(input: string): string | null {
  const value = input.trim();
  if (/^\d{5,20}$/.test(value)) return value;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (!/(^|\.)facebook\.com$/.test(url.hostname)) return null;
  const id = url.searchParams.get("view_all_page_id") ?? (url.pathname === "/profile.php" ? url.searchParams.get("id") : null);
  return id && /^\d{5,20}$/.test(id) ? id : null;
}
