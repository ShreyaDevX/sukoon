"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { FormState } from "@/app/actions/auth";

const inputClass =
  "h-14 w-full rounded-2xl border border-primary/30 bg-background px-4 text-base outline-none transition-colors placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/30";

export function AuthForm({
  mode,
  action,
}: {
  mode: "login" | "signup";
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const isSignup = mode === "signup";

  return (
    <form action={formAction} className="flex w-full flex-col gap-4 text-left">
      {isSignup && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Full name
          <input
            name="fullName"
            type="text"
            autoComplete="name"
            required
            defaultValue={state?.fullName}
            className={inputClass}
          />
        </label>
      )}

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          defaultValue={state?.email}
          className={inputClass}
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          minLength={isSignup ? 8 : undefined}
          required
          className={inputClass}
        />
        {isSignup && (
          <span className="text-xs font-normal text-muted">
            At least 8 characters.
          </span>
        )}
      </label>

      <div aria-live="polite">
        {state?.error && (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            {state.error}
          </p>
        )}
        {state?.message && (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            {state.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="h-14 rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending
          ? "One moment…"
          : isSignup
            ? "Create my account"
            : "Log in"}
      </button>

      <p className="text-center text-sm text-muted">
        {isSignup ? (
          <>
            Already have an account?{" "}
            <Link className="font-semibold underline" href="/login">
              Log in
            </Link>
          </>
        ) : (
          <>
            New here?{" "}
            <Link className="font-semibold underline" href="/signup">
              Create a patient account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
