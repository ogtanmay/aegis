async (page) => {
  const logs = [];
  page.on("console", m => logs.push(m.type() + ": " + m.text()));
  page.on("pageerror", e => logs.push("ERR: " + e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => { const s = document.querySelector("#start"); return s && !s.disabled; }, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('[data-launch="boss"]')?.click());
  await page.waitForFunction(() => document.body.dataset.ironMongerGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(600);
  const s1 = await page.evaluate(() => ({
    dataset: { ...document.body.dataset },
    status: document.querySelector("#status, .toast, #toast, #notify")?.innerText || "",
    bodySnippet: document.body.innerText.slice(0, 400)
  }));
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyV");
  await page.keyboard.up("Control");
  await page.waitForTimeout(4500);
  const s2 = await page.evaluate(() => ({
    dataset: { ...document.body.dataset },
    bodySnippet: document.body.innerText.slice(0, 400)
  }));
  return { s1, s2, logs };
}
