import { formatDay } from "@/lib/dates";

export type CheckinRow = {
  checkin_date: string;
  mood: number;
  sleep_hours: number;
  anxiety: number;
  medicine_taken: boolean;
  note: string | null;
};

/** The newest check-in in full, saying plainly if it isn't from today. */
export function LatestCheckin({
  checkin,
  today,
}: {
  checkin?: CheckinRow;
  today: string;
}) {
  const isToday = checkin?.checkin_date === today;

  return (
    <section className="rounded-3xl border border-primary/20 p-5">
      <h2 className="text-lg font-semibold">
        {isToday ? "Today's check-in" : "Latest check-in"}
      </h2>

      {!checkin ? (
        <p className="mt-1 text-sm text-muted">No check-ins in this period.</p>
      ) : (
        <>
          {!isToday && (
            <p className="text-sm text-muted">
              {formatDay(checkin.checkin_date)}. Nothing filled in yet today.
            </p>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["Mood", `${checkin.mood} / 10`],
              ["Sleep", `${Number(checkin.sleep_hours)} h`],
              ["Anxiety", `${checkin.anxiety} / 10`],
              ["Medicine", checkin.medicine_taken ? "Taken" : "Not yet"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {checkin.note && (
            <div className="mt-4">
              <h3 className="text-sm text-muted">Note</h3>
              <p className="whitespace-pre-wrap break-words">{checkin.note}</p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
