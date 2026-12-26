import { radialLayout, type RadialItem } from "@/lib/research/radial";

// Server-rendered SVG. A sortable table with the same data sits beside it for screen readers and mobile.
export function RadialChart({ items, size = 320 }: { items: RadialItem[]; size?: number }) {
  if (items.length === 0) {
    return <p className="text-sm text-[#5a5768]">No scored ads yet. Add a competitor to see the chart.</p>;
  }
  const spokes = radialLayout(items, { size, innerRadius: 28 });
  return (
    <svg
      role="img"
      aria-label={`Radial chart of ${items.length} scored ads, grouped by hook type. Use the table for exact values.`}
      viewBox={`0 0 ${size} ${size}`}
      width="100%"
      style={{ maxWidth: size }}
    >
      {spokes.map((s) => (
        <line
          key={s.id}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke="#7c3aed"
          strokeWidth={3}
          strokeLinecap="round"
          opacity={s.opacity}
        />
      ))}
    </svg>
  );
}
