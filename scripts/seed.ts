// Seeds fake demo accounts. Safe to run repeatedly: existing users are updated
// in place (never duplicated) and existing care_links are left alone.
//
//   npm run seed
//
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// DEMO_PASSWORD. The service-role key bypasses RLS, so this runs only from
// your machine, never in the app.

import { createClient } from "@supabase/supabase-js";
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

  console.log("Done.");
}

main().catch((error) => {
  console.error("Seed failed:", error.message ?? error);
  process.exit(1);
});
