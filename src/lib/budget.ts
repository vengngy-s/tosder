import { db } from "./db";
import { UserError } from "./errors";
import { listItems } from "./itinerary";
import type { Budget, Expense, ExpenseCategory, Money, Rate } from "./money";
import { changedElsewhere } from "./trips";

function check({ error }: { error: { code?: string } | null }) {
  if (error?.code === "TS409") throw new UserError(changedElsewhere);
  if (error) throw error;
}

/** Everything about a trip's money that this person may see. */
export async function loadMoney(tripId: string): Promise<Money> {
  const [budgets, categories, expenses, rates, items] = await Promise.all([
    db.from("budgets").select("category_id,amount,currency").eq("trip_id", tripId).is("deleted_at", null),
    db.from("expense_categories").select("id,slug,name").or(`trip_id.is.null,trip_id.eq.${tripId}`).order("name"),
    db.from("expenses").select("id,description,amount,currency,paid_on,category_id,item_id,version,created_at").eq("trip_id", tripId).is("deleted_at", null),
    db.from("exchange_rates").select("from_currency,to_currency,rate").eq("trip_id", tripId),
    listItems(tripId),
  ]);
  for (const result of [budgets, categories, expenses, rates]) check(result);
  const order = (slug: string) => (slug === "other" ? 1 : 0);
  return {
    items,
    budgets: (budgets.data as Budget[]).map((row) => ({ ...row, amount: Number(row.amount) })),
    categories: (categories.data as ExpenseCategory[]).sort((a, b) => order(a.slug) - order(b.slug)),
    rates: (rates.data as Rate[]).map((row) => ({ ...row, rate: Number(row.rate) })),
    // Newest first, and those without a date last.
    expenses: (expenses.data as Expense[]).map((row) => ({ ...row, amount: Number(row.amount) }))
      .sort((a, b) => (b.paid_on ?? "").localeCompare(a.paid_on ?? "") || b.created_at.localeCompare(a.created_at)),
  };
}

/** `amounts` is by category id, or "total" for the whole trip. Null removes one. */
export const saveBudgets = async (tripId: string, currency: string, amounts: Record<string, number | null>) => check(await db.rpc("save_budgets", { trip: tripId, money: currency, amounts }));
export const saveRate = async (tripId: string, from: string, to: string, rate: number) => check(await db.rpc("save_rate", { trip: tripId, base: from, other: to, value: rate }));
export type ExpenseFields = Pick<Expense, "description" | "amount" | "currency" | "paid_on" | "category_id" | "item_id">;
export const saveExpense = async (tripId: string, expense: Expense | null, fields: ExpenseFields) =>
  check(await db.rpc("save_expense", { trip: tripId, expense: expense?.id ?? crypto.randomUUID(), expected: expense?.version ?? null, fields }));
export const deleteExpense = async ({ id, version }: Expense) => check(await db.rpc("delete_expense", { expense: id, expected: version }));
