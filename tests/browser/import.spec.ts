import { expect, test } from "@playwright/test";

test("importing trips from Excel", async ({ page }, info) => {
  page.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
  page.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  const mark = `${info.project.name}-${Date.now()}`;
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const card = (name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, level: 2 }) });
  const choose = () => page.getByLabel(/Choose an(other| Excel) file/).setInputFiles("tests/browser/files/trips.xlsx");

  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Dara Test");
  await page.getByLabel("Email").fill(`ci-import-${mark}@example.com`);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button("Create account").click();
  await expect(page.getByRole("heading", { name: "Hello, Dara" })).toBeVisible();
  await page.goto("trips/");
  await page.getByRole("link", { name: "Import from Excel" }).click();
  const template = await page.request.get(await page.getByRole("link", { name: "Download the template" }).evaluate((link: HTMLAnchorElement) => link.href));
  expect(template.ok()).toBe(true);

  // Not every file can be read.
  await page.getByLabel("Choose an Excel file").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") });
  await expect(page.getByRole("alert").filter({ hasText: "ends in .xlsx" })).toBeVisible();

  // The preview: a complete trip, one without a date, and one with a mistake.
  await choose();
  await expect(card("Alps by train")).toContainText("2 activities, €300.00 budget, 1 expense");
  await expect(card("Alps by train")).toContainText("6 – 8 May 2030 · Germany, Austria");
  await card("Alps by train").getByText("See 2 activities").click();
  await expect(card("Alps by train")).toContainText("22:00 – 06:00 next day");
  await expect(card("Broken trip")).toContainText('Activities, row 5: "next week" isn\'t a date');
  await expect(card("Broken trip").getByRole("checkbox")).toBeDisabled();
  await button("Import 2 trips").click();
  await expect(page.getByRole("alert").filter({ hasText: "Add a date for Day out, or untick it." })).toBeVisible();
  await card("Day out").getByLabel("When was this trip?").fill("2030-06-01");
  await button("Import 2 trips").click();
  await expect(page.getByText("2 trips are in Tosder now.")).toBeVisible();

  // Everything arrived in its place.
  await card("Alps by train").getByRole("link", { name: "Open trip" }).click();
  await expect(page.getByText("Private", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Budget" })).toContainText("€260.00 left");
  await expect(page.getByRole("region", { name: "Destinations" }).getByRole("heading", { level: 3 })).toHaveText(["Munich", "Innsbruck"]);
  await page.getByRole("link", { name: "Daily plan", exact: true }).click();
  await expect(page.getByRole("region", { name: /Monday 6 May/ })).toContainText("Train, Berlin → Munich");
  await expect(page.getByRole("region", { name: /Tuesday 7 May/ })).toContainText("Getting there: Cable car or lift");

  // Choosing the same file again warns, and nothing is ticked by itself.
  await page.goto("trips/import/");
  await choose();
  await expect(card("Alps by train")).toContainText("You already have a trip with this name and date.");
  await expect(card("Alps by train").getByRole("checkbox")).not.toBeChecked();
  await expect(card("Day out")).toContainText("You already have a trip with this name.");
  await expect(page.getByRole("button", { name: /^Import \d/ })).toHaveCount(0);
});
