"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type AvailabilityState = { message: string } | null;

export async function addAvailability(
  _prev: AvailabilityState,
  formData: FormData,
): Promise<AvailabilityState> {
  const { userId } = await requireRole("psychiatrist");
  const weekday = Number(formData.get("weekday"));
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");
  const slotMinutes = Number(formData.get("slotMinutes"));

  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return null;
  if (!start || !end) return { message: "Please choose a start and end time." };
  if (end <= start) return { message: "The end time must be after the start." };

  const supabase = await createClient();
  const { error } = await supabase.from("availability").insert({
    psychiatrist_id: userId,
    weekday,
    start_time: start,
    end_time: end,
    slot_minutes: slotMinutes,
  });

  if (error?.code === "23P01") {
    return { message: "That overlaps another window on the same day." };
  }
  if (error?.code === "23514") {
    return { message: "The window must be long enough for at least one slot." };
  }
  if (error) return { message: "We couldn't save that. Please try again." };

  revalidatePath("/doctor/availability");
  return { message: "Added." };
}

export async function removeAvailability(id: string) {
  await requireRole("psychiatrist");
  const supabase = await createClient();
  await supabase.from("availability").delete().eq("id", id);
  revalidatePath("/doctor/availability");
}
