async (page) => {
  const results = { errors: [] };
  page.on("pageerror", e => results.errors.push("PAGEERROR: " + e.message));
  page.on("console", m => { if (m.type() === "error") results.errors.push("CONSOLE: " + m.text()); });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => { const s = document.querySelector("#start"); return s && !s.disabled; }, null, { timeout: 60000 });
  await page.waitForTimeout(900);

  // 1. Tony Stark "all new outfit" walking shot (relaxed arms)
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(1000);
  await page.evaluate(() => document.querySelector("#hallOutfitToggle")?.click());
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('[data-tony-outfit="all_new_outfit"]')?.click());
  await page.waitForFunction(() => document.body.dataset.tonyNewGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(800);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(1100);
  await page.screenshot({ path: ".playwright-cli/r4-tony-walk.png", timeout: 60000, animations: "allow" });
  await page.keyboard.up("KeyW");

  // 2. Reload -> select Mark 50 -> Free Flight -> Wing Cannons (F)
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => { const s = document.querySelector("#start"); return s && !s.disabled; }, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  results.m50 = await page.evaluate(async () => {
    const prev = document.querySelector("#prev");
    for (let i = 0; i < 40; i++) {
      const nameEl = document.querySelector("#suitName, #suitTitle, #suit, .suit-name");
      const txt = (nameEl?.textContent || "") + " " + (document.querySelector("#spec")?.textContent || "");
      if (/Mark 50/i.test(txt)) return { found: true, steps: i };
      prev?.click();
      await new Promise(r => setTimeout(r, 70));
    }
    return { found: false };
  });
  await page.waitForFunction(() => document.body.dataset.mark50Glb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector("#start")?.click());
  await page.waitForTimeout(1800);
  // Click canvas center to ensure keyboard focus, climb into hover, trigger Wing Cannons (F)
  await page.mouse.click(640, 360);
  await page.keyboard.down("Space");
  await page.waitForTimeout(1000);
  await page.keyboard.up("Space");
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(500);
  results.m50SkillChip = await page.evaluate(() => document.querySelector("#equippedSkillChip")?.innerText || "missing");
  await page.screenshot({ path: ".playwright-cli/r4-mark50-cannons.png", timeout: 60000, animations: "allow" });

  // 3. Also test Hulkbuster deployment directly in Free Flight (clean uncluttered view, no boss bar!)
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyV");
  await page.keyboard.up("Control");
  await page.waitForFunction(() => document.body.dataset.hulkbusterGlb === "ready", null, { timeout: 45000 });
  try {
    await page.waitForFunction(() => /HULKBUSTER\s*(\(\d+\s*HP\)|MK\s*44\s*ONLINE)/i.test(document.body.innerText), null, { timeout: 30000 });
    results.hbOnline = true;
  } catch {
    results.hbOnline = false;
  }
  await page.waitForTimeout(1600);
  results.hbText = await page.evaluate(() => document.body.innerText.slice(0, 300));
  await page.screenshot({ path: ".playwright-cli/r4-hulkbuster-online.png", timeout: 60000, animations: "allow" });

  // 4. Reload -> Hall -> Launch Boss fight (Iron Monger) and capture cleanly
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => { const s = document.querySelector("#start"); return s && !s.disabled; }, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('[data-launch="boss"]')?.click());
  await page.waitForFunction(() => document.body.dataset.ironMongerGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: ".playwright-cli/r4-boss-monger.png", timeout: 60000, animations: "allow" });

  return results;
}
