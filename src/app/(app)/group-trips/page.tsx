import { UsersRound } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "Group Trips" };

export default async function GroupTripsPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Group Trips">Trips that friends and family have invited you to.</PageHeader>
      <EmptyState icon={UsersRound} title="No group trips yet">When you accept an invitation, the trip will appear here.</EmptyState>
    </>
  );
}
