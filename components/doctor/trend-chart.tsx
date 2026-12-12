"use client";

import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/** `at` places a point at its exact time; otherwise it sits on its date. */
export type TrendPoint = { date: string; value: number | null; at?: string };

const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
// The axis is labelled in UTC, so shift real instants to India time first.
const IST_OFFSET = 5.5 * 60 * 60 * 1000;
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
  bands = [],
  labelLatest = false,
  emptyText = "Nothing recorded in this period.",
}: {
  title: string;
  description: string;
  data: TrendPoint[];
  from: string;
  to: string;
  yDomain: [number, number];
  yTicks: number[];
  unit?: string;
  /** Shaded ranges behind the line, lowest first. */
  bands?: { min: number; label: string }[];
  /** Print the newest value beside its point. */
  labelLatest?: boolean;
  emptyText?: string;
}) {
  const points = data.map((p) => ({
    time: p.at ? Date.parse(p.at) + IST_OFFSET : toTime(p.date),
    value: p.value,
  }));
  const day = 24 * 60 * 60 * 1000;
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
          {emptyText}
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
                  // Runs past the last day so its dot sits inside the bands.
                  domain={[toTime(from), toTime(to) + 2 * day]}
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
                {bands.map((band, i) => (
                  <ReferenceArea
                    key={band.min}
                    y1={band.min}
                    y2={bands[i + 1]?.min ?? yDomain[1]}
                    // One hue, darker as severity rises.
                    fill="var(--primary)"
                    fillOpacity={0.04 + i * 0.06}
                    stroke="none"
                    label={{
                      value: band.label,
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
                >
                  {labelLatest && (
                    <LabelList
                      dataKey="value"
                      content={({ x, y, value, index }) =>
                        index === points.length - 1 ? (
                          <text
                            x={Number(x)}
                            y={Number(y) - 10}
                            textAnchor="middle"
                            fill="var(--foreground)"
                            fontSize={13}
                            fontWeight={600}
                          >
                            {value}
                          </text>
                        ) : null
                      }
                    />
                  )}
                </Line>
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
                  {recorded.toReversed().map((p, i) => (
                    <tr key={`${p.date}-${i}`} className="border-t border-primary/10">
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
