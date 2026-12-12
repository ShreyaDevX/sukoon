"use client";

import { useActionState } from "react";
import { demoLogin } from "@/app/actions/auth";

const buttonClass =
  "h-11 flex-1 rounded-full text-sm font-medium text-primary underline-offset-4 transition-colors hover:bg-primary/10 hover:underline disabled:opacity-60";

/** Quiet one-click entry to the fake demo accounts. */
export function DemoButtons() {
  const [state, formAction, pending] = useActionState(demoLogin, null);

  return (
    <form action={formAction} className="flex w-full flex-col gap-2">
      <p className="text-sm text-muted">Just looking around?</p>
      <div className="flex gap-2">
        <button
          type="submit"
          name="role"
          value="patient"
          disabled={pending}
          className={buttonClass}
        >
          Try as patient
        </button>
        <button
          type="submit"
          name="role"
          value="psychiatrist"
          disabled={pending}
          className={buttonClass}
        >
          Try as psychiatrist
        </button>
      </div>
      <p aria-live="polite" className="min-h-5 text-sm text-muted">
        {pending ? "One moment…" : state?.error}
      </p>
    </form>
  );
}
