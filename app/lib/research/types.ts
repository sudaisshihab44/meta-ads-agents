import { z } from "zod";

// One ad as an AdSource returns it. Times are UTC milliseconds. Body text is optional:
// the Ad Library often returns only a link title, and tagging must lower confidence then.
export const CompetitorAdSchema = z.object({
  adId: z.string().min(1),
  pageId: z.string().min(1),
  pageName: z.string(),
  linkTitle: z.string(),
  bodyText: z.string().nullable(),
  deliveryStartMs: z.number().int().nonnegative(),
  snapshotUrl: z.string().url(),
  source: z.enum(["meta_mcp", "ads_archive", "manual"]),
});
export type CompetitorAd = z.infer<typeof CompetitorAdSchema>;

export const HOOK_TYPES = [
  "question", "statistic", "pain_point", "dream_outcome", "offer",
  "social_proof", "story", "authority", "urgency", "other", "unknown",
] as const;

// Fixed labels from the build prompt, section 6.3 step 3. "unknown" is a valid answer.
export const TagSchema = z.object({
  hook_type: z.enum(HOOK_TYPES),
  pain_point: z.string().max(80),
  dream_outcome: z.string().max(80),
  offer: z.enum(["discount", "free_shipping", "bundle", "trial", "none", "unknown"]),
  format: z.enum(["image", "video", "carousel", "collection", "unknown"]),
  confidence: z.enum(["high", "medium", "low"]),
});
export type Tag = z.infer<typeof TagSchema>;
