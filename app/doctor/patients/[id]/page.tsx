import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TrendChart, type TrendPoint } from "@/components/doctor/trend-chart";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { addDays, todayInAppTz } from "@/lib/dates";
import { PHQ9_GUIDES } from "@/lib/phq9";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Patient · Sukoon" };

const DAYS = 90;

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
  await requireRole("psychiatrist");
  const { id } = await params;

  // RLS returns a row only if this patient is linked to the signed-in doctor.
  // A malformed id is an error with no row, so it also ends in "not found".
  const supabase = await createClient();
  const { data: patient } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", id)
    .eq("role", "patient")
    .maybeSingle();
  if (!patient) notFound();

  const to = todayInAppTz();
  const from = addDays(to, -(DAYS - 1));

  const [checkins, phq9] = await Promise.all([
    supabase
      .from("daily_checkins")
      .select("checkin_date, mood, sleep_hours")
      .eq("patient_id", id)
      .gte("checkin_date", from)
      .lte("checkin_date", to),
    supabase
      .from("phq9_assessments")
      .select("taken_on, total, item9")
      .eq("patient_id", id)
      .gte("taken_on", from)
      .lte("taken_on", to)
      .order("taken_on"),
  ]);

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
  const scores: TrendPoint[] = (phq9.data ?? []).map((a) => ({
    date: a.taken_on,
    value: a.total,
  }));

  // Fixed rule, never AI: any PHQ-9 item 9 above 0 is flagged.
  const flagged = phq9.data?.findLast((a) => a.item9 > 0);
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

      {flagged && (
        <p
          role="status"
          className="rounded-2xl border-2 border-amber-600 px-4 py-3"
        >
          <span aria-hidden>⚠ </span>
          <strong>PHQ-9 item 9 flag:</strong> thoughts of self-harm scored{" "}
          {flagged.item9} of 3 on {flagged.taken_on}.
        </p>
      )}

      {(checkins.error || phq9.error) && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Some data couldn&apos;t be loaded, so these charts may be incomplete.
          {phq9.error && " PHQ-9 results and the item 9 flag are unavailable."}
        </p>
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
      {!phq9.error && (
        <TrendChart
          title="PHQ-9"
          description="Total score, 0 to 27. Higher means more severe symptoms."
          data={scores}
          from={from}
          to={to}
          yDomain={[0, 27]}
          yTicks={[0, 5, 10, 15, 20, 27]}
          guides={PHQ9_GUIDES}
        />
      )}
    </main>
  );
}
