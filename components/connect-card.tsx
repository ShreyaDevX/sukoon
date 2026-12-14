"use client";

import { useActionState } from "react";
import { connectWithCode } from "@/app/actions/link";

export function ConnectCard() {
  const [state, formAction, pending] = useActionState(connectWithCode, null);

  return (
    <form
      action={formAction}
      className="flex w-full flex-col gap-3 rounded-3xl border border-primary bg-primary/10 p-5 text-left"
    >
      <h2 className="font-semibold">Connect with your psychiatrist</h2>
      <label className="flex flex-col gap-2 text-sm">
        Enter the code they gave you.
        <input
          name="code"
          required
          maxLength={20}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. MEERA-4821"
          defaultValue={state?.code}
          className="h-14 w-full rounded-2xl border border-primary/30 bg-background px-4 text-base uppercase outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
        />
      </label>
      <p className="text-xs text-muted">
        Once connected, they can see your check-ins and questionnaire answers.
      </p>
      <p aria-live="polite" className="text-sm empty:hidden">
        {state?.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="h-12 rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Connecting…" : "Connect"}
      </button>
    </form>
  );
}
