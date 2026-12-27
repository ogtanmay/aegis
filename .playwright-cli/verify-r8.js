async (page) => {
  const results = { errors: [] };
  page.on("pageerror", e => results.errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") results.errors.push("CONSOLE: " + m.text()); });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => { const s = document.querySelector("#start"); return s && !s.disabled; }, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector("#hallOutfitToggle")?.click());
  await page.waitForTimeout(250);
  await page.evaluate(() => document.querySelector('[data-tony-outfit="all_new_outfit"]')?.click());
  await page.waitForFunction(() => document.body.dataset.tonyNewGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(300);
  await page.keyboard.up("KeyW");
  // Trigger first frame render just like verify-final-a.js
  await page.screenshot({ path: ".playwright-cli/r8-tony-frame1.png", timeout: 60000, animations: "allow" });
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".playwright-cli/r8-tony-walk.png", timeout: 60000, animations: "allow" });
  await page.keyboard.up("KeyW");
  return results;
}
