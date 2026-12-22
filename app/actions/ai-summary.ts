"use server";

import { revalidatePath } from "next/cache";
import { askClaude } from "@/lib/anthropic";
import {
  buildSummaryInput,
  DAILY_LIMIT,
  FORMAT_REMINDER,
  formatSummary,
  parseSummary,
  SUMMARY_COLUMNS,
  SUMMARY_DAYS,
  SYSTEM_PROMPT,
  type SummaryRow,
} from "@/lib/ai-summary";
import { requireRole } from "@/lib/auth";
import { addDays, startOfDay, todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type GenerateResult =
  | { ok: true; summary: SummaryRow; usedToday: number }
  | { ok: false; message: string };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UNAVAILABLE =
  "The AI summary isn't available right now. The charts below are not affected. Please try again in a few minutes.";

/**
 * Writes an AI draft summary of one patient's last 30 days. Everything happens
 * on the server: the browser only learns the result. Only the linked
 * psychiatrist can do it, at most DAILY_LIMIT times a day.
 */
export async function generateSummary(
  patientId: string,
): Promise<GenerateResult> {
  const me = await requireRole("psychiatrist");
  if (typeof patientId !== "string" || !uuid.test(patientId)) {
    return { ok: false, message: "This patient wasn't found." };
  }
  const supabase = await createClient();

  // 1. Is this patient linked to the signed-in psychiatrist? (RLS repeats the
  //    check when the summary is saved.)
  const { data: link } = await supabase
    .from("care_links")
    .select("patient_id")
    .eq("psychiatrist_id", me.userId)
    .eq("patient_id", patientId)
    .maybeSingle();
  if (!link) return { ok: false, message: "This patient isn't linked to you." };

  // 2. Today's limit, counted from saved summaries, so a failed attempt that
  //    saved nothing doesn't use one up.
  const to = todayInAppTz();
  const from = addDays(to, -(SUMMARY_DAYS - 1));
  const { count: used, error: countError } = await supabase
    .from("ai_summaries")
    .select("id", { count: "exact", head: true })
    .eq("psychiatrist_id", me.userId)
    .gte("created_at", startOfDay(to));
  if (countError || used === null) {
    return {
      ok: false,
      message: "Couldn't check today's limit. Please try again.",
    };
  }
  if (used >= DAILY_LIMIT) {
    return {
      ok: false,
      message: `You've used all ${DAILY_LIMIT} summaries for today. The limit resets at midnight, India time.`,
    };
  }

  // 3. The data. Still the psychiatrist's own session, so RLS applies.
  const [patient, checkins, medications, questionnaires, previous] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("full_name")
        .eq("id", patientId)
        .maybeSingle(),
      supabase
        .from("daily_checkins")
        .select("checkin_date, mood, sleep_hours, anxiety, medicine_taken")
        .eq("patient_id", patientId)
        .gte("checkin_date", from)
        .lte("checkin_date", to),
      supabase
        .from("medications")
        .select(
          "name, dose, frequency, timing, start_date, end_date, status, stop_reason",
        )
        .eq("patient_id", patientId),
      supabase
        .from("questionnaires")
        .select("type, completed_at, total_score, severity, item9_flag")
        .eq("patient_id", patientId)
        .not("completed_at", "is", null),
      supabase
        .from("ai_summaries")
        .select("id")
        .eq("patient_id", patientId)
        .eq("psychiatrist_id", me.userId)
        .eq("status", "draft"),
    ]);
  if (checkins.error || medications.error || questionnaires.error) {
    return {
      ok: false,
      message: "Couldn't load this patient's data. Please try again.",
    };
  }
  const hasData =
    checkins.data.length > 0 ||
    questionnaires.data.some((q) => q.completed_at >= startOfDay(from));
  if (!hasData) {
    return {
      ok: false,
      message: `There are no check-ins or questionnaire results in the last ${SUMMARY_DAYS} days to summarise.`,
    };
  }

  // 4. Ask Claude. The name below is used only to remove it from free text,
  //    and is never sent.
  const input = buildSummaryInput({
    patientName: patient.data?.full_name ?? null,
    from,
    to,
    checkins: checkins.data,
    medications: medications.data,
    questionnaires: questionnaires.data,
  });
  // If the first reply breaks the format, ask once more with a reminder.
  let answer: Awaited<ReturnType<typeof askClaude>> | null = null;
  let parsed: ReturnType<typeof parseSummary> = null;
  for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
    answer = await askClaude(
      SYSTEM_PROMPT,
      attempt === 0 ? input : `${input}\n\n${FORMAT_REMINDER}`,
    );
    if (!answer.ok) {
      return {
        ok: false,
        message:
          answer.reason === "refused"
            ? "The AI couldn't write a summary for this patient. Please use the charts below."
            : UNAVAILABLE,
      };
    }
    parsed = parseSummary(answer.text);
  }
  if (!answer?.ok || !parsed) {
    return {
      ok: false,
      message:
        "The AI's reply wasn't in a form we could use. Please try again.",
    };
  }

  // 5. Save it as a draft (the database sets the status and times).
  const { data: saved, error } = await supabase
    .from("ai_summaries")
    .insert({
      patient_id: patientId,
      psychiatrist_id: me.userId,
      period_start: from,
      period_end: to,
      model: answer.model,
      summary_text: formatSummary(parsed),
    })
    .select(SUMMARY_COLUMNS)
    .single();
  if (error || !saved) {
    return {
      ok: false,
      message:
        "The summary was written but couldn't be saved. Please try again.",
    };
  }

  // Regenerating replaces an unreviewed draft, so only the newest is open.
  const older = (previous.data ?? [])
    .map((r) => r.id)
    .filter((id) => id !== saved.id);
  if (older.length) {
    await supabase
      .from("ai_summaries")
      .update({ status: "dismissed" })
      .in("id", older);
  }

  revalidatePath(`/doctor/patients/${patientId}`);
  return { ok: true, summary: saved as SummaryRow, usedToday: used + 1 };
}

export type ReviewResult =
  { ok: true; summary: SummaryRow } | { ok: false; message: string };

/** Accept or dismiss a draft. The database allows each draft one review. */
export async function reviewSummary(
  id: string,
  status: "accepted" | "dismissed",
): Promise<ReviewResult> {
  await requireRole("psychiatrist");
  if (
    typeof id !== "string" ||
    !uuid.test(id) ||
    (status !== "accepted" && status !== "dismissed")
  ) {
    return { ok: false, message: "That summary wasn't found." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_summaries")
    .update({ status })
    .eq("id", id)
    .eq("status", "draft")
    .select(SUMMARY_COLUMNS)
    .maybeSingle();
  if (error)
    return { ok: false, message: "Couldn't save that. Please try again." };
  if (!data) {
    return {
      ok: false,
      message: "This summary was already reviewed. Refreshing…",
    };
  }
  revalidatePath("/doctor", "layout");
  return { ok: true, summary: data as SummaryRow };
}
