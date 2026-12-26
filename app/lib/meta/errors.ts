export type MetaProblem = "expired" | "permission" | "busy" | "other";

// Holds Meta's error numbers only. Never the address or the key, so it is safe to log.
export class MetaError extends Error {
  constructor(readonly problem: MetaProblem, detail: string) {
    super(`Meta: ${detail}`);
    this.name = "MetaError";
  }
}

export function problemFor(code: number | undefined, status: number): MetaProblem {
  if (code === 190 || code === 102 || status === 401) return "expired";
  if (code === 10 || (code !== undefined && code >= 200 && code <= 299)) return "permission";
  if (code !== undefined && ([1, 2, 4, 17, 32, 613].includes(code) || (code >= 80000 && code <= 80014))) return "busy";
  return status === 429 || status >= 500 ? "busy" : "other";
}

export function metaMessage(problem: MetaProblem): string {
  switch (problem) {
    case "expired": return "The Meta login has ended. Connect again on the Meta connection page.";
    case "permission": return "Meta did not allow this account to be read. Check that your Facebook login can see it in Ads Manager.";
    case "busy": return "Meta is busy or limiting requests. Wait a few minutes, then refresh again.";
    default: return "Meta refused the request. Try again. If it keeps happening, tell me what you were doing.";
  }
}
