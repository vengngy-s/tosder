import { expect, type Page, test } from "@playwright/test";

test("friends share photos and voice messages", async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const mark = `${info.project.name.replace(" ", "-")}-${Date.now()}`;
  const button = (on: Page, name: string | RegExp) => on.getByRole("button", { name, exact: true });
  const log = (on: Page) => on.getByRole("log", { name: "Messages" });
  const quiet = async (on: Page) => {
    await on.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: "public/icon-512.png" }));
    on.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`); });
    on.on("console", (entry) => { if (entry.text().includes("could not keep")) console.log(`[browser] ${on === page ? "Bopha" : "Dara"} ${entry.text()}`); });
    on.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
  };
  const signUp = async (on: Page, name: string, email: string) => {
    await on.getByLabel("Name").fill(name);
    await on.getByLabel("Email").fill(email);
    await on.getByLabel("Password").fill(crypto.randomUUID());
    await button(on, "Create account").click();
  };
  const isShown = (on: Page, name: string, which = 0) => expect.poll(() => on.getByRole("img", { name }).nth(which).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

  await quiet(page);
  await page.goto("sign-up/");
  await signUp(page, "Bopha", `ci-files-${mark}@example.com`);
  await expect(page.getByRole("heading", { name: "Hello, Bopha" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill("Photo test");
  await button(page, "Create trip").click();
  await page.getByRole("link", { name: "People", exact: true }).click();
  await page.getByLabel("Their email").fill(`ci-viewer-${mark}@example.com`);
  await button(page, "Create invitation").click();
  const link = await page.getByLabel(`Link for ci-viewer-${mark}@example.com`).inputValue();
  const friend = await (await browser.newContext({ ...info.project.use })).newPage();
  await quiet(friend);
  await friend.goto(link);
  await friend.getByRole("link", { name: "Create an account" }).click();
  await signUp(friend, "Dara", `ci-viewer-${mark}@example.com`);
  await button(friend, "Join trip").click();
  await friend.getByRole("link", { name: "Chat", exact: true }).and(friend.locator(".btn")).click();
  await expect(friend.getByRole("heading", { name: "No messages yet" })).toBeVisible();
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByRole("link", { name: "Chat", exact: true }).and(page.locator(".btn")).click();
  await expect(page.getByRole("heading", { name: "No messages yet" })).toBeVisible();

  // Choose three, take one back, and send the others with some words.
  await page.getByLabel("Add photos").setInputFiles(["tests/browser/files/sideways.jpg", "public/icon-512.png", "public/icon-192.png"]);
  const tray = page.getByRole("list", { name: "Photos to send" });
  await expect(tray.getByRole("listitem")).toHaveCount(3);
  await button(page, "Remove photo 3").click();
  await expect(tray.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("textbox", { name: "Message" }).fill("Look at this!");
  const addresses: Record<string, string> = {};
  friend.on("response", async (response) => { if (response.url().endsWith("/open") && response.ok() && response.request().method() === "POST") Object.assign(addresses, await response.json().catch(() => ({}))); });
  await button(page, "Send").click();
  await expect(log(page).getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("Sending…")).toHaveCount(0);
  await expect(page.getByText("Not sent.")).toHaveCount(0);

  await expect(log(friend)).toContainText("Look at this!");
  await expect(log(friend).getByRole("listitem")).toHaveCount(3);
  await isShown(friend, "Photo from Bopha");
  const [address] = Object.values(addresses);
  expect((await friend.request.get(address)).status()).toBe(200);
  expect((await friend.request.get(address.replace(/X-Amz-Signature=./, "X-Amz-Signature=x"))).status()).toBe(403);

  // Full size, the right way up, and without the place where it was taken.
  await button(friend, "Open photo from Bopha").first().click();
  const viewer = friend.getByRole("dialog", { name: "Photo from Bopha" });
  await expect(viewer.getByRole("link", { name: "Save photo" })).toBeVisible();
  const full = await viewer.getByRole("img").evaluate(async (image: HTMLImageElement) => {
    await image.decode();
    const bytes = new Uint8Array(await (await fetch(image.src)).arrayBuffer());
    return { width: image.naturalWidth, height: image.naturalHeight, size: bytes.length, place: hasPlace(bytes) };
    // Looks for the GPS part (0x8825) in the picture's hidden details.
    function hasPlace(all: Uint8Array) {
      const text = new TextDecoder("latin1").decode(all.slice(0, 5000));
      const details = text.indexOf("Exif\0\0");
      return details >= 0 && [[0x88, 0x25], [0x25, 0x88]].some(([a, b]) => all.slice(details, details + 300).some((byte, index, part) => byte === a && part[index + 1] === b));
    }
  });
  expect(full).toMatchObject({ width: 1067, height: 1600, place: false });
  expect(full.size).toBeLessThan(1_000_000);
  await viewer.getByRole("button", { name: "Close" }).click();
  await expect(viewer).toBeHidden();

  // Opened once, it stays on the device.
  await isShown(friend, "Photo from Bopha", 1);
  let asked = 0;
  friend.on("request", (request) => { if (request.url().endsWith("/open")) asked++; });
  await friend.reload();
  await isShown(friend, "Photo from Bopha");
  await isShown(friend, "Photo from Bopha", 1);
  console.log("[kept]", JSON.stringify(await friend.evaluate(async () => {
    const out: Record<string, unknown> = { has: typeof caches, secure: isSecureContext };
    try {
      out.names = await caches.keys();
      const store = await caches.open("tosder.files");
      out.keys = (await store.keys()).map(({ url }) => url.slice(-14));
      await store.put(`${location.origin}/files/probe`, new Response(new Blob(["x"], { type: "image/jpeg" })));
      out.probe = await (await store.match(`${location.origin}/files/probe`))?.text();
    } catch (error) { out.error = String(error); }
    return out;
  })));
  expect(asked).toBe(0);

  await friend.getByLabel("Add photos").setInputFiles({ name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
  await expect(friend.getByText("Tosder can't read one of these pictures.")).toBeVisible();

  if (info.project.name === "desktop") { // The test version of Safari has no recorder.
    await button(friend, "Record a voice message").click();
    await expect(friend.getByText("0:02")).toBeVisible();
    await button(friend, "Cancel recording").click();
    await button(friend, "Record a voice message").click();
    await expect(friend.getByText("0:03")).toBeVisible();
    await button(friend, "Stop recording").click();
    await expect(button(friend, /^Play voice message from you, 0:0[34]$/)).toBeEnabled();
    await button(friend, "Send voice message").click();
    const play = log(page).getByRole("button", { name: /^Play voice message from Dara, 0:0[34]$/ });
    await expect(play).toBeEnabled();
    await play.click();
    await expect(log(page).getByRole("button", { name: /^Pause voice message from Dara/ })).toBeVisible();
    await expect(play).toBeVisible();
    await expect(log(page)).not.toContainText("This device can't play it.");
    await page.getByRole("link", { name: "All messages" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Photo test" })).toContainText("Dara: Voice message");
    await page.getByRole("link", { name: "Photo test" }).click();
  }

  // Deleting a photo closes it for everyone and removes it from storage.
  const cleaned = page.waitForResponse((response) => response.url().endsWith("/clean") && response.request().method() === "POST");
  const deleting = page.waitForRequest((request) => request.url().endsWith("/delete_message") && request.method() === "POST");
  const mine = log(page).getByRole("listitem").first();
  await mine.hover();
  await mine.getByRole("button", { name: "Delete message" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(log(friend).getByRole("listitem").first()).toContainText("Message deleted");
  expect((await (await cleaned).json()).removed).toBeGreaterThan(0);
  const closed = addresses[(await deleting).postDataJSON().message];
  expect(closed).toContain("X-Amz-Signature");
  await expect.poll(async () => (await friend.request.get(closed)).status()).toBe(404);
});
