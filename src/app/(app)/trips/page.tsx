import { Luggage } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "My Trips" };

export default async function TripsPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="My Trips">Every trip you create, from a day out to a long journey.</PageHeader>
      <EmptyState icon={Luggage} title="No trips yet">Trips you create will appear here. Creating trips is the next major feature being built.</EmptyState>
    </>
  );
}
