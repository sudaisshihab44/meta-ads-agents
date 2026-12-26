import { scaleLinear } from "d3-scale";

// Geometry for the radial chart (build prompt, 6.3 step 7): one spoke per ad, grouped by hook type,
// length = score, opacity = confidence. Pure, so it can be tested without a browser.

export interface RadialItem {
  id: string;
  group: string; // hook type
  total: number; // 0 to 100
  confidence: "high" | "medium" | "low";
}

export interface Spoke {
  id: string;
  group: string;
  angle: number; // radians, 0 at 12 o'clock, clockwise
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  opacity: number;
}

const OPACITY: Record<RadialItem["confidence"], number> = { high: 1, medium: 0.6, low: 0.3 };

export function radialLayout(
  items: RadialItem[],
  opts: { size: number; innerRadius: number },
): Spoke[] {
  if (items.length === 0) return [];
  const center = opts.size / 2;
  const maxLength = center - 8; // keep spokes inside the frame
  const length = scaleLinear().domain([0, 100]).range([opts.innerRadius, maxLength]);

  // Group items together so each hook type takes one contiguous sector.
  const sorted = [...items].sort((a, b) => a.group.localeCompare(b.group) || b.total - a.total);
  const step = (2 * Math.PI) / sorted.length;

  return sorted.map((item, i) => {
    const angle = i * step;
    const r = length(Math.max(0, Math.min(item.total, 100)));
    return {
      id: item.id,
      group: item.group,
      angle,
      x1: center + opts.innerRadius * Math.sin(angle),
      y1: center - opts.innerRadius * Math.cos(angle),
      x2: center + r * Math.sin(angle),
      y2: center - r * Math.cos(angle),
      opacity: OPACITY[item.confidence],
    };
  });
}
