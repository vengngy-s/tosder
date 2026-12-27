import { expect, test } from "@playwright/test";

test("a trip from start to finish", async ({ page, browser }, info) => {
  await page.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: "public/icon-512.png" }));
  page.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
  page.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  const mark = `${info.project.name} ${Date.now()}`;
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const title = (name: string) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Bopha Test");
  await page.getByLabel("Email").fill(`ci-trips-${mark.replace(" ", "-")}@example.com`);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button("Create account").click();
  await title("Hello, Bopha");

  // Dates in the wrong order are explained, and nothing is lost.
  await page.getByRole("link", { name: "New trip" }).first().click();
  await page.getByLabel("Trip name").fill(`Kampot ${mark}`);
  await page.getByLabel("Main country").selectOption({ label: "Cambodia" });
  await page.getByLabel("Leave").fill(day(12));
  await page.getByLabel("Return").fill(day(10));
  await button("Create trip").click();
  await expect(page.getByRole("alert").filter({ hasText: "before the day you leave" })).toBeVisible();
  await page.getByLabel("Return").fill(day(14));
  await button("Create trip").click();
  await title(`Kampot ${mark}`);
  await expect(page.getByText("Private")).toBeVisible();
  await expect(page.getByText("Upcoming")).toBeVisible();

  // A real photo of the place, with its photographer. If it can't load, the drawing stays and the credit goes.
  await expect(page.getByRole("img", { name: "Kampot" })).toHaveAttribute("src", /upload\.wikimedia\.org.*Kampot/);
  await expect(page.getByRole("link", { name: "Photo: Marcin Konsek, CC BY-SA 4.0" })).toBeVisible();

  const wikimedia = "**/upload.wikimedia.org/**";
  await page.route(wikimedia, (route) => route.abort());
  await page.reload();
  await title(`Kampot ${mark}`);
  await expect(page.getByRole("link", { name: "Photo: Marcin Konsek, CC BY-SA 4.0" })).toHaveCount(0);
  await page.route(wikimedia, (route) => route.fulfill({ path: "public/icon-512.png" }));

  // Destinations: add, reorder, edit, remove.
  for (const place of ["Kampot", "Kep"]) {
    await button("Add destination").click();
    await page.getByLabel("Place").fill(place);
    await button("Add destination").click();
    await expect(page.getByRole("heading", { level: 3, name: place, exact: true })).toBeVisible();
  }
  const places = page.getByRole("heading", { level: 3 });
  await button("Move Kep earlier").click();
  await expect(places).toHaveText(["Kep", "Kampot"]);
  await page.reload();
  await expect(places).toHaveText(["Kep", "Kampot"]);
  await button("Edit Kep").click();
  await page.getByLabel("Place").fill("Kep Beach");
  await button("Save destination").click();
  await expect(places).toHaveText(["Kep Beach", "Kampot"]);
  await button("Remove Kampot").click();
  await button("Remove").click();
  await expect(places).toHaveText(["Kep Beach"]);

  // A stranger sees nothing until the trip is public, and never the private page.
  const address = page.url();
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(new URL("/tosder/explore/", address).href);
  await expect(stranger.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(stranger.getByText(`Kampot ${mark}`)).toHaveCount(0);

  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Trip name").fill(`Coast ${mark}`);
  await page.getByRole("radio", { name: /^Public/ }).check();
  await button("Save changes").click();
  await title(`Coast ${mark}`);
  await expect(page.getByText("Public, without the plan")).toBeVisible();
  await stranger.reload();
  await expect(stranger.getByText(`Coast ${mark}`)).toBeVisible();
  await stranger.goto(address);
  await expect(stranger.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  // Finding it again.
  await page.goto("trips/");
  await page.getByRole("searchbox", { name: "Search trips" }).fill("kep");
  await expect(page.getByRole("link", { name: `Coast ${mark}` })).toBeVisible();
  await page.getByRole("combobox", { name: "Status" }).selectOption("completed");
  await expect(page.getByText("No trips match.")).toBeVisible();
  await page.getByRole("combobox", { name: "Status" }).selectOption("all");
  await button("List").click();
  await page.getByRole("link", { name: `Coast ${mark}` }).click();

  // Deleting removes it everywhere.
  await button("Delete trip").first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete trip" }).click();
  await expect(page.getByRole("heading", { name: "No trips yet" })).toBeVisible();
  await page.goto(address);
  await expect(page.getByRole("heading", { name: "Trip not found" })).toBeVisible();
  await stranger.goto(new URL("/tosder/explore/", address).href);
  await expect(stranger.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(stranger.getByText(`Coast ${mark}`)).toHaveCount(0);
});
