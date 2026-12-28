import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { photos } from "../src/lib/photos";

// Runs the real migrations on an in-memory Postgres. Only Neon's own parts are stand-ins.
let db: PGlite;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const people = { owner: id(1), editor: id(2), viewer: id(3), outsider: id(4), stranger: id(5) };
type Person = keyof typeof people | "visitor";
const trip = id(10), published = id(11), day = id(20), expense = id(30);

/** Runs one statement exactly as the browser would: as that person, under the row rules. */
async function as(person: Person, sql: string) {
  // This database counts whole milliseconds, so two steps could otherwise share one.
  await new Promise((resolve) => setTimeout(resolve, 2));
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(person === "visitor" ? { role: "anonymous", sub: "anonymous" } : { role: "authenticated", sub: people[person] })]);
    await tx.exec(`set local role ${person === "visitor" ? "anonymous" : "authenticated"}`);
    const result = await tx.query<Record<string, unknown>>(sql);
    return result.rows.length ? result.rows : Array.from({ length: result.affectedRows ?? 0 }, (): Record<string, unknown> => ({}));
  });
}
const count = async (person: Person, sql: string) => as(person, sql).then((rows) => rows.length, () => "refused" as const);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated; create role anonymous; create schema auth; create schema neon_auth;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create table neon_auth."user" (id uuid primary key, name text, email text, "emailVerified" boolean, image text);`);
  for (const file of readdirSync("db/migrations").sort()) await db.exec(readFileSync(`db/migrations/${file}`, "utf8"));
  // Neon's auth.uid() can't be trusted (see 0005), so nothing may call it.
  await db.exec("create or replace function auth.uid() returns uuid language plpgsql as $$ begin raise 'auth.uid() must not be used'; end $$");
  for (const [name, uid] of Object.entries(people)) {
    await db.query(`insert into neon_auth."user" values ($1, $2, $3, $4, null)`, [uid, name === "viewer" ? " " : name, `${name}@example.com`, false]);
    if (name !== "stranger") await as(name as Person, "select * from start_session()");
  }
  await as("owner", `insert into trips (id, owner_id, title) values ('${trip}', '${people.owner}', 'Kampot'), ('${published}', '${people.owner}', 'Angkor')`);
  await as("owner", `update trips set visibility = 'public' where id = '${published}'`);
  await db.exec(`
    insert into trip_members values ('${trip}', '${people.editor}', 'editor'), ('${trip}', '${people.viewer}', 'viewer');
    insert into itineraries (id, trip_id, day) values ('${day}', '${trip}', '2027-01-01');
    insert into trip_invitations (trip_id, invited_by, kind, token, expires_at) values ('${trip}', '${people.owner}', 'link', 'old-link', now());
    begin; insert into expenses (id, trip_id, description, amount, paid_on, created_by) values ('${expense}', '${trip}', 'Boat', 30.01, '2027-01-01', '${people.owner}');
    insert into expense_contributions values ('${expense}', '${people.owner}', 30.01, 15.01), ('${expense}', '${people.editor}', 0, 15); commit;`);
});

describe("accounts", () => {
  it("creates one profile, however often it runs", async () => {
    await as("owner", "select * from start_session()");
    expect(await as("owner", `select display_name from user_profiles where user_id = '${people.owner}'`)).toEqual([{ display_name: "owner" }]);
    expect(await as("viewer", `select display_name from user_profiles where user_id = '${people.viewer}'`)).toEqual([{ display_name: "viewer" }]);
  });
  it("needs a real account, but not a confirmed email", async () => {
    expect(await count("visitor", "select * from start_session()")).toBe("refused");
    expect(await count("stranger", "select * from start_session()")).toBe(1);
    await db.exec(`delete from neon_auth."user" where id = '${people.stranger}'`);
    expect(await count("stranger", "select * from start_session()")).toBe("refused");
  });
  it("lets people edit only their own profile", async () => {
    expect(await count("editor", `update user_profiles set bio = 'Hi' where user_id = '${people.editor}'`)).toBe(1);
    expect(await count("editor", `update user_profiles set bio = 'Hacked' where user_id = '${people.owner}'`)).toBe(0);
  });
  it("hides profiles from people with no shared or public trip", async () => {
    expect(await count("outsider", `select * from user_profiles where user_id = '${people.editor}'`)).toBe(0);
    expect(await count("viewer", `select * from user_profiles where user_id = '${people.editor}'`)).toBe(1);
  });
});

describe("trip permissions", () => {
  const actions = {
    view: `select * from trips where id = '${trip}'`,
    chat: `insert into messages (trip_id, sender_id, body) values ('${trip}', app.me(), 'Hello')`,
    edit: `update trips set description = 'Plan' where id = '${trip}'`,
    addItem: `insert into itinerary_items (trip_id, itinerary_id, title) values ('${trip}', '${day}', 'Bokor')`,
    publish: `update trips set visibility = visibility, description = 'x' where id = '${trip}'`,
    share: `update trips set visibility = 'invite_only' where id = '${trip}' returning set_config('test.x', 'x', true)`,
    changeRole: `update trip_members set role = role where trip_id = '${trip}' and user_id = '${people.viewer}'`,
    expenses: `select * from expenses where trip_id = '${trip}'`,
    invites: `select id from trip_invitations where trip_id = '${trip}'`,
  };
  it.each([
    ["owner", { view: 1, chat: 1, edit: 1, addItem: 1, publish: 1, share: 1, changeRole: 1, expenses: 1, invites: 1 }],
    ["editor", { view: 1, chat: 1, edit: 1, addItem: 1, publish: 1, share: "refused", changeRole: 0, expenses: 1, invites: 0 }],
    ["viewer", { view: 1, chat: 1, edit: 0, addItem: "refused", publish: 0, share: 0, changeRole: 0, expenses: 1, invites: 0 }],
    ["outsider", { view: 0, chat: "refused", edit: 0, addItem: "refused", publish: 0, share: 0, changeRole: 0, expenses: 0, invites: 0 }],
    ["visitor", { view: "refused", chat: "refused", edit: "refused", addItem: "refused", publish: "refused", share: "refused", changeRole: "refused", expenses: "refused", invites: "refused" }],
  ] as [Person, Record<string, unknown>][])("%s", async (person, expected) => {
    const actual: Record<string, unknown> = {};
    for (const [name, sql] of Object.entries(actions)) {
      if (name === "share") await db.exec(`update trips set visibility = 'private' where id = '${trip}'`);
      actual[name] = await count(person, sql);
    }
    expect(actual).toEqual(expected);
  });

  it("stops the obvious ways to take over a trip", async () => {
    const attempts = [
      `update trips set owner_id = app.me() where id = '${trip}'`,
      `insert into trips (owner_id, title) values ('${people.owner}', 'Fake')`,
      `insert into trip_members (trip_id, user_id) values ('${published}', app.me())`,
      `update itineraries set trip_id = '${published}' where id = '${day}'`,
      `insert into messages (trip_id, sender_id, body) values ('${trip}', '${people.owner}', 'Pretend')`,
      `insert into trip_invitations (trip_id, invited_by, kind, expires_at) values ('${trip}', app.me(), 'link', now())`,
      `select app.my_email(false)`,
      `select app.invitation_card(i) from trip_invitations i`,
      `delete from trips where id = '${trip}'`,
      `update expenses set amount = 1`,
      `select * from neon_auth."user"`,
    ];
    for (const sql of attempts) expect(await count("editor", sql), sql).toBe("refused");
    expect(await count("editor", `update trips set deleted_at = now() where id = '${trip}'`)).toBe("refused");
  });

  it("shows strangers only the public part of a published trip", async () => {
    for (const person of ["visitor", "outsider"] as const) {
      const rows = await as(person, "select * from public_trips");
      expect(rows).toHaveLength(1);
      expect(Object.keys(rows[0]).sort()).toEqual(["country_code", "description", "end_date", "id", "published_at", "start_date", "title", "traveller", "traveller_avatar"]);
    }
    expect(await count("outsider", `select * from trips where id = '${published}'`)).toBe(0);
  });

  it("lets a member leave, and hides a deleted trip", async () => {
    await db.exec(`insert into trip_members values ('${published}', '${people.viewer}', 'viewer')`);
    expect(await count("viewer", `delete from trip_members where trip_id = '${published}' and user_id = app.me()`)).toBe(1);
    const gone = id(12);
    await as("owner", `insert into trips (id, owner_id, title) values ('${gone}', app.me(), 'Old')`);
    await db.exec(`insert into trip_members values ('${gone}', '${people.viewer}', 'viewer')`);
    expect(await count("owner", `update trips set deleted_at = now() where id = '${gone}'`)).toBe(1);
    expect(await count("viewer", `select * from trips where id = '${gone}'`)).toBe(0);
  });
});

describe("trips", () => {
  const [draft, open, first, second] = [id(40), id(41), id(50), id(51)];
  it("stamps the publishing time only on public trips", async () => {
    await as("owner", `insert into trips (id, owner_id, title, visibility) values ('${draft}', '${people.owner}', 'Draft', 'private'), ('${open}', '${people.owner}', 'Open', 'public')`);
    const rows = await as("owner", `select published_at is not null as published from trips where id in ('${draft}', '${open}') order by id`);
    expect(rows).toEqual([{ published: false }, { published: true }]);
    expect(await count("editor", `insert into trips (owner_id, title, published_at) values ('${people.editor}', 'x', now())`)).toBe("refused");
  });
  it("lets only editors reorder destinations, and only within the trip", async () => {
    await as("editor", `insert into destinations (id, trip_id, name, position) values ('${first}', '${trip}', 'Kampot', 1), ('${second}', '${trip}', 'Kep', 2)`);
    const order = async () => (await as("viewer", `select name from destinations where trip_id = '${trip}' order by position`)).map((row) => row.name);
    const swap = (inTrip: string) => `select reorder_destinations('${inTrip}', array['${second}', '${first}']::uuid[])`;
    await as("viewer", swap(trip));
    await as("outsider", swap(trip));
    await as("owner", swap(published));
    expect(await order()).toEqual(["Kampot", "Kep"]);
    expect(await count("visitor", swap(trip))).toBe("refused");
    await as("editor", swap(trip));
    expect(await order()).toEqual(["Kep", "Kampot"]);
  });
  it("keeps a slower edit from overwriting a newer one", async () => {
    const [{ version }] = await as("owner", `select version from trips where id = '${trip}'`);
    const save = `update trips set description = 'New' where id = '${trip}' and version = ${version}`;
    expect(await count("editor", save)).toBe(1);
    expect(await count("owner", save)).toBe(0);
  });
});

describe("daily plan", () => {
  const plan = id(60);
  const [breakfast, boat, dinner, walk] = [id(70), id(71), id(72), id(73)];
  const save = (item: string, day: string, title: string, start: string | null, more: { version?: number; category?: string; details?: object; trip?: string } = {}) =>
    `select save_item('${more.trip ?? plan}', '${item}', ${more.version ?? "null"}, '${day}', '${JSON.stringify({ title, start_time: start, category: more.category ?? "other" })}', '${JSON.stringify(more.details ?? {})}')`;
  const days = async () => Object.fromEntries((await as("viewer", `select d.day::text as day, string_agg(i.title, ', ' order by i.position) as items from itineraries d
    join itinerary_items i on i.itinerary_id = d.id where d.trip_id = '${plan}' and i.deleted_at is null group by d.day order by d.day`)).map((row) => [row.day, row.items]));
  const version = async (item: string) => Number((await as("owner", `select version from itinerary_items where id = '${item}'`))[0].version);

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title, start_date, end_date) values ('${plan}', '${people.owner}', 'Coast', '2027-01-07', '2027-01-09')`);
    await db.exec(`insert into trip_members values ('${plan}', '${people.editor}', 'editor'), ('${plan}', '${people.viewer}', 'viewer')`);
  });
  it("puts activities in time order, and those without a time last", async () => {
    await as("owner", save(dinner, "2027-01-07", "Dinner", "19:00"));
    await as("editor", save(walk, "2027-01-07", "Walk", null));
    await as("editor", save(breakfast, "2027-01-07", "Breakfast", "08:00"));
    await as("editor", save(boat, "2027-01-07", "Boat", "10:30", { category: "transportation", details: { mode: "boat", from_place: "Kampot", to_place: "Kep" } }));
    expect(await days()).toEqual({ "2027-01-07": "Breakfast, Boat, Dinner, Walk" });
    expect(await as("viewer", `select mode, to_place from transportation where item_id = '${boat}'`)).toEqual([{ mode: "boat", to_place: "Kep" }]);
    expect(await as("owner", `select created_by from itinerary_items where id = '${boat}'`)).toEqual([{ created_by: people.editor }]);
  });
  it("keeps a hand-made order when only the text changes", async () => {
    const [{ day }] = await as("owner", `select itinerary_id as day from itinerary_items where id = '${walk}'`);
    await as("editor", `select reorder_items('${day}', array['${walk}', '${breakfast}', '${boat}', '${dinner}']::uuid[])`);
    expect(await version(walk)).toBe(1);
    await as("editor", save(walk, "2027-01-07", "River walk", null, { version: 1 }));
    expect(await days()).toEqual({ "2027-01-07": "River walk, Breakfast, Boat, Dinner" });
  });
  it("moves an activity to another day, and swaps its details with its category", async () => {
    await as("owner", save(boat, "2027-01-08", "Boat trip", "09:00", { version: await version(boat), category: "outdoor", details: { website_url: "https://example.com" } }));
    expect(await days()).toEqual({ "2027-01-07": "River walk, Breakfast, Dinner", "2027-01-08": "Boat trip" });
    expect(await count("owner", `select * from transportation where item_id = '${boat}'`)).toBe(0);
    expect(await as("owner", `select website_url from activities where item_id = '${boat}'`)).toEqual([{ website_url: "https://example.com" }]);
  });
  it("refuses people without edit rights, old versions and unsafe links", async () => {
    for (const person of ["viewer", "outsider", "visitor"] as const) {
      expect(await count(person, save(id(74), "2027-01-07", "Sneaky", null)), person).toBe("refused");
      expect(await count(person, save(dinner, "2027-01-07", "Sneaky", null, { version: 1 })), person).toBe("refused");
    }
    await expect(as("editor", save(boat, "2027-01-08", "Late", null, { version: 1 }))).rejects.toMatchObject({ code: "TS409" });
    await expect(as("editor", save(id(75), "2027-01-08", "Bad", null, { details: { website_url: "javascript:alert(1)" } }))).rejects.toThrow("activity_website");
    expect(await count("editor", save(dinner, "2027-01-07", "Stolen", null, { version: await version(dinner), trip: trip }))).toBe("refused");
    expect(await days()).toEqual({ "2027-01-07": "River walk, Breakfast, Dinner", "2027-01-08": "Boat trip" });
  });
  it("moves the plan when the whole trip moves, but not when its length changes", async () => {
    await as("editor", `update trips set start_date = '2027-01-08', end_date = '2027-01-10' where id = '${plan}'`);
    expect(Object.keys(await days())).toEqual(["2027-01-08", "2027-01-09"]);
    await as("editor", `update trips set start_date = '2027-01-06' where id = '${plan}'`);
    expect(Object.keys(await days())).toEqual(["2027-01-08", "2027-01-09"]);
  });
});

