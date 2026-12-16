"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { todayInAppTz } from "@/lib/dates";
import { TIMINGS } from "@/lib/medications";
import { createClient } from "@/lib/supabase/server";

// The database decides who may prescribe, change and stop (see the medications
// migration). These actions check the form, pass it along, and report back.

export type MedicineState = { message: string; ok?: boolean } | null;

const text = (formData: FormData, key: string) =>
  String(formData.get(key) ?? "").trim();

type Prescription =
  | { error: string }
  | {
      error?: undefined;
      dose: string;
      frequency: string;
      instructions: string | null;
      timing: string[];
    };

function readPrescription(formData: FormData): Prescription {
  const dose = text(formData, "dose");
  const frequency = text(formData, "frequency");
  const instructions = text(formData, "instructions");
  const timing = TIMINGS.filter((t) => formData.getAll("timing").includes(t));
  if (!dose || dose.length > 60) return { error: "Please enter the dose, such as 50 mg." };
  if (!frequency || frequency.length > 60) return { error: "Please enter how often, such as once daily." };
  if (instructions.length > 200) return { error: "The instructions are too long." };
  return { dose, frequency, instructions: instructions || null, timing };
}

function refresh() {
  revalidatePath("/doctor", "layout");
}

export async function prescribeMedicine(
  patientId: string,
  _prev: MedicineState,
  formData: FormData,
): Promise<MedicineState> {
  const { userId } = await requireRole("psychiatrist");
  const name = text(formData, "name");
  if (!name || name.length > 100) return { message: "Please enter the medicine's name." };
  const fields = readPrescription(formData);
  if (fields.error !== undefined) return { message: fields.error };

  const start = text(formData, "start") || todayInAppTz();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(start))) {
    return { message: "Please choose a valid start date." };
  }
  if (start > todayInAppTz()) {
    return { message: "The start date can't be in the future." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("medications").insert({
    patient_id: patientId,
    psychiatrist_id: userId,
    name,
    dose: fields.dose,
    frequency: fields.frequency,
    timing: fields.timing,
    instructions: fields.instructions,
    start_date: start,
  });

  if (error?.code === "23505") {
    return {
      message: `${name} is already an active medicine for this patient. Use "Change dose" on it instead.`,
    };
  }
  if (error?.code === "42501") {
    return { message: "That patient isn't linked to you." };
  }
  if (error) return { message: "We couldn't save that. Please try again." };

  refresh();
  return { ok: true, message: `${name} prescribed.` };
}

export async function changeDose(
  id: string,
  _prev: MedicineState,
  formData: FormData,
): Promise<MedicineState> {
  await requireRole("psychiatrist");
  const fields = readPrescription(formData);
  if (fields.error !== undefined) return { message: fields.error };

  const supabase = await createClient();
  // One database step: stops the old entry and starts the new one together.
  const { data, error } = await supabase.rpc("change_medication_dose", {
    p_id: id,
    p_dose: fields.dose,
    p_frequency: fields.frequency,
    p_timing: fields.timing,
    p_instructions: fields.instructions ?? "",
  });
  if (error) return { message: "We couldn't save that. Please try again." };

  refresh();
  if (!data) return { message: "That medicine is no longer active." };
  return { ok: true, message: "Dose changed." };
}

export async function stopMedicine(
  id: string,
  _prev: MedicineState,
  formData: FormData,
): Promise<MedicineState> {
  await requireRole("psychiatrist");
  const reason = text(formData, "reason");
  if (!reason) return { message: "Please give a reason for stopping." };
  if (reason.length > 200) return { message: "The reason is too long." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("medications")
    .update({ status: "stopped", end_date: todayInAppTz(), stop_reason: reason })
    .eq("id", id)
    .eq("status", "active")
    .select("id");
  if (error) return { message: "We couldn't save that. Please try again." };

  refresh();
  if (data.length === 0) return { message: "That medicine is no longer active." };
  return { ok: true, message: "Stopped." };
}
