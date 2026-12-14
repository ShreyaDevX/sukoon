"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { addDays, todayInAppTz } from "@/lib/dates";
import { isQuestionnaireType, QUESTIONNAIRES } from "@/lib/questionnaires";
import { createClient } from "@/lib/supabase/server";

export type AssignState = { message: string } | null;

// RLS does the access control: both writes only work for a linked patient.

export async function assignQuestionnaire(
  patientId: string,
  _prev: AssignState,
  formData: FormData,
): Promise<AssignState> {
  const { userId } = await requireRole("psychiatrist");
  const type = formData.get("type");
  if (!isQuestionnaireType(type)) return null;
  const repeat = formData.get("repeat") === "on";
  const { name } = QUESTIONNAIRES[type];

  const supabase = await createClient();
  const { error } = await supabase
    .from("questionnaires")
    .insert({ patient_id: patientId, type, assigned_by: userId });
  // 23505: one of this type is already waiting for the patient.
  const waiting = error?.code === "23505";
  if (error && !waiting) {
    return { message: `We couldn't assign the ${name}. Please try again.` };
  }

  let message = waiting
    ? `A ${name} is already waiting for this patient.`
    : `${name} assigned.`;

  if (repeat) {
    const { error: scheduleError } = await supabase
      .from("questionnaire_schedules")
      .upsert(
        {
          patient_id: patientId,
          type,
          assigned_by: userId,
          next_due: addDays(todayInAppTz(), 14),
        },
        { onConflict: "patient_id,type" },
      );
    message += scheduleError
      ? " The 2-week repeat couldn't be set up."
      : " It will repeat every 2 weeks.";
  }

  revalidatePath(`/doctor/patients/${patientId}`);
  return { message };
}

export async function stopRepeating(patientId: string, formData: FormData) {
  await requireRole("psychiatrist");
  const type = formData.get("type");
  if (!isQuestionnaireType(type)) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("questionnaire_schedules")
    .delete()
    .eq("patient_id", patientId)
    .eq("type", type);
  if (error) throw new Error(error.message);

  revalidatePath(`/doctor/patients/${patientId}`);
}
