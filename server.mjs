import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const ROOT = path.resolve(import.meta.dirname);

function countFiles(dir, ext) {
  let count = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full, ext);
    else if (entry.name.endsWith(ext)) count += 1;
  }
  return count;
}

const stats = {
  scripts: countFiles(path.join(ROOT, 'scripts'), '.gd') + countFiles(path.join(ROOT, 'autoload'), '.gd'),
  shaders: countFiles(path.join(ROOT, 'shaders'), '.gdshader'),
  models: countFiles(path.join(ROOT, 'assets', 'models'), '.glb'),
  datasets: countFiles(path.join(ROOT, 'data', 'generated'), '.json'),
};

const iconSvg = fs.existsSync(path.join(ROOT, 'icon.svg'))
  ? fs.readFileSync(path.join(ROOT, 'icon.svg'), 'utf8')
  : '';

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AEGIS — Godot 4.3+ Project</title>
  <meta name="description" content="AEGIS 3D flight sandbox ported to Godot 4.3+ GDScript (Forward+ desktop / Mobile Android)." />
  <style>
    :root {
      color-scheme: dark;
      --bg: #070b12;
      --card: #0f1623;
      --border: #1e2d44;
      --text: #e6eef8;
      --muted: #8ea3be;
      --accent: #5cecff;
      --gold: #f5b951;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at 20% 0%, #102038 0%, var(--bg) 55%);
      color: var(--text);
      display: grid;
      place-items: center;
      padding: 24px;
    }
    main {
      width: 100%;
      max-width: 680px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 28px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    header {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 18px;
    }
    .icon {
      width: 48px;
      height: 48px;
      flex: 0 0 48px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .icon svg { width: 100%; height: 100%; display: block; }
    h1 {
      margin: 0;
      font-size: 24px;
      letter-spacing: 0.08em;
    }
    .sub {
      margin: 4px 0 0;
      color: var(--muted);
      font-size: 14px;
    }
    .note {
      background: rgba(92, 236, 255, 0.07);
      border: 1px solid rgba(92, 236, 255, 0.25);
      border-radius: 10px;
      padding: 12px 14px;
      font-size: 13.5px;
      line-height: 1.5;
      color: #cfeefb;
      margin-bottom: 20px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 22px;
    }
    .stat {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      text-align: center;
    }
    .stat strong {
      display: block;
      font-size: 22px;
      color: var(--accent);
      font-variant-numeric: tabular-nums;
    }
    .stat span {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
    }
    h2 {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--gold);
      margin: 0 0 8px;
    }
    ul {
      margin: 0;
      padding-left: 18px;
      color: var(--muted);
      font-size: 13.5px;
      line-height: 1.65;
    }
    code {
      color: var(--text);
      background: rgba(255, 255, 255, 0.07);
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 12.5px;
    }
    @media (max-width: 560px) {
      .grid { grid-template-columns: repeat(2, 1fr); }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div class="icon">${iconSvg}</div>
      <div>
        <h1>AEGIS</h1>
        <p class="sub">Godot 4.3+ GDScript Project (Forward+ desktop · Mobile Android)</p>
      </div>
    </header>
    <div class="note">
      This preview intentionally runs without WebGL so it stays lightweight and won't crash your browser.
      The full 3D game lives at the repository root as a native Godot 4.3+ project.
    </div>
    <section class="grid" aria-label="Project contents">
      <div class="stat"><strong>${stats.scripts}</strong><span>GDScripts</span></div>
      <div class="stat"><strong>${stats.shaders}</strong><span>Shaders</span></div>
      <div class="stat"><strong>${stats.models}</strong><span>GLB Models</span></div>
      <div class="stat"><strong>${stats.datasets}</strong><span>JSON Datasets</span></div>
    </section>
    <h2>How to run or build</h2>
    <ul>
      <li>Open <code>project.godot</code> locally in <strong>Godot 4.3+</strong> to import assets and play.</li>
      <li>Build an Android APK on GitHub Actions via <code>.github/workflows/android-apk.yml</code> (exports <code>AEGIS-debug.apk</code> using the Mobile renderer and ETC2/ASTC compression).</li>
      <li>Validate imports in CI via <code>.github/workflows/check.yml</code> (<code>godot --headless --verbose --import</code>).</li>
    </ul>
  </main>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, project: 'AEGIS', engine: 'Godot 4.3+' }));
    return;
  }
  if (url === '/icon.svg' && iconSvg) {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8' });
    res.end(iconSvg);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});

server.listen(PORT, HOST, () => {
  console.log(`AEGIS Godot 4.3+ status server listening on http://${HOST}:${PORT}`);
});
