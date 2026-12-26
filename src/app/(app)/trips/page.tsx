import { Luggage } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { SignedIn } from "@/components/signed-in";

export const metadata = { title: "My Trips" };

export default function TripsPage() {
  return (
    <SignedIn>
      <PageHeader title="My Trips">Every trip you create, from a day out to a long journey.</PageHeader>
      <EmptyState icon={Luggage} title="No trips yet">Trips you create will appear here. Creating trips is the next major feature being built.</EmptyState>
    </SignedIn>
  );
}
