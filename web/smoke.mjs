import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1300, height: 920 } });
  p.setDefaultTimeout(8000);
  const site = process.env.LOAM_URL || "http://127.0.0.1:3000";
  const see = (t) => p.getByText(t, { exact: false }).first().waitFor();
  const click = (t) => p.getByRole("button", { name: t }).first().click();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  for (const path of ["/docs", "/docs/quickstart", "/docs?q=Redis"]) {
    const docs = await p.goto(site + path);
    assert.equal(docs.status(), 200);
    assert.equal(await p.title(), path.includes("?") ? "Kiln Docs · Search" : "Kiln Docs · Quickstart");
    assert.doesNotMatch(await docs.text(), /Loam|Studio ceramics|Small-batch stoneware/);
    assert.equal(await p.locator(".kg-brand").getAttribute("href"), "/docs");
    assert.equal(await p.locator("header, footer, a[href='/bag']").count(), 0);
  }
  const response = await p.goto(site);
  assert.match(await p.title(), /Loam/);
  assert.match(await response.text(), /Grove Pitcher/);
  await p.screenshot({ path: "../.kiln/desktop.jpg" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: "../.kiln/mobile.jpg" });
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByPlaceholder("Search pieces").fill("grove");
  await click("Search");
  await see("Grove Pitcher");
  await p.getByText("Grove Pitcher").first().click();
  await see("Pairs well with");
  await click("Add Grove Pitcher");
  await see("Added to bag");
  await p.getByText("Bag (1)", { exact: true }).click();
  await click("Place demo order");
  await p.getByLabel("Password", { exact: true }).fill("pottery-demo");
  await click("Sign in");
  await click("Place demo order");
  await see("Thank you");
  await p
    .locator(".order")
    .first()
    .getByText("Confirmed", { exact: true })
    .waitFor();
  await click("Sign out");
  await p.waitForURL(site + "/");
  await p.goto(site + "/account");
  await p.getByLabel("Email", { exact: true }).fill("admin@kiln.test");
  await p.getByLabel("Password", { exact: true }).fill("pottery-demo");
  await click("Sign in");
  await p.getByText("Manage inventory").click();
  await see("Add a piece");
  await click("Grove Pitcher");
  await see("Edit piece");
  const slug = p.getByLabel("slug", { exact: true });
  const original = await slug.inputValue();
  await slug.fill("invalid slug");
  const update = p.waitForRequest((r) => r.method() === "PATCH");
  await click("Save piece");
  assert.deepEqual((await update).postDataJSON(), { slug: "invalid slug" });
  await see("Use lowercase letters");
  assert.equal(await slug.inputValue(), "invalid slug");
  await slug.fill(original);
  await click("Save piece");
  await see("No changes to save");
  await click("+ New");
  await see("Add a piece");
  assert.equal(await p.getByRole("alert").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: SSR, mobile, search, recommendations, cart, login, purchase, receipt and admin form recovery",
  );
} finally {
  await browser.close();
}
