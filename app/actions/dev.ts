"use server";

// TEMPORARY testing helper: delete once psychiatrists can assign
// questionnaires. Patients can't assign to themselves under RLS, so this uses
// the service-role key, and does nothing outside `npm run dev`.

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isQuestionnaireType } from "@/lib/questionnaires";

export async function assignDevQuestionnaire(formData: FormData) {
  if (process.env.NODE_ENV !== "development") return;

  const { userId } = await requireRole("patient");
  const type = formData.get("type");
  if (!isQuestionnaireType(type)) return;

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const { data: link } = await admin
    .from("care_links")
    .select("psychiatrist_id")
    .eq("patient_id", userId)
    .limit(1)
    .maybeSingle();
  const { error } = await admin.from("questionnaires").insert({
    patient_id: userId,
    type,
    assigned_by: link?.psychiatrist_id ?? null,
  });
  // 23505: one of this type is already waiting.
  if (error && error.code !== "23505") throw new Error(error.message);

  revalidatePath("/patient");
}
