import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps same-site paths", () => {
    expect(safeNextPath("/agency/research")).toBe("/agency/research");
  });
  it("falls back for missing or empty input", () => {
    expect(safeNextPath(null)).toBe("/agency");
    expect(safeNextPath("")).toBe("/agency");
  });
  it("rejects other sites and protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example")).toBe("/agency");
    expect(safeNextPath("//evil.example")).toBe("/agency");
    expect(safeNextPath("/\\evil.example")).toBe("/agency");
  });
  it("rejects control characters and backslashes", () => {
    expect(safeNextPath("/agency\n/x")).toBe("/agency");
    expect(safeNextPath("/a\\b")).toBe("/agency");
  });
});
