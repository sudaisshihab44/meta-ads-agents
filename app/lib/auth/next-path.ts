// Only same-site paths may be used after sign-in, so ?next= cannot send people to another site.
const DEFAULT = "/agency";

export function safeNextPath(input: string | null | undefined): string {
  if (!input) return DEFAULT;
  if (!input.startsWith("/")) return DEFAULT; // must be a path
  if (input.startsWith("//") || input.startsWith("/\\")) return DEFAULT; // protocol-relative tricks
  if (input.includes("\\") || /[\u0000-\u001f]/.test(input)) return DEFAULT;
  return input;
}
