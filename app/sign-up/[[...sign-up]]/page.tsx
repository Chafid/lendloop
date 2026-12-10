import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <Suspense fallback={<div className="text-sm text-slate-500">Loading sign-up...</div>}>
        <SignUp forceRedirectUrl="/dashboard" />
      </Suspense>
    </main>
  );
}