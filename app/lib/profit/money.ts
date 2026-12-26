// Indian grouping: ₹1,25,000. Paise only when there are some.
export function rupees(minor: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: minor % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(minor / 100);
}
// Whole rupees for headlines, rounded down so a limit is never overstated.
export function wholeRupees(minor: number): string {
  return rupees(Math.floor(minor / 100) * 100);
}
