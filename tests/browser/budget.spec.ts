import { expect, test } from "@playwright/test";

test("budgeting a trip and recording what it cost", async ({ page }, info) => {
  page.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
  page.on("requestfailed", (request) => console.log(`[browser] Failed ${request.method()} ${new URL(request.url()).pathname} ${request.failure()?.errorText}`));
  page.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  const mark = `${info.project.name}-${Date.now()}`;
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const totals = page.getByRole("region", { name: "Totals" });
  const expenses = page.getByRole("region", { name: "Expenses" });
  const breakdown = page.getByRole("region", { name: "Planned and paid" });

  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Dara Test");
  await page.getByLabel("Email").fill(`ci-budget-${mark}@example.com`);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button("Create account").click();
  await expect(page.getByRole("heading", { name: "Hello, Dara" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Budget test");
  await page.getByLabel("Leave").fill("2030-05-05");
  await page.getByLabel("Return").fill("2030-05-11");
  await button("Create trip").click();
  await expect(page.getByText("No budget or expenses yet.")).toBeVisible();
  await button("Add destination").click();
  await page.getByLabel("Place").fill("Krakow");
  await page.getByLabel("Country").selectOption({ label: "Poland" });
  await page.locator("form").getByRole("button", { name: "Add destination" }).click();
  await expect(page.getByRole("heading", { name: "Krakow" })).toBeVisible();

  // The budget, in euros, with food planned as one amount.
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await button("Set a budget").click();
  await page.getByLabel("Budget for the whole trip").fill("lots");
  await button("Save budget").click();
  await expect(page.getByRole("alert").filter({ hasText: "Check the amount" })).toBeVisible();
  await page.getByLabel("Budget for the whole trip").fill("600");
  await page.getByLabel("Main currency").selectOption("EUR");
  await page.getByLabel("Food & drinks").fill("150");
  await button("Save budget").click();
  await expect(totals).toContainText("€600.00 left");
  await expect(totals).toContainText("€450.00 spare");
  await expect(totals).toContainText("€85.71");

  // An activity with a price, in the plan and then in the budget.
  await page.getByRole("link", { name: "Daily plan" }).click();
  await button("Add activity on Sunday 5 May").click();
  await page.getByLabel("Activity", { exact: true }).fill("Flight to Krakow");
  await page.getByLabel("Category").selectOption({ label: "Transportation" });
  await page.getByLabel("Estimated cost").fill("44");
  await page.getByLabel("Booking", { exact: true }).selectOption({ label: "To book" });
  await page.getByText("More details").click();
  await page.getByLabel("Destination").selectOption({ label: "Krakow" });
  await button("Add activity").click();
  await expect(page.getByText("€44.00")).toBeVisible();
  await expect(page.getByText("To book", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Budget", exact: true }).click();
  await expect(totals).toContainText("€194.00");

  // Paid in dollars: not counted until the rate is known.
  await button("Mark Flight to Krakow as paid").click();
  await expect(page.getByLabel("Category")).toHaveValue(/.{36}/);
  await page.getByLabel("Amount").fill("87.00");
  await page.getByLabel("Currency", { exact: true }).selectOption("USD");
  await button("Add expense").last().click();
  await expect(page.getByText("Amounts in USD aren't in these totals yet.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Planned, not paid yet" })).toHaveCount(0);
  await button("Add rate for USD").click();
  await page.getByLabel("Rate", { exact: true }).fill("0.84");
  await button("Save rate").click();
  await expect(totals).toContainText("€526.92 left");
  await expect(breakdown).toContainText("€73.08 of €44.00");
  await breakdown.getByRole("button", { name: "Country" }).click();
  await expect(breakdown.getByRole("heading", { name: "Poland" })).toBeVisible();

  // Add, change and delete an expense that isn't in the plan.
  await button("Add expense").click();
  await page.getByLabel("What did you pay for?").fill("Souvenirs");
  await page.getByLabel("Amount").fill("12,50");
  await page.getByLabel("Date paid").fill("2030-05-06");
  await expenses.locator("form").getByRole("button", { name: "Add expense" }).click();
  await expect(expenses).toContainText("6 May 2030");
  await button("Edit Souvenirs").click();
  await page.getByLabel("Amount").fill("20");
  await page.getByLabel("Date paid").fill("");
  page.on("request", (r) => { if (r.method() !== "GET") console.log(`[browser] Sent ${r.method()} ${new URL(r.url()).pathname} ${r.postData()}`); });
  page.on("response", (r) => { if (/expenses/.test(r.url())) void r.text().then((t) => console.log(`[browser] Expected got ${t}`)); });
  const probe = () => JSON.stringify([...document.querySelectorAll("form input, form select")].map((e) => { const i = e as HTMLInputElement; const v: string[] = []; for (const k in i.validity) if (i.validity[k as keyof ValidityState]) v.push(k); return [i.name, i.value, i.getAttribute("value"), v.join(), i.validationMessage]; }));
  console.log("[browser] Expected before", await page.evaluate(probe));
  await button("Save expense").click();
  await page.waitForTimeout(3000);
  console.log("[browser] Expected after", await page.evaluate(probe));
  await expect(totals).toContainText("€506.92 left");
  await button("Delete Souvenirs").click();
  await button("Delete").click();
  await expect(totals).toContainText("€526.92 left");

  // It is all still there after a reload, and on the overview.
  await page.reload();
  await expect(expenses.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.getByRole("region", { name: "Budget" })).toContainText("12% of budget");
});
