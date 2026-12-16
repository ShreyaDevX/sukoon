import { formatDay } from "@/lib/dates";
import { readMedicines, type PrescriptionRow } from "@/lib/prescriptions";

/** Issued prescriptions, newest first, each with its PDF. Shared by patient and psychiatrist. */
export function PrescriptionList({
  rows,
  emptyText,
}: {
  rows: PrescriptionRow[];
  emptyText: string;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">{emptyText}</p>;
  return (
    <ul>
      {rows.map((r) => {
        const count = readMedicines(r.medicines).length;
        return (
          <li
            key={r.id}
            className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/10 py-2 first:border-t-0"
          >
            <span>
              <span className="font-medium">{formatDay(r.issued_at)}</span>
              <span className="block text-sm text-muted">
                {count} {count === 1 ? "medicine" : "medicines"}
                {r.follow_up_date && ` · follow-up ${formatDay(r.follow_up_date)}`}
              </span>
            </span>
            {/* A plain link, not next/link: it downloads a file rather than opening a page. */}
            <a
              href={`/prescriptions/${r.id}/pdf`}
              download
              className="inline-flex min-h-11 items-center rounded-full border border-primary px-5 text-sm font-medium text-primary hover:bg-primary/10"
            >
              Download PDF
            </a>
          </li>
        );
      })}
    </ul>
  );
}
