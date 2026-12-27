"use client";
import { LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/lib/session";
import { InstallApp } from "./install-app";
import { SharingBar } from "./location-provider";
import { Logo } from "./logo";
import { BottomLinks, SideLinks, TopLinks } from "./nav-links";
import { useSession } from "./session-provider";
import { ThemeToggle } from "./theme-toggle";

const panelButton = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-semibold text-white hover:bg-white/15";

export function AppShell({ children }: { children: React.ReactNode }) {
  const session = useSession();
  const user = session.status === "signed-in" ? session.user : null;
  const signIn = session.status === "signed-out";
  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#content" className="btn btn-primary absolute left-3 top-3 z-30 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-panel p-4 text-white lg:flex">
        <div className="px-2 pb-5 pt-1"><Logo href={user ? "/dashboard" : "/"} light /></div>
        <SideLinks />
        <div className="mt-auto space-y-2 pt-6">
          <ThemeToggle onPanel />
          <InstallApp className={panelButton} />
          <div className="border-t border-white/40 pt-3">
            {user && (
              <>
                <div className="px-3 pb-1 text-sm">
                  <p className="truncate text-base font-bold">{user.display_name}</p>
                  <p className="truncate font-medium" title={user.email}>{user.email}</p>
                </div>
                <button type="button" onClick={() => void signOut()} className={panelButton}><LogOut size={20} strokeWidth={1.9} aria-hidden />Sign out</button>
              </>
            )}
            {signIn && <Link href="/sign-in" className="btn w-full bg-white text-navy hover:bg-white/90">Sign in</Link>}
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-line bg-card px-4 py-2 lg:hidden">
          <Logo href={user ? "/dashboard" : "/"} />
          {signIn ? <Link href="/sign-in" className="btn btn-primary">Sign in</Link> : <TopLinks />}
        </header>
        <SharingBar />
        <main id="content" className="mx-auto max-w-6xl px-4 pb-28 pt-8 sm:px-8 lg:px-12 lg:py-12">{children}</main>
      </div>
      <BottomLinks />
    </div>
  );
}
