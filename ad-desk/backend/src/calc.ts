// All arithmetic lives here, in plain tested functions. Models never do the sums.

export interface Economics {
  orderValue: number; marginPct: number; delivery: number; returnPct: number;
  returnCost: number; adTaxPct: number; agencyFee: number;
}
export interface Profit { contribution: number; returns: number; breakEvenCpa: number | null; breakEvenRoas: number | null; ordersToCoverFee: number | null }

const cents = (n: number) => Math.round(n * 100) / 100;

// A returned order earns no margin and still costs its delivery. Returned goods are assumed resaleable.
export function profit(e: Economics): Profit {
  const margin = (e.orderValue * e.marginPct) / 100;
  const returns = (e.returnPct / 100) * (margin + e.returnCost);
  const contribution = margin - e.delivery - returns;
  // Rounded down, so the limit shown is never above the true one.
  const cpa = contribution > 0 ? Math.floor((contribution / (1 + e.adTaxPct / 100)) * 100) / 100 : 0;
  if (cpa <= 0) return { contribution: cents(contribution), returns: cents(returns), breakEvenCpa: null, breakEvenRoas: null, ordersToCoverFee: null };
  return {
    contribution: cents(contribution), returns: cents(returns), breakEvenCpa: cpa,
    breakEvenRoas: cents(e.orderValue / cpa), ordersToCoverFee: Math.ceil(e.agencyFee / contribution),
  };
}

// Two-sided 95% confidence, 80% power. The uplift is relative, so it is turned into an absolute change first.
export function sampleSize(baselinePct: number, upliftPct: number, dailyPerVariant: number) {
  const p = baselinePct / 100;
  const change = p * (upliftPct / 100);
  const perVariant = Math.ceil(((1.96 + 0.84) ** 2 * 2 * p * (1 - p)) / change ** 2);
  const days = Math.ceil(perVariant / dailyPerVariant);
  return { perVariant, days: Math.max(7, days), tooLong: days > 28 };
}

// Competitor ad score, 0 to 100: time running 40, hook repetition 20, fit 40.
export function adScore(days: number, hookShare: number, fit: number) {
  const longevity = (Math.min(Math.max(days, 0), 30) / 30) * 40;
  const repetition = Math.min(Math.max(hookShare, 0), 1) * 20;
  const match = (fit / 4) * 40;
  return { longevity: Math.round(longevity), repetition: Math.round(repetition), fit: Math.round(match), total: Math.round(longevity + repetition + match) };
}

export type Severity = "Critical" | "High" | "Medium" | "Low";
export type Pillar = "tracking" | "creative" | "structure" | "audience";
export type Verdict = "PASS" | "WARNING" | "FAIL" | "N/A";
export interface Check { id: string; name: string; severity: Severity; pillar: Pillar; rule: string }

const SEVERITY: Record<Severity, number> = { Critical: 5, High: 3, Medium: 1.5, Low: 0.5 };
const PILLAR: Record<Pillar, number> = { tracking: 0.3, creative: 0.3, structure: 0.2, audience: 0.2 };
export const MIN_CHECKS = 10;

export function healthScore(results: { check: Check; result: Verdict }[]) {
  let got = 0, possible = 0, judged = 0;
  for (const { check, result } of results) {
    if (result === "N/A") continue;
    const weight = SEVERITY[check.severity] * PILLAR[check.pillar];
    judged++; possible += weight;
    got += weight * (result === "PASS" ? 1 : result === "WARNING" ? 0.5 : 0);
  }
  // A score from a handful of checks would look more certain than it is.
  if (judged < MIN_CHECKS) return { score: null, grade: null, judged, total: results.length };
  const score = Math.round((got / possible) * 100);
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F";
  return { score, grade, judged, total: results.length };
}

export const LIMITS = { headline: 40, description: 30, primary: 2200, primaryVisible: 125, reels: 72 };
export const length = (text: string) => [...text].length;
