import { Bell } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Notifications">Invitations, plan changes and new expenses.</PageHeader>
      <EmptyState icon={Bell} title="No notifications yet">Updates from your trips will appear here.</EmptyState>
    </>
  );
}
