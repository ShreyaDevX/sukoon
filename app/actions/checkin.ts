"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type CheckinState = {
  error?: string;
  values?: {
    mood?: string;
    anxiety?: string;
    sleepHours?: string;
    medicine?: string;
    note?: string;
  };
} | null;

function wholeNumber(value: FormDataEntryValue | null, min: number, max: number) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export async function saveCheckin(
  _prev: CheckinState,
  formData: FormData,
): Promise<CheckinState> {
  const { userId } = await requireRole("patient");

  const values = {
    mood: String(formData.get("mood") ?? ""),
    anxiety: String(formData.get("anxiety") ?? ""),
    sleepHours: String(formData.get("sleepHours") ?? "").trim(),
    medicine: String(formData.get("medicine") ?? ""),
    note: String(formData.get("note") ?? "").trim(),
  };

  const mood = wholeNumber(formData.get("mood"), 1, 10);
  const anxiety = wholeNumber(formData.get("anxiety"), 1, 10);
  const sleepRaw = Number(values.sleepHours);
  const sleepHours = Math.round(sleepRaw * 10) / 10;

  if (mood === null) return { error: "Please pick how your mood is today.", values };
  if (values.sleepHours === "" || !(sleepHours >= 0 && sleepHours <= 24)) {
    return { error: "Please enter your sleep as hours between 0 and 24.", values };
  }
  if (anxiety === null) return { error: "Please pick how anxious you feel.", values };
  if (values.medicine !== "yes" && values.medicine !== "no") {
    return { error: "Please tell us whether you took your medicine.", values };
  }
  if (values.note.length > 1000) {
    return { error: "Your note is a little long. Please keep it under 1000 characters.", values };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("daily_checkins").upsert(
    {
      patient_id: userId,
      checkin_date: todayInAppTz(),
      mood,
      sleep_hours: sleepHours,
      anxiety,
      medicine_taken: values.medicine === "yes",
      note: values.note || null,
    },
    { onConflict: "patient_id,checkin_date" },
  );
  if (error) {
    return { error: "We couldn't save that just now. Please try again.", values };
  }

  redirect("/patient");
}
