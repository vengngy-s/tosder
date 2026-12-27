import { describe, expect, it } from "vitest";
import type { Expense, Rate } from "@/lib/money";
import { equalShares, type Person, whoOwesWhom } from "@/lib/split";

const people: Person[] = ["ana", "bo", "chan"].map((name) => ({ user_id: name, name, role: "editor" }));
const paid = (payer: string, amount: number, shares: Record<string, number>, currency = "USD") => ({
  currency, amount, parts: [...new Set([payer, ...Object.keys(shares)])].map((user_id) => ({ user_id, paid_amount: user_id === payer ? amount : 0, owed_amount: shares[user_id] ?? 0 })),
}) as Expense;
const back = (from_user: string, to_user: string, amount: number, currency = "USD") => ({ id: "x", from_user, to_user, amount, currency, paid_on: "2027-01-01" });
const result = (expenses: Expense[], settlements: ReturnType<typeof back>[] = [], rates: Rate[] = [], main = "USD") => whoOwesWhom(main, { people, expenses, settlements, rates });
const balances = (outcome: ReturnType<typeof result>) => outcome.lines.map(({ balance }) => balance);

describe("who owes whom", () => {
  it("is even when nothing was paid, or everyone paid for themselves", () => {
    expect(result([]).payments).toEqual([]);
    expect(result([paid("ana", 5, { ana: 5 })])).toMatchObject({ payments: [], lines: [{ paid: 5, share: 5, balance: 0 }, {}, {}] });
  });
  it("adds everything up into few payments", () => {
    const outcome = result([paid("ana", 30, { ana: 10, bo: 10, chan: 10 }), paid("bo", 15, { ana: 5, bo: 5, chan: 5 })]);
    expect(balances(outcome)).toEqual([15, 0, -15]);
    expect(outcome.payments).toEqual([{ from: "chan", to: "ana", amount: 15 }]);
  });
  it("counts money already paid back, in part, in full or too much", () => {
    const dinner = paid("ana", 20, { ana: 10, bo: 10 });
    expect(result([dinner], [back("bo", "ana", 4)]).payments).toEqual([{ from: "bo", to: "ana", amount: 6 }]);
    expect(result([dinner], [back("bo", "ana", 10)]).payments).toEqual([]);
    expect(result([dinner], [back("bo", "ana", 12)]).payments).toEqual([{ from: "ana", to: "bo", amount: 2 }]);
  });
  it("converts currencies and still adds up to zero", () => {
    const rates = [{ from_currency: "USD", to_currency: "KHR", rate: 4100 }, { from_currency: "USD", to_currency: "THB", rate: 32.7 }];
    const outcome = result([paid("ana", 10000, { ana: 3333.33, bo: 3333.33, chan: 3333.34 }, "KHR"), paid("chan", 100, { bo: 50, chan: 50 }, "THB")], [], rates);
    expect(balances(outcome).reduce((sum, amount) => sum + Math.round(amount * 100), 0)).toBe(0);
    expect(result([paid("ana", 100, { bo: 100 }, "THB")], [back("bo", "ana", 100, "THB")], rates).payments).toEqual([]);
  });
  it("leaves out amounts without a rate, and uses whole units where a currency has no cents", () => {
    expect(result([paid("ana", 100, { bo: 100 }, "THB")]).payments).toEqual([]);
    expect(result([paid("ana", 100, { ana: 33.33, bo: 33.33, chan: 33.34 }, "JPY")], [], [], "JPY").payments.map(({ amount }) => amount).sort()).toEqual([33, 34]);
  });
  it("always settles, for any mix of expenses", () => {
    let seed = 7;
    const next = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    for (let round = 0; round < 200; round++) {
      const expenses = Array.from({ length: 8 }, () => { const total = (next(100000) + 1) / 100; return paid(people[next(3)].user_id, total, equalShares(total, ["ana", "bo", "chan"].slice(0, next(3) + 1)), ["USD", "THB"][next(2)]); });
      const { lines, payments } = result(expenses, [], [{ from_currency: "THB", to_currency: "USD", rate: 0.0306 }]);
      const left = new Map(lines.map(({ user_id, balance }) => [user_id, Math.round(balance * 100)]));
      for (const { from, to, amount } of payments) { left.set(from, left.get(from)! + Math.round(amount * 100)); left.set(to, left.get(to)! - Math.round(amount * 100)); }
      expect([...left.values()].every((amount) => amount === 0)).toBe(true);
      expect(payments.length).toBeLessThan(3);
    }
  });
});

it("starts exact amounts from equal shares that add up", () => expect(equalShares(10, ["a", "b", "c"])).toEqual({ a: 3.34, b: 3.33, c: 3.33 }));
