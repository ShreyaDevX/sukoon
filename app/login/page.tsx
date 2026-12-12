import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { CrisisLine } from "@/components/crisis-line";
import { login } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Log in · Sukoon" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-10">
      <div className="flex flex-1 flex-col justify-center gap-8">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            Welcome back
          </h1>
          <p className="text-muted">Log in to continue to Sukoon.</p>
        </div>
        <AuthForm mode="login" action={login} />
      </div>
      <CrisisLine />
    </main>
  );
}
