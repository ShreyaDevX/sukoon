import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { AiSummaryPanel } from "@/components/doctor/ai-summary-panel";
import { CheckinHistory } from "@/components/doctor/checkin-history";
import { LatestCheckin } from "@/components/doctor/latest-checkin";
import { MedicinesPanel } from "@/components/doctor/medicines-panel";
import { QuestionnairePanel } from "@/components/doctor/questionnaire-panel";
import { TrendChart, type TrendPoint } from "@/components/doctor/trend-chart";
import { Item9Alert } from "@/components/doctor/item9-alert";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { SUMMARY_COLUMNS, type SummaryRow } from "@/lib/ai-summary";
import { needsReview, phq9Rise } from "@/lib/alerts";
import { addDays, dayInAppTz, startOfDay, todayInAppTz } from "@/lib/dates";
import {
  QUESTIONNAIRES,
  SCORE_CHARTS,
  type QuestionnaireType,
} from "@/lib/questionnaires";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Patient · Sukoon" };

const DAYS = 90;

// Writing an AI summary happens in a server action on this page and can take
// up to a minute.
export const maxDuration = 60;

export default function PatientDetailPage({
  params,
}: PageProps<"/doctor/patients/[id]">) {
  return (
    <Suspense fallback={<HomeFallback />}>
      <PatientDetail params={params} />
    </Suspense>
  );
}

