async (page) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => {
    const s = document.querySelector("#start");
    return s && !s.disabled;
  }, null, { timeout: 60000 });
  await page.waitForTimeout(800);

  await page.evaluate(() => document.querySelector("#hallBtn")?.click());
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('[data-launch="boss"]')?.click());
  await page.waitForFunction(() => document.body.dataset.ironMongerGlb === "ready", null, { timeout: 45000 });
  await page.waitForTimeout(400);

  const before = await page.evaluate(() => {
    const p = window.pilot;
    if (!p) return { noPilot: true };
    return {
      veronicaActive: p.veronica?.active,
      veronicaDropping: p.veronica?.dropping,
      hbVisible: p.veronica?.rig?.root?.visible,
      hbGlbReady: p.veronica?.glb?.isReady?.(),
      heroPivotVis: p.hero?.pivot?.visible,
      legion: p.legion?.stats?.(),
      bossActive: p.bosses?.active,
      bossList: p.bosses?.list?.().map(b => ({ id: b.def?.id, x: +b.pos[0].toFixed(1), y: +b.pos[1].toFixed(1), z: +b.pos[2].toFixed(1), glbReady: b.rig?.mongerGlb?.isReady?.() })),
      playerPos: [p.pos.x, p.pos.y, p.pos.z].map(n => +n.toFixed(1)),
      suitIdx: p.hero?.suit
    };
  });

  // Trigger veronica directly + wait for drop + GLB load
  await page.keyboard.down("Control");
  await page.keyboard.press("KeyV");
  await page.keyboard.up("Control");
  await page.waitForTimeout(200);
  const mid = await page.evaluate(() => ({
    veronicaActive: window.pilot?.veronica?.active,
    veronicaDropping: window.pilot?.veronica?.dropping,
    hbGlbLoading: window.pilot?.veronica?.glb?.isLoading?.(),
    hbGlbReady: window.pilot?.veronica?.glb?.isReady?.(),
    dataset: document.body.dataset.hulkbusterGlb
  }));

  return { before, mid };
}
