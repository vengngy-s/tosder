"use client";
import { Pencil } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { loadMoney } from "@/lib/budget";
import { countryName } from "@/lib/countries";
import { addUp } from "@/lib/money";
import { getTripAccess } from "@/lib/trips";
import { Breakdown } from "./breakdown";
import { BudgetForm } from "./budget-form";
import { BudgetTotals } from "./budget-totals";
import { ExpenseList } from "./expense-list";
import { Loading, LoadFailed } from "./load-states";
import { PageHeader } from "./page-parts";
import { Rates } from "./rates";
import { RequireUser } from "./session-provider";
import { SettleUp } from "./settle-up";
import { TripNotFound } from "./trip-not-found";
import { TripTabs } from "./trip-tabs";
import { useLoad } from "./use-load";

export function TripBudget() {
  const id = useSearchParams().get("id") ?? "";
  return <RequireUser>{(user) => <Budget id={id} userId={user.user_id} />}</RequireUser>;
}

async function load(id: string, userId: string) {
  const access = await getTripAccess(id, userId);
  return access && { ...access, money: await loadMoney(id) };
}

function Budget({ id, userId }: { id: string; userId: string }) {
  const result = useLoad(() => load(id, userId), `${id} ${userId}`);
  const [editing, setEditing] = useState(false);
  if (result.status === "loading") return <Loading />;
  if (result.status === "failed") return <LoadFailed what="The budget" retry={() => void result.reload()} />;
  if (!result.data) return <TripNotFound />;
  const { trip, canEdit, money } = result.data;
  const totals = addUp(trip, money, countryName);
  const { reload } = result;
  return (
    <div className="space-y-6">
      <TripTabs id={trip.id} current="budget" />
      <PageHeader title="Budget">{trip.title}</PageHeader>
      {totals.missing.length > 0 && (
        <p role="status" className="rounded-xl bg-cap px-4 py-3 font-semibold text-night">
          Amounts in {new Intl.ListFormat("en").format(totals.missing)} aren&apos;t in these totals yet. <a href="#rates" className="underline">Add the exchange rate</a>
        </p>
      )}
      <section aria-label="Totals" className="rounded-2xl border border-line bg-card p-5 sm:p-7">
        {editing ? <BudgetForm trip={trip} money={money} totals={totals} close={() => setEditing(false)} saved={reload} /> : (
          <>
            <BudgetTotals trip={trip} totals={totals} />
            {canEdit && <button type="button" onClick={() => setEditing(true)} className={`btn mt-6 gap-2 ${totals.limit === null ? "btn-primary" : "btn-quiet border border-line"}`}><Pencil size={18} aria-hidden />{totals.limit === null ? "Set a budget" : "Edit budget"}</button>}
          </>
        )}
      </section>
      <SettleUp trip={trip} money={money} userId={userId} canEdit={canEdit} reload={reload} />
      <Breakdown totals={totals} currency={trip.currency} hasCountries={trip.destinations.some(({ country_code }) => country_code)} />
      <ExpenseList trip={trip} money={money} userId={userId} canEdit={canEdit} reload={reload} />
      <Rates trip={trip} rates={money.rates} totals={totals} canEdit={canEdit} reload={reload} />
    </div>
  );
}
