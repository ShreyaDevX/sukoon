import type { CheckinRow } from "@/components/doctor/latest-checkin";
import { formatDay } from "@/lib/dates";

/** Every check-in in the period with all its fields, newest first. */
export function CheckinHistory({ rows }: { rows: CheckinRow[] }) {
  const taken = rows.filter((r) => r.medicine_taken).length;

  return (
    <section className="rounded-3xl border border-primary/20 p-5">
      <h2 className="text-lg font-semibold">Check-in history</h2>
      {rows.length === 0 ? (
        <p className="mt-1 text-sm text-muted">No check-ins in this period.</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {rows.length} check-ins. Medicine taken on {taken} of them.
          </p>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-background text-muted">
                <tr>
                  {["Date", "Mood", "Sleep", "Anxiety", "Medicine", "Note"].map(
                    (heading) => (
                      <th key={heading} className="py-2 pr-4 font-medium">
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.checkin_date}
                    className="border-t border-primary/10 align-top"
                  >
                    <td className="whitespace-nowrap py-2 pr-4">
                      {formatDay(r.checkin_date)}
                    </td>
                    <td className="py-2 pr-4">{r.mood}</td>
                    <td className="py-2 pr-4">{Number(r.sleep_hours)} h</td>
                    <td className="py-2 pr-4">{r.anxiety}</td>
                    <td className="whitespace-nowrap py-2 pr-4">
                      {r.medicine_taken ? "Taken" : "Not yet"}
                    </td>
                    <td className="w-full break-words py-2">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
