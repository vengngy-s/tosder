import { db } from "./db";
import { UserError } from "./errors";
import { listItems } from "./itinerary";
import type { Budget, Expense, ExpenseCategory, Money, Rate } from "./money";
import type { Person, Settlement, Split } from "./split";
import { changedElsewhere } from "./trips";

function check({ error }: { error: { code?: string; message?: string } | null }) {
  if (error?.code === "TS409") throw new UserError(changedElsewhere);
  if (error?.code === "TS400") throw new UserError(error.message!);
  if (error) throw error;
}

/** Everything about a trip's money that this person may see. */
export async function loadMoney(tripId: string): Promise<Money> {
  const [budgets, categories, expenses, rates, people, settlements, items] = await Promise.all([
    db.from("budgets").select("category_id,amount,currency").eq("trip_id", tripId).is("deleted_at", null),
    db.from("expense_categories").select("id,slug,name").or(`trip_id.is.null,trip_id.eq.${tripId}`).order("name"),
    db.from("expenses").select("id,description,amount,currency,paid_on,category_id,item_id,version,created_at,created_by,split_method,parts:expense_contributions(user_id,paid_amount,owed_amount)").eq("trip_id", tripId).is("deleted_at", null),
    db.from("exchange_rates").select("from_currency,to_currency,rate").eq("trip_id", tripId),
    db.rpc("trip_people", { trip: tripId }),
    db.from("settlements").select("id,from_user,to_user,amount,currency,paid_on").eq("trip_id", tripId).is("deleted_at", null).order("created_at", { ascending: false }),
    listItems(tripId),
  ]);
  for (const result of [budgets, categories, expenses, rates, people, settlements]) check(result);
  const order = (slug: string) => (slug === "other" ? 1 : 0);
  return {
    items, people: people.data as Person[],
    settlements: (settlements.data as Settlement[]).map((row) => ({ ...row, amount: Number(row.amount) })),
    budgets: (budgets.data as Budget[]).map((row) => ({ ...row, amount: Number(row.amount) })),
    categories: (categories.data as ExpenseCategory[]).sort((a, b) => order(a.slug) - order(b.slug)),
    rates: (rates.data as Rate[]).map((row) => ({ ...row, rate: Number(row.rate) })),
    // Newest first, and those without a date last.
    expenses: (expenses.data as unknown as Expense[]).map((row) => ({ ...row, amount: Number(row.amount), parts: row.parts.map((part) => ({ ...part, paid_amount: Number(part.paid_amount), owed_amount: Number(part.owed_amount) })) }))
      .sort((a, b) => (b.paid_on ?? "").localeCompare(a.paid_on ?? "") || b.created_at.localeCompare(a.created_at)),
  };
}

/** `amounts` is by category id, or "total" for the whole trip. Null removes one. */
export const saveBudgets = async (tripId: string, currency: string, amounts: Record<string, number | null>) => check(await db.rpc("save_budgets", { trip: tripId, money: currency, amounts }));
export const saveRate = async (tripId: string, from: string, to: string, rate: number) => check(await db.rpc("save_rate", { trip: tripId, base: from, other: to, value: rate }));
export type ExpenseFields = Pick<Expense, "description" | "amount" | "currency" | "paid_on" | "category_id" | "item_id"> & { paid_by?: string; split?: Split };
export const saveExpense = async (tripId: string, expense: Expense | null, fields: ExpenseFields) =>
  check(await db.rpc("save_expense", { trip: tripId, expense: expense?.id ?? crypto.randomUUID(), expected: expense?.version ?? null, fields }));
export const deleteExpense = async ({ id, version }: Expense) => check(await db.rpc("delete_expense", { expense: id, expected: version }));

/** Records money one person gave another. `seen` is how many payments the page shows, so two people can't record the same one. */
export const saveSettlement = async (tripId: string, { from, to, amount, currency, day, seen }: { from: string; to: string; amount: number; currency: string; day: string; seen: number }) =>
  check(await db.rpc("save_settlement", { trip: tripId, payer: from, receiver: to, value: amount, money: currency, day, seen }));
export const deleteSettlement = async (id: string) => check(await db.rpc("delete_settlement", { settlement: id }));
