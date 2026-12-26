import { Bell } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { SignedIn } from "@/components/signed-in";

export const metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <SignedIn>
      <PageHeader title="Notifications">Invitations, plan changes and new expenses.</PageHeader>
      <EmptyState icon={Bell} title="No notifications yet">Updates from your trips will appear here.</EmptyState>
    </SignedIn>
  );
}
