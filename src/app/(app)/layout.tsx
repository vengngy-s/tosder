import { UserButton } from "@clerk/nextjs";
import { AppShell } from "@/components/app-shell";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/** Shows who is signed in. Each page checks access for itself with requireUser. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return <AppShell user={user} account={user && <UserButton />}>{children}</AppShell>;
}
