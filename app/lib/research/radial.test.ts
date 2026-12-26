import { describe, expect, it } from "vitest";
import { radialLayout } from "./radial";

describe("radialLayout", () => {
  const items = [
    { id: "a", group: "offer", total: 80, confidence: "high" as const },
    { id: "b", group: "offer", total: 20, confidence: "low" as const },
    { id: "c", group: "question", total: 50, confidence: "medium" as const },
  ];

  it("returns one spoke per ad", () => {
    expect(radialLayout(items, { size: 300, innerRadius: 30 })).toHaveLength(3);
  });

  it("groups spokes by hook type into contiguous sectors", () => {
    const groups = radialLayout(items, { size: 300, innerRadius: 30 }).map((s) => s.group);
    expect(groups).toEqual(["offer", "offer", "question"]);
  });

  it("makes higher scores longer", () => {
    const spokes = radialLayout(items, { size: 300, innerRadius: 30 });
    const length = (s: { x1: number; y1: number; x2: number; y2: number }) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const a = spokes.find((s) => s.id === "a")!;
    const b = spokes.find((s) => s.id === "b")!;
    expect(length(a)).toBeGreaterThan(length(b));
  });

  it("maps confidence to opacity", () => {
    const spokes = radialLayout(items, { size: 300, innerRadius: 30 });
    expect(spokes.find((s) => s.id === "a")!.opacity).toBe(1);
    expect(spokes.find((s) => s.id === "c")!.opacity).toBe(0.6);
    expect(spokes.find((s) => s.id === "b")!.opacity).toBe(0.3);
  });

  it("returns nothing for no ads, so the UI shows its empty state", () => {
    expect(radialLayout([], { size: 300, innerRadius: 30 })).toEqual([]);
  });
});
