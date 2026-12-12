import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HomeFallback } from "@/components/profile-home";
import { Questionnaire } from "@/components/questionnaire";
import { requireRole } from "@/lib/auth";
import { isQuestionnaireType } from "@/lib/questionnaires";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Questionnaire · Sukoon" };

export default function QuestionnairePage({
  params,
}: PageProps<"/patient/questionnaires/[id]">) {
  return (
    <Suspense fallback={<HomeFallback />}>
      <QuestionnaireContent params={params} />
    </Suspense>
  );
}

async function QuestionnaireContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("patient");
  const { id } = await params;

  // RLS returns only the patient's own rows.
  const supabase = await createClient();
  const { data } = await supabase
    .from("questionnaires")
    .select("type, completed_at")
    .eq("id", id)
    .maybeSingle();
  if (!data || !isQuestionnaireType(data.type)) notFound();

  return (
    <Questionnaire
      key={id}
      id={id}
      type={data.type}
      completed={!!data.completed_at}
    />
  );
}
