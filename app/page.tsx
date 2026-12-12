import Link from "next/link";
import { DemoButtons } from "@/components/demo-buttons";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-10 text-center">
      <div className="flex flex-1 flex-col items-center justify-center gap-10">
        <div className="space-y-3">
          <h1 className="text-4xl font-semibold tracking-tight text-primary">
            Sukoon
          </h1>
          <p className="text-lg text-muted">
            Gentle care between psychiatry appointments.
          </p>
        </div>

        <div className="flex w-full flex-col gap-3">
          <Link
            href="/login"
            className="flex h-14 items-center justify-center rounded-full bg-primary font-medium text-on-primary transition-opacity hover:opacity-90"
          >
            I&apos;m a patient
          </Link>
          <Link
            href="/login"
            className="flex h-14 items-center justify-center rounded-full border border-primary font-medium text-primary transition-colors hover:bg-primary/10"
          >
            I&apos;m a psychiatrist
          </Link>
        </div>

        <DemoButtons />
      </div>

      <p className="text-sm text-muted">
        Need support now? Call Tele-MANAS on{" "}
        <a className="font-semibold underline" href="tel:14416">
          14416
        </a>
      </p>
    </main>
  );
}
