import { Luggage } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(" ")[0]}`}>Your trips, group plans and spending in one view.</PageHeader>
      <EmptyState icon={Luggage} title="Your road starts at kilometre 0">Upcoming trips, budgets and group updates will appear here after you create your first trip.</EmptyState>
    </>
  );
}
