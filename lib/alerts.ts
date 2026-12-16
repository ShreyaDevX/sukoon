// Fixed rules for the psychiatrist's alerts. Plain arithmetic, never AI.

/** A PHQ-9 total this much higher than the one before is flagged. */
export const RISE_THRESHOLD = 5;

/** PHQ-9 item 9 above 0 and nobody has reviewed it yet. */
export function needsReview(result: {
  item9_flag: boolean;
  reviewed_at: string | null;
}) {
  return result.item9_flag && !result.reviewed_at;
}

/**
 * Compares a patient's newest PHQ-9 total with the one before it. Returns the
 * change if it rose by RISE_THRESHOLD or more, otherwise null.
 */
export function phq9Rise(
  results: { completed_at: string; total_score: number | null }[],
) {
  const scored = results
    .filter((r) => r.total_score !== null)
    .sort((a, b) => a.completed_at.localeCompare(b.completed_at));
  if (scored.length < 2) return null;

  const previous = scored[scored.length - 2];
  const latest = scored[scored.length - 1];
  const delta = latest.total_score! - previous.total_score!;
  if (delta < RISE_THRESHOLD) return null;
  return { from: previous.total_score!, to: latest.total_score!, delta };
}
