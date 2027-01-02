// The three kinds of people on a team. "analyst" is the stored name for a member.
export type Role = "owner" | "manager" | "analyst";
export const ROLES: { id: Role; name: string; can: string }[] = [
  { id: "owner", name: "Owner", can: "Everything, including adding and removing people." },
  { id: "manager", name: "Manager", can: "Order numbers, the Meta connection and switching agents on or off." },
  { id: "analyst", name: "Member", can: "Sees results, saves competitor ads and asks the agents." },
];
export const roleName = (role: string): string => ROLES.find((r) => r.id === role)?.name ?? role;
export const isRole = (value: string): value is Role => ROLES.some((r) => r.id === value);
