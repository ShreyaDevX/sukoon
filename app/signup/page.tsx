import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { CrisisLine } from "@/components/crisis-line";
import { signup } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Create account · Sukoon" };

export default function SignupPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-10">
      <div className="flex flex-1 flex-col justify-center gap-8">
        <div className="space-y-2 text-center">
          <h1 className="text-3xl font-semibold tracking-tight text-primary">
            Create your account
          </h1>
          <p className="text-muted">A calm place for your daily check-ins.</p>
        </div>
        <AuthForm mode="signup" action={signup} />
      </div>
      <CrisisLine />
    </main>
  );
}
