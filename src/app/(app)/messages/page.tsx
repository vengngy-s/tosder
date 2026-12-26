import { MessageCircle } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-parts";
import { requireUser } from "@/server/session";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Messages">One conversation for each group trip.</PageHeader>
      <EmptyState icon={MessageCircle} title="No conversations yet">Each group trip will have its own chat here.</EmptyState>
    </>
  );
}
