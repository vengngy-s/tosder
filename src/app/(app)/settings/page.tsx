import { SignOutButton, UserProfile } from "@clerk/nextjs";
import { PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Settings">Manage how you sign in and keep your account secure.</PageHeader>
      <UserProfile routing="hash" />
      <SignOutButton><button type="button" className="btn btn-quiet mt-6 border border-line">Sign out</button></SignOutButton>
    </>
  );
}
