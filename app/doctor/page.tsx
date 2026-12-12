import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { addDays, startOfDay, todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard · Sukoon" };

export default function DoctorPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <PatientList />
    </Suspense>
  );
}

async function PatientList() {
  const { fullName } = await requireRole("psychiatrist");
  const supabase = await createClient();
  const since = addDays(todayInAppTz(), -89);

  // RLS limits all three queries to this doctor's linked patients.
  const [patients, checkins, flags] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name")
      .eq("role", "patient")
      .order("full_name"),
    supabase
      .from("daily_checkins")
      .select("patient_id, checkin_date")
      .gte("checkin_date", since)
      .order("checkin_date", { ascending: false }),
    supabase
      .from("questionnaires")
      .select("patient_id")
      .eq("item9_flag", true)
      .gte("completed_at", startOfDay(since)),
  ]);

  const lastCheckin = new Map<string, string>();
  for (const c of checkins.data ?? []) {
    if (!lastCheckin.has(c.patient_id)) {
      lastCheckin.set(c.patient_id, c.checkin_date);
    }
  }
  const flagged = new Set(flags.data?.map((f) => f.patient_id));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            Hello, {fullName || "there"}
          </h1>
          <p className="text-muted">Your patients</p>
        </div>
        <form action={logout}>
          <button
            type="submit"
            className="h-11 rounded-full border border-primary px-6 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
          >
            Log out
          </button>
        </form>
      </header>

      {flags.error && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          PHQ-9 flags are unavailable right now.
        </p>
      )}

      {patients.error ? (
        <p className="text-muted">We couldn&apos;t load your patients.</p>
      ) : patients.data.length === 0 ? (
        <p className="text-muted">No patients are linked to you yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {patients.data.map((p) => (
            <li key={p.id}>
              <Link
                href={`/doctor/patients/${p.id}`}
                className="flex items-center justify-between gap-4 rounded-2xl border border-primary/20 px-5 py-4 transition-colors hover:bg-primary/10"
              >
                <span>
                  <span className="block font-medium">
                    {p.full_name || "Unnamed patient"}
                  </span>
                  <span className="text-sm text-muted">
                    {lastCheckin.has(p.id)
                      ? `Last check-in ${lastCheckin.get(p.id)}`
                      : "No check-ins in 90 days"}
                  </span>
                </span>
                {flagged.has(p.id) && (
                  <span className="rounded-full border-2 border-amber-600 px-3 py-1 text-sm font-medium">
                    ⚠ PHQ-9 item 9
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
