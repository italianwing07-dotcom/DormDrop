const assert = require("node:assert/strict");
// Local release check. Only use the empty preview fixture, never real credentials or a remote project.
const sharp = require("sharp");
const { chromium } = require("playwright");
const fixture = require("node:path").join(__dirname, "../../public/campus-exchange.webp");
const base = "http://127.0.0.1:3000";
const db = "http://localhost:54321";
const item = "QA study lamp";
const row = async (table) => await (await fetch(db + "/rest/v1/" + table)).json();
const button = (p, name) => p.getByRole("button", { name, exact: true }).first();
const login = async (p, email) => {
  await p.locator("input[name=email]").fill(email);
  await p.locator("input[name=password]").fill("only-a-local-fixture");
  await p.locator("form button[type=submit]").click();
};
(async () => {
  const reset = await fetch(db + "/__reset", { method: "POST" });
  assert.equal((await reset.json()).reset, true, "Start the local fixture server");
  assert.equal((await row("listings")).length, 0, "Start the mock with EMPTY_MARKETPLACE=1");
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const seller = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const buyer = await browser.newPage({ viewport: { width: 1250, height: 860 } });
  const errors = [];
  for (const p of [buyer, seller]) {
    p.setDefaultTimeout(15000);
    await p.route("**/*", (route) => {
      const origin = new URL(route.request().url()).origin;
      return [base, db, "null"].includes(origin) ? route.continue() : route.abort();
    });
    p.on("pageerror", (err) => {
      errors.push(err.message);
      console.log("ERROR", err.message);
    });
    p.on("response", (res) => {
      if (res.status() >= 400 && !(res.url().includes("rest/v1/conversations") && res.status() === 406))
        errors.push("Request failed: " + res.status() + " " + new URL(res.url()).pathname);
    });
  }
  try {
    await seller.goto(base);
    await seller.getByText("Be the first to post on campus").waitFor();
    await seller.getByText("Ask for an item", { exact: true }).click();
    await seller.getByRole("link", { name: "Sign in", exact: true }).click();
    await login(seller, "mariana.okonkwo@fordham.edu");
    await seller.locator("select[name=category]").waitFor();
    assert.equal(await seller.locator("select[name=category]").inputValue(), "Wanted");
    console.log("PASS sign in resumes Wanted");
    await seller.goto(base + "/create");
    await seller.locator("#title").fill(item);
    await seller
      .locator("input[type=file]")
      .setInputFiles([
        { name: "too-large.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(21 * 1024 * 1024) },
      ]);
    await seller.getByText(/Each original photo/).waitFor();
    await seller.locator("#campus").selectOption("Rose Hill");
    await seller.locator("#category").selectOption("For Sale");
    await seller.locator("#price").fill("$12.50");
    await seller.locator("#description").fill("Used study lamp, pickup in public.");
    const photo = await sharp(fixture).resize(2100).jpeg().toBuffer();
    const photo2 = await sharp(fixture).resize(780).png().toBuffer();
    await seller.locator("input[type=file]").setInputFiles([
      { name: "fixture.jpg", mimeType: "image/jpeg", buffer: photo },
      { name: "small.png", mimeType: "image/png", buffer: photo2 },
    ]);
    await seller.getByText("2 of 5 added").waitFor();
    await seller
      .locator("input[type=file]")
      .setInputFiles(
        Array.from({ length: 4 }, (_, i) => ({
          name: "extra" + i + ".png",
          mimeType: "image/png",
          buffer: photo2,
        })),
      );
    await seller.getByText("5 of 5 added").waitFor();
    await seller.getByText(/5 photos maximum/).waitFor();
    for (let step = 0; step < 3; step++)
      await seller.getByRole("button", { name: "Remove", exact: true }).last().click();
    await seller.getByText("2 of 5 added").waitFor();
    await button(seller, "Save listing").click();
    await seller.waitForURL("**/browse");
    const [listing] = await row("listings");
    assert.equal(listing.image_urls.length, 2);
    assert.equal(listing.price, "12.50");
    const path = "/listings/" + listing.id;
    for (const image of listing.image_urls) assert.equal(new URL(image).origin, db);
    const first = await fetch(listing.image_urls[0]);
    assert(first.ok);
    const meta = await sharp(Buffer.from(await first.arrayBuffer())).metadata();
    assert.equal(meta.width, 1600);
    assert.equal(meta.format, "jpeg");
    console.log("PASS mobile create with two photos and resize");
    await buyer.goto(base + "/browse");
    await buyer.locator("main select").selectOption("Lincoln Center");
    await buyer.getByText("No matching items").waitFor();
    await buyer.locator("main select").selectOption("Rose Hill");
    await buyer.getByText(item, { exact: true }).click();
    await button(buyer, "Next image").click();
    await button(buyer, "Message Seller").click();
    await login(buyer, "devin.ramaswamy@fordham.edu");
    await buyer.waitForURL(base + path);
    await buyer.getByText("Contact this seller through DormLoot messages.").waitFor();
    assert.equal(await buyer.getByText("Email seller", { exact: true }).count(), 0);
    await button(buyer, "Save " + item + " to your saved listings").click();
    await buyer.getByText("Saved", { exact: true }).waitFor();
    await buyer.goto(base + "/profile");
    await button(buyer, "Saved Listings").click();
    await buyer.getByText(item, { exact: true }).click();
    console.log("PASS browse, campus filters, buyer login, private email and save");
    await button(buyer, "Report this listing").click();
    await button(buyer, "Submit report").click();
    await buyer.getByText(/Report submitted/).waitFor();
    await button(buyer, "Message Seller").click();
    await buyer.getByPlaceholder("Hi, is this still available?").fill("Can we meet at noon?");
    await button(buyer, "Send message").click();
    await buyer.waitForURL("**/inbox/*");
    await buyer.getByText("Can we meet at noon?").waitFor();
    await seller.goto(base + "/inbox");
    await seller.getByText(item, { exact: true }).click();
    await seller.getByText("Can we meet at noon?").waitFor();
    await seller.locator("#reply").fill("Yes, see you then.");
    await button(seller, "Send reply").click();
    await seller.getByText("Yes, see you then.").waitFor();
    await buyer.bringToFront();
    await buyer.evaluate(() => window.dispatchEvent(new Event("focus")));
    await buyer.getByText("Yes, see you then.").waitFor();
    console.log("PASS report, message, reply, refresh on focus");
    await buyer.goto(base + "/admin/reports");
    await buyer.getByText(/admins only/).waitFor();
    await seller.goto(base + "/admin/reports");
    await button(seller, "Remove listing").click();
    await button(seller, "Confirm removal").click();
    await seller.getByText(/Listing removed from/).waitFor();
    await buyer.goto(base + path);
    await buyer.getByText("This listing is no longer available").waitFor();
    await button(seller, "Resolved").click();
    await button(seller, "Restore listing").click();
    await seller.getByText(/Listing restored/).waitFor();
    await buyer.goto(base + path);
    await buyer.getByText(item, { exact: true }).waitFor();
    console.log("PASS moderation hide and restore, non-admin view restricted");
    await seller.goto(base + path + "/edit");
    await seller.locator("[name=price]").fill("10");
    await seller.locator("[name=shareEmail]").check();
    await button(seller, "Remove").click();
    await button(seller, "Save changes").click();
    await seller.waitForURL(base + path);
    assert.equal((await row("listings"))[0].image_urls.length, 1);
    assert.equal((await fetch(listing.image_urls[0])).status, 404);
    await buyer.goto(base + path);
    await buyer.getByText("Email seller", { exact: true }).waitFor();
    await seller.goto(base + "/profile");
    await button(seller, "Mark as Sold").click();
    await button(seller, "Mark as Available").waitFor();
    await buyer.goto(base + "/browse");
    await buyer.getByText("0 items").waitFor();
    await buyer.getByLabel("Include sold").check();
    await buyer.getByText(item, { exact: true }).waitFor();
    await button(seller, "Mark as Available").click();
    await button(seller, "Mark as Sold").waitFor();
    console.log("PASS edit, remove photo, opt in to email, sold, filter and relist");
    seller.once("dialog", async (d) => {
      assert.match(d.message(), /conversations/);
      await d.dismiss();
    });
    await button(seller, "Delete").click();
    assert.equal((await row("listings")).length, 1);
    seller.once("dialog", (d) => d.accept());
    await button(seller, "Delete").click();
    await seller.getByText("Your posts will appear here.").waitFor();
    assert.equal((await row("listings")).length, 0);
    assert.equal((await fetch(listing.image_urls[1])).status, 404);
    await buyer.goto(base + path);
    await buyer.getByText("This listing is no longer available").waitFor();
    await buyer.goto(base + "/login?mode=signup");
    await buyer.locator("input[name=email]").fill("qa@another.edu");
    await buyer.locator("input[name=password]").fill("only-a-local-fixture");
    await buyer.locator("input[name=confirmPassword]").fill("only-a-local-fixture");
    await buyer.locator("input[type=checkbox]").check();
    await buyer.locator("form button[type=submit]").click();
    await buyer.getByText("Check your school email").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS cancellation, delete, photo cleanup, old link, zero page exceptions");
  } catch (e) {
    console.log(
      "SELLER",
      seller.url(),
      (
        await seller
          .locator("main")
          .first()
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(-510),
    );
    console.log(
      "BUYER",
      buyer.url(),
      (
        await buyer
          .locator("main")
          .first()
          .innerText({ timeout: 1000 })
          .catch(() => "")
      ).slice(-510),
    );
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
