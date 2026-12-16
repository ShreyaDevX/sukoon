"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { todayInAppTz } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type PrescriptionState = { message: string; ok?: boolean } | null;

// The database copies the active medicines itself, so the list on a
// prescription can't be edited or made up from here.
export async function issuePrescription(
  patientId: string,
  _prev: PrescriptionState,
  formData: FormData,
): Promise<PrescriptionState> {
  await requireRole("psychiatrist");
  const advice = String(formData.get("advice") ?? "").trim();
  const followUp = String(formData.get("followUp") ?? "").trim();
  if (advice.length > 2000) return { message: "The advice is too long (2000 characters at most)." };
  if (followUp) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(followUp) || Number.isNaN(Date.parse(followUp))) {
      return { message: "Please choose a valid follow-up date." };
    }
    if (followUp < todayInAppTz()) return { message: "The follow-up date can't be in the past." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_prescription", {
    p_patient: patientId,
    p_advice: advice,
    p_follow_up: followUp || null,
  });
  if (error) return { message: "We couldn't issue that. Please try again." };
  if (!data) {
    return { message: "There are no active medicines to put on a prescription, or this patient isn't linked to you." };
  }

  revalidatePath("/doctor", "layout");
  revalidatePath("/patient", "layout");
  return { ok: true, message: "Prescription issued." };
}
