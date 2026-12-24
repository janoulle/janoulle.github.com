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
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  await context.routeWebSocket('**/*', socket => socket.close());
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'pages.synthetic.test') {
      assert.equal(url.protocol, 'https:', 'Every external asset request must use HTTPS');
      // Empty synthetic font/widget/analytics fixtures; never contact a provider.
      await route.fulfill({ status: 200, contentType: url.hostname.includes('fonts.') ? 'text/css' : 'application/javascript', body: '' });
      return;
    }
    if (url.pathname === '/pinboard-fixture') {
      await route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synthetic bookmark widget</title></head><body><main><h1>Bookmark widget</h1><ul id="synthetic-linkroll"></ul></main><script>var linkroll="synthetic-linkroll";var pinboard_user="synthetic";var pinboard_count=2;</script><script src="/javascripts/pinboard.js"></script></body></html>'});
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


for (const [device, viewport] of [['desktop', {width:1280,height:800}], ['mobile', {width:390,height:844}]]) {
  test(device+': actual bookmark widget renders data as text and rejects script URLs',async()=>{
    const context=await contextFor(viewport);
    try {
      const page=await context.newPage();const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto('http://pages.synthetic.test/pinboard-fixture');
      assert.equal(await page.title(),'Synthetic bookmark widget');
      assert.ok(await page.getByRole('heading',{name:'Bookmark widget'}).isVisible());
      await page.waitForFunction(()=>typeof pinboardNS_show_bmarks==='function');
      const label='<svg onload="window.pinboardInjected=true"></svg> Café & "quoted"';
      const description='<script>window.pinboardInjected=true</script> Notes';
      const tag='tag/<svg> & "quoted"';
      await page.evaluate(({label,description,tag})=>pinboardNS_show_bmarks([
        {d:label,u:'https://example.invalid/story?one=1&two=2',n:description,t:[tag],a:'synthetic/author'},
        {d:'Unsafe URL stays readable',u:'javascript:window.pinboardInjected=true',t:[],a:'synthetic'},
        {d:'Credential URL stays readable',u:'https://user:password@example.invalid/story',t:[],a:'synthetic'}
      ]),{label,description,tag});
      const rows=page.locator('#synthetic-linkroll .pin-item');assert.equal(await rows.count(),3);
      assert.equal(await rows.nth(0).locator('.pin-title').innerText(),label);
      assert.equal(await rows.nth(0).locator('.pin-title').getAttribute('href'),'https://example.invalid/story?one=1&two=2');
      assert.equal(await rows.nth(0).locator('.pin-description').innerText(),description);
      assert.equal(await rows.nth(0).locator('.pin-tag').innerText(),tag);
      const expectedTag='https://pinboard.in/u:'+encodeURIComponent('synthetic/author')+'/t:'+encodeURIComponent(tag);
      assert.equal(await rows.nth(0).locator('.pin-tag').getAttribute('href'),expectedTag);
      assert.equal(await rows.nth(1).locator('.pin-title').getAttribute('href'),null);
      assert.equal(await rows.nth(2).locator('.pin-title').getAttribute('href'),null);
      assert.equal(await page.locator('#synthetic-linkroll svg, #synthetic-linkroll script, #synthetic-linkroll img').count(),0);
      assert.notEqual(await page.evaluate(()=>window.pinboardInjected),true);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth),true,'Bookmark content must wrap within the viewport');
      await page.locator('#synthetic-linkroll').screenshot({path:path.join(root,'test-results',device+'-bookmark-text.png')});
      await page.evaluate(()=>pinboardNS_show_bmarks([{d:'Replacement',u:'https://example.invalid/replacement',t:[]}]));
      assert.equal(await page.locator('#synthetic-linkroll .pin-item').count(),1);
      assert.equal(await page.locator('#synthetic-linkroll .pin-title').innerText(),'Replacement');
      await page.evaluate(()=>pinboardNS_show_bmarks(null));
      assert.equal(await page.locator('#synthetic-linkroll .pin-item').count(),0);
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  });
}
