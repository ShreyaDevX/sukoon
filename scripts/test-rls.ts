// Checks Row Level Security from the point of view of real signed-in users.
// Uses the public anon key (never the service role), so what you see here is
// exactly what a browser could do. It changes nothing lasting: the one row it
// adds (a fake push subscription for Rohan) is removed again at the end.
//
//   npm run test:rls       (run `npm run seed` first)
//
// Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// DEMO_PASSWORD.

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
const anonKey = requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const password = requireEnv("DEMO_PASSWORD");

async function signIn(email: string) {
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (error || !data.user) {
    throw new Error(
      `Could not sign in as ${email} (${error?.message}). Did you run "npm run seed"?`,
    );
  }
  return { client, id: data.user.id };
}

let failures = 0;
function check(name: string, passed: boolean, detail = "") {
  if (!passed) failures++;
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function main() {
  const [patient1, patient2, patient3] = DEMO_PATIENTS;

  const p1 = await signIn(patient1.email);
  const p2 = await signIn(patient2.email);
  const p3 = await signIn(patient3.email);
  const doctor = await signIn(DEMO_DOCTOR.email);

  console.log(`\nAs ${patient1.fullName} (patient)`);

  {
    const { data, error } = await p1.client
      .from("profiles")
      .select("id")
      .eq("id", p1.id);
    check(
      "can read their own profile",
      !error && data?.length === 1,
      error?.message ?? `${data?.length} row(s)`,
    );
  }
  {
    // RLS hides the row rather than raising an error, so "blocked" = 0 rows.
    const { data, error } = await p1.client
      .from("profiles")
      .select("id, full_name")
      .eq("id", p2.id);
    check(
      `cannot read ${patient2.fullName}'s profile`,
      !error && data?.length === 0,
      error?.message ?? `${data?.length} row(s) returned`,
    );
  }
  {
    const { data, error } = await p1.client.from("profiles").select("id");
    const ids = new Set(data?.map((r) => r.id));
    const expected = new Set([p1.id, doctor.id]);
    check(
      "sees only themselves and their psychiatrist",
      !error &&
        ids.size === expected.size &&
        [...expected].every((id) => ids.has(id)),
      error?.message ?? `${data?.length} profile(s) visible`,
    );
  }

  // Push subscriptions. Rohan adds a fake one with his own login (the app
  // does the same), so there is something real to try to read. It is removed
  // at the end, even if a check fails.
  const fakeEndpoint = `https://rls-test.invalid/${crypto.randomUUID()}`;
  const added = await p2.client.from("push_subscriptions").insert({
    user_id: p2.id,
    endpoint: fakeEndpoint,
    p256dh: "rls-test-key",
    auth: "rls-test-secret",
    device_label: "RLS test",
  });
  try {
    if (added.error) {
      check(
        "(setup) can add a push subscription for patient 2",
        false,
        `${added.error.message}. Apply the push_subscriptions migration first.`,
      );
    } else {
      // The columns are named because the secret keys can't be read back.
      const own = await p2.client
        .from("push_subscriptions")
        .select("id")
        .eq("endpoint", fakeEndpoint);
      check(
        `(setup) ${patient2.fullName} can see their own subscription`,
        !own.error && own.data?.length === 1,
        own.error?.message ?? `${own.data?.length} row(s)`,
      );

      const byEndpoint = await p1.client
        .from("push_subscriptions")
        .select("id")
        .eq("endpoint", fakeEndpoint);
      check(
        `cannot read ${patient2.fullName}'s push subscription`,
        !byEndpoint.error && byEndpoint.data?.length === 0,
        byEndpoint.error?.message ?? `${byEndpoint.data?.length} row(s) returned`,
      );

      const all = await p1.client.from("push_subscriptions").select("user_id");
      check(
        "sees no push subscriptions that aren't their own",
        !all.error && all.data?.every((r) => r.user_id === p1.id) === true,
        all.error?.message ?? `${all.data?.length} row(s) visible`,
      );

      const deleted = await p1.client
        .from("push_subscriptions")
        .delete()
        .eq("endpoint", fakeEndpoint)
        .select("id");
      const still = await p2.client
        .from("push_subscriptions")
        .select("id")
        .eq("endpoint", fakeEndpoint);
      check(
        `cannot delete ${patient2.fullName}'s push subscription`,
        !deleted.error && deleted.data?.length === 0 && still.data?.length === 1,
        deleted.error?.message ?? `${deleted.data?.length} deleted`,
      );

      const forged = await p1.client.from("push_subscriptions").insert({
        user_id: p2.id,
        endpoint: `${fakeEndpoint}-forged`,
        p256dh: "x",
        auth: "x",
      });
      check(
        `cannot add a push subscription for ${patient2.fullName}`,
        !!forged.error,
        forged.error?.message ?? "it was added",
      );
      if (!forged.error) {
        await p2.client
          .from("push_subscriptions")
          .delete()
          .eq("endpoint", `${fakeEndpoint}-forged`);
      }

      const keys = await p2.client
        .from("push_subscriptions")
        .select("p256dh, auth")
        .eq("endpoint", fakeEndpoint);
      check(
        "the secret keys can't be read back, even by their owner",
        !!keys.error,
        keys.error?.message ?? "they were returned",
      );

      const viaDoctor = await doctor.client
        .from("push_subscriptions")
        .select("id")
        .eq("endpoint", fakeEndpoint);
      check(
        `the psychiatrist cannot read ${patient2.fullName}'s push subscription`,
        !viaDoctor.error && viaDoctor.data?.length === 0,
        viaDoctor.error?.message ?? `${viaDoctor.data?.length} row(s) returned`,
      );
    }
  } finally {
    const cleanup = await p2.client
      .from("push_subscriptions")
      .delete()
      .like("endpoint", `${fakeEndpoint}%`);
    if (cleanup.error) {
      console.log(`Could not remove the test subscription: ${cleanup.error.message}`);
    }
  }

  console.log(`\nAs ${DEMO_DOCTOR.fullName} (psychiatrist)`);

  for (const [patient, { id }] of [
    [patient1, p1],
    [patient2, p2],
    [patient3, p3],
  ] as const) {
    const { data, error } = await doctor.client
      .from("profiles")
      .select("id, full_name")
      .eq("id", id);
    check(
      `can read linked patient ${patient.fullName}`,
      !error && data?.length === 1 && data[0].full_name === patient.fullName,
      error?.message ?? `${data?.length} row(s)`,
    );
  }
  {
    // The exact count doesn't matter: other patients may be linked too. What
    // matters is that every link visible is the psychiatrist's own, and that
    // the three demo patients are among them.
    const { data, error } = await doctor.client
      .from("care_links")
      .select("psychiatrist_id, patient_id");
    const links = data ?? [];
    const linked = new Set(links.map((l) => l.patient_id));
    const missing = [patient1, patient2, patient3]
      .filter((_, i) => !linked.has([p1, p2, p3][i].id))
      .map((p) => p.fullName);
    const foreign = links.filter((l) => l.psychiatrist_id !== doctor.id).length;
    check(
      "only sees their own care links, including the 3 demo patients",
      !error && links.length > 0 && foreign === 0 && missing.length === 0,
      error?.message ??
        (foreign > 0
          ? `${foreign} link(s) belong to someone else`
          : missing.length > 0
            ? `missing: ${missing.join(", ")}`
            : `${links.length} link(s), all theirs`),
    );
  }

  console.log(
    failures === 0
      ? "\nAll checks passed."
      : `\n${failures} check(s) FAILED.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Test run failed:", error.message ?? error);
  process.exit(1);
});
