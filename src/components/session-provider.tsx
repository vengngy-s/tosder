"use client";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { db, type Profile } from "@/lib/db";
import { currentClaims, onSessionChange } from "@/lib/session";

type User = Profile & { email: string };
type State = { status: "loading" | "signed-out" | "failed" } | { status: "signed-in"; user: User };
type Value = State & { reload: () => Promise<void> };

const SessionContext = createContext<Value | null>(null);

/** Tries again after a short wait, because the backend can be waking up or the signal weak. */
async function load(waits = [500, 2000]): Promise<State> {
  try {
    const claims = await currentClaims();
    if (!claims) return { status: "signed-out" };
    const { data, error } = await db.rpc("start_session");
    if (error) throw error;
    return { status: "signed-in", user: { ...(data as unknown as Profile), email: claims.email } };
  } catch (error) {
    const [wait, ...rest] = waits;
    if (wait) {
      console.warn("Loading the account failed; trying again.", JSON.stringify(error), String(error));
      await new Promise((resolve) => setTimeout(resolve, wait));
      return load(rest);
    }
    return { status: "failed" };
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const reload = useCallback(async () => setState(await load()), []);
  useEffect(() => {
    let active = true;
    const refresh = () => void load().then((next) => { if (active) setState(next); });
    refresh();
    const stop = onSessionChange(refresh);
    return () => { active = false; stop(); };
  }, []);
  return <SessionContext value={{ ...state, reload }}>{children}</SessionContext>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs SessionProvider");
  return value;
}

/** Shows its content only to signed-in people. The data itself is protected by the database. */
export function RequireUser({ children }: { children: (user: User) => React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  useEffect(() => { if (session.status === "signed-out") router.replace("/sign-in"); }, [session.status, router]);

  if (session.status === "signed-in") return children(session.user);
  if (session.status === "failed") {
    return (
      <section role="alert">
        <h1 className="text-3xl font-bold">Your account didn&apos;t load</h1>
        <p className="mt-2 text-muted">Check your internet connection, then try again.</p>
        <button type="button" onClick={() => void session.reload()} className="btn btn-primary mt-6">Try again</button>
      </section>
    );
  }
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading</span>
      <div className="h-10 w-56 rounded-lg bg-line" />
      <div className="mt-8 h-44 rounded-2xl bg-line" />
    </div>
  );
}
