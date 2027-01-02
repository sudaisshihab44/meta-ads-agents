// How each person looks and where they are. Used by the 3D office and by the small round pictures.
export type Hair = "short" | "bun" | "bob" | "curls" | "long" | "spiky" | "ponytail" | "cap";
export interface Look { skin: string; hair: string; style: Hair; top: string; legs: string; glasses?: boolean; beard?: boolean; x: number; z: number; turn: number; pose: "sit" | "stand" }

const S = Math.PI / 2; // facing right-front; 0 faces left-front

export const LOOKS: Record<string, Look> = {
  "team-lead": { skin: "#e3a67c", hair: "#2b1a17", style: "bun", top: "#7c3aed", legs: "#2c2540", glasses: true, x: -2.5, z: -6.4, turn: 0.75, pose: "stand" },
  "meta-creative-strategist": { skin: "#cf8f63", hair: "#1c1414", style: "short", top: "#2f6fde", legs: "#3a3f55", beard: true, x: -6.5, z: -4.5, turn: S, pose: "sit" },
  "meta-copy-writer": { skin: "#f0bf98", hair: "#3b2018", style: "bob", top: "#e8527d", legs: "#4a3550", x: 3.3, z: -6.2, turn: 0, pose: "sit" },
  "meta-visual-designer": { skin: "#b87850", hair: "#1a1012", style: "curls", top: "#ffb224", legs: "#34507a", x: 8.1, z: -6.3, turn: 0.35, pose: "stand" },
  "meta-format-adapter": { skin: "#e8b28a", hair: "#1f1715", style: "cap", top: "#12a58c", legs: "#3c3c48", x: 3.1, z: -2.3, turn: S, pose: "sit" },
  "meta-audit-core": { skin: "#dca077", hair: "#241916", style: "spiky", top: "#ef6c35", legs: "#333a52", x: -7.3, z: 2.2, turn: 0, pose: "sit" },
  "meta-audit-tracking": { skin: "#f4c9a6", hair: "#5a2c1c", style: "ponytail", top: "#4f8f3a", legs: "#46405c", glasses: true, x: -3.9, z: 2.2, turn: 0, pose: "sit" },
  "meta-audit-compliance": { skin: "#e5ab82", hair: "#2a1a1a", style: "long", top: "#b7372f", legs: "#3d3348", x: -7.4, z: 6.1, turn: S, pose: "sit" },
  "meta-audit-budget": { skin: "#c4845a", hair: "#15100f", style: "short", top: "#1f3b73", legs: "#55504a", glasses: true, x: 4.1, z: 2.2, turn: 0, pose: "sit" },
  "meta-audit-creative": { skin: "#eebb95", hair: "#7a3b1d", style: "long", top: "#9a6bdb", legs: "#2f4a52", x: 2.5, z: 6.2, turn: S, pose: "sit" },
};

export const ROOM_LOOKS: Record<string, { x: number; z: number; tint: string }> = {
  strategy: { x: -4.9, z: -4.2, tint: "#cdbcf3" },
  creative: { x: 4.9, z: -4.2, tint: "#f9d28b" },
  health: { x: -4.9, z: 4.2, tint: "#a9dccb" },
  results: { x: 4.9, z: 4.2, tint: "#a9c6f5" },
};
