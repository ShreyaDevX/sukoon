import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { isQuestionnaireType, QUESTIONNAIRES } from "@/lib/questionnaires";
import { createClient } from "@/lib/supabase/server";

/** Waiting questionnaires, then the dates of completed ones. No scores. */
export async function PatientQuestionnaires() {
  const supabase = await createClient();
  // Create any 2-weekly repeat that has fallen due. A failure here must not
  // hide the questionnaires already waiting, so the result is ignored.
  await supabase.rpc("assign_due_questionnaires");
  const { data, error } = await supabase
    .from("questionnaires")
    .select("id, type, completed_at")
    .order("completed_at", { ascending: false });

  const rows = (data ?? []).flatMap((row) =>
    isQuestionnaireType(row.type) ? [{ ...row, info: QUESTIONNAIRES[row.type] }] : [],
  );
  const pending = rows.filter((r) => !r.completed_at);
  const past = rows.filter((r) => r.completed_at);

  return (
    <div className="flex w-full flex-col gap-6 text-left">
      {error && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Questionnaires aren&apos;t available right now.
        </p>
      )}

      {pending.map((q) => (
        <Link
          key={q.id}
          href={`/patient/questionnaires/${q.id}`}
          className="rounded-3xl border border-primary bg-primary/10 p-5 transition-colors hover:bg-primary/15"
        >
          <span className="block text-sm text-muted">
            Your psychiatrist asked you to fill this in
          </span>
          <span className="mt-1 block font-semibold">
            {q.info.title} ({q.info.name})
          </span>
          <span className="mt-2 block text-sm font-medium text-primary">
            Start · {q.info.questions.length} questions →
          </span>
        </Link>
      ))}

      {past.length > 0 && (
        <section>
          <h2 className="font-semibold">Past questionnaires</h2>
          <ul className="mt-2 max-h-64 overflow-y-auto text-sm">
            {past.map((q) => (
              <li
                key={q.id}
                className="flex justify-between gap-3 border-t border-primary/15 py-3"
              >
                <span>
                  {q.info.title} ({q.info.name})
                </span>
                <span className="shrink-0 text-muted">
                  {formatDay(q.completed_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  );
}