describe("money", () => {
  const money = id(80);
  const [hostel, bus, spare] = [id(81), id(82), id(83)];
  let food: string;
  const save = (expense: string, fields: object, more: { version?: number; trip?: string } = {}) =>
    `select save_expense('${more.trip ?? money}', '${expense}', ${more.version ?? "null"}, '${JSON.stringify({ description: "Hostel", amount: 19.52, currency: "USD", ...fields })}')`;
  const budgets = (amounts: object, currency = "EUR") => `select save_budgets('${money}', '${currency}', '${JSON.stringify(amounts)}')`;
  const active = `select coalesce(c.slug, 'total') as slug, b.amount, b.currency from budgets b left join expense_categories c on c.id = b.category_id where b.trip_id = '${money}' and b.deleted_at is null order by b.category_id nulls first`;

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title, start_date, end_date) values ('${money}', '${people.owner}', 'Budapest', '2026-05-05', '2026-05-11')`);
    await db.exec(`insert into trip_members values ('${money}', '${people.editor}', 'editor'), ('${money}', '${people.viewer}', 'viewer')`);
    food = String((await as("owner", "select id from expense_categories where slug = 'food'"))[0].id);
  });
  it("saves the main currency and planned amounts together, and removes a cleared one", async () => {
    await as("editor", budgets({ total: 500, [food]: 150 }));
    await as("owner", budgets({ total: 600 }));
    expect(await as("viewer", active)).toEqual([{ slug: "total", amount: "600.00", currency: "EUR" }, { slug: "food", amount: "150.00", currency: "EUR" }]);
    expect(await as("viewer", `select currency from trips where id = '${money}'`)).toEqual([{ currency: "EUR" }]);
    await as("owner", budgets({ [food]: null }));
    expect(await count("viewer", active)).toBe(1);
    await as("owner", budgets({ [food]: 120 }));
    expect(await count("viewer", active)).toBe(2);
  });
  it("keeps one rate per pair of currencies, whichever way it was typed", async () => {
    await as("owner", `select save_rate('${money}', 'EUR', 'USD', 1.19)`);
    await as("editor", `select save_rate('${money}', 'USD', 'EUR', 0.84)`);
    expect(await as("viewer", `select from_currency, to_currency, rate::float from exchange_rates where trip_id = '${money}'`)).toEqual([{ from_currency: "USD", to_currency: "EUR", rate: 0.84 }]);
  });
  it("records who paid, and keeps them when someone else edits", async () => {
    await as("editor", save(hostel, { category_id: food }));
    await as("owner", save(hostel, { amount: 20 }, { version: 1 }));
    expect(await as("viewer", `select user_id, paid_amount, owed_amount from expense_contributions where expense_id = '${hostel}'`)).toEqual([{ user_id: people.editor, paid_amount: "20.00", owed_amount: "20.00" }]);
    expect(await as("viewer", `select amount, category_id, paid_on, version from expenses where id = '${hostel}'`)).toEqual([{ amount: "20.00", category_id: null, paid_on: null, version: 2 }]);
    await expect(as("editor", save(hostel, {}, { version: 1 }))).rejects.toMatchObject({ code: "TS409" });
    await expect(as("editor", `select delete_expense('${hostel}', 1)`)).rejects.toMatchObject({ code: "TS409" });
  });
  it("refuses people without edit rights, other trips' activities and impossible amounts", async () => {
    for (const person of ["viewer", "outsider", "visitor"] as const) {
      for (const sql of [save(spare, {}), save(hostel, {}, { version: 2 }), `select delete_expense('${hostel}', 2)`, budgets({ total: 1 }), `select save_rate('${money}', 'EUR', 'PLN', 4)`]) expect(await count(person, sql), `${person}: ${sql}`).toBe("refused");
    }
    expect(await count("owner", save(hostel, {}, { version: 2, trip }))).toBe("refused");
    const [{ id: elsewhere }] = (await db.query<{ id: string }>(`select id from itinerary_items where trip_id = '${trip}' limit 1`)).rows;
    for (const fields of [{ amount: 0 }, { amount: -5 }, { amount: 0.001 }, { currency: "euro" }, { description: " " }, { item_id: elsewhere }]) expect(await count("owner", save(spare, fields)), JSON.stringify(fields)).toBe("refused");
    for (const sql of [`insert into expenses (trip_id, description, amount, created_by) values ('${money}', 'x', 1, app.me())`, `update expense_contributions set owed_amount = 0`]) expect(await count("owner", sql)).toBe("refused");
  });
  it("saves an activity's cost and booking, and links an expense to it", async () => {
    const item = (fields: object, version: number | null = null) => `select save_item('${money}', '${bus}', ${version}, '2026-05-06', '${JSON.stringify({ title: "Bus", category: "transportation", ...fields })}', '{}')`;
    await as("editor", item({ estimated_cost: 13.49, estimated_currency: "EUR", booked: true }));
    expect(await as("viewer", `select estimated_cost, estimated_currency, booked from itinerary_items where id = '${bus}'`)).toEqual([{ estimated_cost: "13.49", estimated_currency: "EUR", booked: true }]);
    await as("owner", save(spare, { item_id: bus }));
    await as("owner", item({}, 1));
    expect(await as("viewer", `select estimated_cost, booked from itinerary_items where id = '${bus}'`)).toEqual([{ estimated_cost: null, booked: null }]);
    expect(await count("owner", item({ estimated_cost: 5 }, 2))).toBe("refused");
    await as("editor", `select delete_expense('${spare}', 1)`);
    expect(await count("viewer", `select * from expenses where id = '${spare}' and deleted_at is null`)).toBe(0);
  });
});

describe("shared expenses", () => {
  const shared = id(90), [dinner, taxi, late] = [id(91), id(92), id(93)];
  const save = (expense: string, fields: object, version: number | null = null) => `select save_expense('${shared}', '${expense}', ${version ?? "null"}, '${JSON.stringify({ description: "Dinner", amount: 10, currency: "USD", ...fields })}')`;
  const equal = (...who: (keyof typeof people)[]) => ({ split: { method: "equal", people: who.map((name) => people[name]) } });
  const custom = (amounts: Partial<Record<keyof typeof people, number>>) => ({ split: { method: "custom", amounts: Object.fromEntries(Object.entries(amounts).map(([name, amount]) => [people[name as keyof typeof people], amount])) } });
  const parts = async (expense: string) => Object.fromEntries((await as("viewer", `select user_id, paid_amount::float as paid, owed_amount::float as owed from expense_contributions where expense_id = '${expense}'`))
    .map(({ user_id, paid, owed }) => [Object.entries(people).find(([, uid]) => uid === user_id)![0], [paid, owed]]));
  const payBack = (from: keyof typeof people, to: keyof typeof people, amount: number, seen: number) => `select save_settlement('${shared}', '${people[from]}', '${people[to]}', ${amount}, 'USD', '2027-01-02', ${seen})`;
  const payments = `select * from settlements where trip_id = '${shared}' and deleted_at is null`;

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title) values ('${shared}', '${people.owner}', 'Koh Rong')`);
    await db.exec(`insert into trip_members values ('${shared}', '${people.editor}', 'editor'), ('${shared}', '${people.viewer}', 'viewer')`);
  });
  it("splits equally to the cent, whoever paid", async () => {
    await as("editor", save(dinner, { paid_by: people.viewer, ...equal("owner", "editor", "viewer") }));
    const result = await parts(dinner);
    expect(Object.values(result).map(([, owed]) => owed).sort()).toEqual([3.33, 3.33, 3.34]);
    expect([result.owner[0], result.editor[0], result.viewer[0]]).toEqual([0, 0, 10]);
    expect(await as("viewer", `select split_method, created_by from expenses where id = '${dinner}'`)).toEqual([{ split_method: "equal", created_by: people.editor }]);
  });
  it("gives the odd cents to different people for different expenses", async () => {
    const lucky = new Set<string>();
    for (let n = 0; n < 12; n++) { await as("owner", save(id(900 + n), equal("owner", "editor", "viewer"))); lucky.add(Object.entries(await parts(id(900 + n))).find(([, [, owed]]) => owed === 3.34)![0]); }
    expect(lucky.size).toBeGreaterThan(1);
    await as("owner", save(late, { amount: 0.02, ...equal("owner", "editor", "viewer") }));
    expect(Object.values(await parts(late)).map(([, owed]) => owed).sort()).toEqual([0, 0.01, 0.01]);
  });
  it("splits by amount, and refuses shares that don't add up", async () => {
    await as("owner", save(taxi, custom({ owner: 0, editor: 7.5, viewer: 2.5 })));
    expect(await parts(taxi)).toEqual({ owner: [10, 0], editor: [0, 7.5], viewer: [0, 2.5] });
    for (const fields of [custom({ editor: 9.99 }), custom({}), equal(), custom({ owner: 11, editor: -1 })]) expect(await count("owner", save(id(94), fields)), JSON.stringify(fields)).toBe("refused");
    await expect(as("owner", save(id(94), custom({ editor: 9.99 })))).rejects.toMatchObject({ code: "TS400" });
  });
  it("changes who paid and the split, but an old page can't undo a split", async () => {
    await expect(as("owner", save(dinner, {}, 1))).rejects.toMatchObject({ code: "TS409" });
    await as("owner", save(dinner, { amount: 9, paid_by: people.owner, ...equal("owner", "editor") }, 1));
    expect(await parts(dinner)).toEqual({ owner: [9, 4.5], editor: [0, 4.5] });
  });
  it("only lets people in the trip pay or share, and only editors record it", async () => {
    for (const fields of [{ paid_by: people.outsider }, equal("owner", "outsider"), custom({ outsider: 10 })]) await expect(as("owner", save(id(94), fields)), JSON.stringify(fields)).rejects.toMatchObject({ code: "TS400" });
    for (const person of ["viewer", "outsider", "visitor"] as const) {
      expect(await count(person, save(id(94), equal("owner")))).toBe("refused");
      expect(await count(person, payBack("editor", "owner", 1, 0))).toBe("refused");
    }
    expect(await count("owner", `insert into settlements (trip_id, from_user, to_user, amount, currency, paid_on, created_by) values ('${shared}', '${people.editor}', '${people.owner}', 1, 'USD', now(), app.me())`)).toBe("refused");
  });
  it("records paying back once, and can take it back", async () => {
    await as("editor", payBack("editor", "owner", 4.5, 0));
    await expect(as("owner", payBack("editor", "owner", 4.5, 0))).rejects.toMatchObject({ code: "TS409" });
    for (const sql of [payBack("editor", "editor", 1, 1), payBack("editor", "outsider", 1, 1), payBack("editor", "owner", 0, 1)]) expect(await count("owner", sql)).toBe("refused");
    const [{ id: payment }] = await as("viewer", payments);
    expect(await count("outsider", "select * from settlements")).toBe(0);
    for (const person of ["viewer", "outsider"] as const) expect(await count(person, `select delete_settlement('${payment}')`)).toBe("refused");
    await as("owner", `select delete_settlement('${payment}')`);
    expect(await count("viewer", payments)).toBe(0);
  });
  it("keeps the names and shares of people who left", async () => {
    await as("editor", `delete from trip_members where trip_id = '${shared}' and user_id = '${people.editor}'`);
    expect(await as("viewer", `select name, role from trip_people('${shared}')`)).toEqual([{ name: "owner", role: "owner" }, { name: "viewer", role: "viewer" }, { name: "editor", role: null }]);
    expect(await count("editor", `select * from trip_people('${shared}')`)).toBe(0);
    expect(await count("outsider", `select * from trip_people('${shared}')`)).toBe(0);
    await as("owner", save(dinner, { amount: 12, paid_by: people.owner, ...equal("owner", "editor") }, 2));
    expect(await parts(dinner)).toEqual({ owner: [12, 6], editor: [0, 6] });
    expect(await count("owner", save(id(94), equal("editor")))).toBe("refused");
    await as("owner", payBack("editor", "owner", 6, 0));
  });
});

