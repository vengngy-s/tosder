import { type Browser, expect, type Page, test } from "@playwright/test";

test("friends share a trip", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name} ${Date.now()}`;
  const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
  const heading = (on: Page, name: string) => expect(on.getByRole("heading", { name, exact: true }).first()).toBeVisible();
  const quiet = async (on: Page) => {
    await on.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: "public/icon-512.png" }));
    on.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
    on.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  };
  const signUp = async (on: Page, name: string, email: string) => {
    await on.getByLabel("Name").fill(name);
    await on.getByLabel("Email").fill(email);
    await on.getByLabel("Password").fill(crypto.randomUUID());
    await button(on, "Create account").click();
  };
  const another = async (from: Browser) => { const next = await (await from.newContext({ ...info.project.use })).newPage(); await quiet(next); return next; };
  const friendEmail = `ci-friend-${mark.replace(" ", "-")}@example.com`;

  await quiet(page);
  await page.goto("sign-up/");
  await signUp(page, "Bopha Owner", `ci-people-${mark.replace(" ", "-")}@example.com`);
  await heading(page, "Hello, Bopha");
  await page.getByRole("link", { name: "New trip" }).first().click();
  await page.getByLabel("Trip name").fill(`Laos ${mark}`);
  await page.getByLabel("Main country").selectOption({ label: "Laos" });
  await button(page, "Create trip").click();
  await heading(page, `Laos ${mark}`);
  await page.getByRole("link", { name: "People", exact: true }).click();
  await expect(page.getByText("Only you, for now.")).toBeVisible();
  await expect(page.getByText("Private trips don't have one.")).toBeVisible();
  const people = page.url();

  // An invitation for one address, opened by someone with no account yet.
  await page.getByLabel("Their email").fill(friendEmail);
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ${friendEmail}`).inputValue();
  const friend = await another(browser);
  await friend.goto(link);
  await heading(friend, "You're invited");
  await expect(friend.getByText("Bopha Owner")).toBeVisible();
  await friend.getByRole("link", { name: "Create an account" }).click();
  await signUp(friend, "Dara Friend", friendEmail);
  await button(friend, "Join trip").click();
  await expect(friend.getByRole("heading", { level: 1, name: `Laos ${mark}` })).toBeVisible();
  await expect(friend.getByRole("link", { name: "Edit", exact: true })).toBeVisible();
  await expect(button(friend, "Delete trip")).toHaveCount(0);
  const shared = friend.url();
  await friend.goto(new URL("/tosder/group-trips/", people).href);
  await expect(friend.getByRole("link", { name: `Laos ${mark}` })).toBeVisible();
  await expect(friend.getByText("2 people")).toBeVisible();

  // The owner decides what each person can do.
  await page.reload();
  await expect(page.getByText("2 people in this trip.")).toBeVisible();
  await page.getByLabel("What Dara Friend can do").selectOption({ label: "Can only view" });
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("What Dara Friend can do")).toHaveValue("viewer");
  await friend.goto(shared);
  await expect(friend.getByRole("heading", { level: 1, name: `Laos ${mark}` })).toBeVisible();
  await expect(friend.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);

  // Removing someone. An invitation seen without its link needs a confirmed email first.
  await button(page, "Remove Dara Friend").click();
  await button(page, "Remove").click();
  await expect(page.getByText("Only you, for now.")).toBeVisible();
  await friend.reload();
  await heading(friend, "Trip not found");
  await friend.goto(link);
  await heading(friend, "This invitation no longer works");
  await page.getByLabel("Their email").fill(friendEmail);
  await button(page, "Create invitation").click();
  await expect(page.getByLabel(`Link for ${friendEmail}`)).toBeVisible();
  await friend.goto(new URL("/tosder/dashboard/", people).href);
  await expect(friend.getByText("Someone invited you to a trip.")).toBeVisible();
  await expect(friend.getByText(`Laos ${mark}`)).toHaveCount(0);
  await button(page, `Cancel invitation for ${friendEmail}`).click();
  await button(page, "Cancel invitation").click();
  await expect(page.getByLabel(`Link for ${friendEmail}`)).toHaveCount(0);

  // A join link, once the trip is Invite Only.
  await page.getByRole("link", { name: "edit the trip" }).click();
  await page.getByRole("radio", { name: /^Invite Only/ }).check();
  await button(page, "Save changes").click();
  await page.getByRole("link", { name: "People", exact: true }).click();
  await button(page, "Create join link").click();
  await friend.goto(await page.getByRole("textbox", { name: "Join link" }).inputValue());
  await button(friend, "Join trip").click();
  await friend.getByRole("link", { name: "People", exact: true }).click();
  await expect(friend.getByText("2 people in this trip.")).toBeVisible();
  await expect(friend.getByRole("heading", { name: "Invite by email" })).toHaveCount(0);
  await button(friend, "Leave trip").first().click();
  await friend.getByRole("dialog").getByRole("button", { name: "Leave trip" }).click();
  await heading(friend, "No group trips yet");
  await button(page, "Turn off join link").click();
  await button(page, "Turn off").click();
  await expect(button(page, "Create join link")).toBeVisible();
});
