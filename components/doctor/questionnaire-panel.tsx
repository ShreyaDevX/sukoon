import { stopRepeating } from "@/app/actions/assign";
import { AssignQuestionnaires } from "@/components/doctor/assign-questionnaires";
import { formatDay } from "@/lib/dates";
import { isQuestionnaireType, QUESTIONNAIRES } from "@/lib/questionnaires";

export type QuestionnaireRow = {
  id: string;
  type: string;
  assigned_at: string;
  completed_at: string | null;
  total_score: number | null;
  severity: string | null;
  item9_flag: boolean;
  reviewed_by: string | null;
  reviewed_at: string | null;
};

const nameOf = (type: string) =>
  isQuestionnaireType(type) ? QUESTIONNAIRES[type].name : type;

/** Assign, then what's waiting, what repeats, and every completed result. */
export function QuestionnairePanel({
  patientId,
  rows,
  schedules,
  loadFailed,
  reviewers,
}: {
  patientId: string;
  rows: QuestionnaireRow[];
  schedules: { type: string; next_due: string }[];
  loadFailed: boolean;
  /** Names of psychiatrists who may have reviewed a result, by id. */
  reviewers: Record<string, string>;
}) {
  const pending = rows
    .filter((r) => !r.completed_at)
    .sort((a, b) => b.assigned_at.localeCompare(a.assigned_at));
  const completed = rows
    .flatMap((r) => (r.completed_at ? [{ ...r, done: r.completed_at }] : []))
    .sort((a, b) => b.done.localeCompare(a.done));

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-primary/20 p-5">
      <h2 className="text-lg font-semibold">Questionnaires</h2>
      <AssignQuestionnaires key={patientId} patientId={patientId} />

      {schedules.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm">
          {schedules.map((s) => (
            <li key={s.type} className="flex flex-wrap items-center gap-x-3">
              <span>
                {nameOf(s.type)} repeats every 2 weeks. Next on{" "}
                {formatDay(s.next_due)}.
              </span>
              <form action={stopRepeating.bind(null, patientId)}>
                <button
                  type="submit"
                  name="type"
                  value={s.type}
                  className="min-h-11 font-medium text-primary underline"
                >
                  Stop repeating
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}

      {loadFailed ? (
        <p className="text-sm text-muted">
          Questionnaires couldn&apos;t be loaded.
        </p>
      ) : (
        <>
          <div>
            <h3 className="text-sm font-semibold">Pending</h3>
            {pending.length === 0 ? (
              <p className="text-sm text-muted">Nothing waiting.</p>
            ) : (
              <ul className="text-sm">
                {pending.map((r) => (
                  <li
                    key={r.id}
                    className="flex justify-between gap-3 border-t border-primary/10 py-2"
                  >
                    <span>{nameOf(r.type)}</span>
                    <span className="text-muted">
                      Assigned {formatDay(r.assigned_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold">Completed</h3>
            {completed.length === 0 ? (
              <p className="text-sm text-muted">
                No questionnaires completed yet
              </p>
            ) : (
              <div className="max-h-80 overflow-auto">
                <table className="w-full text-left text-sm tabular-nums">
                  <thead className="sticky top-0 bg-background text-muted">
                    <tr>
                      {["Questionnaire", "Assigned", "Completed", "Score"].map(
                        (heading) => (
                          <th key={heading} className="py-2 pr-4 font-medium">
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {completed.map((r) => (
                      <tr key={r.id} className="border-t border-primary/10">
                        <td className="py-2 pr-4">{nameOf(r.type)}</td>
                        <td className="py-2 pr-4">{formatDay(r.assigned_at)}</td>
                        <td className="py-2 pr-4">{formatDay(r.done)}</td>
                        <td className="py-2">
                          {r.total_score} · {r.severity}
                          {r.item9_flag && (
                            <span className="ml-2 font-semibold">
                              {r.reviewed_at
                                ? `⚠ item 9, reviewed by ${
                                    (r.reviewed_by && reviewers[r.reviewed_by]) ||
                                    "a psychiatrist"
                                  } on ${formatDay(r.reviewed_at)}`
                                : "⚠ item 9, not reviewed"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
