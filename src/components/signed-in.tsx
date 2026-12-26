"use client";
import { RequireUser } from "./session-provider";

export function SignedIn({ children }: { children: React.ReactNode }) {
  return <RequireUser>{() => children}</RequireUser>;
}
