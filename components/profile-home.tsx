import { logout } from "@/app/actions/auth";
import { requireRole } from "@/lib/auth";
import type { Role } from "@/lib/roles";
import { CrisisLine } from "@/components/crisis-line";

/** Placeholder landing for each role: greets by name, offers log out. */
export async function ProfileHome({
  role,
  blurb,
  children,
}: {
  role: Role;
  blurb: string;
  children?: React.ReactNode;
}) {
  const { fullName } = await requireRole(role);

  return (
    <main
      className={`mx-auto flex w-full flex-1 flex-col px-6 py-10 ${
        role === "psychiatrist" ? "max-w-3xl" : "max-w-sm"
      }`}
    >
      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            Hello, {fullName || "there"}
          </h1>
          <p className="text-muted">{blurb}</p>
        </div>
        {children}
        <form action={logout}>
          <button
            type="submit"
            className="h-12 rounded-full border border-primary px-8 font-medium text-primary transition-colors hover:bg-primary/10"
          >
            Log out
          </button>
        </form>
      </div>
      {role === "patient" && <CrisisLine />}
    </main>
  );
}

/** Page-shaped placeholder shown while the signed-in content streams in. */
export function HomeFallback() {
  const block = "rounded-3xl bg-primary/10";
  return (
    <main
      aria-busy="true"
      className="mx-auto flex w-full max-w-sm flex-1 animate-pulse flex-col gap-6 px-6 py-10 motion-reduce:animate-none"
    >
      <span className="sr-only">Loading…</span>
      <div className={`h-10 w-2/3 ${block}`} />
      <div className={`h-24 ${block}`} />
      <div className={`h-14 ${block}`} />
      <div className={`h-40 ${block}`} />
    </main>
  );
}
