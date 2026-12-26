"use client";
import { Luggage } from "lucide-react";
import { EmptyState, PageHeader } from "./page-parts";
import { RequireUser } from "./session-provider";

export function Dashboard() {
  return (
    <RequireUser>
      {(user) => (
        <>
          <PageHeader title={`Hello, ${user.display_name.split(" ")[0]}`}>Your trips, group plans and spending in one view.</PageHeader>
          <EmptyState icon={Luggage} title="Your road starts at kilometre 0">Upcoming trips, budgets and group updates will appear here after you create your first trip.</EmptyState>
        </>
      )}
    </RequireUser>
  );
}
