import { Compass } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "My Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title={user.name}>{user.email}</PageHeader>
      <EmptyState icon={Compass} title="No published trips yet">Trips you make public will appear on your profile.</EmptyState>
    </>
  );
}
