import { expect, type Page, test } from "@playwright/test";

test("people hear about what others change in their trips", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name.replace(" ", "-")}-${Date.now()}`;
  const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
  const bell = (on: Page, count?: number) => on.getByRole("link", { name: count ? new RegExp(`^Notifications ?\\(${count} new\\)$`) : /^Notifications$/ });
  const row = (on: Page, text: string) => on.getByRole("listitem").filter({ hasText: text });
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
  await signUp(page, "Bopha", `ci-news-${mark}@example.com`);
  await expect(page.getByRole("heading", { name: "Hello, Bopha" })).toBeVisible();
  await page.goto("notifications/");
  await expect(page.getByRole("heading", { name: "No notifications yet" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("News test");
  await button(page, "Create trip").click();
  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByLabel("Their email").fill(`ci-reader-${mark}@example.com`);
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ci-reader-${mark}@example.com`).inputValue();

  // The friend signs up without the link, and the bell already shows the invitation.
  const friend = await (await browser.newContext({ ...info.project.use })).newPage();
  await quiet(friend);
  await friend.goto("sign-up/");
  await signUp(friend, "Dara", `ci-reader-${mark}@example.com`);
  await expect(bell(friend, 1)).toBeVisible();
  await bell(friend, 1).click();
  await expect(friend.getByText("Someone invited you to a trip.")).toBeVisible();
  await friend.goto(link);
  await button(friend, "Join trip").click();
  await expect(friend.getByRole("heading", { level: 1, name: "News test" })).toBeVisible();
  await expect(bell(friend)).toBeVisible();

  // She hears that he joined. Reading it clears the bell, and it stays in the list.
  await page.goto("dashboard/");
  await expect(bell(page, 1)).toBeVisible();
  await expect(row(page, "Dara joined News test.")).toBeVisible();
  await bell(page, 1).click();
  await expect(row(page, "New: Dara joined News test.")).toBeVisible();
  await expect(bell(page)).toBeVisible();

  // He adds an expense they share, and writes to her. The open page shows both by itself.
  await friend.getByRole("link", { name: "Budget", exact: true }).click();
  await button(friend, "Add expense").click();
  await friend.getByLabel("What did you pay for?").fill("Boat");
  await friend.getByLabel("Amount").fill("30");
  await friend.getByRole("region", { name: "Expenses" }).locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(friend.getByRole("heading", { name: "Boat" })).toBeVisible();
  await expect(row(page, "Dara added Boat in News test.")).toContainText("$30.00. Your share is $15.00.");
  await friend.getByRole("link", { name: "Overview" }).click();
  await friend.getByRole("link", { name: "Chat", exact: true }).and(friend.locator(".btn")).click();
  await friend.getByRole("textbox", { name: "Message" }).fill("See you soon");
  await button(friend, "Send").click();
  await expect(friend.getByText("Sending…")).toHaveCount(0);
  await page.reload();
  await expect(row(page, "1 new message in News test")).toBeVisible();
  await expect(row(page, "Dara added Boat in News test.")).not.toContainText("New:");
  await page.getByRole("link", { name: "Dara added Boat in News test." }).click();
  await expect(page.getByRole("region", { name: "Who owes whom" })).toContainText("You owe Dara");

  // She turns expenses off, changes the dates, and he hears about the dates only.
  await page.goto("settings/");
  const choice = page.getByRole("checkbox", { name: /^Expenses/ });
  await expect(choice).toBeChecked();
  await choice.uncheck();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(choice).not.toBeChecked();
  await page.goto("trips/");
  await page.getByRole("link", { name: "News test" }).click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Leave", { exact: true }).fill("2027-02-01");
  await page.getByLabel("Return", { exact: true }).fill("2027-02-04");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "News test" })).toBeVisible();
  await friend.goto("notifications/");
  await expect(row(friend, "Bopha changed the dates of News test.")).toContainText("1 – 4 Feb 2027");

  // Removed, he is told, and the rest of that trip's news is gone.
  await page.getByRole("link", { name: "People", exact: true }).click();
  await button(page, "Remove Dara").click();
  await button(page, "Remove").click();
  await expect(row(friend, "Bopha removed you from News test.")).toBeVisible();
  await expect(row(friend, "Bopha changed the dates")).toHaveCount(0);
});
