import { MedicineActions, PrescribeMedicine } from "@/components/doctor/medicine-forms";
import { formatDay } from "@/lib/dates";
import { describeTiming, type Medication } from "@/lib/medications";

/** Active medicines, the way to prescribe, and the history folded away. */
export function MedicinesPanel({
  patientId,
  rows,
  loadFailed,
}: {
  patientId: string;
  rows: Medication[];
  loadFailed: boolean;
}) {
  const active = rows
    .filter((m) => m.status === "active")
    .sort((a, b) => a.name.localeCompare(b.name));
  const past = rows
    .filter((m) => m.status === "stopped")
    .sort((a, b) => (b.end_date ?? "").localeCompare(a.end_date ?? "") || b.start_date.localeCompare(a.start_date));

  return (
    <section className="flex flex-col gap-4 rounded-3xl border border-primary/20 p-5">
      <h2 className="text-lg font-semibold">Medicines</h2>

      {loadFailed ? (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Medicines couldn&apos;t be loaded, so none are shown. Please try again
          before prescribing.
        </p>
      ) : (
        <>
          <PrescribeMedicine patientId={patientId} />

          {active.length === 0 ? (
            <p className="text-sm text-muted">No active medicines.</p>
          ) : (
            <ul>
              {active.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap items-start justify-between gap-3 border-t border-primary/10 py-3 first:border-t-0"
                >
                  <div>
                    <p className="font-semibold">
                      {m.name} <span className="font-normal">{m.dose}</span>
                    </p>
                    <p className="text-sm">
                      {[m.frequency, describeTiming(m.timing), m.instructions]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="text-sm text-muted">Since {formatDay(m.start_date)}</p>
                  </div>
                  <MedicineActions med={m} />
                </li>
              ))}
            </ul>
          )}

          {past.length > 0 && (
            <details className="group">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-primary">
                Past medicines ({past.length})
              </summary>
              <ul className="text-sm">
                {past.map((m) => (
                  <li key={m.id} className="border-t border-primary/10 py-2">
                    <p>
                      <span className="font-semibold">{m.name}</span> {m.dose}
                      <span className="text-muted">
                        {" "}
                        · {[m.frequency, describeTiming(m.timing)].filter(Boolean).join(", ")}
                      </span>
                    </p>
                    <p className="text-muted">
                      {formatDay(m.start_date)} to {m.end_date ? formatDay(m.end_date) : "?"}
                      {m.stop_reason && ` · ${m.stop_reason}`}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}
