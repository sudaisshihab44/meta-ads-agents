import { describe, expect, it } from "vitest";
import { parseSort, sortScored } from "./sort";

const rows = [
  { id: "a", name: "Beta", total: 50, longevity: 10, fit: 20 },
  { id: "b", name: "Alpha", total: 80, longevity: 40, fit: 10 },
  { id: "c", name: "Gamma", total: 50, longevity: 30, fit: 30 },
];

describe("parseSort", () => {
  it("accepts known keys and falls back to total", () => {
    expect(parseSort("name")).toBe("name");
    expect(parseSort("drop table")).toBe("total");
    expect(parseSort(null)).toBe("total");
  });
});

describe("sortScored", () => {
  it("sorts by total, highest first, ties by name", () => {
    expect(sortScored(rows, "total").map((r) => r.id)).toEqual(["b", "a", "c"]);
  });
  it("sorts by name alphabetically", () => {
    expect(sortScored(rows, "name").map((r) => r.id)).toEqual(["b", "a", "c"]);
  });
  it("sorts by longevity, highest first", () => {
    expect(sortScored(rows, "longevity").map((r) => r.id)).toEqual(["b", "c", "a"]);
  });
  it("does not mutate the input", () => {
    const copy = [...rows];
    sortScored(rows, "fit");
    expect(rows).toEqual(copy);
  });
});
