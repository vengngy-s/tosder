import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

// Runs the real migrations on an in-memory Postgres. Only Neon's own parts are stand-ins.
let db: PGlite;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const people = { owner: id(1), editor: id(2), viewer: id(3), outsider: id(4), stranger: id(5) };
type Person = keyof typeof people | "visitor";
const trip = id(10), published = id(11), day = id(20), expense = id(30);

/** Runs one statement exactly as the browser would: as that person, under the row rules. */
async function as(person: Person, sql: string) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(person === "visitor" ? { role: "anonymous" } : { role: "authenticated", sub: people[person] })]);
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
    insert into trip_invitations (trip_id, invited_by, kind, token_hash, expires_at) values ('${trip}', '${people.owner}', 'link', 'secret-hash', now());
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
      `select token_hash from trip_invitations`,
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
