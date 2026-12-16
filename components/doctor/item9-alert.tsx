import { ReviewButton } from "@/components/doctor/review-button";
import { formatDay } from "@/lib/dates";

export type Item9Item = {
  id: string;
  patientId: string;
  patientName: string;
  completedAt: string;
  answer: number;
};

/** High-priority alert for PHQ-9 item 9 results nobody has reviewed yet. */
export function Item9Alert({
  items,
  linkToPatient,
}: {
  items: Item9Item[];
  linkToPatient?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <section
      role="alert"
      className="rounded-2xl border-2 border-red-600 bg-red-50 p-5 text-red-950 dark:border-red-400 dark:bg-red-950 dark:text-red-50"
    >
      <h2 className="text-lg font-semibold">
        <span aria-hidden>⚠ </span>
        PHQ-9 item 9: needs your review
      </h2>
      <p className="text-sm">
        The patient answered above 0 to the question about thoughts of being
        better off dead or hurting themselves.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-red-300 pt-3 dark:border-red-800"
          >
            <span>
              {linkToPatient ? (
                <a
                  href={`/doctor/patients/${item.patientId}`}
                  className="font-semibold underline"
                >
                  {item.patientName}
                </a>
              ) : null}
              {linkToPatient ? ", " : ""}
              scored {item.answer} of 3 on {formatDay(item.completedAt)}
            </span>
            <ReviewButton id={item.id} />
          </li>
        ))}
      </ul>
    </section>
  );
}
