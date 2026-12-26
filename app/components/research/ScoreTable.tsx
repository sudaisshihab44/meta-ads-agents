import type { RadialItem } from "@/lib/research/radial";

// Same data as the chart, as a plain table. Sorting is done by the page via the ?sort= parameter.
export function ScoreTable({ rows }: { rows: (RadialItem & { name: string; longevity: number; hookRepetition: number; fit: number })[] }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="mb-2 text-left text-xs text-[#5a5768]">
        Estimate. Based on how long the ad has run, how often the hook repeats, and fit with your business.
        Not real engagement or sales data.
      </caption>
      <thead>
        <tr className="border-b border-[#e4e2ea]">
          <th scope="col" className="py-2">Ad</th>
          <th scope="col">Hook</th>
          <th scope="col">Score</th>
          <th scope="col">Longevity (40)</th>
          <th scope="col">Hook repeat (20)</th>
          <th scope="col">Fit (40)</th>
          <th scope="col">Confidence</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="border-b border-[#f1eff5]">
            <td className="py-2">{r.name}</td>
            <td>{r.group}</td>
            <td>{r.total}</td>
            <td>{r.longevity}</td>
            <td>{r.hookRepetition}</td>
            <td>{r.fit}</td>
            <td>{r.confidence}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
