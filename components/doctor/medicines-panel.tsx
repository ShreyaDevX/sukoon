import { IssuePrescription } from "@/components/doctor/issue-prescription";
import { MedicineActions, PrescribeMedicine } from "@/components/doctor/medicine-forms";
import { PrescriptionList } from "@/components/prescription-list";
import { formatDay } from "@/lib/dates";
import { describeTiming, type Medication } from "@/lib/medications";
import type { PrescriptionRow } from "@/lib/prescriptions";

/** Active medicines, the way to prescribe, and the history folded away. */
export function MedicinesPanel({
  patientId,
  rows,
  loadFailed,
  prescriptions,
  prescriptionsFailed,
  today,
}: {
  patientId: string;
  rows: Medication[];
  loadFailed: boolean;
  prescriptions: PrescriptionRow[];
  prescriptionsFailed: boolean;
  today: string;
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
          <div className="flex flex-col gap-3">
            <PrescribeMedicine patientId={patientId} />
            <IssuePrescription patientId={patientId} active={active} today={today} />
          </div>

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

          <div>
            <h3 className="font-semibold">Prescriptions</h3>
            {prescriptionsFailed ? (
              <p className="text-sm">Prescriptions couldn&apos;t be loaded.</p>
            ) : (
              <PrescriptionList rows={prescriptions} emptyText="None issued yet." />
            )}
          </div>
        </>
      )}
    </section>
  );
}
