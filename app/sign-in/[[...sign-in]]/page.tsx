import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const isDuplicateEmail = params.error === "duplicate_email";

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
      {isDuplicateEmail && (
        <div className="w-full max-w-md rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-sm">
          <p className="font-semibold">Registration rejected</p>
          <p className="mt-1">
            An account with that email address is already registered in
            LendLoop. Duplicate email registrations are not allowed.
          </p>
        </div>
      )}
      <Suspense fallback={<div className="text-sm text-slate-500">Loading sign-in...</div>}>
        <SignIn forceRedirectUrl="/dashboard" />
      </Suspense>
    </main>
  );
}
