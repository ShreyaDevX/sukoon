// Fake demo accounts. Shared by scripts/seed.ts and the welcome-screen
// "Try as" buttons. No imports: the seed script runs under plain Node.

export const DEMO_DOCTOR = {
  email: "demo-doctor@sukoon.test",
  fullName: "Dr. Meera Kapoor",
  role: "psychiatrist",
} as const;

export const DEMO_PATIENTS = [
  { email: "demo-patient1@sukoon.test", fullName: "Asha Verma", role: "patient" },
  { email: "demo-patient2@sukoon.test", fullName: "Rohan Mehta", role: "patient" },
  { email: "demo-patient3@sukoon.test", fullName: "Priya Nair", role: "patient" },
] as const;

/** Which demo account each "Try as" button signs in to. */
export const DEMO_LOGIN_EMAIL = {
  patient: DEMO_PATIENTS[0].email,
  psychiatrist: DEMO_DOCTOR.email,
} as const;
