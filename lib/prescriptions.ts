import { dayInAppTz, formatDay } from "@/lib/dates";
import { describeTiming } from "@/lib/medications";

/** One medicine as copied into a prescription. */
export type PrescribedMedicine = {
  name: string;
  dose: string;
  frequency: string;
  timing: string[];
  instructions: string | null;
  start_date: string;
};

export type PrescriptionRow = {
  id: string;
  issued_at: string;
  follow_up_date: string | null;
  medicines: unknown;
};

/** Reads the stored JSON defensively; anything malformed is dropped. */
export function readMedicines(value: unknown): PrescribedMedicine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((m) => {
    if (!m || typeof m !== "object") return [];
    const o = m as Record<string, unknown>;
    if (typeof o.name !== "string" || typeof o.dose !== "string") return [];
    return [
      {
        name: o.name,
        dose: o.dose,
        frequency: typeof o.frequency === "string" ? o.frequency : "",
        timing: Array.isArray(o.timing) ? o.timing.filter((t) => typeof t === "string") : [],
        instructions: typeof o.instructions === "string" ? o.instructions : null,
        start_date: typeof o.start_date === "string" ? o.start_date : "",
      },
    ];
  });
}

/** How long it had been taken on the day the prescription was issued. */
export function durationText(startDate: string, issuedAt: string) {
  if (!startDate) return "";
  const days = Math.round(
    (Date.parse(dayInAppTz(issuedAt)) - Date.parse(startDate)) / 86_400_000,
  );
  const since = `Since ${formatDay(startDate)}`;
  if (days <= 0) return "Started today";
  const length =
    days < 14
      ? `${days} ${days === 1 ? "day" : "days"}`
      : days < 90
        ? `${Math.floor(days / 7)} weeks`
        : `${Math.floor(days / 30)} months`;
  return `${since} (${length})`;
}

/** "when and how": frequency plus timing, e.g. "once daily, morning". */
export function whenText(m: PrescribedMedicine) {
  return [m.frequency, describeTiming(m.timing).toLowerCase()].filter(Boolean).join(", ");
}
