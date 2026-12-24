import assert from 'node:assert/strict';
import { readFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { before, after, test } from 'node:test';
import { firefox } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const routes = ['/', '/about/', '/contact/', '/blog/archives/',
  '/blog/categories/administrative/', '/blog/2013/hello-world/'];
let browser;
before(async () => { await mkdir(path.join(root, 'test-results'), { recursive: true }); browser = await firefox.launch({ headless: true }); });
after(async () => { await browser?.close(); });

async function contextFor(viewport) {
  const context = await browser.newContext({ viewport });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'pages.synthetic.test') {
      assert.equal(url.protocol, 'https:', 'Every external asset request must use HTTPS');
      // Empty synthetic font/widget/analytics fixtures; never contact a provider.
      await route.fulfill({ status: 200, contentType: url.hostname.includes('fonts.') ? 'text/css' : 'application/javascript', body: '' });
      return;
    }
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    assert.ok(file === root || file.startsWith(root + path.sep));
    try {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.xml': 'application/xml' };
      await route.fulfill({ status: 200, contentType: types[path.extname(file)] || 'application/octet-stream', body: await readFile(file) });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await route.fulfill({ status: 404, body: 'Fixture file not found' });
    }
  });
  return context;
}
for (const [device, viewport] of [['desktop', { width: 1280, height: 800 }], ['mobile', { width: 390, height: 844 }]]) {
  for (const route of routes) {
    test(`${device}: actual tracked page ${route} renders without insecure assets`, async () => {
      const context = await contextFor(viewport);
      try {
        const page = await context.newPage(); const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('http://pages.synthetic.test' + route);
        await page.waitForLoadState('networkidle');
        assert.ok((await page.title()).trim().length > 0);
        assert.ok((await page.locator('body').innerText()).trim().length > 100);
        assert.equal(await page.locator('script[src^="http:"],link[href^="http:"],iframe[src^="http:"],img[src^="http:"],form[action^="http:"]').count(), 0);
        assert.deepEqual(errors, []);
        await page.screenshot({ path: path.join(root, 'test-results', `${device}-${route.replaceAll('/', '-') || 'home'}.png`), fullPage: false });
      } finally { await context.close(); }
    });
  }
  test(`${device}: existing blog navigation reaches the real archive`, async () => {
    const context = await contextFor(viewport);
    try {
      const page = await context.newPage(); await page.goto('http://pages.synthetic.test/blog/2013/hello-world/');
      await page.waitForLoadState('networkidle');
      if (device === 'mobile') {
        const menu = page.locator('fieldset.mobile-nav select');
        await menu.selectOption('http://pages.synthetic.test/blog/archives');
      } else { await page.locator('ul.main-navigation').getByRole('link', { name: 'Archives', exact: true }).click(); }
      await page.waitForURL('**/blog/archives*');
      assert.match(await page.locator('body').innerText(), /Hello World/);
    } finally { await context.close(); }
  });
}
