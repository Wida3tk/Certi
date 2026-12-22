/* تعذّر إيميل الشهادة وقفل دخول الإدارة، في متصفح حقيقي: الواجهة الحقيقية + Code.gs الحقيقي على خدمات Apps Script محاكاة
 * node tests/e2e-mail.test.js   (يحتاج playwright وإنترنت لخطوط Google و CDN)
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
  const env = createEnv({ coursesJson: fs.readFileSync(path.join(ROOT, 'templates/courses.json'), 'utf8') });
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

  const ADMIN = 'maryam@sulukera.com', msgHas = re => page.waitForFunction(x => new RegExp(x).test(document.querySelector('#dMsg').textContent), re);
  // طلب جاهز من الـ API مباشرة
  const api = (action, b) => env.api(action, b);
  api('requestCode', { email: 'sara@example.com' });
  const t = api('verifyCode', { email: 'sara@example.com', code: env.cache.get('otp:sara@example.com') }).data.token;
  const req = api('submitRequest', { token: t, data: { courseId: 'persuasion-influence', nameEn: 'Sara Ahmed', nameAr: 'سارة أحمد الحربي', platformEmail: 'sara@example.com',
    city: 'الرياض', phone: '0501234567', survey: [5, 4, 5, 3, 5, 4, 5, 5, 4, 5, 9], comment: 'ممتازة' } });
  assert.strictEqual(req.ok, true, req.error);
  await adminLogin(ADMIN);
  const send = env.ctx.MailApp.sendEmail;
  env.ctx.MailApp.sendEmail = () => { throw new Error('quota'); };
  await page.click('tr.click[data-id="' + req.data.id + '"]');
  await page.waitForSelector('#bGen:not(.hide)');
  await page.fill('#dStart', '2026-12-01'); await page.fill('#dEnd', '2026-12-10');
  await page.click('#bGen'); await page.waitForSelector('#bOk'); await page.click('#bOk');
  await msgHas('تعذّر إرسال الإيميل');
  await page.waitForSelector('#bResend');
  await page.screenshot({ path: path.join(OUT, 'mail-failed.png'), fullPage: true });
  await page.click('#bResend'); await msgHas('ما زال الإرسال متعذّراً');
  env.ctx.MailApp.sendEmail = send;
  await page.click('#bResend'); await msgHas('أُرسلت الشهادة SLK-');
  assert.strictEqual(await page.locator('#bResend').count(), 0);
  assert.strictEqual(env.mails.filter(m => m.to === 'sara@example.com' && m.attachments).length, 1);
  // غريب يحاول قفل الحساب: الدخول من نفس الجهاز يبقى يعمل
  await page.click('#logout');
  for (let i = 0; i < 6; i++) api('adminLogin', { email: ADMIN, password: 'bad' });
  assert.match(api('adminLogin', { email: ADMIN, password: PW }).error, /15 دقيقة/);
  await adminLogin(ADMIN);
  assert.deepStrictEqual(errors, []);
  await browser.close(); server.close();
  console.log('✓ e2e تعذّر الإيميل وإعادة الإرسال، ودخول الإدارة من جهاز معروف رغم القفل');
})().catch(e => { console.error('✗', e); process.exit(1); });
