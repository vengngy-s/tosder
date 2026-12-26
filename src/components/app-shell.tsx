import Link from "next/link";
import { Logo } from "./logo";
import { BottomLinks, SideLinks, TopLinks } from "./nav-links";

type Props = { user: { name: string; email: string } | null; account?: React.ReactNode; children: React.ReactNode };

export function AppShell({ user, account, children }: Props) {
  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr]">
      <a href="#content" className="btn btn-primary absolute left-3 top-3 z-30 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh flex-col bg-forest-deep p-4 lg:flex">
        <div className="px-3 pb-8 pt-3"><Logo href={user ? "/dashboard" : "/"} light /></div>
        <SideLinks />
        <div className="mt-auto border-t border-white/15 px-1 pt-4 text-white">
          {user ? (
            <div className="flex items-center gap-3">
              {account}
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold">{user.name}</p>
                <p className="truncate text-white/70">{user.email}</p>
              </div>
            </div>
          ) : <Link href="/sign-in" className="btn btn-quiet w-full">Sign in</Link>}
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-line bg-white px-4 py-2 lg:hidden">
          <Logo href={user ? "/dashboard" : "/"} />
          {user ? <TopLinks /> : <Link href="/sign-in" className="btn btn-primary">Sign in</Link>}
        </header>
        <main id="content" className="mx-auto max-w-6xl px-4 pb-28 pt-8 sm:px-8 lg:px-12 lg:py-12">{children}</main>
      </div>
      <BottomLinks />
    </div>
  );
}
