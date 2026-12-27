import { converter, type Money } from "./money";

/** Someone in the trip. No role means they left, but still have a part in its expenses. */
export type Person = { user_id: string; name: string; role: "owner" | "editor" | "viewer" | null };
export type Part = { user_id: string; paid_amount: number; owed_amount: number };
export type Settlement = { id: string; from_user: string; to_user: string; amount: number; currency: string; paid_on: string };
export type Split = { method: "equal"; people: string[] } | { method: "custom"; amounts: Record<string, number> };

const digits = (currency: string) => new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;

/** Rounds amounts that add up to zero, so that they still do. */
function roundTogether(amounts: number[], unit: number) {
  const whole = amounts.map((amount) => Math.floor(amount * unit));
  const left = -whole.reduce((sum, amount) => sum + amount, 0);
  const order = amounts.map((amount, index) => ({ index, part: amount * unit - whole[index] })).sort((a, b) => b.part - a.part);
  for (const { index } of order.slice(0, left)) whole[index] += 1;
  return whole;
}

/** What everyone paid and should pay, in the trip's main currency, and the fewest simple payments that make it even. */
export function whoOwesWhom(main: string, { people, expenses, settlements, rates }: Pick<Money, "people" | "expenses" | "settlements" | "rates">) {
  const convert = converter(main, rates);
  const sums = new Map(people.map(({ user_id }) => [user_id, { paid: 0, share: 0, sent: 0 }]));
  const add = (id: string, part: "paid" | "share" | "sent", amount: number) => { const sum = sums.get(id); if (sum) sum[part] += amount; };
  // An amount without a rate is left out for everyone, as in the totals.
  for (const { currency, parts } of expenses) {
    const one = convert(1, currency);
    if (one !== null) for (const { user_id, paid_amount, owed_amount } of parts) { add(user_id, "paid", paid_amount * one); add(user_id, "share", owed_amount * one); }
  }
  for (const { currency, amount, from_user, to_user } of settlements) {
    const one = convert(1, currency);
    if (one !== null) { add(from_user, "sent", amount * one); add(to_user, "sent", -amount * one); }
  }
  const unit = 10 ** digits(main);
  const rows = [...sums.values()];
  const balances = roundTogether(rows.map(({ paid, share, sent }) => paid - share + sent), unit);
  const lines = people.map((person, index) => ({ ...person, paid: rows[index].paid, share: rows[index].share, balance: balances[index] / unit }));

  const open = people.map(({ user_id }, index) => ({ user_id, left: balances[index] }));
  const payments: { from: string; to: string; amount: number }[] = [];
  for (;;) {
    const [to, from] = [open.reduce((a, b) => (b.left > a.left ? b : a), open[0]), open.reduce((a, b) => (b.left < a.left ? b : a), open[0])];
    const amount = Math.min(to?.left ?? 0, -(from?.left ?? 0));
    if (amount <= 0) break;
    payments.push({ from: from.user_id, to: to.user_id, amount: amount / unit });
    to.left -= amount;
    from.left += amount;
  }
  return { lines, payments };
}

/** Equal shares to the cent, as a starting point for typing them. The database decides them for an equal split. */
export function equalShares(total: number, people: string[]): Record<string, number> {
  const cents = Math.round(total * 100);
  return Object.fromEntries(people.map((id, index) => [id, (Math.floor(cents / people.length) + (index < cents % people.length ? 1 : 0)) / 100]));
}
