import Link from "next/link";
import { assignDevQuestionnaire } from "@/app/actions/dev";
import { formatDay } from "@/lib/dates";
import { isQuestionnaireType, QUESTIONNAIRES } from "@/lib/questionnaires";
import { createClient } from "@/lib/supabase/server";

/** Waiting questionnaires, then the dates of completed ones. No scores. */
export async function PatientQuestionnaires() {
  const supabase = await createClient();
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

      {/* TEMPORARY: remove once psychiatrists can assign questionnaires. */}
      {process.env.NODE_ENV === "development" && (
        <form
          action={assignDevQuestionnaire}
          className="rounded-2xl border border-dashed border-muted p-4 text-center text-sm"
        >
          <p className="text-muted">Dev only: assign me a</p>
          <div className="mt-2 flex gap-2">
            {Object.entries(QUESTIONNAIRES).map(([type, q]) => (
              <button
                key={type}
                type="submit"
                name="type"
                value={type}
                className="h-11 flex-1 rounded-full border border-primary font-medium text-primary hover:bg-primary/10"
              >
                {q.name}
              </button>
            ))}
          </div>
        </form>
      )}
    </div>
  );
}
