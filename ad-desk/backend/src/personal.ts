// Finds contact details that should not go to an AI service without someone deciding so.
// It cannot recognise people's names or postal addresses.
export type Kind = "email address" | "phone number" | "card number" | "PAN number";
export interface Found { kind: Kind; count: number; examples: string[] }

const digits = (s: string) => s.replace(/\D/g, "");
const luhn = (s: string) => [...digits(s)].reverse().reduce((n, c, i) => { const d = Number(c) * (i % 2 ? 2 : 1); return n + (d > 9 ? d - 9 : d); }, 0) % 10 === 0;
// Numbers need a phone-like shape, so spend, reach and campaign IDs are left alone.
const RULES: { kind: Kind; find: RegExp; ok?: (s: string) => boolean }[] = [
  { kind: "email address", find: /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)*\.\p{L}{2,}/gu },
  { kind: "card number", find: /(?<![\d.,])\d{4}([ -])\d{4}\1\d{4}\1\d{4}(?![\d])/g, ok: luhn },
  { kind: "PAN number", find: /\b[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z]\b/g },
  { kind: "phone number", find: /(?<![\d.,])\+\d[\d ().-]{8,18}\d(?!\d)/g, ok: (s) => digits(s).length >= 10 && digits(s).length <= 15 },
  { kind: "phone number", find: /(?<![\d.,+])(?:0|91[ -]?)?[6-9]\d{4}[ -]?\d{5}(?![\d]|[.,]\d)/g },
  { kind: "phone number", find: /(?<![\d.,])(?:\(\d{3}\) ?\d{3}-\d{4}|\d{3}([-.])\d{3}\1\d{4})(?!\d)/g },
];

export const redact = (text: string) => RULES.reduce((t, r) => t.replace(r.find, (m) => (r.ok && !r.ok(m) ? m : `[${r.kind} removed]`)), text);

// Applies a change to every piece of text inside a form. Web addresses are left as they are.
function walk(value: unknown, change: (s: string) => string, name = ""): unknown {
  if (typeof value === "string") return name === "url" ? value : change(value);
  if (Array.isArray(value)) return value.map((v) => walk(v, change));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, change, k)]));
  return value;
}
export const redactAll = <T>(value: T): T => walk(value, redact) as T;

const mask = (kind: Kind, s: string) => (kind === "email address" ? `${s.slice(0, 2)}…${s.slice(s.indexOf("@"))}` : `ending ${s.slice(-3)}`);
export function findPersonal(value: unknown): Found[] {
  const found = new Map<Kind, string[]>();
  walk(value, (text) => {
    let left = text;
    for (const r of RULES) left = left.replace(r.find, (m) => { if (r.ok && !r.ok(m)) return m; found.set(r.kind, [...(found.get(r.kind) ?? []), m]); return " "; });
    return text;
  });
  return [...found].map(([kind, all]) => ({ kind, count: all.length, examples: [...new Set(all.map((m) => mask(kind, m)))].slice(0, 3) }));
}
