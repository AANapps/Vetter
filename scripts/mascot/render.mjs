// Photographs Rax (scene.js) into one sheet: a row per move, a column per frame. Needs Playwright's Chromium, Pillow and
// the site running: npm run dev, then node scripts/mascot/render.mjs <path to playwright> <path to chromium> [address]
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
const [, , playwright, executablePath, address = 'http://localhost:3000', only] = process.argv;
const { chromium } = createRequire(import.meta.url)(playwright);
// As in src/lib/mascot.ts
const MOVES = { idle: 16, walk: 12, hop: 12, read: 12, think: 12 };
const CELL = 144;
const dir = mkdtempSync(path.join(tmpdir(), 'rax-'));
const browser = await chromium.launch({ executablePath, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.goto(`${address}/scripts/mascot/scene.html`);
await page.waitForFunction('window.ready', null, { timeout: 60000 });
for (const [row, [move, n]] of Object.entries(MOVES).entries())
  for (let i = 0; i < n; i++) {
    if (only && i % 4) continue;
    const url = await page.evaluate(([m, t]) => window.shoot(m, t), [move, i / n]);
    writeFileSync(path.join(dir, `${row}-${i}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
await browser.close();
const out = only ?? 'src/assets/images/rax.webp';
execFileSync('python3', ['-c', `
import sys, glob, os
from PIL import Image
d, out, cell, cols, rows = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
sheet = Image.new('RGBA', (cols * cell, rows * cell))
for f in glob.glob(d + '/*.png'):
    r, c = map(int, os.path.basename(f)[:-4].split('-'))
    im = Image.open(f).convert('RGBa').resize((cell, cell), Image.LANCZOS).convert('RGBA')
    sheet.paste(im, (c * cell, r * cell))
sheet.save(out, quality=86, method=6)
`, dir, out, String(CELL), String(Math.max(...Object.values(MOVES))), String(Object.keys(MOVES).length)]);
console.log(out);
