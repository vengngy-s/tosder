import { expect, type Page, test } from "@playwright/test";

test("friends split what a trip costs and pay each other back", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name.replace(" ", "-")}-${Date.now()}`;
  const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
  const owes = (on: Page) => on.getByRole("region", { name: "Who owes whom" });
  const expenses = (on: Page) => on.getByRole("region", { name: "Expenses" });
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

  await quiet(page);
  await page.goto("sign-up/");
  await signUp(page, "Bopha", `ci-split-${mark}@example.com`);
  await expect(page.getByRole("heading", { name: "Hello, Bopha" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Split test");
  await button(page, "Create trip").click();

  // Alone, there is nothing to split.
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await button(page, "Add expense").click();
  await page.getByLabel("What did you pay for?").fill("Visa");
  await page.getByLabel("Amount").fill("40");
  await expect(page.getByLabel("Who paid?")).toHaveCount(0);
  await expenses(page).locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("heading", { name: "Visa" })).toBeVisible();
  await expect(owes(page)).toHaveCount(0);

  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByLabel("Their email").fill(`ci-payer-${mark}@example.com`);
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ci-payer-${mark}@example.com`).inputValue();
  const friend = await (await browser.newContext({ ...info.project.use })).newPage();
  await quiet(friend);
  await friend.goto(link);
  await friend.getByRole("link", { name: "Create an account" }).click();
  await signUp(friend, "Dara", `ci-payer-${mark}@example.com`);
  await button(friend, "Join trip").click();
  await expect(friend.getByRole("heading", { level: 1, name: "Split test" })).toBeVisible();

  // What she paid before he joined stays hers. A new expense is for everyone, equally.
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await expect(owes(page)).toContainText("Everyone is even.");
  await expect(expenses(page)).toContainText("You paid, for yourself only");
  await button(page, "Add expense").click();
  await page.getByLabel("What did you pay for?").fill("Hotel");
  await page.getByLabel("Amount").fill("60");
  await expect(page.getByText("$30.00 each")).toBeVisible();
  await expenses(page).locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(owes(page)).toContainText("Dara owes you");
  await expect(owes(page)).toContainText("$30.00");
  await expect(expenses(page)).toContainText("You paid, split between 2 people, your share is $30.00");

  // He adds one with exact amounts, which must add up.
  await friend.getByRole("link", { name: "Budget", exact: true }).click();
  await expect(owes(friend)).toContainText("You owe Bopha");
  await button(friend, "Add expense").click();
  await friend.getByLabel("What did you pay for?").fill("Boat");
  await friend.getByLabel("Amount").fill("20.01");
  await button(friend, "Exact amounts").click();
  await expect(friend.getByText("All shared")).toBeVisible();
  await friend.getByLabel("Share of Bopha").fill("12.50");
  await friend.getByLabel("Share of Dara (you)").fill("5");
  await expect(friend.getByText("$2.51 left to share")).toBeVisible();
  await expenses(friend).locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(friend.getByRole("alert").filter({ hasText: "The shares must add up to $20.01." })).toBeVisible();
  await friend.getByLabel("Share of Dara (you)").fill("7.51");
  await expenses(friend).locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(owes(friend)).toContainText("$17.50");

  // Changing one, then paying back in two parts.
  await button(friend, "Edit Boat").click();
  await expect(friend.getByLabel("Share of Bopha")).toHaveValue("12.5");
  await button(friend, "Equally").click();
  await friend.getByRole("checkbox", { name: "Bopha" }).uncheck();
  await button(friend, "Save expense").click();
  await expect(owes(friend).getByRole("listitem").first()).toContainText("$30.00");
  await button(friend, "Record payment from you to Bopha").click();
  await friend.getByLabel("Amount in USD").fill("10");
  await button(friend, "Save payment").click();
  await expect(owes(friend).getByRole("listitem").first()).toContainText("$20.00");
  await page.reload();
  await button(page, "Record payment from Dara to you").click();
  await button(page, "Save payment").click();
  await expect(owes(page)).toContainText("Everyone is even.");
  await button(page, "Delete payment from Dara to you").last().click();
  await button(page, "Delete").click();
  await expect(owes(page).getByRole("listitem").first()).toContainText("$10.00");
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("region", { name: "Budget" })).toContainText("You get back $10.00");

  // When he leaves, what he owes stays.
  await page.getByRole("link", { name: "People", exact: true }).click();
  await button(page, "Remove Dara").click();
  await button(page, "Remove").click();
  await expect(page.getByText("Only you, for now.")).toBeVisible();
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await expect(owes(page)).toContainText("Dara owes you");
  await expect(owes(page)).toContainText("Left the trip");
});
