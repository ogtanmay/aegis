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

  // 1. Tony Stark "all new outfit" in Hall of Armor (idle + walk)
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(1200);
  await page.evaluate(() => document.querySelector("#hallOutfitToggle")?.click());
  await page.waitForTimeout(250);
  results.tonyBtn = await page.evaluate(() => {
    const b = document.querySelector('[data-tony-outfit="all_new_outfit"]');
    if (b) b.click();
    return b ? { found: true, text: b.textContent.trim() } : { found: false };
  });
  await page.waitForFunction(() => document.body.dataset.tonyNewGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(1200);
  // Nudge Tony slightly with W so camera snaps to behind/side of Tony in Hall
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(260);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(700);
  await page.screenshot({ path: ".playwright-cli/r3-tony-idle.png", timeout: 60000, animations: "allow" });

  // Mid-stride walking shot
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".playwright-cli/r3-tony-walk.png", timeout: 60000, animations: "allow" });
  await page.keyboard.up("KeyW");

  // 2. Exit Hall back to Hangar, select Mark 50, launch Free Flight
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  const backBtn = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")];
    const b = btns.find(x => /hangar|back|menu|resume|suits/i.test(x.textContent || "") && x.offsetParent !== null);
    if (b) { b.click(); return b.textContent.trim(); }
    return null;
  });
  results.backBtn = backBtn;
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => {
    const s = document.querySelector("#start");
    return s && !s.disabled;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(900);

  results.m50Hangar = await page.evaluate(async () => {
    const prev = document.querySelector("#prev");
    for (let i = 0; i < 40; i++) {
      const nameEl = document.querySelector("#suitName, #suitTitle, #suit, .suit-name");
      const txt = (nameEl?.textContent || "") + " " + (document.querySelector("#spec")?.textContent || "");
      if (/Mark 50/i.test(txt)) return { found: true, steps: i, txt: txt.trim().slice(0, 100) };
      prev?.click();
      await new Promise(r => setTimeout(r, 70));
    }
    return { found: false };
  });
  await page.waitForFunction(() => document.body.dataset.mark50Glb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector("#start")?.click());
  await page.waitForTimeout(2000);
  // Rise cleanly into hover (idle, no skill active)
  await page.keyboard.down("Space");
  await page.waitForTimeout(1000);
  await page.keyboard.up("Space");
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".playwright-cli/r3-mark50-idle.png", timeout: 60000, animations: "allow" });

  // Activate Wing Cannons (F) in flight
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(500);
  results.m50SkillChip = await page.evaluate(() => document.querySelector("#equippedSkillChip")?.innerText || "missing");
  await page.screenshot({ path: ".playwright-cli/r3-mark50-cannons.png", timeout: 60000, animations: "allow" });

  return results;
}
