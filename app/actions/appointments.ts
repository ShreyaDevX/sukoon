"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

// The database decides everything that matters here (is the slot real, is it
// free, who is allowed); these actions only pass requests along and report back.

export type BookState = { message: string; booked?: boolean } | null;

function refresh() {
  revalidatePath("/patient", "layout");
  revalidatePath("/doctor", "layout");
}

export async function bookAppointment(
  _prev: BookState,
  formData: FormData,
): Promise<BookState> {
  await requireRole("patient");
  const startsAt = String(formData.get("startsAt") ?? "");
  if (Number.isNaN(Date.parse(startsAt))) {
    return { message: "Please pick a time first." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_appointment", {
    p_starts_at: new Date(startsAt).toISOString(),
    p_note: String(formData.get("note") ?? ""),
  });
  if (error) {
    return { message: "We couldn't book that just now. Please try again." };
  }

  // The slot list changes whatever the answer, so always refresh it.
  refresh();
  switch (data) {
    case "booked":
      return {
        booked: true,
        message: `Booked for ${formatDateTime(new Date(startsAt).toISOString())}.`,
      };
    case "taken":
    case "unavailable":
      return { message: "That time was just taken. Please pick another." };
    default:
      return { message: "You need to be connected to a psychiatrist first." };
  }
}

/** "unchanged": nothing to change (already cancelled or completed, or not allowed). */
export type ChangeResult = "done" | "unchanged" | "error";

async function setStatus(
  role: "patient" | "psychiatrist",
  id: string,
  status: "cancelled" | "completed",
): Promise<ChangeResult> {
  await requireRole(role);
  const supabase = await createClient();
  // RLS allows only the right person, at the right time, to make this change.
  const { data, error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id)
    .eq("status", "booked")
    .select("id");
  if (error) return "error";
  refresh();
  return data.length > 0 ? "done" : "unchanged";
}

export async function cancelAppointment(id: string) {
  return setStatus("patient", id, "cancelled");
}

export async function completeAppointment(id: string) {
  return setStatus("psychiatrist", id, "completed");
}
