"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { generateSummary, reviewSummary } from "@/app/actions/ai-summary";
import { DAILY_LIMIT, parseSummary, type SummaryRow } from "@/lib/ai-summary";
import { formatDateTime, formatDay } from "@/lib/dates";

const button =
  "min-h-11 rounded-full px-5 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-60";
const primary = `${button} bg-primary text-white dark:text-black`;
const secondary = `${button} border border-primary/40 text-primary`;

/**
 * The AI pre-session summary: an advisory draft the psychiatrist accepts or
 * dismisses. The AI is only ever called on the server, in the actions.
 */
export function AiSummaryPanel({
  patientId,
  initial,
  usedToday,
  loadFailed,
}: {
  patientId: string;
  initial: SummaryRow | null;
  usedToday: number;
  loadFailed: boolean;
}) {
  const router = useRouter();
  const [summary, setSummary] = useState(initial);
  const [used, setUsed] = useState(usedToday);
  const [busy, setBusy] = useState<
    null | "generate" | "accepted" | "dismissed"
  >(null);
  const [message, setMessage] = useState("");

  async function generate() {
    setBusy("generate");
    setMessage("");
    try {
      const result = await generateSummary(patientId);
      if (result.ok) {
        setSummary(result.summary);
        setUsed(result.usedToday);
      } else {
        setMessage(result.message);
      }
    } catch {
      setMessage(
        "The AI summary isn't available right now. The charts below are not affected. Please try again in a few minutes.",
      );
    }
    setBusy(null);
  }

  async function review(status: "accepted" | "dismissed") {
    if (!summary) return;
    setBusy(status);
    setMessage("");
    try {
      const result = await reviewSummary(summary.id, status);
      if (result.ok) setSummary(result.summary);
      else {
        setMessage(result.message);
        router.refresh();
      }
    } catch {
      setMessage("Couldn't save that. Please try again.");
    }
    setBusy(null);
  }

  const parsed = summary ? parseSummary(summary.summary_text) : null;
  const shown = summary && summary.status !== "dismissed" ? summary : null;
  const left = Math.max(0, DAILY_LIMIT - used);
  const working = busy !== null;

  return (
    <section
      aria-labelledby="ai-summary-heading"
      className="flex flex-col gap-4 rounded-3xl border border-primary/20 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ai-summary-heading" className="text-lg font-semibold">
          Pre-session summary
        </h2>
        <span className="rounded-full bg-primary/10 px-3 py-1 text-sm">
          AI draft, check against the charts
        </span>
      </div>

      {loadFailed && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
          Couldn&apos;t load the last saved summary.
        </p>
      )}

      {shown && parsed ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            Covers {formatDay(`${shown.period_start}T00:00:00+05:30`)} to{" "}
            {formatDay(`${shown.period_end}T00:00:00+05:30`)} · written{" "}
            {formatDateTime(shown.created_at)} by {shown.model}
            {shown.status === "accepted" && shown.reviewed_at && (
              <> · accepted {formatDateTime(shown.reviewed_at)}</>
            )}
          </p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {parsed.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          <div>
            <h3 className="text-sm font-semibold">Data gaps</h3>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
              {parsed.gaps.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
              {!parsed.gaps.length && <li>None noted.</li>}
            </ul>
          </div>
        </div>
      ) : summary && !shown ? (
        <p className="text-sm text-muted">The last summary was dismissed.</p>
      ) : summary && !parsed ? (
        <p className="text-sm text-muted">
          The saved summary couldn&apos;t be shown. You can write a new one.
        </p>
      ) : (
        !loadFailed && (
          <p className="text-sm text-muted">
            A short draft of the last 30 days: check-ins, scores and medicine
            changes, with dates. It only uses what is recorded here, so side
            effects and session notes are not included.
          </p>
        )
      )}

      <div className="flex flex-wrap items-center gap-3">
        {shown?.status === "draft" && (
          <>
            <button
              type="button"
              className={primary}
              disabled={working}
              onClick={() => review("accepted")}
            >
              {busy === "accepted" ? "Saving…" : "Accept"}
            </button>
            <button
              type="button"
              className={secondary}
              disabled={working}
              onClick={() => review("dismissed")}
            >
              {busy === "dismissed" ? "Saving…" : "Dismiss"}
            </button>
          </>
        )}
        <button
          type="button"
          className={shown?.status === "draft" ? secondary : primary}
          disabled={working || left === 0}
          onClick={generate}
        >
          {busy === "generate"
            ? "Writing the summary…"
            : shown
              ? "Regenerate"
              : "Generate pre-session summary"}
        </button>
      </div>

      <p aria-live="polite" className="text-sm empty:hidden">
        {busy === "generate"
          ? "This can take up to a minute."
          : message ||
            (left === 0
              ? `You've used all ${DAILY_LIMIT} summaries for today. The limit resets at midnight, India time.`
              : "")}
      </p>
      <p className="text-xs text-muted">
        {left} of {DAILY_LIMIT} summaries left today. Regenerating replaces an
        unreviewed draft. Patient names and emails are never sent to the AI.
      </p>
    </section>
  );
}
