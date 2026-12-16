import Link from "next/link";
import { CompleteButton } from "@/components/doctor/complete-button";
import { formatTime, formatWeekday, hasStarted } from "@/lib/dates";

export type AppointmentRow = {
  id: string;
  patient_id: string;
  starts_at: string;
  ends_at: string;
  status: string;
  note: string | null;
};

/** Today's appointments, then what's booked over the next two weeks. */
export function AppointmentsToday({
  today,
  upcoming,
  nameOf,
  failed,
}: {
  today: AppointmentRow[];
  upcoming: AppointmentRow[];
  nameOf: Map<string, string | null>;
  failed: boolean;
}) {
  const who = (id: string) => nameOf.get(id) || "Unnamed patient";

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-primary/20 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Today&apos;s appointments</h2>
        <Link href="/doctor/availability" className="text-sm font-medium text-primary underline">
          Set availability
        </Link>
      </div>

      {failed ? (
        <p className="text-sm">Appointments couldn&apos;t be loaded.</p>
      ) : today.length === 0 ? (
        <p className="text-sm text-muted">No appointments today.</p>
      ) : (
        <ul>
          {today.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-primary/10 py-3 first:border-t-0"
            >
              <span>
                <span className="font-semibold tabular-nums">
                  {formatTime(a.starts_at)} to {formatTime(a.ends_at)}
                </span>{" "}
                <Link href={`/doctor/patients/${a.patient_id}`} className="underline">
                  {who(a.patient_id)}
                </Link>
                {a.note && <span className="block text-sm text-muted">&ldquo;{a.note}&rdquo;</span>}
              </span>
              {a.status === "completed" ? (
                <span className="text-sm font-medium">✓ Completed</span>
              ) : a.status === "cancelled" ? (
                <span className="text-sm text-muted">Cancelled</span>
              ) : hasStarted(a.starts_at) ? (
                <CompleteButton id={a.id} />
              ) : (
                <span className="text-sm text-muted">Upcoming</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {!failed && upcoming.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold">Coming up</h3>
          <ul className="max-h-60 overflow-y-auto text-sm">
            {upcoming.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-3 border-t border-primary/10 py-2">
                <span className="tabular-nums">
                  {formatWeekday(a.starts_at)}, {formatTime(a.starts_at)}
                </span>
                <Link href={`/doctor/patients/${a.patient_id}`} className="underline">
                  {who(a.patient_id)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
