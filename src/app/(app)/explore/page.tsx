import { Compass } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";

export const metadata = { title: "Explore" };

/** Public: visitors can browse without an account. */
export default function ExplorePage() {
  return (
    <>
      <PageHeader title="Explore">Routes and ideas published by other travellers.</PageHeader>
      <EmptyState icon={Compass} title="No published trips yet">Trips that travellers choose to make public will appear here.</EmptyState>
    </>
  );
}
