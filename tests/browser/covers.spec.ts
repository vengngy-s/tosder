import { expect, test, type Page } from "@playwright/test";

test("a cover can be a free photo or an uploaded picture, and visitors see it only on a public trip", async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  const mark = `${info.project.name} ${Date.now()}`;
  const picture = "public/icon-512.png";
  const found = (name: string, index: number, licence = "CC BY-SA 4.0") => ({ title: `File:${name}.jpg`, index, imageinfo: [{ url: `https://upload.wikimedia.org/wikipedia/commons/a/a1/${name.replaceAll(" ", "_")}.jpg?utm_source=commons.wikimedia.org`, width: 3000, height: 2000, extmetadata: { Artist: { value: "<a href='//x'>Dara &amp; Co</a>" }, LicenseShortName: { value: licence } } }] });
  const watch = async (who: Page) => {
    who.on("pageerror", (error) => console.log(`[browser] ${error.message}`));
    who.on("response", (response) => { if (response.status() >= 400) console.log(`[browser] ${response.status()} ${new URL(response.url()).pathname}`); });
    await who.route("**/upload.wikimedia.org/**", (route) => route.fulfill({ path: picture }));
    await who.route("**/commons.wikimedia.org/w/api.php**", (route) => route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { query: { pages: [found("Quiet bay", 1), found("Not free", 2, "GFDL")] } } }));
  };
  const button = (who: Page, name: string) => who.getByRole("button", { name, exact: true });
  await watch(page);
  await page.goto("sign-up/");
  await page.getByLabel("Name").fill("Bopha Test");
  await page.getByLabel("Email").fill(`ci-covers-${mark.replace(" ", "-")}@example.com`);
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await button(page, "Create account").click();
  await expect(page.getByRole("heading", { level: 1, name: "Hello, Bopha" })).toBeVisible();
  await page.goto("trips/new/");
  await page.getByLabel("Trip name").fill(`Koh Rong Trip ${mark}`);
  await page.getByRole("radio", { name: /^Public/ }).check();
  await button(page, "Create trip").click();

  // Tosder knows Koh Rong. Another free photo replaces it, with its maker's name.
  await expect(page.getByRole("img", { name: "Koh Rong", exact: true })).toBeVisible();
  await button(page, "Change cover").click();
  await expect(page.getByRole("searchbox", { name: "Search photos" })).toHaveValue(/^Koh Rong/);
  await expect(page.getByText("This trip is public, so everyone will see its cover.")).toBeVisible();
  await expect(page.getByText("Not free")).toHaveCount(0);
  await button(page, "Use Quiet bay, by Dara & Co").click();
  await expect(page.getByRole("img", { name: "Quiet bay" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Photo: Dara & Co, CC BY-SA 4.0" })).toBeVisible();

  // A picture of one's own.
  await button(page, "Change cover").click();
  await page.getByLabel("Upload my own photo").setInputFiles(picture);
  const own = (who: Page) => who.getByRole("img", { name: "Trip cover" });
  await expect(own(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Someone without an account sees it, in the list and on the trip's page.
  const visitor = await (await browser.newContext()).newPage();
  await watch(visitor);
  await page.getByRole("link", { name: "Public page" }).click();
  await expect(page).toHaveURL(/explore\/trip/);
  await visitor.goto(page.url());
  await expect(own(visitor)).toBeVisible();
  expect(await own(visitor).evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBe(512);

  // Back to Tosder's choice.
  await page.goBack();
  await button(page, "Change cover").click();
  await button(page, "Let Tosder choose").click();
  await expect(page.getByRole("img", { name: "Koh Rong", exact: true })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("img", { name: "Koh Rong", exact: true })).toBeVisible();
});
