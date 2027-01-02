// The Meta Ads plugin's 9 agents and 16 skills, grouped into the build prompt's six workflows.
// Each item sits in one group; `also` lists other workflows that use it.
export interface Capability { id: string; type: "agent" | "skill"; does: string; model?: "Opus" | "Sonnet" | "Haiku"; also?: string[]; blocked?: string }
export interface Workflow { id: string; name: string; result: string; items: Capability[] }

const IMAGE_TOOL = "Needs a separate image tool that is not set up";

export const WORKFLOWS: Workflow[] = [
  { id: "onboard", name: "Onboard", result: "A brand profile and a media plan", items: [
    { id: "meta-creative-strategist", type: "agent", model: "Opus", does: "Turns a brand profile into campaign concepts and messages", also: ["Create"] },
    { id: "meta-dna", type: "skill", does: "Reads a website for its colours, fonts and tone of voice" },
    { id: "meta-plan", type: "skill", does: "Plans goals, placements, budget, creative and tracking in phases" },
  ] },
  { id: "research", name: "Research", result: "Competitor ads, labelled and scored", items: [
    { id: "meta-competitor", type: "skill", does: "Studies competitors' offers, formats and messages" },
  ] },
  { id: "audit", name: "Audit", result: "One health score and one ranked list of fixes", items: [
    { id: "meta-audit-core", type: "agent", model: "Sonnet", does: "Checks tracking health, account structure, audiences and the learning phase" },
    { id: "meta-audit-tracking", type: "agent", model: "Sonnet", does: "Checks the Pixel, Conversions API, duplicate events and consent" },
    { id: "meta-audit-budget", type: "agent", model: "Sonnet", does: "Checks budgets, bidding, targeting and exclusions", also: ["Optimise"] },
    { id: "meta-audit-creative", type: "agent", model: "Sonnet", does: "Checks variety, tired ads, safe zones and specs", also: ["Optimise"] },
    { id: "meta-audit-compliance", type: "agent", model: "Sonnet", does: "Checks ad policies, special categories and privacy" },
    { id: "meta-ads", type: "skill", does: "Runs the full account audit" },
    { id: "meta-audit", type: "skill", does: "Runs the five audit agents side by side" },
    { id: "meta-analyze", type: "skill", does: "Looks deeper at Facebook, Instagram and Threads campaigns" },
    { id: "meta-capi", type: "skill", does: "Audits server-side tracking and event matching" },
    { id: "meta-attribution", type: "skill", does: "Reviews how sales are credited to ads" },
    { id: "meta-landing", type: "skill", does: "Reviews the page people land on after a click" },
  ] },
  { id: "create", name: "Create", result: "Ad concepts, copy, images and a spec check", items: [
    { id: "meta-copy-writer", type: "agent", model: "Sonnet", does: "Writes ad text, headlines and buttons within Meta's limits" },
    { id: "meta-visual-designer", type: "agent", model: "Sonnet", does: "Writes image and video briefs. Cannot make the images yet" },
    { id: "meta-format-adapter", type: "agent", model: "Haiku", does: "Checks image sizes and safe zones" },
    { id: "meta-create", type: "skill", does: "Writes the campaign brief" },
    { id: "meta-generate", type: "skill", does: "Makes images in every ad size", blocked: IMAGE_TOOL },
    { id: "meta-photoshoot", type: "skill", does: "Turns a product photo into five ad styles", blocked: IMAGE_TOOL },
  ] },
  { id: "test", name: "Test", result: "A test plan with sample size and stop date", items: [
    { id: "meta-test", type: "skill", does: "Designs A/B and lift tests" },
  ] },
  { id: "optimise", name: "Optimise", result: "Proposals to pause, scale or refresh ads", items: [
    { id: "meta-budget", type: "skill", does: "Finds ad sets to scale or pause" },
    { id: "meta-creative", type: "skill", does: "Finds ads that people are tired of" },
    { id: "meta-math", type: "skill", does: "Explains cost and return figures" },
  ] },
];

export const CAPABILITIES = WORKFLOWS.flatMap((w) => w.items);
export const findCapability = (id: string) => CAPABILITIES.find((c) => c.id === id);
