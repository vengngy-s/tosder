import { UsersRound } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { SignedIn } from "@/components/signed-in";

export const metadata = { title: "Group Trips" };

export default function GroupTripsPage() {
  return (
    <SignedIn>
      <PageHeader title="Group Trips">Trips that friends and family have invited you to.</PageHeader>
      <EmptyState icon={UsersRound} title="No group trips yet">When you accept an invitation, the trip will appear here.</EmptyState>
    </SignedIn>
  );
}
