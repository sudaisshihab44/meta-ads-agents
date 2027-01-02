// The people in the office. Each agent from the catalog has a name, a desk and the skills they use.
export const LEAD = "team-lead";

export interface Room { id: string; name: string; about: string }
export interface Member { id: string; name: string; role: string; room: string; about: string; skills: string[]; starts: string[] }

export const ROOMS: Room[] = [
  { id: "strategy", name: "Strategy", about: "Plans and priorities" },
  { id: "creative", name: "Creative studio", about: "Ad text and visuals" },
  { id: "health", name: "Account health", about: "Tracking, setup and policy" },
  { id: "results", name: "Results", about: "Money and performance" },
];

export const TEAM: Member[] = [
  { id: LEAD, name: "Tara", role: "Team lead", room: "strategy", about: "Splits a big goal into jobs and suggests who should do each one.", skills: ["meta-ads", "meta-audit"],
    starts: ["Plan this week's work and share it out", "What needs my attention first?", "Get the team ready for a first campaign"] },
  { id: "meta-creative-strategist", name: "Kabir", role: "Campaign strategist", room: "strategy", about: "Turns costs, competitors and goals into campaign ideas and plans.", skills: ["meta-plan", "meta-create", "meta-competitor", "meta-dna", "meta-test"],
    starts: ["Make a simple campaign plan", "Write a campaign brief", "What are competitors doing that we are not?"] },
  { id: "meta-copy-writer", name: "Meera", role: "Ad copywriter", room: "creative", about: "Writes ad text, headlines and buttons that fit Meta's limits.", skills: [],
    starts: ["Write 3 ads with different openings", "Give me 10 headlines", "Improve the ad text I paste next"] },
  { id: "meta-visual-designer", name: "Zoya", role: "Visual designer", room: "creative", about: "Describes images and short videos, shot by shot. She cannot make the images yet.", skills: ["meta-generate", "meta-photoshoot"],
    starts: ["Describe 3 image ideas", "Plan a 15-second video", "Write a product photo brief"] },
  { id: "meta-format-adapter", name: "Ishaan", role: "Format checker", room: "creative", about: "Checks sizes, text length and safe areas for Feed, Stories and Reels.", skills: [],
    starts: ["Which sizes do I need?", "Check the ad text I paste next", "What are the safe areas for Reels?"] },
  { id: "meta-audit-core", name: "Dev", role: "Account checker", room: "health", about: "Reviews how campaigns and audiences are set up, and the page people land on.", skills: ["meta-analyze", "meta-landing"],
    starts: ["Review how my campaigns are set up", "Is my account too complicated?", "Give me a landing page checklist"] },
  { id: "meta-audit-tracking", name: "Nila", role: "Tracking specialist", room: "health", about: "Explains the Pixel, server tracking and how sales are credited to ads.", skills: ["meta-capi", "meta-attribution"],
    starts: ["How do I check my Pixel works?", "Why do Meta and my shop show different sales?", "Give me a tracking checklist"] },
  { id: "meta-audit-compliance", name: "Farah", role: "Policy checker", room: "health", about: "Checks wording against Meta's ad rules before you publish.", skills: [],
    starts: ["Check the ad text I paste next", "Which claims should I avoid?", "My ad was rejected. What now?"] },
  { id: "meta-audit-budget", name: "Rohan", role: "Budget analyst", room: "results", about: "Works out what you can spend, and which campaigns to raise, hold or stop.", skills: ["meta-budget", "meta-math"],
    starts: ["How much can I spend per order?", "Suggest a safe daily test budget", "Which campaigns should I stop or raise?"] },
  { id: "meta-audit-creative", name: "Anya", role: "Ad reviewer", room: "results", about: "Spots ads people are tired of and says what to refresh.", skills: ["meta-creative"],
    starts: ["Which ads need replacing?", "What makes old competitor ads last?", "How many new ads do I need a month?"] },
];

export const findMember = (id: string) => TEAM.find((m) => m.id === id);

// A hand-off is a line such as "@Meera: write three headlines".
export interface Handoff { index: number; to: string; task: string }
export const MAX_HANDOFFS = 3;
const LINE = /^\s*(?:[-*•]\s+)?(?:\*\*)?@([A-Za-z]+)(?:\*\*)?\s*:(?:\*\*)?\s*(.+?)\s*$/;

export function splitAnswer(from: string, answer: string): { text: string; handoffs: Handoff[] } {
  const text: string[] = [], handoffs: Handoff[] = [];
  for (const line of answer.split("\n")) {
    const found = LINE.exec(line);
    const member = found && TEAM.find((m) => m.name.toLowerCase() === found[1].toLowerCase() && m.id !== from);
    if (found && member && handoffs.length < MAX_HANDOFFS) handoffs.push({ index: handoffs.length, to: member.id, task: found[2].slice(0, 2000) });
    else text.push(line);
  }
  return { text: text.join("\n").trim(), handoffs };
}

// Jobs an agent suggested for a teammate, from each agent's newest answer, still waiting for a yes.
export interface OpenJob extends Handoff { from: Member; exchange: string }
export function openJobs(list: { id: string; agent: string; answer: string; ending: string; settled: number[] }[], isOn: (id: string) => boolean): OpenJob[] {
  return TEAM.flatMap((from) => {
    const newest = list.findLast((e) => e.agent === from.id);
    return newest?.id && newest.ending !== "stopped" ? splitAnswer(from.id, newest.answer).handoffs.filter((h) => !newest.settled.includes(h.index) && isOn(h.to)).map((h) => ({ ...h, from, exchange: newest.id })) : [];
  });
}
