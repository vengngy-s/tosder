import { expect, test } from "@playwright/test";

test("planning the days of a trip", async ({ page }, info) => {
  page.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
  page.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  const mark = `${info.project.name}-${Date.now()}`;
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
  const items = page.getByRole("listitem").getByRole("heading", { level: 3 });
  const add = async (day: string, values: Record<string, string>, category?: string) => {
    await button(`Add activity on ${day}`).click();
    await page.getByLabel("Activity", { exact: true }).fill(values.name);
    if (category) await page.getByLabel("Category").selectOption({ label: category });
    for (const [label, value] of Object.entries(values)) if (label !== "name") await page.getByLabel(label, { exact: true }).fill(value);
    await button("Add activity").click();
    await expect(items.filter({ hasText: values.name })).toBeVisible();
  };

  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Dara Test");
  await page.getByLabel("Email").fill(`ci-plan-${mark}@example.com`);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button("Create account").click();
  await expect(page.getByRole("heading", { name: "Hello, Dara" })).toBeVisible();

  // A trip without dates explains what is needed.
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Plan test");
  await button("Create trip").click();
  await page.getByRole("link", { name: "Daily plan" }).click();
  await page.getByRole("link", { name: "Add dates" }).click();
  await page.getByLabel("Leave").fill("2030-05-06");
  await page.getByLabel("Return").fill("2030-05-08");
  await button("Save changes").click();
  await page.getByRole("link", { name: "Daily plan" }).click();
  await expect(page.getByText("Nothing planned.")).toHaveCount(3);

  // Activities fall into time order.
  const monday = "Monday 6 May";
  await add(monday, { name: "Dinner by the river", "Start time": "19:00" }, "Restaurant");
  await add(monday, { name: "Night bus", "Start time": "22:00", "End time": "06:00", From: "Phnom Penh", To: "Siem Reap" }, "Transportation");
  await add(monday, { name: "Royal Palace", "Start time": "09:00", "End time": "11:00", Location: "Sothearos Blvd" });
  await expect(items).toHaveText(["Royal Palace", "Dinner by the river", "Night bus"]);
  await expect(page.getByText("22:00 – 06:00 next day")).toBeVisible();
  await expect(page.getByText("Phnom Penh → Siem Reap")).toBeVisible();

  // Reorder by hand, then edit: a mistake is explained and the rest is kept.
  await button("Move Night bus earlier").click();
  await expect(items).toHaveText(["Royal Palace", "Night bus", "Dinner by the river"]);
  await button("Edit Royal Palace").click();
  await page.getByText("More details").click();
  await page.getByLabel("Website").fill("not a website");
  await button("Save activity").click();
  await expect(page.getByRole("alert").filter({ hasText: "Check the website address" })).toBeVisible();
  await page.getByLabel("Website").fill("example.com/palace");
  await page.getByLabel("Day", { exact: true }).selectOption({ index: 1 });
  await button("Save activity").click();
  await expect(page.getByRole("region", { name: /Tuesday 7 May/ }).getByRole("link", { name: "example.com" })).toHaveAttribute("href", "https://example.com/palace");

  // The other views.
  await button("Calendar").click();
  await button("Monday 6 May, 2 activities").click();
  await expect(button("Timeline")).toHaveAttribute("aria-pressed", "true");
  await button("List").click();
  await expect(items).toHaveCount(3);
  await page.getByLabel("Category").selectOption({ label: "Transportation" });
  await expect(items).toHaveText(["Night bus"]);
  await button("Timeline").click();
  await button("Remove Dinner by the river").click();
  await button("Remove").click();
  await expect(items).toHaveText(["Night bus", "Royal Palace"]);

  // Moving the whole trip moves the plan with it, and the overview shows what is next.
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Leave").fill("2030-05-13");
  await page.getByLabel("Return").fill("2030-05-15");
  await button("Save changes").click();
  await expect(page.getByRole("heading", { name: "Next in the plan" })).toBeVisible();
  await page.getByRole("link", { name: "Open daily plan" }).click();
  await expect(page.getByRole("region", { name: /Tuesday 14 May/ }).getByRole("heading", { name: "Royal Palace" })).toBeVisible();
});
