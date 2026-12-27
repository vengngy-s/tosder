import { expect, type Page, test } from "@playwright/test";

test("friends chat about a trip, and new messages arrive by themselves", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name.replace(" ", "-")}-${Date.now()}`;
  const button = (on: Page, name: string) => on.getByRole("button", { name, exact: true });
  const log = (on: Page) => on.getByRole("log", { name: "Messages" });
  const write = async (on: Page, text: string) => { await on.getByRole("textbox", { name: "Message" }).fill(text); await button(on, "Send").click(); };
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
  await signUp(page, "Bopha", `ci-chat-${mark}@example.com`);
  await expect(page.getByRole("heading", { name: "Hello, Bopha" })).toBeVisible();
  await page.goto("messages/");
  await expect(page.getByRole("heading", { name: "No conversations yet" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Chat test");
  await button(page, "Create trip").click();
  await expect(page.getByRole("heading", { level: 1, name: "Chat test" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Chat", exact: true }).and(page.locator(".btn"))).toHaveCount(0);
  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByLabel("Their email").fill(`ci-talker-${mark}@example.com`);
  await page.getByLabel("What they can do").first().selectOption({ label: "Can only view" });
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ci-talker-${mark}@example.com`).inputValue();
  const friend = await (await browser.newContext({ ...info.project.use })).newPage();
  await quiet(friend);
  await friend.goto(link);
  await friend.getByRole("link", { name: "Create an account" }).click();
  await signUp(friend, "Dara", `ci-talker-${mark}@example.com`);
  await button(friend, "Join trip").click();

  // Someone who can only view may still chat.
  await friend.getByRole("link", { name: "Chat", exact: true }).and(friend.locator(".btn")).click();
  await expect(friend.getByRole("heading", { name: "No messages yet" })).toBeVisible();
  await write(friend, "Hello! The map: https://example.com/map.");
  await expect(log(friend).getByRole("link", { name: "https://example.com/map" })).toBeVisible();
  await expect(friend.getByText("Sending…")).toHaveCount(0);

  // She sees that something is new, opens it, and the count goes away.
  await page.goto("messages/");
  await expect(page.getByRole("link", { name: /^(Messages|Chat) ?\(1 new\)$/ })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Chat test" })).toContainText("Dara: Hello!");
  await page.getByRole("link", { name: "Chat test" }).click();
  await expect(log(page)).toContainText("Hello! The map");
  await expect(page.getByText("2 people")).toBeVisible();

  // Nobody reloads from here on.
  await write(page, "Great, thank you\nSee you Friday");
  await expect(log(friend)).toContainText("See you Friday");
  await expect(log(friend).getByText("Bopha", { exact: true })).toBeVisible();
  await write(friend, "<b>Which bus?</b>");
  await expect(log(page)).toContainText("<b>Which bus?</b>");
  await write(page, "Wrong chat, sorry");
  await expect(log(friend)).toContainText("Wrong chat, sorry");
  const mine = log(page).getByRole("listitem").filter({ hasText: "Wrong chat, sorry" });
  await mine.hover();
  await mine.getByRole("button", { name: "Delete message" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(log(friend)).toContainText("Message deleted");
  await expect(log(friend)).not.toContainText("Wrong chat, sorry");
  await expect(log(friend).getByRole("button", { name: "Delete message" })).toHaveCount(2);

  // Offline, a message waits and can be sent again. It arrives once.
  await friend.context().setOffline(true);
  await write(friend, "From the tunnel");
  await expect(friend.getByText("Not sent.")).toBeVisible();
  await friend.context().setOffline(false);
  await button(friend, "Try again").click();
  await expect(log(page)).toContainText("From the tunnel");
  await expect(friend.getByText("Not sent.")).toHaveCount(0);
  await page.getByRole("link", { name: "All messages" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Chat test" })).toContainText("Dara: From the tunnel");
  await expect(page.getByRole("link", { name: /^(Messages|Chat) ?\(\d+ new\)$/ })).toHaveCount(0);

  // A long history opens at the end, and earlier messages load on request.
  await friend.evaluate(() => window.scrollTo(0, 0));
  for (let n = 1; n <= 52; n++) await write(friend, `Message ${n}`);
  await expect(friend.getByText("Sending…")).toHaveCount(0, { timeout: 60_000 });
  await page.getByRole("link", { name: "Chat test" }).click();
  await expect(log(page).getByText("Message 52", { exact: true })).toBeInViewport();
  await expect(log(page)).not.toContainText("Hello! The map");
  await button(page, "Show earlier messages").click();
  await expect(log(page)).toContainText("Hello! The map");
  await expect(log(page).getByRole("listitem")).toHaveCount(57);
  await expect(button(page, "Show earlier messages")).toHaveCount(0);

  // Removed from the trip, he can't write any more.
  await page.getByRole("link", { name: "2 people" }).click();
  await button(page, "Remove Dara").click();
  await button(page, "Remove").click();
  await expect(page.getByText("Only you, for now.")).toBeVisible();
  await write(friend, "Still here?");
  await expect(friend.getByText("You are no longer in this trip.")).toBeVisible();
});
