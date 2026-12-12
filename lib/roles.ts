export type Role = "patient" | "psychiatrist";

export function isRole(value: unknown): value is Role {
  return value === "patient" || value === "psychiatrist";
}

/** Where each role lives after logging in. */
export function homeFor(role: Role) {
  return role === "psychiatrist" ? "/doctor" : "/patient";
}
