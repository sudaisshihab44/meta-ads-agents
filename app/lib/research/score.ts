// Competitor score, 0 to 100, computed in code (build prompt, 6.3 step 5).
// Three parts, always shown: longevity 40, hook repetition 20, fit with this business 40.

export const LONGEVITY_CAP_DAYS = 30;

export function longevityPoints(daysRunning: number): number {
  const days = Math.max(0, Math.min(daysRunning, LONGEVITY_CAP_DAYS));
  return round((days / LONGEVITY_CAP_DAYS) * 40);
}

// share = fraction of this competitor's ads that use the same hook type, 0 to 1.
export function hookRepetitionPoints(share: number): number {
  if (!Number.isFinite(share)) throw new RangeError("share must be a finite number");
  const clamped = Math.max(0, Math.min(share, 1));
  return round(clamped * 20);
}

// fitRating = model rating 0 to 4 against the business profile.
export function fitPoints(fitRating: number): number {
  if (!Number.isInteger(fitRating) || fitRating < 0 || fitRating > 4) {
    throw new RangeError("fitRating must be an integer from 0 to 4");
  }
  return round((fitRating / 4) * 40);
}

export interface ScoreParts {
  longevity: number;
  hookRepetition: number;
  fit: number;
  total: number;
}

export function scoreAd(input: { daysRunning: number; hookShare: number; fitRating: number }): ScoreParts {
  const longevity = longevityPoints(input.daysRunning);
  const hookRepetition = hookRepetitionPoints(input.hookShare);
  const fit = fitPoints(input.fitRating);
  return { longevity, hookRepetition, fit, total: longevity + hookRepetition + fit };
}

export const ESTIMATE_LABEL =
  "Estimate. Based on how long the ad has run, how often the hook repeats, and fit with your business. Not real engagement or sales data.";

export function daysRunning(deliveryStartMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - deliveryStartMs) / 86_400_000));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
