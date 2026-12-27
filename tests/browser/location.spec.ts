import { expect, type Page, test } from "@playwright/test";

test("friends find each other on a map, for as long as they choose", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name.replace(" ", "-")}-${Date.now()}`;
  const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
  const people = (on: Page) => on.getByRole("list", { name: "People sharing their location" });
  const quiet = async (on: Page) => {
    await on.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: "public/icon-512.png" }));
    // On the computer, the real map. On the phone, an empty one, so the test needs OpenFreeMap only once.
    if (info.project.name !== "desktop") await on.route("https://tiles.openfreemap.org/**", (route) => route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "land", type: "background", paint: { "background-color": "#d8e8d0" } }] } }));
    on.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
    on.on("console", (entry) => { if (entry.text().startsWith("The map")) console.log(`[browser] ${entry.text()}`); });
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
  await signUp(page, "Bopha", `ci-map-${mark}@example.com`);
  await expect(page.getByRole("heading", { name: "Hello, Bopha" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Map test");
  await button(page, "Create trip").click();
  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByLabel("Their email").fill(`ci-walker-${mark}@example.com`);
  await page.getByLabel("What they can do").first().selectOption({ label: "Can only view" });
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ci-walker-${mark}@example.com`).inputValue();
  const context = await browser.newContext({ ...info.project.use, geolocation: { latitude: 11.5564, longitude: 104.9282, accuracy: 15 } });
  const friend = await context.newPage();
  await quiet(friend);
  await friend.goto(link);
  await friend.getByRole("link", { name: "Create an account" }).click();
  await signUp(friend, "Dara", `ci-walker-${mark}@example.com`);
  await button(friend, "Join trip").click();
  await friend.getByRole("link", { name: "Chat", exact: true }).and(friend.locator(".btn")).click();
  await friend.getByRole("link", { name: "Where everyone is" }).click();
  await expect(friend.getByRole("heading", { name: "Nobody is sharing their location" })).toBeVisible();

  // Refused by the phone first, then allowed.
  await button(friend, "Share my location").click();
  const ask = friend.getByRole("dialog", { name: "Share my location" });
  await ask.getByLabel("15 minutes").check();
  await ask.getByRole("button", { name: "Start sharing" }).click();
  await expect(ask.getByRole("alert")).toContainText("then open this page again");
  await context.grantPermissions(["geolocation"]);
  await friend.reload();
  await button(friend, "Share my location").click();
  await ask.getByLabel("15 minutes").check();
  await ask.getByRole("button", { name: "Start sharing" }).click();
  await expect(ask).toBeHidden();
  await expect(friend.getByText("Sharing your location until")).toBeVisible();
  await expect(people(friend)).toContainText("Just now");

  // She sees it in the chat, and on the map.
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("link", { name: "Chat", exact: true }).and(page.locator(".btn")).click();
  await expect(page.getByRole("log", { name: "Messages" })).toContainText("I'm sharing my location for 15 minutes.");
  await page.getByRole("link", { name: "Dara is sharing their location" }).click();
  await expect(people(page)).toContainText("Dara");
  const pin = page.locator(".person-pin", { hasText: "Dara" });
  await expect(pin).toBeVisible();
  await expect(page.locator("[data-map=ready]")).toBeVisible();
  await expect(page.getByRole("link", { name: "Directions to Dara in Google Maps" })).toHaveAttribute("href", /destination=11\.5564,104\.9282$/);

  // He walks on, and the map follows.
  await context.setGeolocation({ latitude: 11.5664, longitude: 104.9182, accuracy: 15 });
  await expect(page.getByRole("link", { name: "Directions to Dara in Google Maps" })).toHaveAttribute("href", /destination=11\.5664,104\.9182$/, { timeout: 40_000 });

  // It goes on after a reload, on every page, until he stops.
  await friend.goto("trips/");
  await expect(friend.getByText("Sharing your location until")).toBeVisible();
  await button(friend, "Stop sharing").click();
  await expect(friend.getByText("Sharing your location until")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Nobody is sharing their location" })).toBeVisible();
  await expect(pin).toHaveCount(0);
  await friend.reload();
  await expect(friend.getByRole("heading", { name: "My Trips", level: 1 })).toBeVisible();
  await expect(friend.getByText("Sharing your location until")).toHaveCount(0);

  // Signing out stops it too.
  await friend.goto("group-trips/");
  await friend.getByRole("link", { name: "Map test" }).click();
  await friend.getByRole("link", { name: "Chat", exact: true }).and(friend.locator(".btn")).click();
  await friend.getByRole("link", { name: "Where everyone is" }).click();
  await button(friend, "Share my location").click();
  await ask.getByRole("button", { name: "Start sharing" }).click();
  await expect(people(page)).toContainText("Dara");
  await friend.goto("settings/");
  await expect(friend.getByText("Sharing your location until")).toBeVisible();
  await friend.getByRole("button", { name: "Sign out" }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: "Nobody is sharing their location" })).toBeVisible();
});
