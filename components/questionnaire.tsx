"use client";

import { useState } from "react";
import Link from "next/link";
import { submitQuestionnaire } from "@/app/actions/questionnaire";
import { CrisisLine } from "@/components/crisis-line";
import {
  ANSWER_OPTIONS,
  needsSupport,
  QUESTIONNAIRES,
  type QuestionnaireType,
} from "@/lib/questionnaires";

const primaryButton =
  "flex h-14 w-full items-center justify-center rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50";

export function Questionnaire({
  id,
  type,
  completed,
}: {
  id: string;
  type: QuestionnaireType;
  completed: boolean;
}) {
  const { title, stem, questions } = QUESTIONNAIRES[type];
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null),
  );
  const [step, setStep] = useState(0);
  // `completed` only sets the starting screen: once someone is answering, a
  // refresh from the server must not skip past the support screen.
  const [stage, setStage] = useState<"asking" | "support" | "done">(
    completed ? "done" : "asking",
  );
  const [save, setSave] = useState<"saving" | "saved" | "failed">(
    completed ? "saved" : "saving",
  );

  async function send() {
    setSave("saving");
    try {
      const { ok } = await submitQuestionnaire(id, answers as number[]);
      setSave(ok ? "saved" : "failed");
    } catch {
      setSave("failed");
    }
  }

  function submit() {
    // Decided here, not from the server, so it shows even if saving fails.
    setStage(needsSupport(type, answers as number[]) ? "support" : "done");
    void send();
  }

  const shell =
    "mx-auto flex w-full max-w-sm flex-1 flex-col gap-8 px-6 py-8";

  if (stage === "support") {
    return (
      <main className={shell}>
        <div className="flex flex-1 flex-col justify-center gap-6 text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            You don&apos;t have to carry this alone
          </h1>
          <p>
            Thank you for being honest. Some of what you shared suggests things
            may feel very heavy right now. Talking to someone can help.
          </p>
          <a href="tel:14416" className={primaryButton}>
            Call Tele-MANAS 14416
          </a>
          <p className="text-sm text-muted">
            Free, confidential and open day and night. If you are in immediate
            danger, call{" "}
            <a href="tel:112" className="font-semibold underline">
              112
            </a>{" "}
            or go to the nearest hospital.
          </p>
          <p className="text-sm text-muted">
            {save === "failed"
              ? "Your answers haven't been saved yet, so your psychiatrist can't see them. You can try again on the next screen."
              : "This app isn't watched in real time, so please don't wait for a reply here."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setStage("done")}
          className="h-14 rounded-full border border-primary font-medium text-primary transition-colors hover:bg-primary/10"
        >
          Continue
        </button>
      </main>
    );
  }

  if (stage === "done") {
    return (
      <main className={shell}>
        <div
          className="flex flex-1 flex-col justify-center gap-6 text-center"
          aria-live="polite"
        >
          {save === "saving" && <p className="text-muted">Saving…</p>}
          {save === "saved" && (
            <>
              <h1 className="text-3xl font-semibold tracking-tight text-primary">
                Thank you
              </h1>
              <p className="text-muted">
                Your answers are saved. Taking the time to check in with
                yourself matters.
              </p>
              <Link href="/patient" className={primaryButton}>
                Back to home
              </Link>
            </>
          )}
          {save === "failed" && (
            <>
              <p>
                We couldn&apos;t save your answers just now. They are still
                here.
              </p>
              <button type="button" onClick={send} className={primaryButton}>
                Try again
              </button>
            </>
          )}
        </div>
        <CrisisLine />
      </main>
    );
  }

  const selected = answers[step];
  const isLast = step === questions.length - 1;
  const back = "self-start text-sm text-muted underline";

  return (
    <main className={shell}>
      <div className="space-y-3">
        {step === 0 ? (
          <Link href="/patient" className={back}>
            ← Back
          </Link>
        ) : (
          <button type="button" onClick={() => setStep(step - 1)} className={back}>
            ← Back
          </button>
        )}
        <p className="text-sm text-muted">
          {title} · Question {step + 1} of {questions.length}
        </p>
        <progress
          aria-label="Progress"
          max={questions.length}
          value={step + 1}
          className="h-2 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-primary/15 [&::-webkit-progress-value]:bg-primary"
        />
      </div>

      <div className="flex flex-1 flex-col gap-6">
        <div className="space-y-3">
          <p className="text-sm text-muted">{stem}</p>
          <h1 className="text-2xl font-semibold" aria-live="polite">
            {questions[step]}
          </h1>
        </div>

        <div className="flex flex-col gap-3">
          {ANSWER_OPTIONS.map((label, score) => (
            <button
              // Keyed by step so focus doesn't carry over to the next question.
              key={`${step}-${score}`}
              type="button"
              aria-pressed={selected === score}
              onClick={(event) => {
                // Ignore the second tap of a double tap, which would otherwise
                // answer the next question too.
                if (event.detail > 1) return;
                setAnswers(answers.with(step, score));
                if (!isLast) setStep(step + 1);
              }}
              className={`min-h-16 rounded-2xl border px-5 text-left text-base font-medium transition-colors ${
                selected === score
                  ? "border-primary bg-primary text-on-primary"
                  : "border-primary/30 hover:bg-primary/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {isLast && (
          <button
            type="button"
            onClick={submit}
            disabled={answers.includes(null)}
            className={primaryButton}
          >
            Submit
          </button>
        )}
      </div>

      <CrisisLine />
    </main>
  );
}