async function PatientDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireRole("psychiatrist");
  const { id } = await params;

  // RLS returns a row only if this patient is linked to the signed-in doctor.
  // A malformed id is an error with no row, so it also ends in "not found".
  const supabase = await createClient();
  const to = todayInAppTz();
  const from = addDays(to, -(DAYS - 1));

  const [
    { data: patient },
    checkins,
    medications,
    prescriptions,
    latestSummary,
    summariesToday,
    { questionnaires, schedules },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name")
      .eq("id", id)
      .eq("role", "patient")
      .maybeSingle(),
    supabase
      .from("daily_checkins")
      .select("checkin_date, mood, sleep_hours, anxiety, medicine_taken, note")
      .eq("patient_id", id)
      .gte("checkin_date", from)
      .lte("checkin_date", to)
      .order("checkin_date", { ascending: false }),
    supabase
      .from("medications")
      .select(
        "id, name, dose, frequency, timing, instructions, start_date, end_date, status, stop_reason",
      )
      .eq("patient_id", id),
    supabase
      .from("prescriptions")
      .select("id, issued_at, follow_up_date, medicines")
      .eq("patient_id", id)
      .order("issued_at", { ascending: false }),
    // RLS: only this psychiatrist's own summaries are visible, and no one else's.
    supabase
      .from("ai_summaries")
      .select(SUMMARY_COLUMNS)
      .eq("patient_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("ai_summaries")
      .select("id", { count: "exact", head: true })
      .eq("psychiatrist_id", me.userId)
      .gte("created_at", startOfDay(to)),
    // Create any repeat that has fallen due first, so the lists include it.
    supabase.rpc("assign_due_questionnaires").then(async () => {
      const [questionnaires, schedules] = await Promise.all([
        supabase
          .from("questionnaires")
          .select(
            "id, type, assigned_at, completed_at, total_score, severity, item9_flag, answers, reviewed_by, reviewed_at",
          )
          .eq("patient_id", id),
        supabase
          .from("questionnaire_schedules")
          .select("type, next_due")
          .eq("patient_id", id)
          .order("type"),
      ]);
      return { questionnaires, schedules };
    }),
  ]);
  if (!patient) notFound();

  // One slot per day, so a missed check-in shows as a gap.
  const byDate = new Map(checkins.data?.map((c) => [c.checkin_date, c]));
  const days = Array.from({ length: DAYS }, (_, i) => addDays(from, i));
  const mood: TrendPoint[] = days.map((date) => ({
    date,
    value: byDate.get(date)?.mood ?? null,
  }));
  const sleep: TrendPoint[] = days.map((date) => ({
    date,
    value: byDate.has(date) ? Number(byDate.get(date)!.sleep_hours) : null,
  }));
  // All completed results are fetched so an empty chart can tell "never" from
  // "not lately"; only the last 90 days are plotted.
  const completed = (questionnaires.data ?? [])
    .filter((q) => q.completed_at)
    .sort((a, b) => a.completed_at.localeCompare(b.completed_at));
  const since = Date.parse(startOfDay(from));
  const recent = completed.filter((q) => Date.parse(q.completed_at) >= since);

  const anxiety: TrendPoint[] = days.map((date) => ({
    date,
    value: byDate.get(date)?.anxiety ?? null,
  }));

  // Fixed rules, never AI. An item 9 result stays flagged until reviewed, with
  // no 90-day cutoff; a PHQ-9 total up 5 or more since the last is flagged too.
  const phq9 = completed.filter((q) => q.type === "PHQ9");
  const unreviewed = phq9
    .filter(needsReview)
    .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  const rise = phq9Rise(phq9);
  const maxSleep = Math.max(12, ...sleep.map((p) => Math.ceil(p.value ?? 0)));
  const sleepTop = Math.ceil(maxSleep / 4) * 4;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
      <div>
        <Link href="/doctor" className="text-sm text-muted underline">
          ← All patients
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-primary">
          {patient.full_name || "Unnamed patient"}
        </h1>
        <p className="text-muted">Last {DAYS} days</p>
      </div>

      <AutoRefresh />

      <Item9Alert
        items={unreviewed.map((q) => ({
          id: q.id,
          patientId: id,
          patientName: patient.full_name || "Unnamed patient",
          completedAt: q.completed_at,
          answer: q.answers[8],
        }))}
      />

      {rise && (
        <p
          role="status"
          className="rounded-2xl border-2 border-amber-600 px-4 py-3"
        >
          <span aria-hidden>↑ </span>
          <strong>PHQ-9 score rose by {rise.delta}</strong> since the last one (
          {rise.from} to {rise.to}).
        </p>
      )}

      {(checkins.error || questionnaires.error) && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Some data couldn&apos;t be loaded, so these charts may be incomplete.
          {questionnaires.error &&
            " Questionnaire results and the item 9 flag are unavailable."}
        </p>
      )}

      <AiSummaryPanel
        key={latestSummary.data?.id ?? "none"}
        patientId={id}
        initial={(latestSummary.data as SummaryRow | null) ?? null}
        usedToday={summariesToday.count ?? 0}
        loadFailed={!!latestSummary.error}
      />

      <QuestionnairePanel
        patientId={id}
        rows={questionnaires.data ?? []}
        schedules={schedules.data ?? []}
        loadFailed={!!questionnaires.error}
        reviewers={{ [me.userId]: me.fullName ?? "you" }}
      />

      <MedicinesPanel
        patientId={id}
        rows={medications.data ?? []}
        loadFailed={!!medications.error}
        prescriptions={prescriptions.data ?? []}
        prescriptionsFailed={!!prescriptions.error}
        today={to}
      />

      {!checkins.error && (
        <LatestCheckin checkin={checkins.data[0]} today={to} />
      )}

      <TrendChart
        title="Mood"
        description="Daily check-in, 1 (very low) to 10 (great)"
        data={mood}
        from={from}
        to={to}
        yDomain={[0, 10]}
        yTicks={[0, 2, 4, 6, 8, 10]}
      />
      <TrendChart
        title="Sleep"
        description="Hours slept, from the daily check-in"
        data={sleep}
        from={from}
        to={to}
        yDomain={[0, sleepTop]}
        yTicks={Array.from({ length: sleepTop / 4 + 1 }, (_, i) => i * 4)}
        unit=" h"
      />
      <TrendChart
        title="Anxiety"
        description="Daily check-in, 1 (calm) to 10 (very anxious)"
        data={anxiety}
        from={from}
        to={to}
        yDomain={[0, 10]}
        yTicks={[0, 2, 4, 6, 8, 10]}
      />
      {!checkins.error && <CheckinHistory rows={checkins.data} />}
      {!questionnaires.error &&
        (Object.keys(SCORE_CHARTS) as QuestionnaireType[]).map((type) => {
          const { max, bands } = SCORE_CHARTS[type];
          const { name } = QUESTIONNAIRES[type];
          return (
            <TrendChart
              key={type}
              title={name}
              description={`Total score, 0 to ${max}. Higher means more severe symptoms.`}
              data={recent
                .filter((q) => q.type === type)
                .map((q) => ({
                  date: dayInAppTz(q.completed_at),
                  at: q.completed_at,
                  value: q.total_score,
                }))}
              from={from}
              to={to}
              yDomain={[0, max]}
              yTicks={[...bands.map((b) => b.min), max]}
              bands={bands}
              labelLatest
              emptyText={
                completed.some((q) => q.type === type)
                  ? `No ${name} completed in the last ${DAYS} days.`
                  : "No questionnaires completed yet"
              }
            />
          );
        })}
    </main>
  );
}
