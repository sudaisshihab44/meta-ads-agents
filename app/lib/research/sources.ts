import { CompetitorAdSchema, type CompetitorAd } from "./types";

// Search sits behind AdSource (build prompt, 6.3 step 2). Three adapters: MetaMcpSource (default),
// AdsArchiveSource (EU/UK only), ManualSource (user supplies the ad).

export class NotConnectedError extends Error {
  constructor(public readonly what: string) {
    super(`${what} is not connected.`);
    this.name = "NotConnectedError";
  }
}

export interface AdSearchQuery {
  country: string; // ISO-2, e.g. "IN"
  pageId?: string; // filter to one page: keyword search also returns other brands
  searchTerms?: string;
  limit?: number; // max 50
}

export interface AdSource {
  readonly kind: CompetitorAd["source"];
  search(query: AdSearchQuery): Promise<CompetitorAd[]>;
}

// Raw shape returned by the Meta Ads MCP tool ads_library_search (verified on 25 Dec 2026).
export interface RawMcpAd {
  id: string;
  page_id: number | string;
  page_name: string;
  ad_creative_link_title?: string;
  ad_delivery_start_time: number; // unix seconds
  ad_snapshot_url: string;
}

// The caller is injected: in the worker it wraps the MCP client; in tests it is a fake.
export type McpSearch = (args: {
  countries: string[];
  search_terms?: string;
  page_ids?: string[];
  limit: number;
}) => Promise<{ ads: RawMcpAd[] }>;

export class MetaMcpSource implements AdSource {
  readonly kind = "meta_mcp" as const;
  constructor(private readonly search_: McpSearch | null) {}

  async search(query: AdSearchQuery): Promise<CompetitorAd[]> {
    if (!this.search_) throw new NotConnectedError("Meta Ad Library search (MCP)");
    const limit = Math.min(query.limit ?? 50, 50);
    const result = await this.search_({
      countries: [query.country],
      search_terms: query.searchTerms,
      page_ids: query.pageId ? [query.pageId] : undefined,
      limit,
    });
    const rows: CompetitorAd[] = [];
    for (const raw of result.ads) {
      // Keyword search can return other brands, so keep only the requested page when one is given.
      if (query.pageId && String(raw.page_id) !== query.pageId) continue;
      rows.push(
        CompetitorAdSchema.parse({
          adId: raw.id,
          pageId: String(raw.page_id),
          pageName: raw.page_name,
          linkTitle: raw.ad_creative_link_title ?? "",
          bodyText: null, // the MCP tool does not return body text
          deliveryStartMs: raw.ad_delivery_start_time * 1000,
          snapshotUrl: raw.ad_snapshot_url,
          source: "meta_mcp",
        }),
      );
    }
    return rows;
  }
}

// EU/UK only. Ordinary commercial ads for India never come back from this route (build prompt, section 3).
export class AdsArchiveSource implements AdSource {
  readonly kind = "ads_archive" as const;
  async search(): Promise<CompetitorAd[]> {
    throw new NotConnectedError("Ad Library API (EU/UK only, needs an app token)");
  }
}

// The user pastes the ad text or link. Used when the search result has no body text.
export class ManualSource implements AdSource {
  readonly kind = "manual" as const;
  constructor(private readonly ads: CompetitorAd[]) {}
  async search(query: AdSearchQuery): Promise<CompetitorAd[]> {
    return this.ads.filter((a) => !query.pageId || a.pageId === query.pageId);
  }
}
