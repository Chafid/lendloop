"use client";

import { ReactNode, useEffect } from "react";
import { ClerkProvider, useAuth, useClerk } from "@clerk/nextjs";
import {
  Authenticated,
  ConvexReactClient,
  useMutation,
} from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { api } from "@/convex/_generated/api";

const convex = new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!);

function UserSync() {
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const upsertCurrent = useMutation(api.users.upsertCurrent);

  useEffect(() => {
    if (!isSignedIn) return;

    upsertCurrent().catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("DUPLICATE_EMAIL")) {
        void signOut({ redirectUrl: "/sign-in?error=duplicate_email" });
      } else {
        console.error("Failed to sync user:", err);
      }
    });
  }, [isSignedIn, signOut, upsertCurrent]);

  return null;
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
        <Authenticated>
          <UserSync />
        </Authenticated>
        {children}
      </ConvexProviderWithClerk>
    </ClerkProvider>
  );
}
