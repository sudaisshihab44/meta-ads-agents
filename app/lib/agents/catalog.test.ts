import { describe, expect, it } from "vitest";
import { CAPABILITIES } from "./catalog";

describe("agent and skill list", () => {
  it("has all 9 agents and 16 skills, each once", () => {
    expect(CAPABILITIES.filter((c) => c.type === "agent")).toHaveLength(9);
    expect(CAPABILITIES.filter((c) => c.type === "skill")).toHaveLength(16);
    expect(new Set(CAPABILITIES.map((c) => c.id)).size).toBe(25);
  });
});
