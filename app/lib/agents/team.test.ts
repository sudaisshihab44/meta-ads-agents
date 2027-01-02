import { describe, expect, it } from "vitest";
import { briefFor } from "./briefs";
import { CAPABILITIES, findCapability } from "./catalog";
import { findMember, LEAD, ROOMS, splitAnswer, TEAM } from "./team";

describe("the office team", () => {
  it("gives every agent and skill in the catalog one place", () => {
    const placed = TEAM.flatMap((m) => (m.id === LEAD ? m.skills : [m.id, ...m.skills]));
    expect([...placed].sort()).toEqual(CAPABILITIES.map((c) => c.id).sort());
    for (const m of TEAM) {
      expect(ROOMS.some((r) => r.id === m.room)).toBe(true);
      if (m.id !== LEAD) expect(findCapability(m.id)?.type).toBe("agent");
      for (const s of m.skills) expect(findCapability(s)?.type).toBe("skill");
    }
    expect(new Set(TEAM.map((m) => m.name)).size).toBe(TEAM.length);
  });
  it("tells an agent what is off and only names teammates who are on", () => {
    const brief = briefFor(findMember("meta-audit-budget")!, new Set(["meta-audit-budget", "meta-math", "meta-copy-writer"]));
    expect(brief).toContain("You are Rohan");
    expect(brief).toMatch(/switched off[^]*Finds ad sets to scale or pause/);
    expect(brief).toContain("- Meera");
    expect(brief).not.toContain("- Kabir");
    for (const m of TEAM) expect(briefFor(m, new Set())).not.toContain("undefined");
  });
});

describe("hand-offs", () => {
  it("are taken out of the answer, at most three, never to oneself or a stranger", () => {
    const r = splitAnswer(LEAD, "Plan:\n- Costs first\n@Meera: write 3 ads\n- **@rohan**: set a budget\n**@Kabir:** make a plan\n@Zoya: too many\n@Tara: me\n@Bob: who");
    expect(r.handoffs.map((h) => [h.index, findMember(h.to)!.name, h.task])).toEqual([[0, "Meera", "write 3 ads"], [1, "Rohan", "set a budget"], [2, "Kabir", "make a plan"]]);
    expect(r.text).toBe("Plan:\n- Costs first\n@Zoya: too many\n@Tara: me\n@Bob: who");
  });
});
