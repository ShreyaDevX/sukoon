export const TIMINGS = ["morning", "afternoon", "night"] as const;
export type Timing = (typeof TIMINGS)[number];

export const FREQUENCY_SUGGESTIONS = [
  "once daily",
  "twice daily",
  "three times daily",
  "at night",
  "as needed",
];
export const INSTRUCTION_SUGGESTIONS = [
  "after food",
  "before food",
  "with food",
  "on an empty stomach",
];
export const STOP_REASON_SUGGESTIONS = [
  "Side effects",
  "Not effective",
  "Course completed",
  "Patient request",
];

export type Medication = {
  id: string;
  name: string;
  dose: string;
  frequency: string;
  timing: string[];
  instructions: string | null;
  start_date: string;
  end_date: string | null;
  status: string;
  stop_reason: string | null;
};

/** "Morning, night" */
export function describeTiming(timing: string[]) {
  const ordered = TIMINGS.filter((t) => timing.includes(t));
  if (ordered.length === 0) return "";
  const text = ordered.join(", ");
  return text[0].toUpperCase() + text.slice(1);
}
