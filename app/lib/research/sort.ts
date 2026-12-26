export const SORT_KEYS = ["total", "name", "longevity", "fit"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

// Unknown keys fall back to the highest score first, so a bad ?sort= value never breaks the page.
export function parseSort(value: string | null | undefined): SortKey {
  return (SORT_KEYS as readonly string[]).includes(value ?? "") ? (value as SortKey) : "total";
}

export function sortScored<T extends { total: number; name: string; longevity: number; fit: number }>(rows: T[], key: SortKey): T[] {
  const copy = [...rows];
  if (key === "name") return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
}
