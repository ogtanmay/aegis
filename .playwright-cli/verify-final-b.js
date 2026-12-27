async (page) => {
  const results = { errors: [] };
  page.on("pageerror", e => results.errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") results.errors.push("CONSOLE: " + m.text()); });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => {
    const s = document.querySelector("#start");
    return s && !s.disabled;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(1000);

  // 1. Open Hall of Armor -> Launch Boss fight (Iron Monger)
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector('[data-launch="boss"]')?.click());
  try {
    await page.waitForFunction(() => document.body.dataset.ironMongerGlb === "ready", null, { timeout: 45000 });
    results.ironMongerReady = true;
  } catch {
    results.ironMongerReady = false;
  }
  await page.waitForTimeout(1200);
  // Fly forward straight down the street toward Iron Monger for a crisp close-up
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(2600);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(400);
  await page.screenshot({ path: ".playwright-cli/r3-iron-monger-close.png", timeout: 60000, animations: "allow" });

  // Fly even closer for a super clear look
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1800);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(300);
  await page.screenshot({ path: ".playwright-cli/r3-iron-monger-near.png", timeout: 60000, animations: "allow" });

  // 2. Deploy Hulkbuster (Ctrl+V), wait for ready + 4.8s for full orbital drop-pod touchdown
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyV");
  await page.keyboard.up("Control");
  try {
    await page.waitForFunction(() => document.body.dataset.hulkbusterGlb === "ready", null, { timeout: 45000 });
    results.hulkbusterReady = true;
  } catch {
    results.hulkbusterReady = false;
  }
  await page.waitForTimeout(4800);
  await page.screenshot({ path: ".playwright-cli/r3-hulkbuster-landed.png", timeout: 60000, animations: "allow" });

  // Walk Hulkbuster briefly and check motion
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(700);
  await page.screenshot({ path: ".playwright-cli/r3-hulkbuster-walk.png", timeout: 60000, animations: "allow" });
  await page.keyboard.up("KeyW");

  return results;
}
