"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type TrendPoint = { date: string; value: number | null };

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const shortDate = (time: number) =>
  new Date(time).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** One measure over time: one series, one axis, with a table alternative. */
export function TrendChart({
  title,
  description,
  data,
  from,
  to,
  yDomain,
  yTicks,
  unit = "",
  guides = [],
}: {
  title: string;
  description: string;
  data: TrendPoint[];
  from: string;
  to: string;
  yDomain: [number, number];
  yTicks: number[];
  unit?: string;
  guides?: { y: number; label: string }[];
}) {
  const points = data.map((p) => ({ time: toTime(p.date), value: p.value }));
  const recorded = data.filter((p) => p.value !== null);
  const week = 7 * 24 * 60 * 60 * 1000;
  const xTicks: number[] = [];
  for (let t = toTime(to); t >= toTime(from); t -= 2 * week) xTicks.unshift(t);

  return (
    <section className="rounded-3xl border border-primary/20 p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted">{description}</p>

      {recorded.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">
          Nothing recorded in this period.
        </p>
      ) : (
        <>
          <div className="mt-4 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={points}
                // The wide right margin holds guide labels clear of the data. All
                // charts share it so their dates line up.
                margin={{ top: 8, right: 88, bottom: 0, left: -16 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--muted)"
                  strokeOpacity={0.2}
                />
                <XAxis
                  dataKey="time"
                  type="number"
                  domain={[toTime(from), toTime(to)]}
                  ticks={xTicks}
                  tickFormatter={shortDate}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  tickLine={false}
                  stroke="var(--muted)"
                />
                <YAxis
                  domain={yDomain}
                  ticks={yTicks}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                />
                {guides.map((g) => (
                  <ReferenceLine
                    key={g.y}
                    y={g.y}
                    stroke="var(--muted)"
                    strokeDasharray="3 4"
                    strokeOpacity={0.6}
                    label={{
                      value: g.label,
                      position: "right",
                      fill: "var(--muted)",
                      fontSize: 11,
                    }}
                  />
                ))}
                <Tooltip
                  cursor={{ stroke: "var(--muted)", strokeOpacity: 0.5 }}
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as
                      | { time: number; value: number | null }
                      | undefined;
                    if (!active || !p || p.value === null) return null;
                    return (
                      <div className="rounded-xl border border-primary/30 bg-background px-3 py-2 text-sm shadow-sm">
                        <p className="font-semibold">
                          {p.value}
                          {unit}
                        </p>
                        <p className="text-muted">{shortDate(p.time)}</p>
                      </div>
                    );
                  }}
                />
                {/* A null day breaks the line, so missed days stay visible. */}
                <Line
                  dataKey="value"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  dot={{ r: recorded.length > 40 ? 2 : 4, fill: "var(--primary)" }}
                  activeDot={{ r: 6, stroke: "var(--background)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted">View as table</summary>
            <div className="mt-2 max-h-56 overflow-y-auto">
              <table className="w-full text-left tabular-nums">
                <thead className="text-muted">
                  <tr>
                    <th className="py-1 font-medium">Date</th>
                    <th className="py-1 font-medium">{title}</th>
                  </tr>
                </thead>
                <tbody>
                  {recorded.toReversed().map((p) => (
                    <tr key={p.date} className="border-t border-primary/10">
                      <td className="py-1">{shortDate(toTime(p.date))}</td>
                      <td className="py-1">
                        {p.value}
                        {unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
