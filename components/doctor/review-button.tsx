"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { markReviewed } from "@/app/actions/review";

/** Marks one result reviewed, showing at once what is happening. */
export function ReviewButton({ id }: { id: string }) {
  const router = useRouter();
  const [state, setState] = useState<
    "idle" | "saving" | "reviewed" | "unchanged" | "error"
  >("idle");

  async function review() {
    setState("saving");
    try {
      setState(await markReviewed(id));
    } catch {
      setState("error");
    }
    // Re-read the page now that the save is finished, so an automatic refresh
    // that started earlier can't leave the old alert on screen.
    router.refresh();
  }

  if (state === "reviewed") {
    return <span className="text-sm font-semibold">✓ Reviewed</span>;
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={review}
        disabled={state === "saving"}
        className="min-h-11 rounded-full bg-red-700 px-5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-red-200 dark:text-red-950"
      >
        {state === "saving" ? "Saving…" : "Mark reviewed"}
      </button>
      <span aria-live="polite" className="text-sm empty:hidden">
        {state === "error" && "Couldn't save. Please try again."}
        {state === "unchanged" &&
          "Already reviewed, or not available. Refreshing…"}
      </span>
    </span>
  );
}
