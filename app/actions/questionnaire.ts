"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Save answers. The database validates them and works out the scores. */
export async function submitQuestionnaire(id: string, answers: number[]) {
  await requireRole("patient");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("questionnaires")
    .update({ answers })
    .eq("id", id)
    .is("completed_at", null)
    .select("id");
  if (error) return { ok: false };

  if (data.length === 0) {
    // Nothing to update: fine only if it was already completed (a retry).
    const { data: existing } = await supabase
      .from("questionnaires")
      .select("completed_at")
      .eq("id", id)
      .maybeSingle();
    if (!existing?.completed_at) return { ok: false };
  }

  revalidatePath("/patient");
  return { ok: true };
}
