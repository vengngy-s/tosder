import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => {
  page.on("console", (message) => { if (["error", "warning"].includes(message.type())) console.log(`[browser] ${message.text()}`); });
  page.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${new URL(response.url()).pathname}`); });
});

test("visitors can browse, but not open private pages", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Explore trips" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Explore" })).toBeVisible();
  await expect(page.getByText("No published trips yet").or(page.getByText(/^By /).first())).toBeVisible();
  for (const path of ["dashboard/", "trips/", "settings/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  }
});

test("a traveller joins, stays signed in, edits their profile, and returns", async ({ page }, info) => {
  const email = `ci-${info.project.name}-${Date.now()}@example.com`;
  const password = crypto.randomUUID();
  const heading = (name: string | RegExp) => expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Dara Test");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await heading("Hello, Dara");

  // The session must survive a reload, even where the browser blocks cookies from other sites.
  await page.reload();
  await heading("Hello, Dara");

  await page.goto("profile/");
  await page.getByLabel("About you").fill("I like slow trains.");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("About you")).toHaveValue("I like slow trains.");

  for (const [path, name] of [["trips/", "My Trips"], ["group-trips/", "Group Trips"], ["notifications/", "Notifications"], ["messages/", "Messages"], ["settings/", "Settings"]]) {
    await page.goto(path);
    await heading(name);
  }

  await page.getByRole("button", { name: "Sign out" }).click();
  await heading("Welcome back");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await heading("Hello, Dara");
});

test("resetting the password of an email with no account explains what to do", async ({ page }) => {
  const email = `ci-nobody-${Date.now()}@example.com`;
  await page.goto("reset-password/");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByText(`If ${email} has an account`)).toBeVisible();
  await expect(page.getByText("This email may not have an account yet.")).toBeVisible();

  await page.getByLabel("6-digit code").fill("000000");
  await page.getByLabel("New password").fill(crypto.randomUUID());
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Your password was not changed" })).toBeVisible();

  await page.getByRole("button", { name: "try another email" }).click();
  await expect(page.getByRole("button", { name: "Send code" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("link", { name: "create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("the theme is remembered, and the app can be installed", async ({ page }, info) => {
  const phone = info.project.name === "iphone";
  const html = page.locator("html");
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("explore/");
  await expect(html).toHaveAttribute("data-theme", "dark");
  if (!phone) {
    await page.getByRole("button", { name: "Light" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "System" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Install app" }).click();
    await expect(page.getByRole("dialog", { name: "Install Tosder" })).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const address = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await page.request.get(new URL(address!, page.url()).href)).json();
  expect(manifest.start_url).toBe("/tosder/dashboard/");
  for (const icon of manifest.icons) expect((await page.request.get(new URL(icon.src, page.url()).href)).status(), icon.src).toBe(200);
});