describe("group chat", () => {
  const chat = id(120), alone = id(121), first = id(131);
  const say = (who: keyof typeof people, body: string, message = crypto.randomUUID(), where = chat) => as(who, `insert into messages (id, trip_id, sender_id, body) values ('${message}', '${where}', '${people[who]}', '${body}')`);
  const mine = async (who: keyof typeof people) => (await as(who, "select * from my_chats()")).find(({ trip_id }) => trip_id === chat);
  /** The test database counts whole milliseconds, so two steps could share one. */
  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title) values ('${chat}', '${people.owner}', 'Mondulkiri'), ('${alone}', '${people.owner}', 'Solo')`);
    await say("owner", "Before anyone joined", first);
    await db.exec(`insert into trip_members values ('${chat}', '${people.editor}', 'editor'), ('${chat}', '${people.viewer}', 'viewer')`);
  });
  it("shows new members what was said before, without calling it new", async () => {
    expect(await mine("viewer")).toMatchObject({ unread: 0, last_body: "Before anyone joined", last_name: "owner", last_deleted: false });
    expect(await count("viewer", `select * from messages where trip_id = '${chat}'`)).toBe(1);
  });
  it("counts other people's new messages until they are read, and never goes back", async () => {
    await say("viewer", "Hello"); await say("viewer", "Is the bus booked?"); await say("editor", "Yes");
    expect([(await mine("owner"))!.unread, (await mine("editor"))!.unread, (await mine("viewer"))!.unread]).toEqual([3, 2, 1]);
    await pause();
    await as("owner", `select mark_read('${chat}', now())`);
    await as("owner", `select mark_read('${chat}', '2020-01-01')`);
    expect((await mine("owner"))!.unread).toBe(0);
    await as("editor", `select mark_read('${chat}', '2999-01-01')`);
    await pause();
    await say("viewer", "Great");
    expect([(await mine("owner"))!.unread, (await mine("editor"))!.unread]).toEqual([1, 1]);
  });
  it("lists only group chats, and only for people in them", async () => {
    expect((await as("owner", "select trip_id from my_chats()")).map(({ trip_id }) => trip_id)).not.toContain(alone);
    expect(await as("outsider", "select * from my_chats()")).toEqual([]);
    expect(await count("visitor", "select * from my_chats()")).toBe("refused");
    expect(await count("outsider", `select * from chat_people('${chat}')`)).toBe(0);
    expect(await count("outsider", `select mark_read('${chat}', now())`)).toBe("refused");
    expect(await count("owner", "select * from trip_reads")).toBe("refused");
  });
  it("deletes only your own message, text included, and reports it as a change", async () => {
    const wrong = crypto.randomUUID();
    await say("editor", "Wrong chat", wrong);
    const [{ now }] = await as("viewer", "select clock_timestamp()::text as now");
    await pause();
    for (const person of ["owner", "viewer", "outsider", "visitor"] as const) expect(await count(person, `select delete_message('${wrong}')`)).toBe("refused");
    await as("editor", `select delete_message('${wrong}')`);
    expect(await as("viewer", `select id, body from messages where trip_id = '${chat}' and changed_at > '${now}'`)).toEqual([{ id: wrong, body: "" }]);
    expect(await mine("viewer")).toMatchObject({ last_deleted: true, last_body: "" });
    expect(await count("editor", `select delete_message('${wrong}')`)).toBe("refused");
    expect(await count("editor", `update messages set body = 'Changed' where id = '${wrong}'`)).toBe("refused");
  });
  it("refuses empty and endless messages, and saves a resent one once", async () => {
    for (const body of ["", " \n ", "x".repeat(4001)]) await expect(say("owner", body)).rejects.toMatchObject({ code: "23514" });
    await expect(say("owner", "Again", first)).rejects.toMatchObject({ code: "23505" });
  });
  it("keeps the name of someone who left, but they can't read or write", async () => {
    await as("viewer", `delete from trip_members where trip_id = '${chat}' and user_id = '${people.viewer}'`);
    expect((await as("owner", `select name, here from chat_people('${chat}') order by name`))).toEqual([{ name: "editor", here: true }, { name: "owner", here: true }, { name: "viewer", here: false }]);
    expect(await count("viewer", `select * from messages where trip_id = '${chat}'`)).toBe(0);
    await expect(say("viewer", "Still here?")).rejects.toMatchObject({ code: "42501" });
    expect(await mine("viewer")).toBeUndefined();
  });
});

describe("photos and voice messages", () => {
  const chat = id(140), other = id(141), [photo, voice, secret, unsent] = [id(151), id(152), id(153), id(154)];
  const looks = { kind: "photo", type: "image/jpeg", size: 300000, small_size: 30000, width: 1600, height: 1200 };
  const sound = { kind: "voice", type: "audio/webm", size: 60000, seconds: 12.4 };
  const add = (file: string, fields: object = looks, trip = chat) => `select new_file('${trip}', '${file}', '${JSON.stringify(fields)}')`;
  const send = (who: keyof typeof people, file: string, { trip = chat, body = "" } = {}) => `insert into messages (id, trip_id, sender_id, body, file_id) values ('${file}', '${trip}', '${people[who]}', '${body}', '${file}')`;
  const open = (files: string[], small = true) => `select * from open_files(array[${files.map((file) => `'${file}'`)}]::uuid[], ${small})`;
  const opened = async () => Number((await db.query<{ n: string }>("select coalesce(sum(bytes), 0) as n from app.traffic")).rows[0].n);

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title) values ('${chat}', '${people.owner}', 'Kep')`);
    await as("outsider", `insert into trips (id, owner_id, title) values ('${other}', '${people.outsider}', 'Other')`);
    await db.exec(`insert into trip_members values ('${chat}', '${people.viewer}', 'viewer')`);
  });
  it("lets everyone in the trip send one, and nobody else", async () => {
    await as("viewer", add(photo)); await as("viewer", add(photo));
    await as("viewer", send("viewer", photo));
    await as("owner", add(voice, sound)); await as("owner", send("owner", voice));
    for (const person of ["outsider", "visitor"] as const) expect(await count(person, add(id(159)))).toBe("refused");
    expect((await as("owner", "select * from my_chats()")).find(({ trip_id }) => trip_id === chat)).toMatchObject({ last_body: "Voice message", unread: 1 });
  });
  it("refuses other types, sizes and shapes", async () => {
    for (const change of [{ type: "image/svg+xml" }, { size: 4000001 }, { small_size: null }, { width: 0 }, { kind: "video" }, { seconds: 3 }]) expect(await count("owner", add(id(159), { ...looks, ...change })), JSON.stringify(change)).toBe("refused");
    for (const change of [{ type: "text/html" }, { seconds: 200 }, { seconds: null }, { width: 5 }]) expect(await count("owner", add(id(159), { ...sound, ...change })), JSON.stringify(change)).toBe("refused");
    expect(await count("owner", `insert into chat_files (id, trip_id, uploaded_by, kind, type, size, seconds) values ('${id(159)}', '${chat}', '${people.owner}', 'voice', 'audio/webm', 1, 1)`)).toBe("refused");
  });
  it("sends only your own file, in its own trip, once", async () => {
    await as("outsider", add(secret, looks, other));
    expect(await count("outsider", send("outsider", secret, { trip: chat }))).toBe("refused");
    expect(await count("owner", send("owner", secret))).toBe("refused");
    await as("viewer", add(unsent));
    expect(await count("owner", send("owner", unsent))).toBe("refused");
    expect(await count("viewer", send("viewer", unsent, { body: "With text" }))).toBe("refused");
    expect(await count("viewer", `insert into messages (trip_id, sender_id, body, file_id) values ('${chat}', '${people.viewer}', '', '${photo}')`)).toBe("refused");
    expect(await count("viewer", `insert into messages (trip_id, sender_id, body) values ('${chat}', '${people.viewer}', '')`)).toBe("refused");
  });
  it("opens files only for people in the trip, and counts what it gives out", async () => {
    const before = await opened();
    expect((await as("owner", open([photo, voice, secret, unsent]))).length).toBe(2);
    expect(await opened()).toBe(before + 30000 + 60000);
    await as("viewer", open([photo], false));
    expect(await opened()).toBe(before + 30000 + 60000 + 300000);
    expect(await count("outsider", open([photo, voice]))).toBe(0);
    expect(await count("outsider", `select * from chat_files where id = '${photo}'`)).toBe(0);
    expect(await count("visitor", open([photo]))).toBe(0);
    expect(await count("owner", "select * from app.traffic")).toBe("refused");
  });
  it("pauses before Neon's monthly limit stops everything", async () => {
    await db.exec("insert into app.traffic values (current_date - 20, 3999900000), (current_date - 40, 9000000000)");
    await expect(as("viewer", open([photo], false))).rejects.toMatchObject({ code: "TS400" });
    await db.exec("delete from app.traffic where day < current_date");
    expect(await count("viewer", open([photo], false))).toBe(1);
  });
  it("limits how much one person sends a day, and how much is kept", async () => {
    await db.exec(`insert into chat_files (id, trip_id, uploaded_by, kind, type, size, seconds) select gen_random_uuid(), '${chat}', '${people.owner}', 'voice', 'audio/webm', 1000, 1 from generate_series(1, 200)`);
    await expect(as("owner", add(id(159)))).rejects.toMatchObject({ code: "TS400", message: expect.stringContaining("tomorrow") });
    await db.exec(`update chat_files set created_at = now() - interval '2 days', size = 4000000 where size = 1000`);
    await as("owner", add(id(158)));
  });
  it("closes a deleted message's file at once, and clears away what nobody can open", async () => {
    await as("viewer", `select delete_message('${photo}')`);
    expect(await count("owner", open([photo]))).toBe(0);
    const unused = (await db.query<{ id: string }>("select id from chat_files where size = 4000000")).rows.length;
    expect(unused).toBe(200);
    const all = (rows: Record<string, unknown>[]) => rows.map(({ unused_files }) => unused_files);
    expect(all(await as("outsider", "select unused_files()")).length).toBe(100);
    expect(await count("visitor", "select unused_files()")).toBe("refused");
    await as("owner", `select forget_files(array['${photo}', '${voice}', '${unsent}']::uuid[])`);
    expect((await db.query<{ id: string }>(`select id from chat_files where id in ('${photo}', '${voice}', '${unsent}') order by id`)).rows.map((row) => row.id)).toEqual([voice, unsent]);
    expect(await as("viewer", `select body, file_id from messages where id = '${photo}'`)).toEqual([{ body: "", file_id: null }]);
  });
});

