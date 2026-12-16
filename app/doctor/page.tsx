import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { AppointmentsToday } from "@/components/doctor/appointments-today";
import { Item9Alert } from "@/components/doctor/item9-alert";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { needsReview, phq9Rise } from "@/lib/alerts";
import { addDays, dayInAppTz, startOfDay, todayInAppTz } from "@/lib/dates";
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
  const today = todayInAppTz();
  const since = addDays(today, -89);

  // RLS limits these to this doctor's own code and linked patients.
  const [invite, patients, checkins, flags, appointments] = await Promise.all([
    supabase.from("invite_codes").select("code").maybeSingle(),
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
    // Every completed PHQ-9, however old: an unreviewed flag must not expire.
    supabase
      .from("questionnaires")
      .select(
        "id, patient_id, completed_at, total_score, item9_flag, answers, reviewed_at",
      )
      .eq("type", "PHQ9")
      .not("completed_at", "is", null),
    // Today and the next two weeks, in India time.
    supabase
      .from("appointments")
      .select("id, patient_id, starts_at, ends_at, status, note")
      .gte("starts_at", startOfDay(today))
      .lt("starts_at", startOfDay(addDays(today, 15)))
      .order("starts_at"),
  ]);

  const lastCheckin = new Map<string, string>();
  for (const c of checkins.data ?? []) {
    if (!lastCheckin.has(c.patient_id)) {
      lastCheckin.set(c.patient_id, c.checkin_date);
    }
  }

  // Fixed rules, never AI.
  const phq9ByPatient = Map.groupBy(flags.data ?? [], (r) => r.patient_id);
  const nameOf = new Map(patients.data?.map((p) => [p.id, p.full_name]));
  const unreviewed = (flags.data ?? [])
    .filter(needsReview)
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  const needsReviewIds = new Set(unreviewed.map((r) => r.patient_id));
  const rises = new Map(
    [...phq9ByPatient].flatMap(([patientId, rows]) => {
      const rise = phq9Rise(rows);
      return rise ? [[patientId, rise] as const] : [];
    }),
  );
  const appointmentRows = appointments.data ?? [];
  const todaysAppointments = appointmentRows.filter(
    (a) => dayInAppTz(a.starts_at) === today,
  );
  const upcomingAppointments = appointmentRows.filter(
    (a) => dayInAppTz(a.starts_at) > today && a.status === "booked",
  );

  // Most urgent first: unreviewed item 9, then a score rise, then by name.
  const rank = (id: string) => (needsReviewIds.has(id) ? 0 : rises.has(id) ? 1 : 2);
  const sortedPatients = [...(patients.data ?? [])].sort(
    (a, b) =>
      rank(a.id) - rank(b.id) ||
      (a.full_name ?? "").localeCompare(b.full_name ?? ""),
  );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            Hello, {fullName || "there"}
          </h1>
          <p className="text-muted">Your patients</p>
        </div>
        <form action="/logout" method="post">
          <button
            type="submit"
            className="h-11 rounded-full border border-primary px-6 text-sm font-medium text-primary transition-colors hover:bg-primary/10"
          >
            Log out
          </button>
        </form>
      </header>

      <AutoRefresh />

      {flags.error ? (
        <p
          role="alert"
          className="rounded-2xl border-2 border-red-600 bg-red-50 px-5 py-4 text-red-950 dark:border-red-400 dark:bg-red-950 dark:text-red-50"
        >
          <span aria-hidden>⚠ </span>
          <strong>PHQ-9 alerts couldn&apos;t be checked.</strong> Open each
          patient&apos;s page to see their results until this is fixed.
        </p>
      ) : (
        <Item9Alert
          linkToPatient
          items={unreviewed.map((r) => ({
            id: r.id,
            patientId: r.patient_id,
            patientName: nameOf.get(r.patient_id) || "Unnamed patient",
            completedAt: r.completed_at,
            answer: r.answers[8],
          }))}
        />
      )}

      <AppointmentsToday
        today={todaysAppointments}
        upcoming={upcomingAppointments}
        nameOf={nameOf}
        failed={!!appointments.error}
      />

      <section className="rounded-2xl bg-primary/10 px-5 py-4">
        <h2 className="text-sm text-muted">Your invite code</h2>
        {invite.data ? (
          <>
            <p className="select-all font-mono text-2xl font-semibold tracking-wider">
              {invite.data.code}
            </p>
            <p className="text-sm text-muted">
              Give this to a patient so they can connect with you.
            </p>
          </>
        ) : (
          <p className="text-sm">Your code isn&apos;t available right now.</p>
        )}
      </section>

      {patients.error ? (
        <p className="text-muted">We couldn&apos;t load your patients.</p>
      ) : sortedPatients.length === 0 ? (
        <p className="text-muted">No patients are linked to you yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sortedPatients.map((p) => (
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
                    {lastCheckin.get(p.id) === today
                      ? "✓ Checked in today"
                      : lastCheckin.has(p.id)
                        ? `Last check-in ${lastCheckin.get(p.id)}`
                        : "No check-ins in 90 days"}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1 text-sm font-medium">
                  {needsReviewIds.has(p.id) && (
                    <span className="rounded-full border-2 border-red-600 bg-red-50 px-3 py-1 text-red-950 dark:border-red-400 dark:bg-red-950 dark:text-red-50">
                      <span aria-hidden>⚠ </span>Item 9: review
                    </span>
                  )}
                  {rises.has(p.id) && (
                    <span className="rounded-full border-2 border-amber-600 px-3 py-1">
                      <span aria-hidden>↑ </span>PHQ-9 up {rises.get(p.id)!.delta}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
