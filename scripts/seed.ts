// Seeds fake demo accounts. Safe to run repeatedly: existing users are updated
// in place (never duplicated) and existing care_links are left alone.
//
//   npm run seed
//
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// DEMO_PASSWORD. The service-role key bypasses RLS, so this runs only from
// your machine, never in the app.

import { createHash } from "node:crypto";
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
  // The first patient (Asha) is filled in up to today. The others start at
  // yesterday, so "today" stays free to try the check-in form.
  for (let ago = index === 0 ? 0 : 1; ago < 90; ago++) {
    const date = addDays(today, -ago);
    // A few missed days, tied to the calendar date so that running this again
    // later doesn't fill the earlier gaps.
    const dayNumber = Date.parse(date) / 86_400_000;
    if (ago > 0 && (dayNumber + index * 3) % 11 === 0) continue;
    const progress = (90 - ago) / 90;
    const trend = [3 * progress, 1.5, -3 * progress][index];
    const wobble = Math.sin(ago * 1.7 + index) + Math.sin(ago / 5);
    const mood = clamp(Math.round([4, 5, 7][index] + trend + wobble), 1, 10);
    rows.push({
      patient_id: patientId,
      checkin_date: date,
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

  if (index === 0) await seedNotes(patientId);
}

/** Invented notes, as [days ago, text]. */
const NOTES: [number, string][] = [
  [0, "Slept through the night. Feeling steadier today."],
  [3, "Went for a short walk in the evening."],
  [8, "Busy day at work, a bit tense."],
  [19, "Missed lunch and felt low in the afternoon."],
  [34, "Spoke to my sister, that helped."],
  [52, "Woke up twice. Worrying about deadlines."],
  [76, "Hard to get out of bed this morning."],
];

async function seedNotes(patientId: string) {
  // Dates move with "today", so only add notes to a patient who has none.
  const { count, error } = await supabase
    .from("daily_checkins")
    .select("id", { count: "exact", head: true })
    .eq("patient_id", patientId)
    .not("note", "is", null);
  if (error) throw error;
  if (count) return;

  const today = todayInAppTz();
  for (const [ago, note] of NOTES) {
    const { error: updateError } = await supabase
      .from("daily_checkins")
      .update({ note })
      .eq("patient_id", patientId)
      .eq("checkin_date", addDays(today, -ago));
    if (updateError) throw updateError;
  }
}

// Answers every 2 weeks for about 3 months, oldest first, slowly improving.
// One row per patient: [PHQ-9 (9 digits), GAD-7 (7 digits)].
const QUESTIONNAIRE_HISTORY = [
  {
    PHQ9: ["222222220", "222222110", "222211110", "221211100", "211111100", "111111000", "111100000"],
    GAD7: ["3222222", "2222221", "2222111", "2211111", "2111110", "1111100", "1110000"],
  },
  {
    PHQ9: ["222111110", "221111110", "211111100", "111111100", "111110000", "111100000", "110100000"],
    GAD7: ["2221111", "2211111", "2111111", "1111110", "1111100", "1110000", "1100000"],
  },
  {
    // Question 9 (last digit) starts above 0, to demonstrate the doctor's flag.
    PHQ9: ["333222221", "332222221", "322222111", "222221111", "222211110", "221111100", "211111000"],
    GAD7: ["3332222", "3322221", "3222211", "2222111", "2221110", "2111110", "1111100"],
  },
];

/** A stable id for each seeded questionnaire, so re-running adds nothing. */
function seedId(key: string) {
  const h = createHash("sha256").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function seedQuestionnaires(
  patientId: string,
  doctorId: string,
  index: number,
) {
  const today = todayInAppTz();
  const rows = Object.entries(QUESTIONNAIRE_HISTORY[index]).flatMap(
    ([type, history]) =>
      history.map((digits, i) => {
        const day = addDays(today, -14 * (history.length - 1 - i) - 1);
        return {
          id: seedId(`${patientId}:${type}:${i}`),
          patient_id: patientId,
          type,
          assigned_by: doctorId,
          assigned_at: `${addDays(day, -1)}T09:00:00+05:30`,
          completed_at: `${day}T10:00:00+05:30`,
          // The database works out score, severity and the item 9 flag.
          answers: [...digits].map(Number),
        };
      }),
  );
  const { error } = await supabase
    .from("questionnaires")
    .upsert(rows, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}

// 1-2 medicines each, as [name, dose, frequency, timing, instructions, started
// N days ago, stopped N days ago (or null), stop reason]. Asha's sertraline is
// a dose change about 6 weeks ago: the 25 mg entry stops the day the 50 mg one
// starts, so the history shows both.
type SeedMedicine = [string, string, string, string[], string | null, number, number | null, string | null];
const MEDICINES: SeedMedicine[][] = [
  [
    ["Sertraline", "25 mg", "once daily", ["morning"], "after food", 84, 42, "Dose changed to 50 mg"],
    ["Sertraline", "50 mg", "once daily", ["morning"], "after food", 42, null, null],
    ["Melatonin", "3 mg", "once daily", ["night"], "30 minutes before bed", 60, null, null],
  ],
  [["Escitalopram", "10 mg", "once daily", ["morning"], "after food", 75, null, null]],
  [
    ["Fluoxetine", "20 mg", "once daily", ["morning"], "after food", 70, null, null],
    ["Clonazepam", "0.25 mg", "once daily", ["night"], "only as prescribed", 30, null, null],
  ],
];

async function seedMedications(patientId: string, doctorId: string, index: number) {
  const today = todayInAppTz();
  const { data: existing, error } = await supabase
    .from("medications")
    .select("id")
    .eq("patient_id", patientId);
  if (error) throw error;
  const have = new Set(existing.map((m) => m.id));

  for (const [i, m] of MEDICINES[index].entries()) {
    const [name, dose, frequency, timing, instructions, startedAgo, stoppedAgo, reason] = m;
    const id = seedId(`${patientId}:medication:${i}`);
    if (have.has(id)) continue;
    const { error: insertError } = await supabase.from("medications").insert({
      id,
      patient_id: patientId,
      psychiatrist_id: doctorId,
      name,
      dose,
      frequency,
      timing,
      instructions,
      start_date: addDays(today, -startedAgo),
      status: stoppedAgo === null ? "active" : "stopped",
      end_date: stoppedAgo === null ? null : addDays(today, -stoppedAgo),
      stop_reason: reason,
    });
    // 23505: this medicine is already active for the patient (added by hand).
    if (insertError && insertError.code !== "23505") throw insertError;
  }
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
    await seedQuestionnaires(id, doctorId, index);
  }
  console.log("  history check-ins, PHQ-9 and GAD-7 results");

  try {
    for (const [index, id] of patientIds.entries()) {
      await seedMedications(id, doctorId, index);
    }
    console.log("  medicines, including one dose change");
  } catch (e) {
    // The table comes from a migration the user applies by hand.
    if ((e as { code?: string }).code !== "PGRST205") throw e;
    console.log("  skipped medicines: apply supabase/migrations/20261218000000_medications.sql first");
  }

  console.log("Done.");
}

main().catch((error) => {
  console.error("Seed failed:", error.message ?? error);
  process.exit(1);
});
