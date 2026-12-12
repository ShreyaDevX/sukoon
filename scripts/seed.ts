// Seeds fake demo accounts. Safe to run repeatedly: existing users are updated
// in place (never duplicated) and existing care_links are left alone.
//
//   npm run seed
//
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// DEMO_PASSWORD. The service-role key bypasses RLS, so this runs only from
// your machine, never in the app.

import { createClient } from "@supabase/supabase-js";
import { addDays, todayInAppTz } from "../lib/dates.ts";
import { DEMO_DOCTOR, DEMO_PATIENTS } from "../lib/demo.ts";

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Add it to .env.local and try again.`);
    process.exit(1);
  }
  return value;
}

const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
const password = requireEnv("DEMO_PASSWORD");

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type DemoUser = {
  email: string;
  fullName: string;
  role: "patient" | "psychiatrist";
};

async function findUserIdByEmail(email: string) {
  const perPage = 200;
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < perPage) return null;
  }
}

async function ensureUser({ email, fullName, role }: DemoUser) {
  const metadata = { full_name: fullName, role };
  let id = await findUserIdByEmail(email);
  let action: "created" | "updated";

  if (id) {
    const { error } = await supabase.auth.admin.updateUserById(id, {
      password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (error) throw error;
    action = "updated";
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (error) throw error;
    id = data.user.id;
    action = "created";
  }

  // The sign-up trigger only fires on insert, so on re-runs make sure the
  // profile matches too.
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({ id, full_name: fullName, role });
  if (profileError) throw profileError;

  console.log(`  ${action.padEnd(7)} ${role.padEnd(12)} ${email}`);
  return id;
}

// Invented history for the doctor's charts. Each patient has a different
// shape: improving, steady, and dipping. The same input gives the same values.
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

async function seedCheckins(patientId: string, index: number) {
  const today = todayInAppTz();
  const rows = [];
  // Starts at yesterday, so "today" stays free to try the check-in form.
  for (let ago = 1; ago < 90; ago++) {
    if ((ago + index * 3) % 11 === 0) continue; // a few missed days
    const progress = (90 - ago) / 90;
    const trend = [3 * progress, 1.5, -3 * progress][index];
    const wobble = Math.sin(ago * 1.7 + index) + Math.sin(ago / 5);
    const mood = clamp(Math.round([4, 5, 7][index] + trend + wobble), 1, 10);
    rows.push({
      patient_id: patientId,
      checkin_date: addDays(today, -ago),
      mood,
      sleep_hours: clamp(Math.round((4 + mood * 0.4 + Math.sin(ago)) * 2) / 2, 0, 24),
      anxiety: clamp(11 - mood, 1, 10),
      medicine_taken: (ago + index) % 9 !== 0,
    });
  }
  // Never overwrites a day that already has a check-in.
  const { error } = await supabase.from("daily_checkins").upsert(rows, {
    onConflict: "patient_id,checkin_date",
    ignoreDuplicates: true,
  });
  if (error) throw error;
}

/** Fortnightly PHQ-9 answers, oldest first. */
const PHQ9_HISTORY = [
  ["222222210", "222221110", "221211110", "211111100", "111110100", "111100000"],
  ["111111100", "211111100", "111110100", "111111000", "111110100", "111111000"],
  // Item 9 (last digit) goes above 0 here, to demonstrate the doctor's flag.
  ["100100000", "110100000", "111110000", "211111000", "221211100", "222211111"],
];

async function seedPhq9(patientId: string, index: number) {
  // Dates move with "today", so only seed a patient who has no results yet.
  const { count, error: countError } = await supabase
    .from("phq9_assessments")
    .select("id", { count: "exact", head: true })
    .eq("patient_id", patientId);
  if (countError) throw countError;
  if (count) return;

  const today = todayInAppTz();
  const answers = PHQ9_HISTORY[index];
  const { error } = await supabase.from("phq9_assessments").insert(
    answers.map((digits, i) => ({
      patient_id: patientId,
      taken_on: addDays(today, -14 * (answers.length - 1 - i) - 1),
      answers: [...digits].map(Number),
    })),
  );
  if (error) throw error;
}

async function main() {
  console.log("Seeding demo accounts…");

  const doctorId = await ensureUser(DEMO_DOCTOR);
  const patientIds: string[] = [];
  for (const patient of DEMO_PATIENTS) {
    patientIds.push(await ensureUser(patient));
  }

  const { error } = await supabase.from("care_links").upsert(
    patientIds.map((patient_id) => ({ psychiatrist_id: doctorId, patient_id })),
    { onConflict: "psychiatrist_id,patient_id", ignoreDuplicates: true },
  );
  if (error) throw error;
  console.log(`  linked  ${patientIds.length} patients to ${DEMO_DOCTOR.fullName}`);

  for (const [index, id] of patientIds.entries()) {
    await seedCheckins(id, index);
    await seedPhq9(id, index);
  }
  console.log("  history check-ins and PHQ-9 results");

  console.log("Done.");
}

main().catch((error) => {
  console.error("Seed failed:", error.message ?? error);
  process.exit(1);
});
