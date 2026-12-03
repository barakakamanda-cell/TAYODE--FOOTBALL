import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'app', 'src', 'main', 'assets');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm'
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const target = path.resolve(root, '.' + pathname);
    if (!target.startsWith(root + path.sep) && target !== root) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    const data = await fs.readFile(target);
    res.writeHead(200, {
      'content-type': mime[path.extname(target)] || 'application/octet-stream',
      'cache-control': 'no-store'
    });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
});

let browser;
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(4173, '127.0.0.1', resolve);
  });
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader'
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__TAYODE_FOOTBALL_READY === true, null, { timeout: 30000 });

  const webgl = await page.evaluate(() => {
    const canvas = document.querySelector('#gameCanvas');
    return !!canvas && canvas.width > 0 && canvas.height > 0 && !!canvas.getContext('webgl2');
  });
  assert.equal(webgl, true, 'Three.js WebGL2 canvas should initialise');

  await page.click('#playBtn');
  await page.waitForFunction(() => !document.querySelector('#matchHud').classList.contains('hidden'));
  assert.equal(await page.locator('#controls').isVisible(), true, 'match controls should become visible');
  assert.equal(await page.locator('#scoreValue').textContent(), '0 - 0', 'match should start at 0-0');

  await page.click('#cameraBtn');
  await page.click('#zoomBtn');
  const stick = await page.locator('#stick').boundingBox();
  assert.ok(stick, 'touch joystick should be present');
  await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2);
  await page.mouse.down();
  await page.mouse.move(stick.x + stick.width / 2 + 22, stick.y + stick.height / 2 - 18, { steps: 3 });
  await page.waitForTimeout(180);
  await page.mouse.up();

  await page.click('#pauseBtn');
  assert.equal(await page.locator('#pausePanel').isVisible(), true, 'pause panel should open');
  await page.click('#resumeBtn');
  assert.equal(await page.locator('#pausePanel').isVisible(), false, 'resume should close pause panel');
  await page.click('#pauseBtn');
  await page.click('#menuBtn');

  await page.click('#leagueBtn');
  assert.equal(await page.locator('#leagueRows tr').count(), 16, 'league table should show sixteen clubs');
  await page.click('#closeLeagueBtn');
  await page.click('[data-mode="league"]');
  await page.click('#playBtn');
  await page.waitForFunction(() => document.querySelector('#competitionName').textContent.includes('LIGI KUU'));
  assert.equal(await page.locator('#matchHud').isVisible(), true, 'league match should start');

  assert.deepEqual(errors, [], 'browser should not report JavaScript or WebGL errors');
  console.log('TAYODE browser smoke test passed: WebGL2 scene, local 3D assets, quick match, touch joystick, camera, pause/resume and sixteen-club league UI.');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
