"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Records the signed-in psychiatrist and the time. The database checks the rest.
 * "unchanged" means nothing was marked: already reviewed (say, in another tab),
 * or not one of this psychiatrist's patients.
 */
export async function markReviewed(
  questionnaireId: string,
): Promise<"reviewed" | "unchanged" | "error"> {
  await requireRole("psychiatrist");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("mark_questionnaire_reviewed", {
    p_id: questionnaireId,
  });
  if (error) return "error";

  revalidatePath("/doctor", "layout");
  return data ? "reviewed" : "unchanged";
}
