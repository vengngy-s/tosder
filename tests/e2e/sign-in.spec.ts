import { createClerkClient } from "@clerk/backend";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";

const backend = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const email = `traveller+clerk_test_${Date.now()}@example.com`;
let userId: string;

test.beforeAll(async () => {
  await clerkSetup();
  const user = await backend.users.createUser({
    emailAddress: [email], password: `${crypto.randomUUID()}Aa1!`,
  });
  userId = user.id;
});
test.afterAll(async () => {
  if (userId) await backend.users.deleteUser(userId);
});

test("visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/dashboard", "/trips", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/sign-in/);
  }
});

test("a traveller signs in, sees every section, and signs out", async ({ page }) => {
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: email });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hello, traveller/);

  const sections = {
    "My Trips": "My Trips", "Group Trips": "Group Trips", Explore: "Explore",
    Notifications: "Notifications", Messages: "Messages", Settings: "Settings",
  };
  for (const [link, heading] of Object.entries(sections)) {
    await page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: link }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }

  // Someone else's or a missing trip looks the same: not found.
  const upload = await page.request.post("/api/media/sign", {
    data: { tripId: crypto.randomUUID(), kind: "photo", format: "jpg", bytes: 1000 },
  });
  expect(upload.status()).toBe(404);

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/settings"));
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/sign-in/);
});
