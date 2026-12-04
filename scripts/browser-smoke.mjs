import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'app', 'src', 'main', 'assets');
const mocapManifest = JSON.parse(await fs.readFile(path.join(root, 'mocap', 'asset-manifest.json'), 'utf8'));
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
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-gpu-sandbox'
    ]
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('requestfailed', request => errors.push('Request failed: ' + request.url() + ' ' + request.failure()?.errorText));
  page.on('response', response => { if (response.status() >= 400) errors.push('HTTP ' + response.status() + ': ' + response.url()); });

  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  const diagnostics = await page.evaluate(() => {
    const canvas = document.querySelector('#gameCanvas');
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    return {
      ready: window.__TAYODE_FOOTBALL_READY,
      webgl2Available: !!gl,
      canvasWidth: canvas?.width || 0,
      canvasHeight: canvas?.height || 0,
      warningVisible: !document.querySelector('#webglWarning')?.classList.contains('hidden'),
      title: document.title
    };
  });

  if (diagnostics.ready !== true) {
    if (!diagnostics.webgl2Available && diagnostics.warningVisible) {
      console.warn('WebGL2 is unavailable in this headless runner; running browser UI checks without the 3D renderer.');
      assert.equal(await page.locator('#menu').isVisible(), true, 'main menu should still load when WebGL is unavailable');
      assert.equal(await page.locator('[data-mode]').count(), 4, 'game modes should be present in the menu');
      await page.click('#leagueBtn');
      assert.equal(await page.locator('#leagueRows tr').count(), 16, 'league table should show sixteen clubs');
      await page.click('#closeLeagueBtn');
      assert.deepEqual(errors, [], 'browser UI should not report JavaScript or asset-loading errors');
      console.log('TAYODE browser UI smoke test passed; WebGL rendering was unavailable in the headless runner and is deferred to device testing.');
      process.exit(0);
    }
    assert.fail('3D boot failed: ' + JSON.stringify(diagnostics) + ' errors=' + JSON.stringify(errors));
  }

  assert.equal(diagnostics.webgl2Available, true, 'WebGL2 should be available when renderer boot reports ready');
  assert.ok(diagnostics.canvasWidth > 0 && diagnostics.canvasHeight > 0, '3D canvas should have a render size');

  await page.click('#playBtn');
  await page.waitForFunction(() => !document.querySelector('#matchHud').classList.contains('hidden'));
  assert.equal(await page.locator('#controls').isVisible(), true, 'match controls should become visible');
  if (mocapManifest.enabled === true) {
    await page.waitForFunction(() => ['ready', 'partial', 'error', 'disabled'].includes(window.__TAYODE_MOCAP_STATUS?.state), undefined, { timeout: 30000 });
    const mocapStatus = await page.evaluate(() => window.__TAYODE_MOCAP_STATUS);
    assert.equal(mocapStatus.state, 'ready', 'all selected KinemIQ clips should retarget onto the Footballer skeleton: ' + JSON.stringify(mocapStatus));
    assert.deepEqual([...mocapStatus.retargetedRoles].sort(), ['celebrate', 'save', 'slide', 'sprint'], 'all selected retargeted clips should be active');
  }
  assert.equal(await page.locator('#scoreValue').textContent(), '0 - 0', 'match should start at 0-0');

  // Verify the actual PASI button releases the ball and records a receiver.
  await page.click('#passBtn');
  const passAction = await page.evaluate(() => window.__TAYODE_LAST_ACTION || null);
  assert.equal(passAction?.type, 'pass', 'PASI button should trigger the pass handler');
  assert.equal(passAction?.success, true, 'PASI should release the ball when the controlled player starts in possession: ' + JSON.stringify(passAction));
  assert.ok(Number.isInteger(passAction?.receiver), 'PASI should select a teammate as receiver: ' + JSON.stringify(passAction));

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
