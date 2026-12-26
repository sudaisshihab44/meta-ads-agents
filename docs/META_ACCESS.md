# Meta access: steps only you can do

Checked against Meta's developer docs on 25 Dec 2026. Meta changes these pages often, so re-check before each step.

## 1. What is confirmed

| Item | Status | Source |
|---|---|---|
| Ad Library API (`ads_archive`) returns ordinary commercial ads only if they reached the EU or UK. Others return only political and issue ads. | **Confirmed** | Meta Graph API reference and Ad Library tools page, v26.0 docs. |
| Ads MCP server at `https://mcp.facebook.com/ads`. | **Confirmed.** Opened to any developer with their own Meta app on 16 Jul 2026. | Meta developer blog and MCP docs. |
| MCP token needs `ads_mcp_management` plus `ads_read` or `ads_management`. | **Confirmed** | MCP get-started docs. |
| Managing other people's ad accounts needs Advanced Access through App Review on `ads_mcp_management` (and `ads_read`/`ads_management` for the Marketing API). | **Confirmed** | MCP blog and authorization docs. |
| Business Verification is required for Advanced Access. | **Confirmed** | Permissions reference and access docs. |
| Marketing API Access Tier: 500 calls in past 15 days, error rate below 15%. | **Confirmed** for the 500 and 15% figures. Some older pages say 1,500 calls and below 10%. Meta has renamed the feature to "Full Access" / "Advanced Access". | Meta blog on Ads Management Standard Access update, access docs. |
| Advantage+ shopping (ASC) and app (AAC) campaign creation and updates are not allowed on any version since 19 May 2026. Use the Advantage+ campaign structure. | **Confirmed** | Marketing API v25 changelog, Advantage+ campaigns docs. |
| Campaigns still using `existing_customer_budget_percentage` are paused at v26.0 and cannot be migrated through the API. | **Confirmed.** Affects only existing legacy campaigns. | Third-party summary of Meta guidance. Check Meta's page before relying on it. |
| The MCP tool `ads_library_search`, returns up to 50 ads per call, and needs an active ad account. | **Not verified** in Meta docs this pass. Your live test is the evidence. | Your test, prompt section 3. |
| System user tokens must have the Employee role. | **Not verified** this pass. | Check before Phase 3. |

## 2. What has changed: API version

- **v26.0** was released 29 Jul 2026. Meta removed several surfaces from all remaining versions on 27 Oct 2026, including the Delivery Estimate field and the Commerce Order Management API. That date has passed, so any v26.0 call that used them may already fail.
- **v27.0** was released **4 Nov 2026**. Meta's versioning page now names v27.0 as the current Marketing API version.
- v27.0 changes that matter to us:
  - Product showcase may switch on by default for new ads created through the API.
  - Device expansion is on by default for Sales ad sets created through the API unless device is set to 0.
  - Lookalike specs with `country` or `location_spec` are rejected.
  - `/{catalog-id}/batch` stops working. Use `items_batch`.
- Already past: Graph API v24 expired 6 Oct 2026. Upcoming: v21 is removed 21 Jan 2027, v22 on 20 May 2027.

**Decision for you:** pin v27.0 (recommended: current, and the explicit-value rule in ARCHITECTURE section 5 covers its default changes) or v26.0 (your prompt; the 27 Oct 2026 removals apply to v26.0 too, so some of its calls may already fail). I need your choice before writing code.

## 3. Steps for you (manual)

To connect your own ad account for reading only, follow `META_SETUP.md` instead. The list below is for later: writing to ads and other businesses' accounts.

Do not paste secrets in chat. Tell me which line of `.env.local` to fill.

1. **Business Manager and verification.** Create or use a Business Manager. Complete Business Verification (legal name, address, documents). Allow 30 days or more, per Meta's notice.
2. **Developer app.** Create an app at developers.facebook.com, type Business. Connect it to the verified business. Add the use case **Create & manage ads with ads MCP server**.
3. **App settings.** Add the Facebook Login for Business product (needed for OAuth). Set the privacy policy URL, terms URL and the data deletion callback URL from Phase 7. The data deletion URL can be a placeholder until Phase 7; Meta will need the real URL at App Review.
4. **Test users and roles.** Add your team's Meta accounts as app developers or testers on the app.
5. **Advanced Access.** In App Dashboard → App Review → Permissions and Features, request Advanced Access on `ads_mcp_management`, `ads_read`, and `ads_management` (and `business_management`, `catalog_management` later if needed). Submit with a screencast and a reason for each permission (the pack is built in Phase 7).
6. **Access Tier.** Check the Marketing API Access Tier in the dashboard. It needs 500 calls in 15 days and an error rate under 15% before the upper tier. Plan test traffic for this.
7. **Your own ad account.** Confirm you have an active ad account, a Page and an Instagram account, and a Pixel (dataset). Phase 3 needs these.
8. **Development access.** Until App Review is approved, the app can only act on accounts you own or hold a role on. The UI must say so. Do not invite clients into the live app before approval.
9. **Credentials.** When Phase 1 starts, I will list the `.env.local` lines to fill: app ID, app secret, OAuth redirect URI, token encryption key. You fill them; I do not ask for values in chat.

## 4. Test plan for the access checks

- Connect one account you own through OAuth. Expect: account list, Page list, Pixel list.
- Call `ads_library_search` for `IN` with a known brand. Expect: active Indian commercial ads with page name, link title, start time and library link. No body text, no image, no spend. Note the result count.
- For the EU/UK route, pick a brand known to run in the UK. Expect: `ads_archive` returns it. Record the date.

## 5. Open items

- Confirm the Employee-role requirement for system user tokens (section 1).
- Confirm the `ads_library_search` page limit (50) against the live response.
