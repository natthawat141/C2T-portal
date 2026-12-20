// Role codes for display and typed contracts. API policy checks grants and scopes.
export const roleNames = {
  L: "Support Lead",
  R: "Support",
  B: "BD",
  D: "Program Director",
  S: "Tech Admin",
  P: "Program Admin",
  H: "RM Manager",
  C: "Service Center",
  E: "Evaluator",
  V: "Executive Viewer",
};
export type Role = keyof typeof roleNames;
