import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckinForm } from "@/components/checkin-form";
import { CrisisLine } from "@/components/crisis-line";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";
import { todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Daily check-in · Sukoon" };

export default function CheckInPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <CheckInContent />
    </Suspense>
  );
}

async function CheckInContent() {
  await requireRole("patient");

  // RLS limits this to the signed-in patient's own rows.
  const supabase = await createClient();
  const { data: today } = await supabase
    .from("daily_checkins")
    .select("mood, sleep_hours, anxiety, medicine_taken, note")
    .eq("checkin_date", todayInAppTz())
    .maybeSingle();

  const initial = today
    ? {
        mood: String(today.mood),
        anxiety: String(today.anxiety),
        sleepHours: String(today.sleep_hours),
        medicine: today.medicine_taken ? "yes" : "no",
        note: today.note ?? "",
      }
    : {};

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-6 py-8">
      <div className="space-y-2">
        <Link href="/patient" className="text-sm text-muted underline">
          ← Back
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-primary">
          How are you today?
        </h1>
        <p className="text-muted">
          {today
            ? "You've already checked in today. You can update it below."
            : "A few quick questions. There are no wrong answers."}
        </p>
      </div>

      {/* The key rebuilds the form when the saved values change. Next keeps
          this page mounted between visits, and radio buttons that are already
          mounted ignore a new defaultChecked. */}
      <CheckinForm
        key={JSON.stringify(initial)}
        isUpdate={!!today}
        initial={initial}
      />

      <CrisisLine />
    </main>
  );
}
