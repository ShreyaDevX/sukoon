import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CrisisLine } from "@/components/crisis-line";
import { ReminderSettings } from "@/components/patient/reminder-settings";
import { HomeFallback } from "@/components/profile-home";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Settings · Sukoon" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  await requireRole("patient");

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col gap-6 px-6 py-8">
      <div className="space-y-2">
        <Link href="/patient" className="text-sm text-muted underline">
          ← Back
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight text-primary">Settings</h1>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Reminders</h2>
        <p className="text-sm text-muted">
          A gentle nudge on this device for things like your daily check-in.
        </p>
        <ReminderSettings publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </section>

      <CrisisLine />
    </main>
  );
}
