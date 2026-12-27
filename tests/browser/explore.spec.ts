import { expect, test, type Page } from "@playwright/test";

test("a public trip is found, opened and copied, and its private parts stay private", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name} ${Date.now()}`;
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const watch = (who: Page) => {
    who.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
    who.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${new URL(response.url()).pathname}`); });
    return who.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: "public/icon-512.png" }));
  };
  const button = (who: Page, name: string) => who.getByRole("button", { name, exact: true });
  const title = (who: Page, name: string) => expect(who.getByRole("heading", { level: 1, name })).toBeVisible();
  const signUp = async (who: Page, name: string) => {
    await who.getByLabel("Name").fill(name);
    await who.getByLabel("Email").fill(`ci-explore-${name.split(" ")[0].toLowerCase()}-${mark.replace(" ", "-")}@example.com`);
    await who.getByLabel("Password").fill(crypto.randomUUID());
    await button(who, "Create account").click();
  };
  await watch(page);

  // The owner makes a trip with a plan that holds private details.
  await page.goto("sign-up/");
  await signUp(page, "Chenda Test");
  await title(page, "Hello, Chenda");
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill(`Coast ${mark}`);
  await page.getByLabel("Main country").selectOption({ label: "Cambodia" });
  await page.getByLabel("Leave").fill(day(-20));
  await page.getByLabel("Return").fill(day(-18));
  await button(page, "Create trip").click();
  await title(page, `Coast ${mark}`);
  await button(page, "Add destination").click();
  await page.getByLabel("Place").fill(`Kep ${mark}`);
  await button(page, "Add destination").click();
  await expect(page.getByRole("heading", { level: 3, name: `Kep ${mark}` })).toBeVisible();
  await page.getByRole("link", { name: "Itinerary" }).first().click();
  await page.getByRole("button", { name: /^Add (an )?activity/ }).first().click();
  await page.getByLabel("Activity", { exact: true }).fill("Crab market");
  await page.getByLabel("Notes").fill("Secret note");
  await page.getByLabel("Estimated cost").fill("12.34");
  await page.getByRole("button", { name: /^(Add|Save) activity$/ }).last().click();
  await expect(page.getByText("Crab market").first()).toBeVisible();

  // Public without the plan first: that is what a trip shows unless its owner says otherwise.
  await page.getByRole("link", { name: "Overview" }).first().click();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /daily plan/ })).toHaveCount(0);
  await page.getByRole("radio", { name: /^Public/ }).check();
  await expect(page.getByRole("checkbox", { name: /daily plan/ })).not.toBeChecked();
  await button(page, "Save changes").click();
  await page.getByRole("link", { name: "Public page" }).click();
  await expect(page.getByText("The places and daily plan are hidden.")).toBeVisible();
  const address = page.url();

  const visitor = await (await browser.newContext()).newPage();
  await watch(visitor);
  await visitor.goto(address);
  await title(visitor, `Coast ${mark}`);
  await expect(visitor.getByText("shares only the outline of this trip")).toBeVisible();
  await expect(visitor.getByText("Crab market")).toHaveCount(0);

  // With the plan, a visitor finds the trip by its place and reads it, without the private details.
  await page.getByRole("link", { name: "Change what is shown" }).click();
  await page.getByRole("checkbox", { name: /daily plan/ }).check();
  await button(page, "Save changes").click();
  await title(page, `Coast ${mark}`);
  await visitor.goto(new URL("/tosder/explore/", address).href);
  await visitor.getByRole("searchbox", { name: "Search trips" }).fill(`kep ${mark}`);
  await button(visitor, "Search").click();
  await expect(visitor.getByRole("heading", { level: 2 })).toHaveText([`Coast ${mark}`]);
  await visitor.getByRole("combobox", { name: "Country" }).selectOption({ label: await visitor.getByRole("option", { name: /^Cambodia/ }).innerText() });
  await visitor.getByRole("link", { name: `Coast ${mark}` }).click();
  await expect(visitor.getByRole("heading", { name: "Crab market" })).toBeVisible();
  await expect(visitor.getByText(/Secret note|12\.34/)).toHaveCount(0);
  await visitor.getByRole("link", { name: "Chenda Test" }).click();
  await title(visitor, "Chenda Test");
  await visitor.getByRole("link", { name: `Coast ${mark}` }).click();

  // Copying asks for an account, then comes back to the same trip.
  await button(visitor, "Copy to my trips").click();
  await visitor.getByRole("link", { name: "Create an account" }).click();
  await signUp(visitor, "Visal Test");
  await title(visitor, `Coast ${mark}`);
  await button(visitor, "Copy to my trips").click();
  await visitor.getByLabel("When do you leave?").fill(day(30));
  await button(visitor, "Copy trip").click();
  await expect(visitor).toHaveURL(/trips\/view/);
  await title(visitor, `Coast ${mark}`);
  await expect(visitor.getByText("Private")).toBeVisible();
  await expect(visitor.getByRole("heading", { level: 3, name: `Kep ${mark}` })).toBeVisible();
  await visitor.getByRole("link", { name: "Itinerary" }).first().click();
  await expect(visitor.getByText("Crab market").first()).toBeVisible();

  // The original counts the copy, takes a report, and closes when it is private again.
  await visitor.goto(address);
  await button(visitor, "Report this trip").click();
  await button(visitor, "Send report").click();
  await expect(visitor.getByText("Your report was sent")).toBeVisible();
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByRole("radio", { name: /^Private/ }).check();
  await button(page, "Save changes").click();
  await title(page, `Coast ${mark}`);
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "This trip isn't public" })).toBeVisible();
});
