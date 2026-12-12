"use client";

import { useActionState } from "react";
import { saveCheckin, type CheckinState } from "@/app/actions/checkin";

export type CheckinDefaults = {
  mood?: string;
  anxiety?: string;
  sleepHours?: string;
  medicine?: string;
  note?: string;
};

const fieldClass =
  "h-14 w-full rounded-2xl border border-primary/30 bg-background px-4 text-base outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30";

function ScaleField({
  name,
  legend,
  low,
  high,
  defaultValue,
}: {
  name: string;
  legend: string;
  low: string;
  high: string;
  defaultValue?: string;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-base font-medium">{legend}</legend>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => (
          <label key={n} className="cursor-pointer">
            <input
              type="radio"
              name={name}
              value={n}
              required
              defaultChecked={defaultValue === n}
              className="peer sr-only"
            />
            <span className="flex h-12 items-center justify-center rounded-2xl border border-primary/30 text-base transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 hover:bg-primary/10 peer-checked:hover:bg-primary">
              {n}
            </span>
          </label>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted">
        <span>1 · {low}</span>
        <span>10 · {high}</span>
      </div>
    </fieldset>
  );
}

export function CheckinForm({
  initial,
  isUpdate,
}: {
  initial: CheckinDefaults;
  isUpdate: boolean;
}) {
  const [state, formAction, pending] = useActionState<CheckinState, FormData>(
    saveCheckin,
    null,
  );
  // After a failed save React resets the form, so re-apply what was typed.
  const v = state?.values ?? initial;

  return (
    <form action={formAction} className="flex w-full flex-col gap-8">
      <ScaleField
        name="mood"
        legend="How is your mood today?"
        low="Very low"
        high="Great"
        defaultValue={v.mood}
      />

      <label className="flex flex-col gap-2">
        <span className="text-base font-medium">
          How many hours did you sleep last night?
        </span>
        <input
          name="sleepHours"
          type="number"
          inputMode="decimal"
          min={0}
          max={24}
          step={0.5}
          required
          defaultValue={v.sleepHours}
          placeholder="e.g. 7.5"
          className={fieldClass}
        />
      </label>

      <ScaleField
        name="anxiety"
        legend="How anxious do you feel today?"
        low="Calm"
        high="Very anxious"
        defaultValue={v.anxiety}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-medium">
          Did you take your medicine today?
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {[
            ["yes", "Yes"],
            ["no", "Not yet"],
          ].map(([value, label]) => (
            <label key={value} className="cursor-pointer">
              <input
                type="radio"
                name="medicine"
                value={value}
                required
                defaultChecked={v.medicine === value}
                className="peer sr-only"
              />
              <span className="flex h-14 items-center justify-center rounded-2xl border border-primary/30 font-medium transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 hover:bg-primary/10 peer-checked:hover:bg-primary">
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-2">
        <span className="text-base font-medium">
          Anything you&apos;d like to add?{" "}
          <span className="font-normal text-muted">(optional)</span>
        </span>
        <textarea
          name="note"
          rows={4}
          maxLength={1000}
          defaultValue={v.note}
          className="w-full rounded-2xl border border-primary/30 bg-background px-4 py-3 text-base outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </label>

      <div aria-live="polite">
        {state?.error && (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            {state.error}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending
          ? "Saving…"
          : isUpdate
            ? "Update today's check-in"
            : "Save check-in"}
      </button>
    </form>
  );
}
