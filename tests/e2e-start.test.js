/* تاريخ البدء المقترح من مركز العمليات، في متصفح حقيقي: الواجهة الحقيقية + Code.gs الحقيقي على خدمات Apps Script محاكاة
 * node tests/e2e-start.test.js   (يحتاج playwright وإنترنت لخطوط Google و CDN)
 * يحفظ لقطات في tests/out/ */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium } = require('playwright');
const { createEnv } = require('./gas-mock');

const ROOT = path.join(__dirname, '..'), OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const API = 'https://script.google.com/macros/s/TEST/exec';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const SITE = 'http://localhost:' + server.address().port + '/';
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), us = d => d.slice(5, 7) + '/' + d.slice(8) + '/' + d.slice(0, 4);
  const ord = (track, startDate) => ({ orderNumber: 'SO-1', program: 'تحليل السلوك التطبيقي', track, startDate, startBasis: 'activation', total: 100, paid: 100, remaining: 0 });
  const OPS = { 'sure@example.com': [ord('ABAT', day(30))], 'maybe@example.com': [ord('غير محدد', day(25))] };
  const env = createEnv({ ops: b => { const orders = OPS[b.emails[0]] || []; return { code: 200, body: { found: !!orders.length, remaining: 0, orders } }; }, coursesJson: fs.readFileSync(path.join(ROOT, 'templates/courses.json'), 'utf8') });
  env.ctx.setup();
  env.props.SITE_URL = SITE;

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.route('**/assets/config.js', r => r.fulfill({ contentType: 'text/javascript', body: 'window.SLK_CONFIG={API_URL:"' + API + '"};' }));
  await ctx.route(API, async r => {
    const body = JSON.parse(r.request().postData());
    assert.strictEqual(r.request().headers()['content-type'].split(';')[0], 'text/plain');
    const out = env.ctx.doPost({ postData: { contents: JSON.stringify(body) } });
    r.fulfill({ contentType: 'application/json', body: out.content, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  const errors = [];
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept(d.type() === 'prompt' ? 'إصدار بالخطأ' : undefined));

  // دخول الإدارة: أول مرة برابط تعيين كلمة المرور (من الذاكرة المؤقتة كأنه وصل بالإيميل)، بعدها بالبريد وكلمة المرور
  const PW = 'Sulukera2026x';
  async function adminLogin(email) {
    if (!env.props['pw:' + email]) {
      await page.goto(SITE + 'admin.html');
      await page.click('#bForgot'); await page.fill('#rEmail', email); await page.click('#bSendReset');
      await page.waitForFunction(() => /رابط/.test(document.querySelector('#lMsg').textContent));
      const key = [...env.cache.keys()].find(k => k.startsWith('reset:') && env.cache.get(k) === email);
      await page.goto(SITE + 'admin.html?reset=' + key.slice(6));
      await page.fill('#nPass', PW); await page.fill('#nPass2', PW); await page.click('#bSetPass');
    } else {
      await page.goto(SITE + 'admin.html');
      await page.fill('#lEmail', email); await page.fill('#lPass', PW); await page.click('#bLogin');
    }
    await page.waitForSelector('#vAdmin:not(.hide)');
    assert.ok(!page.url().includes('reset='), 'reset token removed from URL');
  }


  env.props.OPS_TOKEN = 't';
  const id = {};
  for (const email of ['sure@example.com', 'maybe@example.com', 'none@example.com']) {
    env.api('requestCode', { email });
    const token = env.api('verifyCode', { email, code: env.cache.get('otp:' + email) }).data.token;
    const r = env.api('submitRequest', { token, data: { courseId: 'abat', nameEn: 'Sara Ahmed', nameAr: 'سارة أحمد الحربي', platformEmail: email,
      city: 'الرياض', phone: '0501234567', survey: [5, 4, 5, 3, 5, 4, 5, 5, 4, 5, 9], comment: 'ممتازة' } });
    assert.strictEqual(r.ok, true, r.error); id[email] = r.data.id;
  }
  await adminLogin('maryam@sulukera.com');
  await page.waitForSelector('tr.click');
  assert.ok((await page.textContent('tr.click[data-id="' + id['sure@example.com'] + '"]')).includes('البدء المقترح: ' + us(day(30))));
  const open = async e => { await page.click('tr.click[data-id="' + id[e] + '"]'); await page.waitForSelector('#dInfo div'); };
  // مؤكد: معبّأ ومصدره مكتوب، ثم معاينة واعتماد
  await open('sure@example.com');
  assert.strictEqual(await page.inputValue('#dStart'), day(30));
  assert.match(await page.textContent('#dStartSrc'), /مقترح من مركز العمليات: تفعيل البرنامج/);
  await page.screenshot({ path: path.join(OUT, 'start-sure.png'), fullPage: true });
  await page.click('#bGen'); await page.waitForSelector('#bOk'); await page.click('#bOk');
  await page.waitForFunction(() => /صدرت الشهادة/.test(document.querySelector('#dMsg').textContent));
  assert.strictEqual(env.api('adminList', { token: (await page.evaluate(() => JSON.parse(localStorage.getItem('slk_admin')))).token }).data.find(x => x.id === id['sure@example.com']).start, day(30));
  await page.click('#bCloseD'); await page.waitForSelector('tr.click');
  // غير مؤكد: الخانة فارغة والخيار بضغطة
  await open('maybe@example.com');
  assert.strictEqual(await page.inputValue('#dStart'), '');
  await page.screenshot({ path: path.join(OUT, 'start-maybe.png'), fullPage: true });
  await page.click('#dSug button');
  assert.strictEqual(await page.inputValue('#dStart'), day(25));
  await page.click('#bCloseD'); await page.waitForSelector('tr.click');
  // غير موجود: يدوي كالسابق
  await open('none@example.com');
  assert.strictEqual(await page.inputValue('#dStart'), ''); assert.ok(!(await page.isVisible('#dSug')));
  assert.deepStrictEqual(errors, []);
  await browser.close(); server.close();
  console.log('✓ e2e تاريخ البدء المقترح: مؤكد يُعبّأ، وغير المؤكد خيار، وغير الموجود يدوي');
})().catch(e => { console.error('✗', e); process.exit(1); });