describe("live location", () => {
  const here = id(160), alone = id(161);
  const share = (minutes: number | null = 15, { trip = here, lat = 11.55, lng = 104.92, accuracy = 12.4 } = {}) => `select share_location('${trip}', ${lat}, ${lng}, ${accuracy}, ${minutes ?? "null"}) as ends`;
  const seen = async (who: Person) => (await as(who, `select name, lat, accuracy from trip_locations('${here}')`)).map(({ name, lat, accuracy }) => `${name} ${lat} ${accuracy}`);
  const kept = async () => (await db.query("select * from live_locations")).rows.length;

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title) values ('${here}', '${people.owner}', 'Siem Reap'), ('${alone}', '${people.owner}', 'Alone')`);
    await db.exec(`insert into trip_members values ('${here}', '${people.viewer}', 'viewer')`);
  });
  it("starts only when asked, and then keeps only the latest place", async () => {
    expect((await as("viewer", share(null)))[0].ends).toBeNull();
    expect(await kept()).toBe(0);
    expect((await as("viewer", share(60)))[0].ends).toBeInstanceOf(Date);
    await as("viewer", share(null, { lat: 11.56 }));
    expect(await seen("owner")).toEqual(["viewer 11.56 12"]);
    expect(await kept()).toBe(1);
  });
  it("shows it only to people in the trip", async () => {
    expect(await seen("outsider")).toEqual([]);
    expect(await count("visitor", `select * from trip_locations('${here}')`)).toBe("refused");
    for (const person of ["outsider", "visitor"] as const) expect(await count(person, share())).toBe("refused");
    for (const person of ["owner", "viewer", "outsider"] as const) expect(await count(person, "select * from live_locations")).toBe("refused");
  });
  it("refuses impossible places and other lengths of time", async () => {
    for (const sql of [share(15, { lat: 91 }), share(15, { lng: -181 }), share(0), share(10000), share(-15)]) expect(await count("owner", sql), sql).toBe("refused");
  });
  it("stops in one trip or everywhere, for yourself only", async () => {
    await as("owner", share()); await as("owner", share(15, { trip: alone }));
    await as("owner", `select stop_sharing('${here}')`);
    expect(await seen("viewer")).toEqual(["viewer 11.56 12"]);
    expect(await kept()).toBe(2);
    await as("owner", "select stop_sharing()");
    expect(await kept()).toBe(1);
  });
  it("ends by itself, and is then erased", async () => {
    await db.exec("update live_locations set until = now() - interval '1 second'");
    expect((await as("viewer", share(null)))[0].ends).toBeNull();
    expect(await seen("owner")).toEqual([]);
    expect(await kept()).toBe(0);
  });
  it("goes when the person leaves, even if someone else looks first", async () => {
    await as("viewer", share(480));
    await as("viewer", `delete from trip_members where trip_id = '${here}' and user_id = '${people.viewer}'`);
    await as("outsider", `select * from trip_locations('${here}')`);
    expect(await kept()).toBe(0);
    expect(await count("viewer", share(null))).toBe("refused");
  });
});

describe("notifications", () => {
  const news = id(180), day = id(181), [walk, boat] = [id(182), id(183)], [hotel, taxi] = [id(184), id(185)];
  const list = async (who: Person) => (await as(who, "select type, data, title, actor, unread, open from my_notifications()")).filter(({ title }) => ["Ratanakiri", "Banlung"].includes(String(title)));
  const said = async (who: Person) => (await list(who)).map(({ type, data, actor }) => { const { change, name } = data as Record<string, string>; return [actor, type, change, name].filter(Boolean).join(" "); });
  const clear = () => db.exec("delete from notifications");
  const spend = (expense: string, fields: object, version: number | null = null) => `select save_expense('${news}', '${expense}', ${version ?? "null"}, '${JSON.stringify({ description: "Hotel", amount: 60, currency: "USD", ...fields })}')`;
  const equal = (...who: (keyof typeof people)[]) => ({ split: { method: "equal", people: who.map((name) => people[name]) } });

  beforeAll(async () => {
    await as("owner", `insert into trips (id, owner_id, title) values ('${news}', '${people.owner}', 'Ratanakiri')`);
    await as("owner", `insert into itineraries (id, trip_id, day) values ('${day}', '${news}', '2027-02-01')`);
    await clear();
  });
  it("tells everyone when someone joins, and nobody about themselves", async () => {
    for (const who of ["editor", "viewer"] as const) {
      await as("owner", `select invite_by_email('${news}', '${who}@example.com', '${who}')`);
      const [{ token }] = (await db.query<{ token: string }>(`select token from trip_invitations where trip_id = '${news}' and email = '${who}@example.com'`)).rows;
      expect((await as(who, "select notification_count() as n"))[0].n).toBe(1);
      await as(who, `select answer_invitation(null, '${token}', true)`);
    }
    expect(await said("owner")).toEqual(["viewer joined", "editor joined"]);
    expect(await said("editor")).toEqual(["viewer joined"]);
    expect(await said("viewer")).toEqual([]);
    expect((await as("owner", "select notification_count() as n"))[0].n).toBe(2);
    await clear();
  });
  it("puts one person's plan changes together until they are read", async () => {
    const item = (item: string, title: string) => `insert into itinerary_items (id, trip_id, itinerary_id, title) values ('${item}', '${news}', '${day}', '${title}')`;
    await as("editor", item(walk, "Waterfall"));
    await as("editor", `update itinerary_items set title = 'Cha Ong Waterfall' where id = '${walk}'`);
    await as("editor", `update itinerary_items set position = 9 where id = '${walk}'`);
    expect(await said("owner")).toEqual(["editor plan added Cha Ong Waterfall"]);
    await as("editor", item(boat, "Lake"));
    const [{ data }] = await list("owner");
    expect(data).toMatchObject({ name: "Lake", items: [walk, boat] });
    expect((await list("owner")).length).toBe(1);
    await as("owner", "select read_notifications(clock_timestamp())");
    await as("editor", `update itinerary_items set deleted_at = now() where id = '${boat}'`);
    expect(await said("owner")).toEqual(["editor plan removed Lake", "editor plan added Lake"]);
    expect((await list("owner")).map(({ unread }) => unread)).toEqual([true, false]);
    expect(await said("editor")).toEqual([]);
    await clear();
  });
  it("tells only the people who share an expense, with their share", async () => {
    await as("editor", spend(hotel, { paid_by: people.owner, ...equal("owner", "editor") }));
    expect(await said("viewer")).toEqual([]);
    expect((await list("owner"))[0].data).toMatchObject({ change: "added", name: "Hotel", amount: 60, currency: "USD", share: 30, paid: true });
    await as("editor", spend(hotel, { amount: 80, ...equal("owner", "editor", "viewer") }, 1));
    expect((await list("owner")).map(({ data }) => (data as { change: string; amount: number }))).toMatchObject([{ change: "added", amount: 80 }]);
    await as("owner", "select read_notifications(clock_timestamp())");
    await as("editor", spend(hotel, { amount: 90, ...equal("owner", "editor", "viewer") }, 2));
    expect(await said("owner")).toEqual(["editor expense changed Hotel", "editor expense added Hotel"]);
    await as("editor", spend(taxi, { description: "Taxi", ...equal("owner") }));
    await as("editor", `select delete_expense('${taxi}', 1)`);
    expect(await said("owner")).toEqual(["editor expense changed Hotel", "editor expense added Hotel"]);
    await as("editor", `select delete_expense('${hotel}', 3)`);
    expect(await said("owner")).toEqual(["editor expense deleted Hotel", "editor expense added Hotel"]);
    await clear();
  });
  it("tells both people about money paid back, unless they recorded it", async () => {
    await as("editor", `select save_settlement('${news}', '${people.viewer}', '${people.owner}', 12.5, 'USD', '2027-02-02', 0)`);
    expect((await list("viewer"))[0].data).toMatchObject({ change: "added", amount: 12.5, you_paid: true, other: "owner" });
    expect((await list("owner"))[0].data).toMatchObject({ you_paid: false, other: "viewer" });
    expect(await said("editor")).toEqual([]);
    const [{ id: payment }] = await as("owner", `select id from settlements where trip_id = '${news}'`);
    await as("owner", `select delete_settlement('${payment}')`);
    expect((await said("viewer"))[0]).toBe("owner payment deleted");
    expect((await list("owner")).length).toBe(1);
    await clear();
  });
  it("tells about a new name, new dates and going public, but not small edits", async () => {
    await as("owner", `update trips set description = 'Red earth', currency = 'KHR' where id = '${news}'`);
    expect(await said("editor")).toEqual([]);
    await as("editor", `update trips set title = 'Banlung', start_date = '2027-02-01', end_date = '2027-02-04' where id = '${news}'`);
    expect((await said("owner")).sort()).toEqual(["editor dates", "editor renamed"]);
    await as("owner", `update trips set visibility = 'public' where id = '${news}'`);
    expect((await said("viewer"))[0]).toBe("owner public");
    await clear();
  });
  it("respects what a person turned off, except about their own access", async () => {
    await as("viewer", `update user_preferences set notify_trip_changes = false, notify_expenses = false where user_id = '${people.viewer}'`);
    await as("editor", `update itinerary_items set notes = 'Bring water' where id = '${walk}'`);
    await as("editor", spend(id(186), equal("viewer")));
    expect(await said("viewer")).toEqual([]);
    await as("owner", `update trip_members set role = 'editor' where trip_id = '${news}' and user_id = '${people.viewer}'`);
    expect((await list("viewer"))[0]).toMatchObject({ type: "role", data: { role: "editor" }, open: true });
    await as("viewer", `update user_preferences set notify_trip_changes = true, notify_expenses = true where user_id = '${people.viewer}'`);
    await clear();
  });
  it("shows people only their own, and lets nobody write them", async () => {
    await as("owner", `update itinerary_items set notes = 'Bring a hat' where id = '${walk}'`);
    expect(await count("outsider", "select * from notifications")).toBe(0);
    expect(await count("outsider", "select * from my_notifications()")).toBe(0);
    expect(await count("visitor", "select * from my_notifications()")).toBe("refused");
    for (const sql of [`insert into notifications (user_id, trip_id, type) values ('${people.owner}', '${news}', 'joined')`, `select app.notify('${people.owner}', '${news}', 'joined', '{}')`]) expect(await count("editor", sql)).toBe("refused");
    await as("outsider", "select read_notifications(clock_timestamp())");
    expect((await list("editor"))[0].unread).toBe(true);
  });
  it("forgets a trip's news for someone who left, and tells who was removed", async () => {
    await as("viewer", `delete from trip_members where trip_id = '${news}' and user_id = '${people.viewer}'`);
    expect(await said("viewer")).toEqual([]);
    expect(await said("owner")).toEqual(["viewer left"]);
    await as("owner", `delete from trip_members where trip_id = '${news}' and user_id = '${people.editor}'`);
    expect(await list("editor")).toMatchObject([{ type: "removed", title: "Banlung", actor: "owner", open: false }]);
    await as("owner", `update trips set title = 'Secret name' where id = '${news}'`);
    expect(await list("editor")).toMatchObject([{ title: "Banlung" }]);
    await clear();
  });
  it("tells about a deleted trip, and lets go after 90 days", async () => {
    await db.exec(`insert into trip_members values ('${news}', '${people.editor}', 'editor')`);
    await as("owner", `update trips set title = 'Banlung' where id = '${news}'`);
    await as("owner", `update trips set deleted_at = now() where id = '${news}'`);
    expect((await list("editor"))[0]).toMatchObject({ type: "deleted", title: "Banlung", open: false });
    await db.exec("update notifications set created_at = now() - interval '91 days'");
    await as("editor", "select read_notifications(now())");
    expect(await list("editor")).toEqual([]);
  });
});

describe("public trips", () => {
  const [shown, hidden, own] = [id(300), id(301), id(302)], [d1, d3] = [id(303), id(304)], [museum, hotel, bus] = [id(305), id(306), id(307)], town = id(308);
  const open = async (who: Person, trip: string) => (await as(who, `select open_public_trip('${trip}') as trip`))[0].trip as Record<string, unknown> | null;
  const explore = async (who: Person, args = "") => (await as(who, `select explore_trips(${args}) as trip`)).map(({ trip }) => (trip as { title: string }).title).filter((title) => title.startsWith("P-"));

  beforeAll(async () => {
    await as("editor", `insert into trips (id, owner_id, title, description, country_code, start_date, end_date, visibility, show_plan) values ('${shown}', '${people.editor}', 'P-Hue and Hoi An', 'Slow and green', 'VN', '2027-03-01', '2027-03-04', 'public', true), ('${hidden}', '${people.editor}', 'P-Dalat', null, 'VN', '2027-04-01', '2027-04-02', 'public', false), ('${own}', '${people.editor}', 'P-Private', null, 'VN', null, null, 'private', true)`);
    for (const [trip, place] of [[shown, town], [hidden, id(309)]]) await as("editor", `insert into destinations (id, trip_id, name, country_code, address) values ('${place}', '${trip}', 'Lang Co', 'VN', '12 Secret Street')`);
    await as("editor", `insert into itineraries (id, trip_id, day) values ('${d1}', '${shown}', '2027-03-01'), ('${d3}', '${shown}', '2027-03-03')`);
    await as("editor", `insert into itinerary_items (id, trip_id, itinerary_id, destination_id, category, title, description, notes, location, start_time, estimated_cost, estimated_currency, booked) values
      ('${museum}', '${shown}', '${d1}', '${town}', 'attraction', 'Citadel', 'Go early', 'Ask for cousin Linh', 'Le Loi', '08:00', 9.5, 'USD', true), ('${hotel}', '${shown}', '${d3}', null, 'accommodation', 'Riverside', 'Room 204', null, '5 River Road', '14:00', null, null, null),
      ('${bus}', '${shown}', '${d3}', null, 'transportation', 'To the beach', null, null, null, '09:00', null, null, null)`);
    await as("editor", `insert into transportation (item_id, mode, from_place, to_place, service_number, booking_reference) values ('${bus}', 'bus', 'Hue', 'Lang Co', 'SV-77', 'BOOKING-1')`);
    await as("editor", `insert into activities (item_id, booking_reference, phone) values ('${museum}', 'BOOKING-2', '+84 1234')`);
    await db.exec(`insert into trip_members values ('${shown}', '${people.viewer}', 'viewer')`);
    await as("editor", `select save_expense('${shown}', '${id(310)}', null, '{"description":"Secret dinner","amount":77,"currency":"USD"}')`);
  });
  it("shows strangers the plan only when the owner chose to", async () => {
    for (const who of ["visitor", "outsider"] as const) {
      const trip = (await open(who, shown))!;
      expect(Object.keys(trip).sort()).toEqual(["copies", "country_code", "cover_file", "cover_photo", "description", "destinations", "end_date", "id", "items", "show_plan", "start_date", "title", "traveller", "traveller_id"]);
      expect(trip.items).toMatchObject([{ day: 1, title: "Citadel", place: "Lang Co", location: "Le Loi", description: "Go early" }, { day: 3 }, { day: 3 }]);
      expect(trip.items).toContainEqual(expect.objectContaining({ title: "To the beach", mode: "bus", from_place: "Hue", to_place: "Lang Co" }));
      expect(await open(who, hidden)).toMatchObject({ title: "P-Dalat", items: [], destinations: [] });
      expect(await open(who, own)).toBeNull();
    }
  });
  it("never gives away notes, money, bookings, people or the address where they slept", async () => {
    const all = JSON.stringify([await open("visitor", shown), await as("visitor", "select explore_trips()"), await as("visitor", `select open_traveller('${people.editor}')`)]);
    for (const secret of ["Linh", "9.5", "booked", "BOOKING", "SV-77", "1234", "Secret", "77", "Room 204", "River Road", "viewer", people.viewer, "P-Private"]) expect(all, secret).not.toContain(secret);
  });
  it("finds trips by words and country, but not by places that are hidden", async () => {
    expect((await explore("visitor")).sort()).toEqual(["P-Dalat", "P-Hue and Hoi An"]);
    expect(await explore("visitor", "'hoi an'")).toEqual(["P-Hue and Hoi An"]);
    expect(await explore("visitor", "'lang co'")).toEqual(["P-Hue and Hoi An"]);
    expect(await explore("visitor", "'100%'")).toEqual([]);
    expect((await explore("visitor", "null, 'VN'")).length).toBe(2);
    expect(await explore("visitor", "null, 'JP'")).toEqual([]);
    expect(await as("visitor", "select * from explore_countries()")).toContainEqual({ country_code: "VN", trips: 2 });
  });
  it("copies the public part into a private trip, on other dates", async () => {
    const copy = id(320);
    await as("outsider", `select copy_trip('${shown}', '${copy}', '2028-01-10')`);
    await as("outsider", `select copy_trip('${shown}', '${copy}', '2028-01-10')`);
    const [trip] = await as("outsider", `select title, visibility, show_plan, start_date::text as s, end_date::text as e, description from trips where id = '${copy}'`);
    expect(trip).toEqual({ title: "P-Hue and Hoi An", visibility: "private", show_plan: false, s: "2028-01-10", e: "2028-01-13", description: 'Based on "P-Hue and Hoi An" by editor.' });
    const items = await as("outsider", `select i.title, y.day::text as day, i.notes, i.location, i.estimated_cost, i.booked, d.name, d.trip_id from itinerary_items i join itineraries y on y.id = i.itinerary_id left join destinations d on d.id = i.destination_id where i.trip_id = '${copy}' order by i.title`);
    expect(items).toEqual([{ title: "Citadel", day: "2028-01-10", notes: null, location: "Le Loi", estimated_cost: null, booked: null, name: "Lang Co", trip_id: copy }, { title: "Riverside", day: "2028-01-12", notes: null, location: null, estimated_cost: null, booked: null, name: null, trip_id: null }, { title: "To the beach", day: "2028-01-12", notes: null, location: null, estimated_cost: null, booked: null, name: null, trip_id: null }]);
    expect(await as("outsider", `select t.mode, t.to_place, t.service_number, t.booking_reference from transportation t join itinerary_items i on i.id = t.item_id where i.trip_id = '${copy}'`)).toEqual([{ mode: "bus", to_place: "Lang Co", service_number: null, booking_reference: null }]);
    expect((await open("visitor", shown))!.copies).toBe(1);
    expect(await explore("visitor", "null, null, true")).toEqual(["P-Hue and Hoi An", "P-Dalat"]);
    await as("outsider", `select copy_trip('${hidden}', '${id(321)}', '2028-02-01')`);
    expect(await count("outsider", `select * from destinations where trip_id = '${id(321)}'`)).toBe(0);
  });
  it("copies only public trips, and only for signed-in people", async () => {
    await expect(as("outsider", `select copy_trip('${own}', '${id(322)}', '2028-01-01')`)).rejects.toMatchObject({ code: "TS400" });
    await expect(as("outsider", `select copy_trip('${shown}', '${id(322)}', null)`)).rejects.toMatchObject({ code: "TS400" });
    expect(await count("visitor", `select copy_trip('${shown}', '${id(322)}', '2028-01-01')`)).toBe("refused");
    expect(await count("outsider", `select copy_trip('${shown}', '${trip}', '2028-01-01')`)).toBe("refused");
  });
  it("lets only the owner decide about the plan", async () => {
    await db.exec(`update trip_members set role = 'editor' where trip_id = '${shown}'`);
    expect(await count("viewer", `update trips set show_plan = false where id = '${shown}'`)).toBe("refused");
    expect(await count("editor", `update trips set show_plan = false where id = '${shown}'`)).toBe(1);
    expect(await open("visitor", shown)).toMatchObject({ items: [], destinations: [] });
  });
  it("has a page for a traveller only while they have a public trip", async () => {
    const page = async (person: string) => (await as("visitor", `select open_traveller('${person}') as page`))[0]?.page ?? null;
    expect(await page(people.editor)).toMatchObject({ name: "editor", trips: expect.arrayContaining([expect.objectContaining({ title: "P-Dalat" })]) });
    expect(await page(people.viewer)).toBeNull();
    await as("editor", `update trips set visibility = 'private' where owner_id = '${people.editor}'`);
    expect(await page(people.editor)).toBeNull();
    expect(await open("visitor", shown)).toBeNull();
    expect(await explore("visitor")).toEqual([]);
  });
  it("takes reports from signed-in people, and shows them to nobody", async () => {
    await as("editor", `update trips set visibility = 'public' where id = '${shown}'`);
    await as("outsider", `select report_trip('${shown}', 'spam', ' ')`);
    await as("outsider", `select report_trip('${shown}', 'private', 'My address')`);
    expect((await db.query(`select reason, note from trip_reports where trip_id = '${shown}'`)).rows).toEqual([{ reason: "private", note: "My address" }]);
    for (const sql of [`select report_trip('${own}', 'spam', null)`, `select report_trip('${shown}', 'boring', null)`, "select * from trip_reports", "select * from trip_copies"]) expect(await count("outsider", sql), sql).toBe("refused");
    expect(await count("visitor", `select report_trip('${shown}', 'spam', null)`)).toBe("refused");
  });
});

describe("trip covers", () => {
  const [mine, other] = [id(400), id(401)], [picture, second, voice] = [id(402), id(403), id(404)];
  const photo = { file: "41/Angkor_Wat.jpg", place: "Angkor Wat", by: "Someone", licence: "CC BY-SA 4.0", width: 2000 };
  const choose = (value: object) => `update trips set cover_file = null, cover_photo = '${JSON.stringify(value)}' where id = '${mine}'`;
  const use = (file: string, trip = mine) => `update trips set cover_photo = null, cover_file = '${file}' where id = '${trip}'`;
  const open = (file: string) => `select * from open_files(array['${file}']::uuid[], true)`;
  const add = (file: string, fields: object) => `select new_file('${mine}', '${file}', '${JSON.stringify(fields)}')`;
  const looks = { kind: "photo", type: "image/jpeg", size: 1000, small_size: 100, width: 10, height: 10 };

  beforeAll(async () => {
    for (const trip of [mine, other]) await as("editor", `insert into trips (id, owner_id, title) values ('${trip}', '${people.editor}', 'Covered')`);
    await db.exec(`insert into trip_members values ('${mine}', '${people.owner}', 'editor'), ('${mine}', '${people.viewer}', 'viewer')`);
    await as("editor", add(picture, looks));
    await as("owner", add(second, looks));
    await as("editor", add(voice, { kind: "voice", type: "audio/mp4", size: 1000, seconds: 3 }));
  });
  it("can be a free photo, with its maker and licence, and nothing else", async () => {
    expect(await count("editor", choose(photo))).toBe(1);
    expect(await count("owner", choose(photo))).toBe(1);
    expect(await count("viewer", choose(photo))).toBe(0);
    for (const change of [{ file: "https://evil.test/x.jpg" }, { file: "41/../../x.jpg" }, { file: "41/x.jpg?y" }, { by: " " }, { licence: "All rights reserved" }, { licence: "CC BY-NC 4.0" }, { width: "2000" }, { extra: 1 }, { place: null }])
      await expect(as("editor", choose({ ...photo, ...change })), JSON.stringify(change)).rejects.toMatchObject({ code: "23514" });
  });
  it("can be any of Tosder's own photos", async () => {
    const refused = [];
    for (const { file, place, by, licence, width } of photos) if (!(await db.query<{ ok: boolean }>("select app.is_photo($1) as ok", [{ file, place, by, licence, width }])).rows[0].ok) refused.push(place);
    expect(refused).toEqual([]);
  });
  it("can be a picture its owner or an editor uploaded to this trip", async () => {
    expect(await count("editor", use(picture))).toBe(1);
    for (const [person, file, trip] of [["editor", second, mine], ["editor", voice, mine], ["editor", picture, other], ["owner", picture, other]] as const) expect(await count(person, use(file, trip)), `${person} ${file}`).not.toBe(1);
    await expect(as("editor", `update trips set cover_photo = '${JSON.stringify(photo)}' where id = '${mine}'`)).rejects.toMatchObject({ code: "23514" });
    // Someone else may still edit the trip.
    expect(await count("owner", `update trips set description = 'New' where id = '${mine}'`)).toBe(1);
  });
  it("opens for people in the trip, and for everyone only while it is public", async () => {
    expect(await count("viewer", open(picture))).toBe(1);
    expect(await count("viewer", open(second))).toBe(0);
    for (const person of ["outsider", "visitor"] as const) expect(await count(person, open(picture))).toBe(0);
    await as("editor", `update trips set visibility = 'public' where id = '${mine}'`);
    for (const person of ["outsider", "visitor"] as const) expect(await count(person, open(picture))).toBe(1);
    expect((await as("visitor", `select open_public_trip('${mine}') as trip`))[0].trip).toMatchObject({ cover_file: picture, cover_photo: null });
    expect(await count("visitor", `select * from chat_files`)).toBe("refused");
    expect(await count("visitor", `select new_file('${mine}', '${id(405)}', '${JSON.stringify(looks)}')`)).toBe("refused");
  });
  it("gives visitors only a part of the monthly limit", async () => {
    await db.exec("update app.traffic set visitors = 1000000000 where day = current_date");
    expect(await count("visitor", open(picture))).toBe(0);
    expect(await count("viewer", open(picture))).toBe(1);
    await db.exec("update app.traffic set visitors = 0");
  });
  it("is kept while it is used, and cleared away after", async () => {
    await db.exec(`update chat_files set created_at = now() - interval '2 days' where trip_id = '${mine}'`);
    const unused = async () => (await db.query<{ id: string }>(`select id from chat_files where trip_id = '${mine}' and app.is_unused(id)`)).rows.map((row) => row.id);
    expect(await unused()).not.toContain(picture);
    expect(await unused()).toContain(second);
    await as("editor", choose(photo));
    expect(await unused()).toContain(picture);
    expect(await count("visitor", open(picture))).toBe(0);
    await as("editor", `update trips set visibility = 'private' where id = '${mine}'`);
  });
});

describe("group trips", () => {
  const group = id(95);
  const confirm = (person: keyof typeof people, yes = true) => db.query(`update neon_auth."user" set "emailVerified" = $1 where id = $2`, [yes, people[person]]);
  const members = async () => (await as("owner", `select user_id, role from trip_members where trip_id = '${group}' order by user_id`)).map((row) => `${Object.keys(people)[Object.values(people).indexOf(String(row.user_id))]} ${row.role}`);
  const secret = async (kind: string) => String((await as("owner", `select token from trip_invitations where trip_id = '${group}' and kind = '${kind}' and status = 'pending'`))[0]?.token);
  const see = async (person: Person, code: string) => (await as(person, `select see_invitation('${code}') as card`))[0].card as Record<string, unknown>;
  const mine = async (person: Person) => (await as(person, "select my_invitations() as list"))[0].list as { waiting: number; invitations: { id: string; title: string }[] };
  const answer = (person: Person, code: string, accept = true) => as(person, `select answer_invitation(null, '${code}', ${accept})`);
  const invite = (person: Person, address: string, role = "editor") => as(person, `select invite_by_email('${group}', '${address}', '${role}')`);
  beforeAll(async () => { await as("owner", `insert into trips (id, owner_id, title, country_code) values ('${group}', app.me(), 'Laos', 'LA')`); });

  it("lets only the owner invite, and explains addresses that can't be invited", async () => {
    for (const person of ["editor", "outsider", "visitor"] as const) await expect(invite(person, "a@example.com")).rejects.toThrow();
    await expect(invite("owner", "not an address")).rejects.toMatchObject({ code: "TS400" });
    await expect(invite("owner", " Owner@Example.com ")).rejects.toThrow("your own email");
  });
  it("keeps an emailed invitation for its own address", async () => {
    await invite("owner", " Editor@Example.com ");
    const old = await secret("email");
    await invite("owner", "editor@example.com");
    const code = await secret("email");
    expect(await see("editor", old)).toEqual({ state: "closed" });
    expect(await see("visitor", code)).toMatchObject({ state: "open", title: "Laos", inviter: "owner", email: "e•••@example.com" });
    expect(await see("outsider", code)).toMatchObject({ state: "other_email" });
    await expect(answer("outsider", code)).rejects.toThrow("another email address");
    await expect(answer("visitor", code)).rejects.toThrow();
    await answer("editor", code);
    expect(await members()).toEqual(["editor editor"]);
    expect(await see("editor", code)).toMatchObject({ state: "joined", trip_id: group });
    expect(await see("outsider", code)).toEqual({ state: "closed" });
    await expect(invite("owner", "editor@example.com")).rejects.toThrow("already in this trip");
  });
  it("shows an invitation inside Tosder only once the address is confirmed", async () => {
    await invite("owner", "viewer@example.com", "viewer");
    expect(await mine("viewer")).toEqual({ waiting: 1, invitations: [] });
    expect(await mine("outsider")).toEqual({ waiting: 0, invitations: [] });
    const [{ id: invitation }] = await as("owner", `select id from trip_invitations where trip_id = '${group}' and status = 'pending'`);
    await expect(as("viewer", `select answer_invitation('${invitation}', null, true)`)).rejects.toThrow("no longer works");
    await confirm("viewer");
    expect((await mine("viewer")).invitations).toMatchObject([{ id: invitation, title: "Laos" }]);
    await as("viewer", `select answer_invitation('${invitation}', null, false)`);
    expect(await mine("viewer")).toEqual({ waiting: 0, invitations: [] });
    expect(await members()).toEqual(["editor editor"]);
    await confirm("viewer", false);
  });
  it("opens a join link only when the trip isn't private, with one link at a time", async () => {
    const make = (person: Person, role: string) => as(person, `select make_join_link('${group}', '${role}')`);
    await expect(make("owner", "viewer")).rejects.toThrow("Invite Only");
    await as("owner", `update trips set visibility = 'invite_only' where id = '${group}'`);
    await expect(make("editor", "viewer")).rejects.toThrow();
    await make("owner", "editor");
    const old = await secret("link");
    await make("owner", "viewer");
    const code = await secret("link");
    await expect(answer("viewer", old)).rejects.toThrow("no longer works");
    await answer("viewer", code);
    await answer("outsider", code);
    await answer("owner", code);
    expect(await members()).toEqual(["editor editor", "viewer viewer", "outsider viewer"]);
    await as("owner", `update trips set visibility = 'private' where id = '${group}'`);
    expect(await secret("link")).toBe("undefined");
  });
  it("doesn't let a removed person use the join link again, but keeps it when someone leaves", async () => {
    await as("owner", `update trips set visibility = 'invite_only' where id = '${group}'`);
    await as("owner", `select make_join_link('${group}', 'viewer')`);
    const code = await secret("link");
    await as("viewer", `delete from trip_members where trip_id = '${group}' and user_id = app.me()`);
    expect(await secret("link")).toBe(code);
    expect(await count("viewer", `delete from trip_members where trip_id = '${group}'`)).toBe(0);
    await as("owner", `delete from trip_members where trip_id = '${group}' and user_id = '${people.outsider}'`);
    await expect(answer("outsider", code)).rejects.toThrow("no longer works");
    expect(await members()).toEqual(["editor editor"]);
  });
  it("lets the owner cancel, and closes everything when time runs out or the trip is deleted", async () => {
    await invite("owner", "outsider@example.com");
    const code = await secret("email");
    const cancel = `select cancel_invitation(id) from trip_invitations where token = '${code}'`;
    await as("editor", cancel);
    await db.exec(`update trip_invitations set expires_at = now() where token = '${code}'`);
    expect(await see("outsider", code)).toEqual({ state: "closed" });
    await db.exec(`update trip_invitations set expires_at = now() + interval '1 day' where token = '${code}'`);
    expect(await see("outsider", code)).toMatchObject({ state: "open" });
    await as("owner", cancel);
    expect(await see("outsider", code)).toEqual({ state: "closed" });
    await invite("owner", "outsider@example.com");
    const last = await secret("email");
    await as("owner", `update trips set deleted_at = now() where id = '${group}'`);
    expect(await see("outsider", last)).toEqual({ state: "closed" });
    await expect(answer("outsider", last)).rejects.toThrow("no longer works");
  });
});

describe("importing a trip", () => {
  const plan = (n: number, more: object = {}) => ({
    id: id(n), title: "Krakow", description: null, country_code: "PL", start_date: "2026-05-05", end_date: "2026-05-06", currency: "EUR", budgets: { total: 600 },
    destinations: [{ id: id(n + 1), name: "Krakow", country_code: "PL" }], rates: [{ from_currency: "USD", to_currency: "EUR", rate: 0.84 }],
    items: [
      { id: id(n + 2), day: "2026-05-05", details: {}, fields: { title: "Castle", category: "attraction", start_time: "12:00", destination_id: id(n + 1) } },
      { id: id(n + 3), day: "2026-05-05", details: { mode: "flight" }, fields: { title: "Flight", category: "transportation", start_time: "09:40", estimated_cost: 44, estimated_currency: "EUR", booked: true } }],
    expenses: [{ id: id(n + 4), description: "Flight", amount: 87, currency: "USD", item_id: id(n + 3) }], ...more });
  const run = (value: object) => `select import_trip('${JSON.stringify(value)}')`;

  it("saves everything as one private trip of the person importing", async () => {
    await as("editor", run(plan(200)));
    expect(await as("editor", `select owner_id, visibility, currency from trips where id = '${id(200)}'`)).toEqual([{ owner_id: people.editor, visibility: "private", currency: "EUR" }]);
    expect((await as("editor", `select title from itinerary_items where trip_id = '${id(200)}' order by position`)).map((row) => row.title)).toEqual(["Flight", "Castle"]);
    expect(await as("editor", `select e.amount, c.user_id from expenses e join expense_contributions c on c.expense_id = e.id where e.trip_id = '${id(200)}'`)).toEqual([{ amount: "87.00", user_id: people.editor }]);
    expect(await count("outsider", `select * from trips where id = '${id(200)}'`)).toBe(0);
  });
  it("saves nothing when one part is wrong, sent twice, or sent by a visitor", async () => {
    await expect(as("editor", run(plan(200)))).rejects.toMatchObject({ code: "23505" });
    const broken = plan(210);
    broken.expenses[0].amount = -1;
    expect(await count("editor", run(broken))).toBe("refused");
    expect(await count("visitor", run(plan(220)))).toBe("refused");
    expect((await db.query(`select 1 from trips where id in ('${id(210)}', '${id(220)}')`)).rows).toEqual([]);
  });
});

describe("data rules", () => {
  it("never relies on Neon's faulty auth.uid()", async () => {
    const { rows } = await db.query(`select proname as name from pg_proc where pronamespace in ('app'::regnamespace, 'public'::regnamespace) and prosrc like '%auth.u%'
      union all select policyname from pg_policies where concat(qual, with_check) like '%auth.u%'`);
    expect(rows).toEqual([]);
  });
  const fails = (sql: string, text: string) => expect(db.exec(sql).catch(async (e) => { await db.exec("rollback"); throw e; })).rejects.toThrow(text);
  it("has row rules on every table", async () => {
    const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });
  it("rejects bad dates, mixed trips and public documents", async () => {
    await fails(`update trips set start_date = '2027-02-10', end_date = '2027-02-01' where id = '${trip}'`, "trips_dates_ordered");
    await fails(`insert into itinerary_items (trip_id, itinerary_id, title) values ('${published}', '${day}', 'x')`, "item_day_same_trip");
    await fails(`insert into trip_media (trip_id, kind, storage_key, is_public) values ('${trip}', 'document', 'k', true)`, "documents_private");
  });
  it("rejects an expense that is one cent off", async () => {
    await fails(`update expense_contributions set owed_amount = 15 where expense_id = '${expense}' and user_id = '${people.owner}'`, "does not balance");
    await fails(`insert into expenses (trip_id, description, amount, paid_on, created_by) values ('${trip}', 'x', 5, '2027-01-01', '${people.owner}')`, "does not balance");
  });
  it("raises the version on each edit", async () => {
    const before = await db.query<{ version: number }>(`select version from itineraries where id = '${day}'`);
    const after = await db.query<{ version: number }>(`update itineraries set title = 'Day 1' where id = '${day}' returning version`);
    expect(after.rows[0].version).toBe(before.rows[0].version + 1);
  });
});
