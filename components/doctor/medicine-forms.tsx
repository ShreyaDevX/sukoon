"use client";

import { useActionState, useState } from "react";
import {
  changeDose,
  prescribeMedicine,
  stopMedicine,
  type MedicineState,
} from "@/app/actions/medications";
import {
  FREQUENCY_SUGGESTIONS,
  INSTRUCTION_SUGGESTIONS,
  STOP_REASON_SUGGESTIONS,
  TIMINGS,
  type Medication,
} from "@/lib/medications";

const input =
  "h-11 w-full rounded-xl border border-primary/30 bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/30";
const primary =
  "h-11 rounded-full bg-primary px-5 text-sm font-medium text-on-primary hover:opacity-90 disabled:opacity-60";
const secondary =
  "h-11 rounded-full border border-primary px-5 text-sm font-medium text-primary hover:bg-primary/10";

function Message({ state }: { state: MedicineState }) {
  return (
    <p aria-live="polite" className="text-sm empty:hidden">
      {state && !state.ok ? state.message : ""}
    </p>
  );
}

function TimingChecks({ defaults = [] as string[] }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <legend className="mb-1 text-xs text-muted">When to take it</legend>
      {TIMINGS.map((t) => (
        <label key={t} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" name="timing" value={t} defaultChecked={defaults.includes(t)} className="size-5 accent-[var(--color-primary)]" />
          {t[0].toUpperCase() + t.slice(1)}
        </label>
      ))}
    </fieldset>
  );
}

function Lists() {
  return (
    <>
      <datalist id="med-frequency">
        {FREQUENCY_SUGGESTIONS.map((v) => <option key={v} value={v} />)}
      </datalist>
      <datalist id="med-instructions">
        {INSTRUCTION_SUGGESTIONS.map((v) => <option key={v} value={v} />)}
      </datalist>
    </>
  );
}

/** "Prescribe medicine": a button that opens the form. */
export function PrescribeMedicine({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(0);
  const [state, formAction, pending] = useActionState(
    async (prev: MedicineState, formData: FormData) => {
      const result = await prescribeMedicine(patientId, prev, formData);
      if (result?.ok) {
        setOpen(false);
        setDone((n) => n + 1);
      }
      return result;
    },
    null,
  );

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className={primary}>
          Prescribe medicine
        </button>
        {done > 0 && state?.ok && <span className="text-sm">✓ {state.message}</span>}
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-2xl bg-primary/5 p-4">
      <Lists />
      <h3 className="font-semibold">Prescribe medicine</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs text-muted">
          Medicine
          <input name="name" required maxLength={100} placeholder="e.g. Sertraline" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Dose
          <input name="dose" required maxLength={60} placeholder="e.g. 50 mg" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          How often
          <input name="frequency" required maxLength={60} list="med-frequency" placeholder="e.g. once daily" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Instructions (optional)
          <input name="instructions" maxLength={200} list="med-instructions" placeholder="e.g. after food" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Start date
          <input name="start" type="date" className={input} />
        </label>
      </div>
      <TimingChecks />
      <Message state={state} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Saving…" : "Prescribe"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** "Change dose" and "Stop" for one active medicine. */
export function MedicineActions({ med }: { med: Medication }) {
  const [mode, setMode] = useState<"idle" | "dose" | "stop">("idle");

  const [doseState, doseAction, dosePending] = useActionState(
    async (prev: MedicineState, formData: FormData) => {
      const result = await changeDose(med.id, prev, formData);
      if (result?.ok) setMode("idle");
      return result;
    },
    null,
  );
  const [stopState, stopAction, stopPending] = useActionState(
    async (prev: MedicineState, formData: FormData) => {
      const result = await stopMedicine(med.id, prev, formData);
      if (result?.ok) setMode("idle");
      return result;
    },
    null,
  );

  if (mode === "dose") {
    return (
      <form action={doseAction} className="flex w-full flex-col gap-3 rounded-2xl bg-primary/5 p-4">
        <Lists />
        <h4 className="font-semibold">
          Change dose of {med.name}
          <span className="block text-sm font-normal text-muted">
            The current entry ({med.dose}) is stopped today and kept in the history.
          </span>
        </h4>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-muted">
            New dose
            <input name="dose" required maxLength={60} defaultValue={med.dose} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            How often
            <input name="frequency" required maxLength={60} list="med-frequency" defaultValue={med.frequency} className={input} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Instructions
            <input name="instructions" maxLength={200} list="med-instructions" defaultValue={med.instructions ?? ""} className={input} />
          </label>
        </div>
        <TimingChecks defaults={med.timing} />
        <Message state={doseState} />
        <div className="flex gap-2">
          <button type="submit" disabled={dosePending} className={primary}>
            {dosePending ? "Saving…" : "Save new dose"}
          </button>
          <button type="button" onClick={() => setMode("idle")} className={secondary}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  if (mode === "stop") {
    return (
      <form action={stopAction} className="flex w-full flex-col gap-3 rounded-2xl bg-primary/5 p-4">
        <datalist id="med-stop-reasons">
          {STOP_REASON_SUGGESTIONS.map((v) => <option key={v} value={v} />)}
        </datalist>
        <h4 className="font-semibold">Stop {med.name}</h4>
        <label className="flex flex-col gap-1 text-xs text-muted">
          Reason
          <input name="reason" required maxLength={200} list="med-stop-reasons" className={input} />
        </label>
        <Message state={stopState} />
        <div className="flex gap-2">
          <button type="submit" disabled={stopPending} className={primary}>
            {stopPending ? "Saving…" : "Stop medicine"}
          </button>
          <button type="button" onClick={() => setMode("idle")} className={secondary}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => setMode("dose")} className={secondary}>
        Change dose
      </button>
      <button type="button" onClick={() => setMode("stop")} className={secondary}>
        Stop
      </button>
    </div>
  );
}
