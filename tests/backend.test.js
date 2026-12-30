/* اختبارات القبول للخلفية: node tests/backend.test.js */
const assert = require('assert');
const { createEnv } = require('./gas-mock');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('✓ ' + name); }
  catch (e) { console.error('✗ ' + name + '\n  ' + (e.stack || e)); process.exitCode = 1; }
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
const PDF = Buffer.from('%PDF-1.3\n%fake\n').toString('base64');
const ADMIN = 'maryam@sulukera.com';

/** دخول الإدارة: رابط التعيين من الذاكرة المؤقتة ← كلمة مرور ← جلسة إدارة */
function adminLogin(env, email, pw = 'Sulukera2026x') {
  email = email.toLowerCase();
  const props = env.props;
  if (!props['pw:' + email]) {
    assert.strictEqual(env.api('adminResetRequest', { email }).ok, true);
    const key = [...env.cache.keys()].reverse().find(k => k.startsWith('reset:') && env.cache.get(k) === email);
    assert.ok(key, 'reset link for ' + email);
    const r = env.api('adminSetPassword', { reset: key.slice(6), password: pw });
    assert.strictEqual(r.ok, true, r.error);
    return r.data.token;
  }
  const r = env.api('adminLogin', { email, password: pw });
  assert.strictEqual(r.ok, true, r.error);
  return r.data.token;
}
function login(env, email) {
  assert.strictEqual(env.api('requestCode', { email }).ok, true);
  const code = env.cache.get('otp:' + email.toLowerCase());
  const r = env.api('verifyCode', { email, code });
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  return r.data.token;
}
function fresh(opts) { const env = createEnv(opts); env.ctx.setup(); return env; }
const SURVEY = [5, 4, 5, 3, 5, 4, 5, 5, 4, 5, 9];
const form = (over = {}) => Object.assign({ courseId: 'persuasion-influence', nameEn: 'Sara Ahmed Al-Harbi', nameAr: 'سارة أحمد الحربي',
  platformEmail: 'sara.platform@x.com', city: 'الرياض', phone: '0501234567',
  survey: SURVEY, comment: 'ممتازة' }, over);

test('setup ينشئ تبويبات الطلبات والرضا والسجل فقط', () => {
  const env = fresh();
  const names = env.spreadsheets[env.props.SHEET_ID].getSheets().map(s => s.name);
  assert.strictEqual(names.sort().join(), ['الرضا', 'الطلبات', 'السجل'].sort().join());
  assert.ok(env.props.CERTS_FOLDER && !env.props.PROOFS_FOLDER);
});

test('doGet يرجع حالة فقط', () => {
  const env = fresh();
  assert.strictEqual(JSON.parse(env.ctx.doGet().content).ok, true);
});

test('متدرب جديد: دخول برمز ← طلب كامل ← يظهر في اللوحة', () => {
  const env = fresh();
  const t = login(env, 'Sara@X.com');
  const me = env.api('getMyData', { token: t }).data;
  assert.strictEqual(me.courses.map(c => c.id).join(), 'persuasion-influence,specialist,abat');
  assert.strictEqual(me.courses[0].nameAr, 'فن الإقناع والتأثير'); // غير المفعّلة مخفية
  assert.strictEqual(me.survey.length, 11);
  const r = env.api('submitRequest', { token: t, data: form() });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(env.sheet('الرضا').data.length, 2);
  assert.strictEqual(env.sheet('الرضا').data[1].slice(4, 15).join(), SURVEY.join());
  assert.strictEqual(env.sheet('الرضا').data[1][15], 'ممتازة');
  assert.ok(env.mails.some(m => m.to === 'sara@x.com' && /استلمنا/.test(m.subject) && /يومين إلى ثلاثة أيام عمل/.test(m.htmlBody)));
  const ta = adminLogin(env, ADMIN);
  const list = env.api('adminList', { token: ta }).data;
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].status, 'بانتظار المراجعة');
  const d = env.api('adminGet', { token: ta, id: list[0].id }).data;
  assert.strictEqual(d.phone, '0501234567');
  assert.strictEqual(d.nameAr, 'سارة أحمد الحربي');
});

test('رمز خاطئ 5 مرات يُقفل حتى مع الرمز الصحيح', () => {
  const env = fresh();
  env.api('requestCode', { email: 'a@b.com' });
  const code = env.cache.get('otp:a@b.com');
  for (let i = 0; i < 5; i++) assert.strictEqual(env.api('verifyCode', { email: 'a@b.com', code: '000000' }).ok, false);
  const r = env.api('verifyCode', { email: 'a@b.com', code });
  assert.strictEqual(r.ok, false); assert.match(r.error, /محاولات/);
  assert.strictEqual(env.api('requestCode', { email: 'a@b.com' }).ok, false);
});

test('بدون جلسة أو بجلسة شخص آخر: لا بيانات', () => {
  const env = fresh();
  const t1 = login(env, 'one@x.com');
  env.api('submitRequest', { token: t1, data: form() });
  assert.strictEqual(env.api('getMyData', { token: 'fake' }).ok, false);
  assert.strictEqual(env.api('getMyData', {}).ok, false);
  const t2 = login(env, 'two@x.com');
  assert.strictEqual(env.api('getMyData', { token: t2 }).data.requests.length, 0);
});

test('غير المشرف لا يستدعي أي action إداري', () => {
  const env = fresh();
  const t = login(env, 'student@x.com');
  const r0 = env.api('submitRequest', { token: t, data: form() });
  for (const a of ['adminList', 'adminGet', 'adminReserveNumber', 'adminApprove', 'adminReject', 'adminRevoke']) {
    const r = env.api(a, { token: t, id: r0.data.id, data: { id: r0.data.id } });
    assert.strictEqual(r.ok, false, a); assert.match(r.error, /غير مصرّح/, a);
  }
  // حتى رمز دخول المشرف كمتدرب (OTP) لا يفتح أي إجراء إداري
  const tOtp = login(env, ADMIN);
  assert.match(env.api('adminList', { token: tOtp }).error, /غير مصرّح/);
});

test('إجراء غير معروف أو JSON تالف', () => {
  const env = fresh();
  assert.strictEqual(env.api('setup').ok, false);
  assert.strictEqual(env.api('__proto__').ok, false);
  assert.strictEqual(JSON.parse(env.ctx.doPost({ postData: { contents: '{bad' } }).content).ok, false);
});

test('تحقق المدخلات: اسم عربي، استبيان ناقص، بلا صورة، دورة غير مفعّلة', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  assert.match(env.api('submitRequest', { token: t, data: form({ nameEn: 'سارة' }) }).error, /الإنجليزية/);
  assert.match(env.api('submitRequest', { token: t, data: form({ survey: [5, 5, 0, 5, 5, 5, 5, 5, 5, 5, 5] }) }).error, /استبيان/);
  assert.match(env.api('submitRequest', { token: t, data: form({ survey: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 11] }) }).error, /استبيان/);
  assert.match(env.api('submitRequest', { token: t, data: form({ survey: [6, 5, 5, 5, 5, 5, 5, 5, 5, 5, 10] }) }).error, /استبيان/);
  assert.match(env.api('submitRequest', { token: t, data: form({ comment: '  ' }) }).error, /ملاحظاتك/);
  assert.match(env.api('submitRequest', { token: t, data: form({ nameAr: 'Sara' }) }).error, /بالعربية/);
  assert.match(env.api('submitRequest', { token: t, data: form({ platformEmail: 'x' }) }).error, /المنصة/);
  assert.match(env.api('submitRequest', { token: t, data: form({ city: '' }) }).error, /المدينة/);
  assert.match(env.api('submitRequest', { token: t, data: form({ phone: '' }) }).error, /الجوال/);
  assert.match(env.api('submitRequest', { token: t, data: form({ phone: '05x1' }) }).error, /الجوال/);
  assert.strictEqual(env.api('submitRequest', { token: t, data: form({ phone: '+966 50 123 4567' }) }).ok, true);
  assert.match(env.api('submitRequest', { token: t, data: form({ courseId: 'old-course' }) }).error, /الدورة/);
});

test('معادلة في التعليق تُخزّن نصاً', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  env.api('submitRequest', { token: t, data: form({ comment: '=IMPORTXML("http://x")', phone: '+966500000000' }) });
  assert.strictEqual(env.sheet('الرضا').data[1][15], "'=IMPORTXML(\"http://x\")");
});

test('طلب مكرر لنفس الدورة يُرفض برسالة واضحة', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  assert.strictEqual(env.api('submitRequest', { token: t, data: form() }).ok, true);
  const r = env.api('submitRequest', { token: t, data: form() });
  assert.strictEqual(r.ok, false); assert.match(r.error, /قيد المراجعة/);
});

test('الإرسال التجريبي يصل للمراجِعة فقط ولا يغيّر الحالة', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const ta = adminLogin(env, ADMIN);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  env.mails.length = 0;
  const r = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, test: true, start: '2026-09-07', end: '2026-09-09' } });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(env.mails.length, 1);
  assert.strictEqual(env.mails[0].to, ADMIN);
  assert.match(env.mails[0].subject, /تجربة/);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.status, 'بانتظار المراجعة');
  assert.strictEqual(Object.keys(env.files).filter(k => env.files[k].folder === env.props.CERTS_FOLDER).length, 0);
});

test('دورة بتاريخين ثابتين (فن الإقناع والتأثير 7–9 سبتمبر): تظهر للوحة، وتاريخ مختلف يُرفض', () => {
  const env = fresh();
  const list = JSON.parse(JSON.stringify(env.ctx.courses_())); list.find(c => c.id === 'persuasion-influence').fixedDates = { start: '2026-09-07', end: '2026-09-09' };
  env.ctx.CacheService.getScriptCache().put('courses', JSON.stringify(list), 600);
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const ta = adminLogin(env, ADMIN);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(env.api('adminGet', { token: ta, id }).data.fixedDates)), { start: '2026-09-07', end: '2026-09-09' });
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  assert.match(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-07', end: '2026-12-30' } }).error, /ثابتان/);
  assert.strictEqual(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-07', end: '2026-09-09' } }).ok, true);
});

test('الاعتماد ← Drive + إيميل بالمرفق + صادرة + شهاداتي + تحميل + تحقق + إلغاء', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const ta = adminLogin(env, ADMIN);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  assert.match(num.certNo, /^SLK-\d{4}-000001$/);
  assert.strictEqual(num.verifyUrl, 'https://certificates.sulukera.com/?v=' + num.certNo);
  // رقم غير مطابق يُرفض
  assert.strictEqual(env.api('adminApprove', { token: ta, data: { id, certNo: 'SLK-2026-999999', pdf: PDF, start: '2026-09-07', end: '2026-09-09' } }).ok, false);
  // ملف ليس PDF يُرفض
  assert.strictEqual(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PNG, start: '2026-09-07', end: '2026-09-09' } }).ok, false);
  env.mails.length = 0;
  const r = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-07', end: '2026-09-09' } });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(env.mails.length, 1);
  assert.strictEqual(env.mails[0].to, 's@x.com');
  assert.strictEqual(env.mails[0].attachments[0].getMimeType(), 'application/pdf');
  assert.strictEqual(env.mails[0].replyTo, 'care@sulukera.com');
  assert.ok(env.mails[0].htmlBody.includes(num.verifyUrl));
  assert.strictEqual(Object.keys(env.files).filter(k => env.files[k].folder === env.props.CERTS_FOLDER).length, 1);
  // صادرة مسبقاً
  assert.match(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-07', end: '2026-09-09' } }).error, /صادرة/);
  const mine = env.api('getMyData', { token: t }).data.requests[0];
  assert.strictEqual(mine.status, 'صادرة'); assert.strictEqual(mine.certNo, num.certNo);
  const dl = env.api('downloadMyCert', { token: t, certNo: num.certNo }).data;
  assert.strictEqual(Buffer.from(dl.data, 'base64').toString().slice(0, 4), '%PDF');
  // متدرب آخر لا يحمّلها
  const t2 = login(env, 'other@x.com');
  assert.strictEqual(env.api('downloadMyCert', { token: t2, certNo: num.certNo }).ok, false);
  // تحقق عام (بلا جلسة)
  const v = env.api('verify', { certNo: num.certNo.toLowerCase() }).data;
  assert.strictEqual(v.status, 'valid'); assert.strictEqual(v.name, 'Sara Ahmed Al-Harbi');
  assert.strictEqual(v.start, '2026-09-07'); assert.strictEqual(v.end, '2026-09-09');
  assert.strictEqual(env.api('verify', { certNo: 'SLK-2026-000777' }).data.status, 'notfound');
  assert.strictEqual(env.api('verify', { certNo: '<script>' }).data.status, 'notfound');
  // طلب جديد لنفس الدورة بعد الإصدار
  assert.match(env.api('submitRequest', { token: t, data: form() }).error, /صادرة لك مسبقاً/);
  // إلغاء
  assert.strictEqual(env.api('adminRevoke', { token: ta, id, reason: 'خطأ' }).ok, true);
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.status, 'revoked');
  assert.strictEqual(env.api('downloadMyCert', { token: t, certNo: num.certNo }).ok, false);
});

test('الرفض يرسل السبب للمتدرب ويسمح بطلب جديد', () => {
  const env = fresh();
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const ta = adminLogin(env, ADMIN);
  assert.match(env.api('adminReject', { token: ta, id, reason: '' }).error, /سبب/);
  env.mails.length = 0;
  assert.strictEqual(env.api('adminReject', { token: ta, id, reason: 'الصورة غير واضحة' }).ok, true);
  assert.strictEqual(env.mails[0].to, 's@x.com');
  assert.ok(env.mails[0].htmlBody.includes('الصورة غير واضحة'));
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests[0].note, 'الصورة غير واضحة');
  assert.strictEqual(env.api('adminReserveNumber', { token: ta, id }).ok, false);
  assert.strictEqual(env.api('submitRequest', { token: t, data: form() }).ok, true);
});

test('الأرقام التسلسلية لا تتكرر', () => {
  const env = fresh();
  const ta = adminLogin(env, ADMIN);
  const nums = new Set();
  for (let i = 0; i < 5; i++) {
    const t = login(env, 's' + i + '@x.com');
    const id = env.api('submitRequest', { token: t, data: form() }).data.id;
    nums.add(env.api('adminReserveNumber', { token: ta, id }).data.certNo);
    // الحجز مرة ثانية يرجع نفس الرقم
    assert.ok(nums.has(env.api('adminReserveNumber', { token: ta, id }).data.certNo));
  }
  assert.strictEqual(nums.size, 5);
  assert.ok(nums.has('SLK-' + new Date().getFullYear() + '-000005'));
});

test('قائمة المشرفين ورابط الموقع من Script Properties', () => {
  const env = fresh();
  env.props.ADMINS = 'boss@x.com';
  env.props.SITE_URL = 'https://wida3tk.github.io/certi';
  env.api('adminResetRequest', { email: ADMIN });
  assert.ok(![...env.cache.keys()].some(k => k.startsWith('reset:')), 'removed admin gets no reset link');
  const tb = adminLogin(env, 'boss@x.com');
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  assert.strictEqual(env.api('adminReserveNumber', { token: tb, id }).data.verifyUrl.split('?')[0], 'https://wida3tk.github.io/certi/');
});

test('شرط 10 أيام: من 1 إلى 10 مسموح، ومن 1 إلى 9 ممنوع', () => {
  const env = fresh();
  assert.strictEqual(env.ctx.daysInclusive_('2026-09-01', '2026-09-10'), 10);
  assert.strictEqual(env.ctx.daysInclusive_('2026-02-25', '2026-03-06'), 10);
  const t = login(env, 's@x.com');
  const id = env.api('submitRequest', { token: t, data: form({ courseId: 'specialist' }) }).data.id;
  const ta = adminLogin(env, ADMIN);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.minDays, 10);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  const r9 = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-01', end: '2026-09-09' } });
  assert.strictEqual(r9.ok, false); assert.match(r9.error, /10 أيام/);
  const r10 = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-01', end: '2026-09-10' } });
  assert.strictEqual(r10.ok, true, r10.error);
});

test('الإرسال: الرد إلى care@ دائماً، والإعداد يشارك المجلد مع الفريق', () => {
  const env = fresh();
  login(env, 's@x.com');
  assert.strictEqual(env.mails[0].replyTo, 'care@sulukera.com');
  assert.strictEqual(env.mails[0].name, 'سلوكيرا | Sulukera');
  const sh = env.shared[env.props.ROOT_FOLDER] || [];
  assert.strictEqual(sh.sort().join(), ['care@sulukera.com', 'ehamdan@sulukera.com', 'raljalajil@sulukera.com'].join());
});

test('الفريق: المساعد والمحاسب مشرفون', () => {
  const env = fresh();
  for (const e of ['ehamdan@sulukera.com', 'Raljalajil@sulukera.com']) assert.strictEqual(env.api('adminList', { token: adminLogin(env, e) }).ok, true, e);
});

test('دخول الإدارة بكلمة المرور: تعيين برابط، قفل بعد 5 محاولات، لا يكشف الأعضاء، كلمة المرور لا تُخزَّن', () => {
  const env = fresh();
  // غير عضو: نفس الرد ولا رابط
  const r0 = env.api('adminResetRequest', { email: 'stranger@x.com' });
  assert.strictEqual(r0.ok, true);
  assert.ok(![...env.cache.keys()].some(k => k.startsWith('reset:')));
  assert.strictEqual(env.mails.filter(m => m.to === 'stranger@x.com').length, 0);
  // قبل التعيين: لا دخول
  assert.strictEqual(env.api('adminLogin', { email: ADMIN, password: 'whatever123' }).ok, false);
  // كلمة مرور ضعيفة
  env.api('adminResetRequest', { email: ADMIN });
  const key = [...env.cache.keys()].find(k => k.startsWith('reset:')).slice(6);
  assert.ok(env.mails.some(m => m.to === ADMIN && m.htmlBody.includes('admin.html?reset=' + key)));
  assert.match(env.api('adminSetPassword', { reset: key, password: 'short1' }).error, /قصيرة/);
  assert.match(env.api('adminSetPassword', { reset: key, password: 'onlyletterspass' }).error, /أرقام/);
  const ok = env.api('adminSetPassword', { reset: key, password: 'Sulukera2026x' });
  assert.strictEqual(ok.ok, true, ok.error);
  assert.strictEqual(env.api('adminSetPassword', { reset: key, password: 'Another2026xx' }).ok, false, 'one-time link');
  // كلمة المرور نفسها غير مخزنة
  assert.ok(!JSON.stringify(env.props).includes('Sulukera2026x'));
  // دخول صحيح وجلسة إدارة تعمل، وتسجيل الخروج يلغيها
  const t = env.api('adminLogin', { email: 'Maryam@Sulukera.com', password: 'Sulukera2026x' }).data.token;
  assert.strictEqual(env.api('adminMe', { token: t }).data.email, ADMIN);
  env.api('adminLogout', { token: t });
  assert.strictEqual(env.api('adminList', { token: t }).ok, false);
  // 5 محاولات خاطئة ← قفل حتى مع الصحيحة
  for (let i = 0; i < 5; i++) assert.strictEqual(env.api('adminLogin', { email: ADMIN, password: 'wrong' + i }).ok, false);
  assert.match(env.api('adminLogin', { email: ADMIN, password: 'Sulukera2026x' }).error, /أُقفل|كثيرة/);
  // جلسة المتدرب لا تُقبل للإدارة، وجلسة الإدارة لا تُقبل كمتدرب
  const ts = login(env, 's@x.com');
  assert.strictEqual(env.api('adminList', { token: ts }).ok, false);
});

test('رحلات أقل: الدخول يرجع بيانات البوابة، والتقديم يرجع القائمة، وقائمة الإدارة فيها التفاصيل', () => {
  const env = fresh();
  env.api('requestCode', { email: 'q@x.com' });
  const v = env.api('verifyCode', { email: 'q@x.com', code: env.cache.get('otp:q@x.com') }).data;
  assert.strictEqual(v.data.survey.length, 11); assert.ok(v.data.courses.length);
  const r = env.api('submitRequest', { token: v.token, data: form() }).data;
  assert.strictEqual(r.requests[0].id, r.id); assert.strictEqual(r.requests[0].status, 'بانتظار المراجعة');
  const l = env.api('adminList', { token: adminLogin(env, ADMIN) }).data[0];
  assert.strictEqual(l.phone, '0501234567'); assert.strictEqual(l.courseId, 'persuasion-influence'); assert.strictEqual(l.platformEmail, 'sara.platform@x.com');
});

test('تذكّرني: جلسة موقّعة 30 يوماً، لا تُزوَّر ولا تنتهي بانتهاء ذاكرة الخادم', () => {
  const env = fresh();
  env.api('requestCode', { email: 'r@x.com' });
  const tok = env.api('verifyCode', { email: 'r@x.com', code: env.cache.get('otp:r@x.com'), remember: true }).data.token;
  assert.ok(tok.startsWith('r1.'));
  assert.ok(![...env.cache.keys()].some(k => k === 'tok:' + tok), 'not stored server-side');
  assert.strictEqual(env.api('getMyData', { token: tok }).data.email, 'r@x.com');
  // تزوير: تغيير البريد داخل الرمز يُرفض
  const [p, , sig] = tok.split('.');
  const fake = p + '.' + Buffer.from('boss@x.com|' + (Date.now() + 1e9)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') + '.' + sig;
  assert.strictEqual(env.api('getMyData', { token: fake }).ok, false);
  // منتهي الصلاحية يُرفض
  const expired = env.ctx.signedToken_('r@x.com', Date.now() - 1000);
  assert.strictEqual(env.api('getMyData', { token: expired }).ok, false);
  // لا يفتح الإدارة
  assert.strictEqual(env.api('adminList', { token: tok }).ok, false);
});

test('طلب عدة شهادات مرة واحدة: طلب مستقل لكل دورة، مجموعة واحدة، المكرر يُتخطّى، إيميل واحد', () => {
  const env = fresh();
  const t = login(env, 'm@x.com');
  // واحدة موجودة مسبقاً
  env.api('submitRequest', { token: t, data: form() });
  env.mails.length = 0;
  const r = env.api('submitRequest', { token: t, data: form({ courseId: undefined, courseIds: ['persuasion-influence', 'specialist', 'specialist'] }) });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.data.ids.length, 1, 'duplicate in list + already pending skipped');
  assert.strictEqual(r.data.skipped.length, 1); assert.match(r.data.skipped[0].reason, /قيد المراجعة/);
  assert.strictEqual(env.mails.length, 1);
  // جديدان معاً ← مجموعة
  env.ctx.CacheService.getScriptCache().remove('courses');
  const t2 = login(env, 'n@x.com');
  const r2 = env.api('submitRequest', { token: t2, data: form({ courseIds: ['persuasion-influence', 'specialist'] }) }).data;
  assert.strictEqual(r2.ids.length, 2); assert.match(r2.group, /^GRP-/);
  assert.strictEqual(r2.requests.length, 2);
  const ta = adminLogin(env, ADMIN);
  const l = env.api('adminList', { token: ta }).data.filter(x => x.email === 'n@x.com');
  assert.strictEqual(l.length, 2); assert.strictEqual(l[0].group, l[1].group);
  // رفض واحدة واعتماد الأخرى مستقلان
  assert.strictEqual(env.api('adminReject', { token: ta, id: r2.ids[0], reason: 'اسم الدورة غير مطابق للدورات المشترك فيها' }).ok, true);
  assert.strictEqual(env.api('adminGet', { token: ta, id: r2.ids[1] }).data.status, 'بانتظار المراجعة');
  // كلها مكررة ← خطأ واضح
  assert.match(env.api('submitRequest', { token: t2, data: form({ courseIds: ['specialist'] }) }).error, /قيد المراجعة/);
  // الحد الأقصى
  assert.match(env.api('submitRequest', { token: t2, data: form({ courseIds: Array.from({ length: 16 }, (_, i) => 'c' + i) }) }).error, /15/);
});

test('استيراد ردود Google Form من تاريخ معيّن: معاينة بلا كتابة، استيراد بلا تكرار، بلا إيميلات', () => {
  // نفس عناوين الشيت الحقيقي «البيانات المطلوبة لاستكمال إصدار الشهادة (الردود)»
  const H = ['طابع زمني', 'الاسم الثلاثي باللغة العربية :', 'الاسم الثلاثي باللغة الإنجليزية : ', 'البريد الإلكتروني لإرسال الشهادة :', 'البرنامج التدريبي :',
    'رقم التواصل :', 'الحالة', 'أقر بأن المعلومات المدخلة صحيحة، وأن البيانات تخضع لتدقيق فريق منصة رشد', 'العمود 1'];
  const row = (d, email, course, st) => [d, 'سارة', 'Sara Ali', email, course, '0501234567', st || '', 'أقر', ''];
  const FORM = '1EQeszwFORMxxxxxxxxxxxxxxxxxxxxx';
  const env = createEnv({ extraSheets: { [FORM]: { 'ردود النموذج 1': [H,
    row(new Date(2026, 10, 20, 10), 'old@x.com', 'فن الإقناع والتأثير'),
    row(new Date(2026, 10, 22, 9), 'a@x.com', 'فن الاقناع و التأثير'),
    row(new Date(2026, 10, 23, 9), 'b@x.com', 'إعداد الأخصائي'),
    row(new Date(2026, 10, 23, 11), 'c@x.com', 'دورة غير معروفة'),
    row(new Date(2026, 10, 24, 8), 'd@x.com', 'قديمة'),
    row(new Date(2026, 10, 24, 9), 'e@x.com', 'فن الإقناع والتأثير', 'تم الإرسال'),
    row(new Date(2026, 10, 24, 10), 'f@x.com', 'شهادة فني تحليل السلوك التطبيقي ABAT'),
  ] } } });
  // التاريخ داخل سياق vm
  const VDate = require('vm').runInContext('Date', env.ctx);
  env.spreadsheets[FORM].sheets[0].data.forEach((r, i) => { if (i && r[0] instanceof Date) r[0] = new VDate(r[0].getTime()); });
  env.ctx.setup();
  const ta = adminLogin(env, ADMIN);
  const url = 'https://docs.google.com/spreadsheets/d/' + FORM + '/edit#gid=1';
  // b@ قدّم طلباً على الموقع لنفس الدورة ← يُتخطّى رده في الفورم
  env.api('submitRequest', { token: login(env, 'b@x.com'), data: form({ courseIds: ['specialist'] }) });
  const p = env.api('adminImportPreview', { token: ta, url, from: '2026-11-22' });
  assert.strictEqual(p.ok, true, p.error);
  assert.strictEqual(p.data.total, 6, 'from date filter'); assert.strictEqual(p.data.handled, 1);
  assert.strictEqual(p.data.ready, 2, 'alias «فني» matched ABAT; b@ skipped'); assert.strictEqual(p.data.onSite, 1); assert.strictEqual(p.data.unmatched, 2);
  assert.ok(p.data.courses.some(c => c.name === 'قديمة' && c.inactive));
  assert.strictEqual(env.sheet('الطلبات').data.length, 2, 'preview writes nothing');
  env.mails.length = 0;
  const r = env.api('adminImport', { token: ta, url, from: '2026-11-22' });
  assert.strictEqual(r.ok, true, r.error); assert.match(r.data, /المستوردة: 2،/); assert.match(r.data, /تُخطّي 1/);
  assert.strictEqual(env.mails.length, 0);
  const l = env.api('adminList', { token: ta }).data;
  assert.strictEqual(l.length, 3); assert.ok(l.every(x => x.status === 'بانتظار المراجعة'));
  assert.strictEqual(l.filter(x => x.email === 'b@x.com').length, 1, 'no duplicate from form');
  assert.ok(l.some(x => x.email === 'f@x.com' && x.courseId === 'abat' && x.course === 'شهادة أخصائي تحليل السلوك التطبيقي ABAT'));
  assert.ok(l.some(x => x.email === 'a@x.com' && x.date === '2026-11-22' && x.courseId === 'persuasion-influence'));
  // مرة ثانية: لا تكرار
  assert.match(env.api('adminImport', { token: ta, url, from: '2026-11-22' }).data, /المستوردة: 0،/);
  // المتدرب يرى طلبه المستورد
  assert.strictEqual(env.api('getMyData', { token: login(env, 'a@x.com') }).data.requests.length, 1);
  // غير المشرف ممنوع، والشيت غير المتاح رسالة واضحة
  assert.strictEqual(env.api('adminImportPreview', { token: login(env, 'z@x.com'), url, from: '2026-11-22' }).ok, false);
  assert.match(env.api('adminImportPreview', { token: ta, url: 'https://docs.google.com/spreadsheets/d/NOPExxxxxxxxxxxxxxxxxxxxxxxx/edit', from: '2026-11-22' }).error, /care@/);
});

test('نسخ القالب: اختيار النسخة عند الاعتماد، وحفظها، ورفض قالب لا يخص الدورة؛ والاسم البديل يُطابق في الاستيراد', () => {
  const env = fresh();
  const t = login(env, 'v@x.com');
  const id = env.api('submitRequest', { token: t, data: form({ courseIds: ['abat'] }) }).data.id;
  const ta = adminLogin(env, ADMIN);
  const g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.templates.map(x => x.dir).join(), 'abat-baik,abat-ghazal');
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  const base = { id, certNo: num.certNo, pdf: PDF, start: '2026-09-01', end: '2026-09-12' };
  assert.match(env.api('adminApprove', { token: ta, data: Object.assign({ template: 'vb-mapp' }, base) }).error, /لا يخص/);
  assert.strictEqual(env.api('adminApprove', { token: ta, data: Object.assign({ template: 'abat-ghazal' }, base) }).ok, true);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.template, 'abat-ghazal');
  assert.strictEqual(env.sheet('الطلبات').data[0].indexOf('القالب') >= 0, true);
  // الاسم البديل («فني») يُطابق «أخصائي» بعد التطبيع
  assert.strictEqual(env.ctx.normAr_('شهادة فني تحليل السلوك التطبيقي ABAT') !== env.ctx.normAr_('شهادة أخصائي تحليل السلوك التطبيقي ABAT'), true);
  const c = env.ctx.courses_().find(x => x.id === 'abat');
  assert.ok(c.aliases.length === 1);
});

test('توحيد الاسم الإنجليزي: أول حرف كبير والباقي صغير', () => {
  const env = fresh();
  const f = env.ctx.titleName_;
  assert.strictEqual(f('REEM ABDUKARIRI'), 'Reem Abdukariri');
  assert.strictEqual(f('  sara   ahmed AL-HARBI '), 'Sara Ahmed Al-Harbi');
  assert.strictEqual(f('Dr.REDA GAD'), 'Dr.Reda Gad');
  assert.strictEqual(f("o'NEIL mcdonald"), "O'Neil Mcdonald");
  const t = login(env, 'reem@x.com');
  env.api('submitRequest', { token: t, data: form({ nameEn: 'REEM ABDUKARIRI' }) });
  const ta = adminLogin(env, ADMIN);
  assert.strictEqual(env.api('adminList', { token: ta }).data[0].nameEn, 'Reem Abdukariri');
});

test('المخالصة المالية: المالية ← التوقيع ← PDF + سجل ← إطلاق الشهادة المعلّقة تلقائياً', () => {
  const courses = JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'Persuasion', type: 'short', active: true },
    { id: 'obm-c', nameAr: 'رخصة الاستشاري OBM-C', name: 'OBM-C', type: 'long', clearance: true, active: true,
      templates: [{ dir: 'obmc-a', label: 'A' }, { dir: 'obmc-b', label: 'B' }] }]);
  const env = createEnv({ coursesJson: courses }); env.ctx.setup();
  const t = login(env, 'l@x.com');
  env.mails.length = 0;
  const id = env.api('submitRequest', { token: t, data: form({ courseIds: ['obm-c'] }) }).data.id;
  assert.ok(env.mails.some(m => m.to === 'raljalajil@sulukera.com' && /مخالصة/.test(m.subject)), 'finance notified');
  const ta = adminLogin(env, ADMIN);
  let g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.clearance, 'بانتظار المالية');
  // المتدرب لا يرى المخالصة قبل جاهزيتها
  assert.match(env.api('clearanceView', { token: t, id }).error, /غير جاهزة/);
  // اعتماد الشهادة قبل المخالصة ← تُحفظ ولا تُرسل
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  env.mails.length = 0;
  const ap = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-11-20' } });
  assert.strictEqual(ap.ok, true, ap.error); assert.match(ap.data, /تلقائياً/);
  assert.strictEqual(env.mails.length, 0, 'certificate held, no email');
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.status, 'معتمدة بانتظار المخالصة');
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.status, 'notfound', 'held cert not public yet');
  // تغيير قالب الشهادة المعلّقة قبل إرسالها: نفس الرقم، الملف يُستبدل، تبقى معلّقة بلا إيميل
  assert.strictEqual(env.api('adminReserveNumber', { token: ta, id }).data.certNo, num.certNo);
  const re = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-11-20', template: 'obmc-b' } });
  assert.strictEqual(re.ok, true, re.error); assert.strictEqual(env.mails.length, 0, 'still held');
  g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.status, 'معتمدة بانتظار المخالصة'); assert.strictEqual(g.template, 'obmc-b');
  // يوجد مبلغ ← بانتظار السداد
  assert.strictEqual(env.api('adminClearance', { token: ta, id, data: { outcome: 'due' } }).ok, true);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.clearance, 'بانتظار السداد');
  // تم السداد بلا بيانات ← خطأ، ثم ببيانات ← بانتظار التوقيع وإيميل للمتدرب
  assert.match(env.api('adminClearance', { token: ta, id, data: { outcome: 'paid' } }).error, /أكملي/);
  const cd = { outcome: 'paid', program: 'برنامج OBM-C', hours: '6 مواد', total: 'SR 3957.15', start: '2025-10-21', clearDate: '2026-11-18' };
  env.mails.length = 0;
  const cr = env.api('adminClearance', { token: ta, id, data: cd });
  assert.strictEqual(cr.ok, true, cr.error); assert.match(cr.data, /CLR-/);
  assert.ok(env.mails.some(m => m.to === 'l@x.com' && /جاهزة للتوقيع/.test(m.subject)));
  // متدرب آخر لا يرى ولا يوقّع
  const t2 = login(env, 'other@x.com');
  assert.strictEqual(env.api('clearanceView', { token: t2, id }).ok, false);
  // المتدرب يطّلع
  const v = env.api('clearanceView', { token: t, id }).data;
  assert.strictEqual(v.total, 'SR 3957.15'); assert.strictEqual(v.name, 'سارة أحمد الحربي'); assert.strictEqual(v.text.length, 3);
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests[0].clearance, 'بانتظار التوقيع');
  // توقيع بلا إقرار / بلا رسم ← يُرفض
  const sig = 'data:image/png;base64,' + Buffer.alloc(2000, 7).toString('base64');
  assert.match(env.api('clearanceSign', { token: t, id, data: { agree: false, signature: sig } }).error, /الإقرار/);
  assert.match(env.api('clearanceSign', { token: t, id, data: { agree: true, signature: 'x' } }).error, /توقيعك/);
  // التوقيع ← PDF في Drive، نسخ للمتدرب والمالية، والشهادة المعلّقة تُرسل
  env.mails.length = 0;
  const sres = env.api('clearanceSign', { token: t, id, data: { agree: true, signature: sig, ua: 'Test Browser' } });
  assert.strictEqual(sres.ok, true, sres.error);
  g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.clearance, 'موقّعة'); assert.strictEqual(g.status, 'صادرة'); assert.ok(g.clearanceFile);
  assert.ok(env.mails.some(m => m.to === 'l@x.com' && /الموقّعة/.test(m.subject) && m.attachments));
  assert.ok(env.mails.some(m => m.to === 'raljalajil@sulukera.com' && /تم توقيع/.test(m.subject)));
  assert.ok(env.mails.some(m => m.to === 'l@x.com' && /🎓/.test(m.subject)), 'held certificate released');
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.status, 'valid');
  // المستند: البيانات + الإقرار + سجل التوقيع، والمستند المؤقت حُذف
  const doc = Object.values(env.docs)[0];
  const txt = doc.text.join('\n');
  ['SR 3957.15', 'سارة أحمد الحربي', 'أقر وأؤكد', 'سجل التوقيع الإلكتروني', 'اطلاع المتدرب', 'Test Browser'].forEach(k => assert.ok(txt.includes(k), k));
  assert.strictEqual(doc.trashed, true); assert.ok(doc.images >= 2, 'logo/stamp + signature');
  assert.match(doc.html, /<body dir="rtl">/); assert.strictEqual(doc.font, 'IBM Plex Sans Arabic'); assert.ok(doc.pageBreak, 'audit log on its own page');
  assert.ok(doc.html.includes('alt="signature"'));
  // التحميل للمتدرب، والتوقيع مرة ثانية مرفوض
  assert.strictEqual(Buffer.from(env.api('downloadMyClearance', { token: t, id }).data.data, 'base64').toString().slice(0, 4), '%PDF');
  assert.match(env.api('clearanceSign', { token: t, id, data: { agree: true, signature: sig } }).error, /مسبقاً/);
  // دورة بلا مخالصة لا تتأثر
  const id2 = env.api('submitRequest', { token: t, data: form() }).data.id;
  assert.strictEqual(env.api('adminGet', { token: ta, id: id2 }).data.clearance, '');
  assert.match(env.api('adminClearance', { token: ta, id: id2, data: { outcome: 'nodue' } }).error, /لا يحتاج/);
});

test('طلب قائم قبل تفعيل المخالصة لبرنامجه يُعامل «بانتظار المالية»، والصادر قبلها لا يتأثر', () => {
  const env = fresh();
  const t = login(env, 'pre@x.com');
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const ta = adminLogin(env, ADMIN);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.clearance, '');
  // تفعيل المخالصة للدورة لاحقاً
  const list = JSON.parse(JSON.stringify(env.ctx.courses_())); list.find(c => c.id === 'persuasion-influence').clearance = true;
  env.ctx.CacheService.getScriptCache().put('courses', JSON.stringify(list), 600);
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.clearance, 'بانتظار المالية');
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests[0].clearance, '', 'trainee sees no finance stage');
  assert.strictEqual(env.api('adminClearance', { token: ta, id, data: { outcome: 'due' } }).ok, true);
});

test('مخالصة اختيارية (OBM-P) بالتحويل اليدوي، و«لا يحتاج مخالصة» يطلق الشهادة المعلّقة', () => {
  const courses = JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'Persuasion', type: 'short', active: true },
    { id: 'obm-p', nameAr: 'رخصة الممارس OBM-P', name: 'OBM-P', type: 'long', active: true },
    { id: 'qasp-s', nameAr: 'QASP-S', name: 'QASP-S', type: 'long', clearance: true, active: true }]);
  const env = createEnv({ coursesJson: courses }); env.ctx.setup();
  const t = login(env, 'p@x.com'); const ta = adminLogin(env, ADMIN);
  // OBM-P: لا مخالصة تلقائياً، لكن يمكن تحويله
  const id = env.api('submitRequest', { token: t, data: form({ courseIds: ['obm-p'] }) }).data.id;
  let g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.clearance, ''); assert.strictEqual(g.canStartClr, true);
  env.mails.length = 0;
  const st = env.api('adminClearanceStart', { token: ta, id });
  assert.strictEqual(st.ok, true, st.error);
  assert.ok(env.mails.some(m => m.to === 'raljalajil@sulukera.com'), 'finance notified');
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.clearance, 'بانتظار المالية');
  assert.match(env.api('adminClearanceStart', { token: ta, id }).error, /مسبقاً/);
  // المتدرب لا يستطيع التحويل
  assert.strictEqual(env.api('adminClearanceStart', { token: t, id }).ok, false);
  // QASP-S: مخالصة تلقائياً، واعتماد قبلها ← معلّقة، ثم المحاسب «لا يحتاج مخالصة» ← تُرسل الشهادة
  const id2 = env.api('submitRequest', { token: t, data: form({ courseIds: ['qasp-s'] }) }).data.id;
  assert.strictEqual(env.api('adminGet', { token: ta, id: id2 }).data.clearance, 'بانتظار المالية');
  const num = env.api('adminReserveNumber', { token: ta, id: id2 }).data;
  env.api('adminApprove', { token: ta, data: { id: id2, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-11-20' } });
  assert.strictEqual(env.api('adminGet', { token: ta, id: id2 }).data.status, 'معتمدة بانتظار المخالصة');
  env.mails.length = 0;
  const nn = env.api('adminClearance', { token: ta, id: id2, data: { outcome: 'none' } });
  assert.strictEqual(nn.ok, true, nn.error); assert.match(nn.data, /أُرسلت الشهادة/);
  g = env.api('adminGet', { token: ta, id: id2 }).data;
  assert.strictEqual(g.clearance, 'لا تحتاج مخالصة'); assert.strictEqual(g.status, 'صادرة');
  assert.ok(env.mails.some(m => m.to === 'p@x.com' && /🎓/.test(m.subject)));
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.status, 'valid');
  // «لا يحتاج» قبل الاعتماد ← الاعتماد يرسل مباشرة
  const id3 = env.api('submitRequest', { token: login(env, 'q@x.com'), data: form({ courseIds: ['qasp-s'] }) }).data.id;
  env.api('adminClearance', { token: ta, id: id3, data: { outcome: 'none' } });
  const n3 = env.api('adminReserveNumber', { token: ta, id: id3 }).data;
  env.mails.length = 0;
  env.api('adminApprove', { token: ta, data: { id: id3, certNo: n3.certNo, pdf: PDF, start: '2026-01-01', end: '2026-11-20' } });
  assert.strictEqual(env.api('adminGet', { token: ta, id: id3 }).data.status, 'صادرة');
  assert.ok(env.mails.some(m => m.to === 'q@x.com' && /🎓/.test(m.subject)));
});

test('تعديل الاسم برسوم: طلب المتدرب ← المحاسب ← إعادة الإصدار بنفس الرقم، والرفض، والسجل', () => {
  const env = fresh();
  const t = login(env, 'nc@x.com'); const ta = adminLogin(env, ADMIN);
  const id = env.api('submitRequest', { token: t, data: form({ nameEn: 'Sara Ahmad Al-Harbi' }) }).data.id;
  // قبل الإصدار: غير مسموح
  assert.match(env.api('requestNameChange', { token: t, id, data: { nameEn: 'Sara Ahmed Al-Harbi', reason: 'خطأ' } }).error, /الصادرة/);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  assert.strictEqual(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-01-20' } }).ok, true);
  // تحقق المدخلات
  assert.match(env.api('requestNameChange', { token: t, id, data: { nameEn: 'sara ahmad al-harbi', reason: 'x' } }).error, /مطابق/);
  assert.match(env.api('requestNameChange', { token: t, id, data: { nameEn: 'Sara Ahmed Al-Harbi' } }).error, /سبب/);
  assert.match(env.api('requestNameChange', { token: t, id, data: { nameEn: 'سارة', reason: 'x' } }).error, /بالإنجليزية/);
  // متدرب آخر لا يطلب على شهادة غيره
  assert.strictEqual(env.api('requestNameChange', { token: login(env, 'other@x.com'), id, data: { nameEn: 'Other Name', reason: 'x' } }).ok, false);
  env.mails.length = 0;
  const rq = env.api('requestNameChange', { token: t, id, data: { nameEn: 'SARA AHMED AL-HARBI', reason: 'خطأ إملائي' } });
  assert.strictEqual(rq.ok, true, rq.error);
  assert.strictEqual(rq.data.requests[0].nameChange, 'بانتظار تأكيد السداد'); assert.strictEqual(rq.data.requests[0].nameChangeTo, 'Sara Ahmed Al-Harbi');
  assert.ok(env.mails.some(m => m.to === 'raljalajil@sulukera.com' && /تعديل اسم/.test(m.subject)));
  assert.ok(env.mails.some(m => m.to === 'nc@x.com' && /استلمنا/.test(m.subject)));
  assert.match(env.api('requestNameChange', { token: t, id, data: { nameEn: 'Sara A Al-Harbi', reason: 'x' } }).error, /قيد المعالجة/);
  let g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.nameChange, 'بانتظار تأكيد السداد'); assert.strictEqual(g.nameChangeData.oldNameEn, 'Sara Ahmad Al-Harbi');
  // المتدرب لا يستطيع إتمامها بنفسه
  assert.strictEqual(env.api('adminNameChangeReject', { token: t, id, reason: 'x' }).ok, false);
  // تم السداد ← إعادة الإصدار بنفس الرقم والاسم الجديد
  env.mails.length = 0;
  const ap = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-01-20', resend: true, nameChange: 'paid', nameEn: 'Sara Ahmed Al-Harbi' } });
  assert.strictEqual(ap.ok, true, ap.error); assert.match(ap.data, /عُدّل الاسم/);
  g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.nameChange, 'تم التعديل'); assert.strictEqual(g.nameEn, 'Sara Ahmed Al-Harbi'); assert.strictEqual(g.certNo, num.certNo);
  assert.ok(env.mails.some(m => m.to === 'nc@x.com' && /🎓/.test(m.subject) && /تم تعديل الاسم/.test(m.htmlBody)));
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.nameEn || env.api('verify', { certNo: num.certNo }).data.name, 'Sara Ahmed Al-Harbi');
  // nameChange بلا طلب قائم ← مرفوض
  assert.match(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-01-20', resend: true, nameChange: 'paid' } }).error, /لا يوجد طلب/);
  // طلب ثانٍ ثم رفض
  env.api('requestNameChange', { token: t, id, data: { nameEn: 'Sarah Ahmed Al-Harbi', reason: 'تهجئة' } });
  assert.match(env.api('adminNameChangeReject', { token: ta, id, reason: '' }).error, /سبب/);
  env.mails.length = 0;
  assert.strictEqual(env.api('adminNameChangeReject', { token: ta, id, reason: 'لم يتم السداد' }).ok, true);
  assert.ok(env.mails.some(m => m.to === 'nc@x.com' && /بخصوص طلب تعديل الاسم/.test(m.subject)));
  const mine = env.api('getMyData', { token: t }).data.requests[0];
  assert.strictEqual(mine.nameChange, 'مرفوض'); assert.strictEqual(mine.nameChangeNote, 'لم يتم السداد'); assert.strictEqual(mine.nameEn, 'Sara Ahmed Al-Harbi');
  // السجل
  const acts = env.sheet('السجل').data.slice(1).map(r => r[2]);
  ['إصدار', 'طلب تعديل اسم (المتدرب)', 'تعديل الاسم وإعادة الإصدار', 'رفض تعديل اسم'].forEach(a => assert.ok(acts.includes(a), a));
});

test('لوحة المتابعة: الأعداد ومدة الإصدار بأيام العمل والمتأخر والرضا والسجل — للفريق فقط', () => {
  const env = fresh();
  const t = login(env, 's1@x.com'); const ta = adminLogin(env, ADMIN);
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-01-20' } });
  // طلب قديم متأخر (الأحد 2026-11-01)
  const t2 = login(env, 's2@x.com');
  const id2 = env.api('submitRequest', { token: t2, data: form({ courseIds: ['specialist'] }) }).data.id;
  const sh = env.sheet('الطلبات'); const col = sh.data[0].indexOf('تاريخ الطلب');
  sh.data.find(r => r[0] === id2)[col] = '2026-11-01 10:00';
  assert.strictEqual(env.api('adminStats', { token: t }).ok, false, 'trainee blocked');
  const s = env.api('adminStats', { token: ta });
  assert.strictEqual(s.ok, true, s.error);
  const d = s.data;
  assert.strictEqual(d.total, 2); assert.strictEqual(d.byStatus['صادرة'], 1); assert.strictEqual(d.byStatus['بانتظار المراجعة'], 1);
  assert.strictEqual(d.issuedTotal, 1); assert.strictEqual(d.sample, 1); assert.strictEqual(d.avgDays, 0); assert.strictEqual(d.within3, 100);
  assert.ok(d.overdueCount >= 1 && d.overdue[0].id === id2 && d.overdue[0].age > 3);
  assert.strictEqual(d.survey.count, 2); assert.ok(d.survey.avg5 >= 1 && d.survey.avg5 <= 5); assert.ok(d.survey.nps >= -100 && d.survey.nps <= 100);
  assert.strictEqual(d.weeks.length, 8); assert.ok(d.courses.length >= 1);
  assert.ok(d.activity.some(a => a.action === 'إصدار'));
  // أيام العمل: الخميس ← الأحد = يوم عمل واحد (الجمعة والسبت عطلة)
  const u = (y, m, dd) => Date.UTC(y, m - 1, dd);
  assert.strictEqual(env.ctx.workDays_(u(2026, 11, 26), u(2026, 11, 29)), 1);
  assert.strictEqual(env.ctx.workDays_(u(2026, 11, 22), u(2026, 11, 26)), 4);
});

test('أنواع الشهادات: شهادة واحدة لتصنيفي تحليل السلوك وإدارة السلوك، وشهادة بلا قالب تُطلب ويُؤجَّل إصدارها', () => {
  const env = createEnv({ coursesJson: JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'Persuasion', type: 'short', active: true },
    { id: 'obm-p', nameAr: 'رخصة الممارس', name: 'OBM-P', type: 'long', category: 'obm', label: 'الممارس (OBM-P)', active: true },
    { id: 'obm-e', nameAr: 'رخصة الخبير', name: 'OBM-E', type: 'long', category: 'obm', label: 'الخبير (OBM-E)', active: true },
    { id: 'qba', nameAr: 'شهادة محلل السلوك (QBA)', name: 'QBA', type: 'long', category: 'aba', label: 'محلل السلوك (QBA)', clearance: true, active: true, templates: [] }]) });
  env.ctx.setup();
  const t = login(env, 'cat@x.com'); const ta = adminLogin(env, ADMIN);
  const cs = env.api('getMyData', { token: t }).data.courses;
  assert.strictEqual(cs.find(c => c.id === 'qba').category, 'aba'); assert.strictEqual(cs.find(c => c.id === 'obm-e').label, 'الخبير (OBM-E)');
  assert.strictEqual(cs.find(c => c.id === 'persuasion-influence').category, 'short');
  assert.match(env.api('submitRequest', { token: t, data: form({ courseIds: ['obm-p', 'obm-e'] }) }).error, /وحدها/);
  assert.match(env.api('submitRequest', { token: t, data: form({ courseIds: ['persuasion-influence', 'qba'] }) }).error, /وحدها/);
  env.mails.length = 0;
  const id = env.api('submitRequest', { token: t, data: form({ courseIds: ['qba'] }) }).data.id;
  assert.ok(env.mails.some(m => m.to === 'cat@x.com' && /ثلاثة إلى خمسة أيام عمل/.test(m.htmlBody) && /المخالصة/.test(m.htmlBody)), 'program timing in confirmation');
  assert.strictEqual(env.api('getMyData', { token: t }).data.issueDaysPrograms, 'ثلاثة إلى خمسة أيام عمل');
  const g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.clearance, 'بانتظار المالية'); assert.deepStrictEqual(Array.from(g.templates), []);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  assert.match(env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-02-01' } }).error, /لا يوجد قالب/);
  // المخالصة تمشي رغم عدم وجود القالب
  assert.strictEqual(env.api('adminClearance', { token: ta, id, data: { outcome: 'none' } }).ok, true);
});

test('شهادات الإشراف: إصدار مباشر بلا طلب ← إيميل الشهادة فقط ← تحقق وشهاداتي، وممنوع على غير الفريق', () => {
  const env = fresh();
  const ta = adminLogin(env, ADMIN);
  const base = { kind: 'session', title: 'Ethical Use of Artificial Intelligence in ABA', start: '2026-08-12', ceus: '0.5' };
  const t = login(env, 'yas@x.com');
  assert.strictEqual(env.api('adminSupReserve', { token: t, data: Object.assign({ nameEn: 'X Y', email: 'a@x.com' }, base) }).ok, false, 'trainee blocked');
  assert.match(env.api('adminSupReserve', { token: ta, data: Object.assign({}, base, { kind: '', nameEn: 'A B', email: 'a@x.com' }) }).error, /نوع/);
  assert.match(env.api('adminSupReserve', { token: ta, data: Object.assign({}, base, { title: 'عنوان عربي', nameEn: 'A B', email: 'a@x.com' }) }).error, /بالإنجليزية/);
  assert.match(env.api('adminSupReserve', { token: ta, data: Object.assign({}, base, { end: '2026-08-01', nameEn: 'A B', email: 'a@x.com' }) }).error, /قبل/);
  assert.match(env.api('adminSupReserve', { token: ta, data: Object.assign({}, base, { ceus: 'نصف', nameEn: 'A B', email: 'a@x.com' }) }).error, /الساعات/);
  env.mails.length = 0;
  const r = env.api('adminSupReserve', { token: ta, data: Object.assign({ nameEn: 'YASMEEN ALSUQAIR', email: 'Yas@x.com' }, base) });
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.data.template, 'sup-session'); assert.strictEqual(r.data.nameEn, 'Yasmeen Alsuqair');
  assert.strictEqual(r.data.held, 'Held on 12 August 2026 | 0.5 Learning CEUs');
  // قبل الإرسال: لا يراها المتدرب، والتحقق «غير موجودة»
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests.length, 0);
  assert.strictEqual(env.api('verify', { certNo: r.data.certNo }).data.status, 'notfound');
  assert.match(env.api('adminSupSend', { token: ta, data: { id: r.data.id, certNo: 'SLK-2026-999999', pdf: PDF } }).error, /غير مطابق/);
  const sd = env.api('adminSupSend', { token: ta, data: { id: r.data.id, certNo: r.data.certNo, pdf: PDF } });
  assert.strictEqual(sd.ok, true, sd.error);
  assert.strictEqual(env.mails.length, 1, 'only the certificate email — no "received your request"');
  const m = env.mails[0];
  assert.strictEqual(m.to, 'yas@x.com'); assert.match(m.subject, /🎓.*Ethical Use/); assert.match(m.htmlBody, /نشكرك على حضورك/);
  assert.match(m.htmlBody, /12 August 2026/); assert.doesNotMatch(m.htmlBody, /ملاحظة حول التاريخ/); assert.ok(m.attachments);
  const v = env.api('verify', { certNo: r.data.certNo }).data;
  assert.strictEqual(v.status, 'valid'); assert.strictEqual(v.name, 'Yasmeen Alsuqair'); assert.strictEqual(v.course, 'Ethical Use of Artificial Intelligence in ABA');
  const mine = env.api('getMyData', { token: t }).data.requests;
  assert.strictEqual(mine.length, 1); assert.strictEqual(mine[0].sup, true); assert.strictEqual(mine[0].certNo, r.data.certNo);
  assert.match(env.api('requestNameChange', { token: t, id: r.data.id, data: { nameEn: 'Yasmin Alsuqair', reason: 'x' } }).error, /care@/);
  assert.match(env.api('adminSupSend', { token: ta, data: { id: r.data.id, certNo: r.data.certNo, pdf: PDF } }).error, /ليست قيد الإصدار/);
  assert.match(env.api('adminApprove', { token: ta, data: { id: r.data.id, certNo: r.data.certNo, pdf: PDF, start: '2026-08-12', end: '2026-08-12', resend: true } }).error, /تبويب/);
  // تقديم دورة لعدة أيام + أرقام متتالية
  const r2 = env.api('adminSupReserve', { token: ta, data: { kind: 'course', title: 'Techniques of ACT', start: '2026-06-29', end: '2026-07-01', ceus: '09', nameEn: 'Dr. Reem Abdulrazzaq', email: 'reem@x.com' } }).data;
  assert.strictEqual(r2.held, 'Held From 29 June 2026 to 01 July 2026 | 09 Learning CEUs'); assert.strictEqual(r2.template, 'sup-course');
  assert.notStrictEqual(r2.certNo, r.data.certNo);
  env.api('adminSupSend', { token: ta, data: { id: r2.id, certNo: r2.certNo, pdf: PDF } });
  assert.match(env.mails.pop().htmlBody, /نشكرك على تقديمك/);
  assert.ok(env.sheet('السجل').data.some(x => x[2] === 'إصدار شهادة إشراف'));
});

test('إصدار مباشر لشهادات تحليل السلوك (استثناء): بلا طلب ولا مخالصة ولا «استلمنا»، وشهادة بلا قالب ممنوعة', () => {
  const env = createEnv({ coursesJson: JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'Persuasion', type: 'short', active: true },
    { id: 'qba', nameAr: 'شهادة محلل السلوك (QBA)', name: 'Qualified Behavior Analyst (QBA)', type: 'long', category: 'aba', clearance: true, active: true, templates: [{ dir: 'qba', label: '' }] },
    { id: 'qasp-s', nameAr: 'شهادة مساعد محلل السلوك (QASP-S)', name: 'QASP-S', type: 'long', category: 'aba', clearance: true, active: true, templates: [] }]) });
  env.ctx.setup();
  const ta = adminLogin(env, ADMIN), t = login(env, 'q@x.com');
  const d = { courseId: 'qba', start: '2025-01-10', end: '2026-11-20', nameEn: 'OMAR ALI', email: 'Q@x.com' };
  assert.strictEqual(env.api('adminDirectReserve', { token: t, data: d }).ok, false, 'trainee blocked');
  assert.match(env.api('adminDirectReserve', { token: ta, data: Object.assign({}, d, { courseId: 'persuasion-influence' }) }).error, /تحليل السلوك/);
  // إدارة السلوك التنظيمي مسموحة أيضاً
  const env2 = createEnv({ coursesJson: JSON.stringify([{ id: 'obm-c', nameAr: 'رخصة المستشار', name: 'OBM-C', type: 'long', category: 'obm', active: true, templates: [{ dir: 'obmc-mossab', label: '' }] }]) });
  env2.ctx.setup(); const tb = adminLogin(env2, ADMIN);
  const ro = env2.api('adminDirectReserve', { token: tb, data: Object.assign({}, d, { courseId: 'obm-c' }) });
  assert.strictEqual(ro.ok, true, ro.error); assert.strictEqual(ro.data.template, 'obmc-mossab');
  assert.match(env.api('adminDirectReserve', { token: ta, data: Object.assign({}, d, { courseId: 'qasp-s' }) }).error, /لا يوجد قالب/);
  assert.match(env.api('adminDirectReserve', { token: ta, data: Object.assign({}, d, { end: '2024-01-01' }) }).error, /بعد/);
  env.mails.length = 0;
  const r = env.api('adminDirectReserve', { token: ta, data: d }).data;
  assert.strictEqual(r.template, 'qba'); assert.strictEqual(r.nameEn, 'Omar Ali');
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests.length, 0, 'draft hidden');
  assert.strictEqual(env.api('adminSupSend', { token: ta, data: { id: r.id, certNo: r.certNo, pdf: PDF } }).ok, true);
  assert.strictEqual(env.mails.length, 1, 'only the certificate email: no finance, no "received"');
  assert.strictEqual(env.mails[0].to, 'q@x.com'); assert.match(env.mails[0].subject, /🎓/); assert.match(env.mails[0].htmlBody, /ملاحظة حول التاريخ/);
  const g = env.api('adminGet', { token: ta, id: r.id }).data;
  assert.strictEqual(g.status, 'صادرة'); assert.strictEqual(g.clearance, 'لا تحتاج مخالصة'); assert.strictEqual(g.start, '2025-01-10');
  assert.strictEqual(env.api('verify', { certNo: r.certNo }).data.status, 'valid');
  const mine = env.api('getMyData', { token: t }).data.requests;
  assert.strictEqual(mine.length, 1); assert.strictEqual(mine[0].sup, false);
});

test('بانتظار بيانات + آخر إجراء + التذكير اليومي بالمتأخر (يوما عمل) لمريم وإيمان وروان', () => {
  const env = fresh();
  const t = login(env, 'h@x.com'), ta = adminLogin(env, ADMIN);
  const id = env.api('submitRequest', { token: t, data: form() }).data.id;
  const id2 = env.api('submitRequest', { token: login(env, 'h2@x.com'), data: form({ courseIds: ['specialist'] }) }).data.id;
  let g = env.api('adminGet', { token: ta, id }).data;
  assert.strictEqual(g.hold, ''); assert.strictEqual(g.waitDays, 0);
  // تعليق مع إشعار المتدرب
  assert.match(env.api('adminHold', { token: ta, id, data: { note: '' } }).error, /ما الذي/);
  assert.strictEqual(env.api('adminHold', { token: t, id, data: { note: 'x' } }).ok, false, 'trainee blocked');
  env.mails.length = 0;
  assert.strictEqual(env.api('adminHold', { token: ta, id, data: { note: 'صورة الإتمام من المنصة', notify: true } }).ok, true);
  assert.ok(env.mails.some(m => m.to === 'h@x.com' && /مطلوب لاستكمال/.test(m.subject) && /صورة الإتمام/.test(m.htmlBody)));
  g = env.api('adminGet', { token: ta, id }).data; assert.strictEqual(g.hold, 'صورة الإتمام من المنصة'); assert.ok(g.lastAction);
  assert.strictEqual(env.api('getMyData', { token: t }).data.requests[0].hold, 'صورة الإتمام من المنصة');
  // نجعل الطلبين قديمين (آخر إجراء قبل أسبوعين)
  const sh = env.sheet('الطلبات'), head = sh.data[0], cA = head.indexOf('آخر إجراء'), cD = head.indexOf('تاريخ الطلب');
  sh.data.slice(1).forEach(r => { r[cD] = '2026-11-01 09:00'; if (cA >= 0) r[cA] = '2026-11-01 09:00'; });
  env.mails.length = 0;
  let res = env.api('adminRemindNow', { token: ta });
  assert.strictEqual(res.ok, true, res.error); assert.match(res.data, /1 طلب/, 'held request excluded, the other included');
  const m = env.mails.find(x => /تذكير/.test(x.subject));
  assert.ok(m, 'reminder sent'); assert.strictEqual(m.to, 'maryam@sulukera.com,ehamdan@sulukera.com,raljalajil@sulukera.com');
  assert.ok(m.htmlBody.includes('إعداد الأخصائي')); assert.ok(!m.htmlBody.includes('فن الإقناع'));
  // استئناف ← إجراء جديد ← لم يعد متأخراً
  assert.strictEqual(env.api('adminUnhold', { token: ta, id }).ok, true);
  g = env.api('adminGet', { token: ta, id }).data; assert.strictEqual(g.hold, ''); assert.strictEqual(g.waitDays, 0);
  assert.ok(env.api('adminGet', { token: ta, id: id2 }).data.waitDays >= 2);
  // لا متأخر ← لا تذكير
  sh.data.slice(1).forEach(r => { r[cA] = env.ctx.now_(); });
  env.mails.length = 0;
  assert.match(env.api('adminRemindNow', { token: ta }).data, /لا توجد/); assert.strictEqual(env.mails.length, 0);
});

test('حذف الطلبات (مفرد وجماعي): بلا إيميل، نسخة في «المحذوفة»، ملف الشهادة للسلة، والتحقق «غير موجودة»', () => {
  const env = fresh();
  const t = login(env, 'del@x.com'), ta = adminLogin(env, ADMIN);
  const a = env.api('submitRequest', { token: t, data: form() }).data.id;
  const b = env.api('submitRequest', { token: login(env, 'del2@x.com'), data: form() }).data.id;
  const c = env.api('submitRequest', { token: login(env, 'del3@x.com'), data: form({ courseIds: ['specialist'] }) }).data.id;
  const num = env.api('adminReserveNumber', { token: ta, id: b }).data;
  env.api('adminApprove', { token: ta, data: { id: b, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-01-20' } });
  const fileId = env.sheet('الطلبات').data.find(r => r[0] === b)[env.sheet('الطلبات').data[0].indexOf('ملف الشهادة')];
  assert.strictEqual(env.api('adminDelete', { token: t, ids: [a] }).ok, false, 'trainee blocked');
  assert.match(env.api('adminDelete', { token: ta, ids: [] }).error, /اختاري/);
  env.mails.length = 0;
  const r = env.api('adminDelete', { token: ta, ids: [a, b] });
  assert.strictEqual(r.ok, true, r.error); assert.match(r.data, /حُذف 2/);
  assert.strictEqual(env.mails.length, 0, 'no emails');
  const left = env.api('adminList', { token: ta }).data.map(x => x.id);
  assert.deepStrictEqual(Array.from(left), [c]);
  assert.strictEqual(env.sheet('المحذوفة').data.length, 3, 'header + 2 archived rows');
  assert.ok(env.files[fileId].trashed, 'certificate pdf trashed');
  assert.strictEqual(env.api('verify', { certNo: num.certNo }).data.status, 'notfound');
  assert.match(env.api('adminDelete', { token: ta, ids: [a] }).error, /غير موجودة/);
  assert.strictEqual(env.api('adminGet', { token: ta, id: c }).data.id, c, 'remaining row intact after row shifts');
  assert.ok(env.sheet('السجل').data.some(x => x[2] === 'حذف طلبات'));
});

test('منع التكرار: رسالة واضحة بالتاريخ والحالة، والمعتمدة بانتظار المخالصة تمنع أيضاً، والدورة تظهر معطّلة للمتدرب', () => {
  const env = createEnv({ coursesJson: JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'Persuasion', type: 'short', active: true },
    { id: 'qba', nameAr: 'شهادة محلل السلوك (QBA)', name: 'QBA', type: 'long', category: 'aba', clearance: true, active: true, templates: [{ dir: 'qba', label: '' }] }]) });
  env.ctx.setup();
  const t = login(env, 'dup@x.com'), ta = adminLogin(env, ADMIN);
  env.api('submitRequest', { token: t, data: form() });
  let e = env.api('submitRequest', { token: t, data: form() }).error;
  assert.match(e, /لديك طلب لها منذ/); assert.match(e, /قيد المراجعة/); assert.match(e, /«شهاداتي»/);
  const mine = env.api('getMyData', { token: t }).data.requests[0];
  assert.strictEqual(mine.courseId, 'persuasion-influence'); assert.match(mine.blockReason, /قيد المراجعة/);
  // QBA: اعتماد قبل المخالصة ← معتمدة بانتظار المخالصة ← طلب جديد ممنوع
  const id = env.api('submitRequest', { token: t, data: form({ courseIds: ['qba'] }) }).data.id;
  assert.match(env.api('submitRequest', { token: t, data: form({ courseIds: ['qba'] }) }).error, /قيد المراجعة/);
  const num = env.api('adminReserveNumber', { token: ta, id }).data;
  env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-02-01' } });
  assert.strictEqual(env.api('adminGet', { token: ta, id }).data.status, 'معتمدة بانتظار المخالصة');
  e = env.api('submitRequest', { token: t, data: form({ courseIds: ['qba'] }) }).error;
  assert.ok(e && /قيد المراجعة/.test(e), 'HELD (finance stage) blocks duplicates without payment talk: ' + e);
});

test('قائمة المشرفين: إضافة وتعديل وحذف، بلا تكرار للبريد، وللفريق فقط', () => {
  const env = fresh();
  const ta = adminLogin(env, ADMIN), t = login(env, 's@x.com');
  assert.deepStrictEqual(Array.from(env.api('adminSupervisors', { token: ta }).data), []);
  assert.strictEqual(env.api('adminSupervisors', { token: t }).ok, false, 'trainee blocked');
  let l = env.api('adminSupervisorSave', { token: ta, data: { nameEn: 'yasmeen alsuqair', email: 'Yas@x.com', nameAr: 'ياسمين' } }).data;
  assert.strictEqual(l.length, 1); assert.strictEqual(l[0].nameEn, 'Yasmeen Alsuqair'); assert.strictEqual(l[0].email, 'yas@x.com');
  assert.match(env.api('adminSupervisorSave', { token: ta, data: { nameEn: 'Other', email: 'yas@x.com' } }).error, /موجود/);
  assert.match(env.api('adminSupervisorSave', { token: ta, data: { nameEn: 'لمى', email: 'l@x.com' } }).error, /بالإنجليزية/);
  l = env.api('adminSupervisorSave', { token: ta, data: { nameEn: 'Lama Zarah', email: 'lama@x.com' } }).data;
  assert.deepStrictEqual(l.map(x => x.nameEn), ['Lama Zarah', 'Yasmeen Alsuqair']);
  l = env.api('adminSupervisorSave', { token: ta, data: { id: l[0].id, nameEn: 'Lama Zarrah', email: 'lama@x.com' } }).data;
  assert.strictEqual(l[0].nameEn, 'Lama Zarrah'); assert.strictEqual(l.length, 2);
  l = env.api('adminSupervisorDelete', { token: ta, id: l[0].id }).data;
  assert.deepStrictEqual(l.map(x => x.nameEn), ['Yasmeen Alsuqair']);
});

test('عناوين الإشراف السابقة: عنوانا أكتوبر ونوفمبر جاهزان، والإصدار يحفظ العنوان والتاريخ والساعات بلا تكرار', () => {
  const env = fresh();
  const ta = adminLogin(env, ADMIN);
  let l = env.api('adminSupTitles', { token: ta }).data;
  assert.deepStrictEqual(l.map(x => x.title), ['Resurgence: When Problem Behavior Returns', 'Developing Self-Monitoring Skills in Trainees: A Supervision Philosophy']);
  assert.strictEqual(env.api('adminSupTitles', { token: login(env, 'x@x.com') }).ok, false);
  const base = { kind: 'session', title: 'Resurgence: When Problem Behavior Returns', start: '2026-12-07', ceus: '0.5' };
  env.api('adminSupReserve', { token: ta, data: Object.assign({ nameEn: 'A B', email: 'a@x.com' }, base) });
  env.api('adminSupReserve', { token: ta, data: Object.assign({ nameEn: 'C D', email: 'c@x.com' }, base) });
  l = env.api('adminSupTitles', { token: ta }).data;
  assert.strictEqual(l.length, 2, 'same title not duplicated');
  assert.strictEqual(l[0].title, 'Resurgence: When Problem Behavior Returns'); assert.strictEqual(l[0].start, '2026-12-07'); assert.strictEqual(l[0].ceus, '0.5');
  env.api('adminSupReserve', { token: ta, data: { kind: 'course', title: 'Techniques of ACT', start: '2026-06-29', end: '2026-07-01', ceus: '09', nameEn: 'R R', email: 'r@x.com' } });
  l = env.api('adminSupTitles', { token: ta }).data;
  assert.strictEqual(l.length, 3); assert.strictEqual(l[0].kind, 'course'); assert.strictEqual(l[0].end, '2026-07-01');
  l = env.api('adminSupTitleDelete', { token: ta, id: l[0].id }).data;
  assert.strictEqual(l.length, 2);
});

test('المستشار والخبير: «هل تم إتمام المشروع؟» إلزامي؛ «لا» يُقبل مع ملاحظة التواصل مع خدمة العملاء', () => {
  const env = createEnv({ coursesJson: JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'P', type: 'short', active: true },
    { id: 'obm-c', nameAr: 'رخصة المستشار', name: 'OBM-C', type: 'long', category: 'obm', projectQuestion: true, active: true, templates: [{ dir: 'obmc-mossab', label: '' }] }]) });
  env.ctx.setup();
  const t = login(env, 'pj@x.com'), ta = adminLogin(env, ADMIN);
  assert.strictEqual(env.api('getMyData', { token: t }).data.courses.find(c => c.id === 'obm-c').projectQuestion, true);
  assert.match(env.api('submitRequest', { token: t, data: form({ courseIds: ['obm-c'] }) }).error, /المشروع/);
  env.mails.length = 0;
  const r = env.api('submitRequest', { token: t, data: form({ courseIds: ['obm-c'], project: 'no' }) });
  assert.strictEqual(r.ok, true, r.error); assert.strictEqual(r.data.project, 'لم يتم');
  assert.ok(env.mails.some(m => m.to === 'pj@x.com' && /التواصل مع خدمة العملاء للبدء في المشروع/.test(m.htmlBody)));
  assert.strictEqual(env.api('adminGet', { token: ta, id: r.data.id }).data.project, 'لم يتم');
  assert.match(env.api('getMyData', { token: t }).data.requests[0].projectNote, /للبدء في المشروع/);
  // «نعم» بلا ملاحظة، والدورات العادية بلا سؤال
  const t2 = login(env, 'pj2@x.com');
  const r2 = env.api('submitRequest', { token: t2, data: form({ courseIds: ['obm-c'], project: 'yes' }) }).data;
  assert.strictEqual(env.api('adminGet', { token: ta, id: r2.id }).data.project, 'تم');
  assert.strictEqual(env.api('getMyData', { token: t2 }).data.requests[0].projectNote, '');
  const r3 = env.api('submitRequest', { token: t2, data: form() });
  assert.strictEqual(r3.ok, true, r3.error); assert.strictEqual(env.api('adminGet', { token: ta, id: r3.data.id }).data.project, '');
});

test('رضا الدورات القصيرة شهرياً كنسبة مئوية (البرامج الطويلة مستبعدة)', () => {
  const env = createEnv({ coursesJson: JSON.stringify([
    { id: 'persuasion-influence', nameAr: 'فن الإقناع والتأثير', name: 'P', type: 'short', active: true },
    { id: 'obm-p', nameAr: 'الممارس', name: 'OBM-P', type: 'long', category: 'obm', active: true }]) });
  env.ctx.setup();
  const ta = adminLogin(env, ADMIN);
  const all5 = Array(10).fill(5).concat([10]), all3 = Array(10).fill(3).concat([6]);
  env.api('submitRequest', { token: login(env, 'm1@x.com'), data: form({ survey: all5 }) });
  env.api('submitRequest', { token: login(env, 'm2@x.com'), data: form({ survey: all3 }) });
  env.api('submitRequest', { token: login(env, 'm3@x.com'), data: form({ courseIds: ['obm-p'], survey: Array(10).fill(1).concat([1]) }) });
  // نقل أحد الردود للشهر الماضي
  const sv = env.sheet('الرضا'); const c = sv.data[0].indexOf('التاريخ'); sv.data[2][c] = '2026-10-15 10:00';
  const mon = env.api('adminStats', { token: ta }).data.survey.monthly;
  assert.strictEqual(mon.length, 2, 'obm-p excluded, two months');
  assert.strictEqual(mon[0].month, '2026-10'); assert.strictEqual(mon[0].pct, 60); assert.strictEqual(mon[0].csat, 0);
  assert.strictEqual(mon[1].pct, 100); assert.strictEqual(mon[1].csat, 100); assert.strictEqual(mon[1].n, 1);
});

test('رضا العملاء من شيت «البرنامج التدريبي» الخارجي: نسب شهرية، والتوصية من 5 ثم من 10', () => {
  const H = ['طابع زمني', 'إلى أي مدى لبّى البرنامج التدريبي توقعاتك وساهم في تطوير مهاراتك ؟ ', '  كيف تصف سهولة تجربتك التقنية معنا؟ حيث 5 سهلة جداً : ',
    'ما مدى احتمال أن توصي ببرامجنا لصديق أو زميل؟ ', 'ملاحظاتك و اقتراحاتك تصنع الفرق ! ', 'اسم البرنامج التدريبي :', 'كيف تعرفت علينا ؟ '];
  const PS = 'PSATxxxxxxxxxxxxxxxxxxxxxxxx';
  const env = createEnv({ extraSheets: { [PS]: { 'ردود النموذج 1': [H,
    ['1:51:43 م 2025/02/17', 2, '', 3], ['6:53:31 م 2025/02/18', 5, '', 5],
    ['1:56:13 ص 2025/05/17', 5, 5, 10], ['10:55:32 م 2025/05/17', 3, 5, 6],
    ['', '1', '', '1'], ['', '0٫00%', '', '0٫00%'], [], ['راضي جداً', '66٫67%'],
  ] } } });
  env.ctx.setup(); env.props.PROGRAM_SAT_SHEET = PS;
  const ta = adminLogin(env, ADMIN);
  const p = env.api('adminStats', { token: ta }).data.programSat;
  assert.ok(!p.error, p.error);
  assert.deepStrictEqual(p.monthly.map(m => m.month), ['2025-02', '2025-05']);
  const feb = p.monthly[0], may = p.monthly[1];
  assert.strictEqual(feb.n, 2); assert.strictEqual(feb.exp, 70); assert.strictEqual(feb.rec, 80); assert.strictEqual(feb.tech, null); assert.strictEqual(feb.overall, 75); assert.strictEqual(feb.csat, 50);
  assert.strictEqual(may.exp, 80); assert.strictEqual(may.tech, 100); assert.strictEqual(may.rec, 80); assert.strictEqual(may.nps, 0);
  assert.strictEqual(p.total.n, 4);
  // بلا صلاحية: رسالة واضحة ولا تتعطل اللوحة
  const env2 = createEnv({}); env2.ctx.setup(); env2.props.PROGRAM_SAT_SHEET = 'NOPE';
  const s2 = env2.api('adminStats', { token: adminLogin(env2, ADMIN) });
  assert.strictEqual(s2.ok, true); assert.ok(/care@/.test(s2.data.programSat.error));
});

test('مركز العمليات: عليه مبلغ ← شارة + مخالصة تلقائية + إيميل المحاسب بالمبالغ؛ مسدد أو متعذّر ← الطلب يمشي عادي', () => {
  let owe = {};   // البريد ← المتبقي
  let down = false, cfKey = null;
  const env = createEnv({ ops: (body, headers) => {
    if (down) return 'throw';
    if (headers['x-sulukera-integration-token'] !== cfKey) return { code: 403, body: { error: 'x' } };
    const e = (body.emails || []).find(x => x in owe);
    if (!e) return { body: { found: false, orders: [], remaining: 0 } };
    return { body: { found: true, remaining: owe[e], orders: [{ orderNumber: 'OBM-000001', program: 'إدارة السلوك التنظيمي', track: 'ممارس', paymentPlan: 'أقساط',
      total: 3000, paid: 3000 - owe[e], remaining: owe[e], overdueInstallments: owe[e] ? 1 : 0, overdueAmount: 1000, withdrawn: false }] } };
  } });
  env.ctx.setup();
  const ta = adminLogin(env, ADMIN);
  // بلا مفتاح: لا اتصال، والطلب عادي
  const t0 = login(env, 'a0@x.com');
  const r0 = env.api('submitRequest', { token: t0, data: form() }).data;
  assert.strictEqual(env.ops.calls.length, 0);
  assert.strictEqual(env.api('adminGet', { token: ta, id: r0.id }).data.clearance, '');
  assert.match(env.api('adminOpsScan', { token: ta }).error, /غير مفعّل/);
  assert.deepStrictEqual(env.api('adminOpsStatus', { token: ta }).data, { on: false });
  // تفعيل: مفتاح يُعرض مرة، ولا يظهر في السجل
  assert.ok(env.api('adminOpsToken', { token: login(env, 'x@x.com') }).error, 'trainee blocked');
  const tok = env.api('adminOpsToken', { token: ta }).data.token;
  assert.match(tok, /^slk_[0-9a-f]{64}$/); assert.strictEqual(env.props.OPS_TOKEN, tok);
  cfKey = tok; // نُسخ إلى Cloudflare
  assert.ok(!JSON.stringify(env.sheet('السجل').data).includes(tok));
  assert.strictEqual(env.api('adminOpsStatus', { token: ta }).data.ok, true);
  // عليه مبلغ: مخالصة تلقائية لدورة قصيرة + إيميل للمحاسب فيه المبلغ
  owe['owe@x.com'] = 2000;
  env.mails.length = 0;
  const t1 = login(env, 'owe@x.com');
  const r1 = env.api('submitRequest', { token: t1, data: form() }).data;
  const call = env.ops.calls[env.ops.calls.length - 1];
  assert.deepStrictEqual(JSON.parse(call.o.payload), { emails: ['owe@x.com', 'sara.platform@x.com'], phones: ['0501234567'] });
  let g = env.api('adminGet', { token: ta, id: r1.id }).data;
  assert.strictEqual(g.clearance, 'بانتظار المالية'); assert.strictEqual(g.due, 2000);
  assert.strictEqual(g.ops.orders[0].remaining, 2000); assert.strictEqual(g.ops.orders[0].program, 'إدارة السلوك التنظيمي — ممارس');
  const fin = env.mails.find(m => m.to === 'raljalajil@sulukera.com');
  assert.ok(fin && /2,000/.test(fin.htmlBody) && /OBM-000001/.test(fin.htmlBody), 'finance mail has amounts');
  assert.strictEqual(env.api('adminList', { token: ta }).data.find(x => x.id === r1.id).due, 2000);
  // الاعتماد قبل المخالصة ← محفوظة لا تُرسل
  const num = env.api('adminReserveNumber', { token: ta, id: r1.id }).data;
  env.mails.length = 0;
  assert.match(env.api('adminApprove', { token: ta, data: { id: r1.id, certNo: num.certNo, pdf: PDF, start: '2026-01-01', end: '2026-11-20' } }).data, /تلقائياً/);
  assert.ok(!env.mails.some(m => m.to === 'owe@x.com' && /مبارك/.test(m.subject)), 'not sent before clearance');
  // المتدرب لا يرى شيئاً عن السداد: «بانتظار المراجعة» بلا مخالصة، ولا ذكر للمالية في أي إيميل له
  const seen = env.api('getMyData', { token: t1 }).data.requests.find(x => x.id === r1.id);
  assert.strictEqual(seen.status, 'بانتظار المراجعة'); assert.strictEqual(seen.clearance, '');
  assert.ok(!/مالي|سداد|مبلغ/.test(seen.blockReason), seen.blockReason);
  assert.ok(!env.mails.some(m => m.to === 'owe@x.com' && /مالي|سداد|مبلغ|مخالصة/.test(m.htmlBody)), 'no payment talk to trainee');
  // مسدد: لا مخالصة
  const t2 = login(env, 'paid@x.com');
  const r2 = env.api('submitRequest', { token: t2, data: form({ platformEmail: 'p2@x.com' }) }).data;
  g = env.api('adminGet', { token: ta, id: r2.id }).data;
  assert.strictEqual(g.clearance, ''); assert.strictEqual(g.due, 0); assert.strictEqual(g.ops.found, false);
  // فتح الطلب لا يغيّر «آخر إجراء» (التذكير)
  const row = () => env.sheet('الطلبات').data.find(x => x.indexOf(r2.id) >= 0);
  const la = env.sheet('الطلبات').data[0].indexOf('آخر إجراء');
  row()[la] = '2026-01-05 09:00';
  [...env.cache.keys()].filter(k => k.startsWith('ops:')).forEach(k => env.cache.delete(k));
  env.api('adminGet', { token: ta, id: r2.id });
  assert.strictEqual(row()[la], '2026-01-05 09:00');
  // تغيّر الحال (صار عليه مبلغ) ← الفحص الجماعي يحوّله
  owe['paid@x.com'] = 500; [...env.cache.keys()].filter(k => k.startsWith('ops:')).forEach(k => env.cache.delete(k));
  const sc = env.api('adminOpsScan', { token: ta });
  assert.strictEqual(sc.ok, true, sc.error); assert.match(sc.data, /حُوّل للمخالصة تلقائياً 1/);
  assert.strictEqual(env.api('adminGet', { token: ta, id: r2.id }).data.clearance, 'بانتظار المالية');
  // المحاسب اختار «لا تحتاج مخالصة» ← لا يُعاد تحويله
  assert.strictEqual(env.api('adminClearance', { token: ta, id: r2.id, data: { outcome: 'none' } }).ok, true);
  [...env.cache.keys()].filter(k => k.startsWith('ops:')).forEach(k => env.cache.delete(k)); env.api('adminOpsScan', { token: ta });
  assert.strictEqual(env.api('adminGet', { token: ta, id: r2.id }).data.clearance, 'لا تحتاج مخالصة');
  // مركز العمليات لا يرد: الطلب يُقبل، ويظهر «تعذّر»
  down = true; [...env.cache.keys()].filter(k => k.startsWith('ops:')).forEach(k => env.cache.delete(k));
  const t3 = login(env, 'down@x.com');
  const r3 = env.api('submitRequest', { token: t3, data: form({ platformEmail: 'p3@x.com' }) });
  assert.strictEqual(r3.ok, true, r3.error);
  g = env.api('adminGet', { token: ta, id: r3.data.id }).data;
  assert.strictEqual(g.clearance, ''); assert.match(g.ops.error, /تعذّر/);
  // مفتاح غير مطابق
  down = false; env.props.OPS_TOKEN = 'wrong'; [...env.cache.keys()].filter(k => k.startsWith('ops:')).forEach(k => env.cache.delete(k));
  assert.match(env.api('adminOpsStatus', { token: ta }).data.error, /غير مطابق/);
});

/* ---------- إصلاحات 2026-12-22: الأرقام، التزامن، البريد، الأقفال ---------- */
const apply = (env, email, over) => { const r = env.api('submitRequest', { token: login(env, email), data: form(over) }); assert.strictEqual(r.ok, true, r.error); return r.data.id; };
const approve = (env, ta, id) => {
  const n = env.api('adminReserveNumber', { token: ta, id }).data.certNo;
  return { n, r: env.api('adminApprove', { token: ta, data: { id, certNo: n, start: '2026-12-01', end: '2026-12-10', pdf: PDF } }) };
};
const statusOf = (env, ta, id) => env.api('adminList', { token: ta }).data.filter(x => x.id === id)[0];

test('رقم الشهادة لا يُعاد استخدامه بعد الحذف، حتى لو حُذف قبل هذا الإصلاح أو مُسح تبويب «المحذوفة»', () => {
  const env = fresh(), ta = adminLogin(env, ADMIN);
  const a = apply(env, 'a@x.com'), b = apply(env, 'b@x.com'), c = apply(env, 'c@x.com');
  const first = approve(env, ta, a).n;
  env.api('adminDelete', { token: ta, ids: [a] });
  Object.keys(env.props).filter(k => k.startsWith('CERT_SEQ')).forEach(k => delete env.props[k]); // حذف قديم: لا عدّاد محفوظ
  const second = approve(env, ta, b).n;
  assert.notStrictEqual(second, first);
  assert.strictEqual(env.api('verify', { certNo: first }).data.status, 'notfound');
  env.api('adminDelete', { token: ta, ids: [b] }); env.sheet('المحذوفة').data.splice(1);
  assert.ok(approve(env, ta, c).n > second);
});

test('حذف طلب أثناء اعتماد آخر لا يكتب على متدرب مختلف، والمحذوف نفسه يعطي رسالة واضحة', () => {
  const env = fresh(), ta = adminLogin(env, ADMIN);
  const ids = ['a@x.com', 'b@x.com', 'c@x.com'].map(e => apply(env, e));
  const orig = env.ctx.DriveApp.getFolderById;
  const during = victim => { let once = true; env.ctx.DriveApp.getFolderById = id => { const f = orig(id); return Object.assign({}, f, { createFile(x) {
    if (once) { once = false; const sh = env.sheet('الطلبات'); sh.deleteRow(sh.data.findIndex(r => r.includes(victim)) + 1); } return f.createFile(x); } }); }; };
  during(ids[0]);
  assert.strictEqual(approve(env, ta, ids[1]).r.ok, true);
  assert.strictEqual(statusOf(env, ta, ids[1]).status, 'صادرة');
  assert.strictEqual(statusOf(env, ta, ids[2]).status, 'بانتظار المراجعة');
  during(ids[2]);
  assert.match(approve(env, ta, ids[2]).r.error, /غير موجود/);
  assert.strictEqual(env.locks.held, 0, 'locks released');
});

test('النظام مشغول: رسالة واضحة بلا أي تغيير، وفتح الطلب يبقى متاحاً', () => {
  let busy = false; const env = fresh({ lockBusy: () => busy }), ta = adminLogin(env, ADMIN), a = apply(env, 'a@x.com');
  busy = true;
  assert.match(env.api('adminReject', { token: ta, id: a, reason: 'x' }).error, /مشغول/);
  assert.strictEqual(env.api('adminGet', { token: ta, id: a }).ok, true);
  busy = false;
  assert.strictEqual(statusOf(env, ta, a).status, 'بانتظار المراجعة');
  assert.strictEqual(env.locks.held, 0);
});

test('تعذّر إيميل الشهادة: تصدر مع تنبيه، ثم تُرسل بالزر أو تلقائياً مرة واحدة فقط', () => {
  const env = fresh(), ta = adminLogin(env, ADMIN), a = apply(env, 'a@x.com'), b = apply(env, 'b@x.com');
  const send = env.ctx.MailApp.sendEmail, down = () => { env.ctx.MailApp.sendEmail = () => { throw new Error('quota'); }; };
  down();
  const x = approve(env, ta, a); approve(env, ta, b);
  assert.strictEqual(x.r.ok, true); assert.match(x.r.data, /تعذّر إرسال الإيميل/);
  assert.strictEqual(statusOf(env, ta, a).mailFailed, true);
  assert.strictEqual(env.api('adminResendCert', { token: ta, id: a }).ok, false);
  env.ctx.MailApp.sendEmail = send;
  assert.strictEqual(env.api('adminResendCert', { token: login(env, 'z@x.com'), id: a }).ok, false, 'للفريق فقط');
  const certMails = e => env.mails.filter(m => m.to === e && /جاهزة/.test(m.subject) && m.attachments).length;
  assert.strictEqual(env.api('adminResendCert', { token: ta, id: a }).ok, true);
  env.ctx.sendReminders(); env.ctx.sendReminders();
  assert.strictEqual(certMails('a@x.com'), 1); assert.strictEqual(certMails('b@x.com'), 1);
  assert.strictEqual(statusOf(env, ta, b).mailFailed, false);
  // الرفض يُحفظ ويُنبَّه أن الإيميل لم يصل
  const c = apply(env, 'c@x.com'); down();
  assert.match(env.api('adminReject', { token: ta, id: c, reason: 'x' }).data, /تعذّر إرسال الإيميل/);
});

test('رموز الدخول: سقف كل ساعة للعناوين الجديدة، ومن لديه طلب لا يتأثر، وحصة الشهادات محفوظة', () => {
  const env = fresh(); apply(env, 'old@x.com');
  let last; for (let i = 0; i < 200; i++) last = env.api('requestCode', { email: 'v' + i + '@x.com' });
  assert.match(last.error, /ضغط/);
  assert.ok(env.mails.filter(m => /^v\d+@/.test(m.to)).length <= 150);
  assert.strictEqual(env.api('requestCode', { email: 'old@x.com' }).ok, true);
  env.ctx.MailApp.getRemainingDailyQuota = () => 50;
  assert.match(env.api('requestCode', { email: 'old@x.com' }).error, /ضغط/);
});

test('غريب لا يقفل دخول عضو الفريق من جهازه المعروف، والجهاز لا يغني عن كلمة المرور', () => {
  const env = fresh(); adminLogin(env, ADMIN);
  const ok = { email: ADMIN, password: 'Sulukera2026x' };
  const device = env.api('adminLogin', ok).data.device;
  for (let i = 0; i < 6; i++) env.api('adminLogin', { email: ADMIN, password: 'bad' });
  assert.match(env.api('adminLogin', ok).error, /15 دقيقة/);
  assert.strictEqual(env.api('adminLogin', Object.assign({ device }, ok)).ok, true);
  assert.strictEqual(env.api('adminLogin', { email: ADMIN, password: 'bad', device }).ok, false);
  assert.strictEqual(env.api('adminList', { token: device }).ok, false);
  assert.match(env.api('adminLogin', Object.assign({}, ok, { device: device.slice(0, -2) + 'xx' })).error, /15 دقيقة/);
  for (let i = 0; i < 5; i++) env.api('adminLogin', { email: ADMIN, password: 'bad', device });
  assert.match(env.api('adminLogin', Object.assign({ device }, ok)).error, /15 دقيقة/);
});

test('تاريخ البدء المقترح من مركز العمليات: مؤكد يُقترح، وغير المؤكد خيارات، ولا يُصدر شيء تلقائياً', () => {
  const A = 'تحليل السلوك التطبيقي', day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const o = (track, startDate, x) => Object.assign({ orderNumber: 'N' + startDate, program: A, track, startDate, startBasis: 'activation', total: 100, paid: 100, remaining: 0 }, x);
  let orders = [];
  const env = fresh({ ops: () => ({ code: 200, body: { found: !!orders.length, remaining: 0, orders } }), coursesJson: JSON.stringify([
    { id: 'abat', nameAr: 'شهادة أخصائي ABAT', name: 'ABAT', type: 'short', minDays: 10, active: true, ops: { program: A, track: 'ABAT' } },
    { id: 'act', nameAr: 'فنيات ACT', name: 'ACT', type: 'short', active: true, opsNames: ['برنامج الكفاءة (ACT)', 'ACT'] },
    { id: 'eth', nameAr: 'التعامل مع المعضلات الأخلاقية - تعلم ذاتي', name: 'Ethics', type: 'short', active: true }]) });
  env.props.OPS_TOKEN = 't'; const ta = adminLogin(env, ADMIN); let n = 0;
  const sug = (courseId, list) => { orders = list; const id = apply(env, 'u' + (++n) + '@x.com', { courseId, platformEmail: 'u' + n + '@x.com' }); const g = env.api('adminGet', { token: ta, id }).data;
    assert.strictEqual(g.start, ''); assert.strictEqual(g.status, 'بانتظار المراجعة');
    assert.deepStrictEqual(statusOf(env, ta, id).startSug, g.startSug, 'القائمة تعرض نفس الاقتراح'); return g.startSug; };
  let s = sug('abat', [o('ABAT', day(40)), o('QBA', day(5))]);
  assert.strictEqual(s.sure, true); assert.strictEqual(s.options.length, 1); assert.strictEqual(s.options[0].date, day(40));
  s = sug('abat', [o('ABAT', day(40)), o('ABAT', day(20))]); assert.strictEqual(s.sure, false); assert.strictEqual(s.options.length, 2);
  s = sug('abat', [o('غير محدد', day(40))]); assert.strictEqual(s.sure, false); assert.strictEqual(s.options.length, 1);
  assert.strictEqual(sug('abat', [o('QASP-S', day(40))]), null);
  assert.strictEqual(sug('abat', [o('ABAT', day(40), { withdrawn: true })]), null);
  assert.strictEqual(sug('abat', [o('ABAT', day(-9))]), null, 'بعد تاريخ الطلب');
  assert.strictEqual(sug('abat', [o('ABAT', '')]), null);
  assert.strictEqual(sug('act', [o('برنامج الكفاءة (ACT)', day(8), { program: 'التعليم المستمر' })]).sure, true);
  assert.strictEqual(sug('eth', [o('التعامل مع المعضلات الأخلاقية', day(8), { program: 'التعليم المستمر' })]).sure, true);
  assert.strictEqual(sug('eth', [o('1. التعامل مع المعضلات الأخلاقية 2. دورة أخرى', day(8), { program: 'التعليم المستمر' })]).sure, false);
});

test('الشهادات الصادرة تُبلَّغ لمركز العمليات: إصدار وإلغاء وحذف ومزامنة كاملة، وتعذّر الإرسال لا يُعطّل الإصدار', () => {
  const opts = { ops: () => ({ code: 200, body: { found: false, orders: [], remaining: 0 } }), coursesJson: JSON.stringify([
    { id: 'abat', nameAr: 'شهادة أخصائي ABAT', name: 'ABAT', type: 'short', active: true, ops: { program: 'تحليل السلوك التطبيقي', track: 'ABAT' } }]) };
  const env = fresh(opts), ta = adminLogin(env, ADMIN), certs = env.ops.certs;
  const issue = email => { const id = apply(env, email, { courseId: 'abat' }), num = env.api('adminReserveNumber', { token: ta, id }).data;
    const r = env.api('adminApprove', { token: ta, data: { id, certNo: num.certNo, pdf: PDF, start: '2026-09-01', end: '2026-09-20' } }); assert.strictEqual(r.ok, true, r.error); return { id, no: num.certNo }; };
  const a = issue('a@x.com'); assert.strictEqual(certs.length, 0, 'الربط غير مفعّل');
  assert.match(env.api('adminOpsCerts', { token: ta }).error, /غير مفعّل/);
  env.props.OPS_TOKEN = 't';
  const b = issue('b@x.com'); assert.strictEqual(certs.length, 1);
  assert.strictEqual(certs[0].headers['x-sulukera-integration-token'], 't');
  const c = certs[0].body.certificates[0];
  assert.strictEqual(c.certNo, b.no); assert.ok(c.emails.includes('b@x.com')); assert.strictEqual(c.track, 'ABAT'); assert.match(c.issuedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(env.api('adminOpsCerts', { token: ta }).data, /أُرسلت 2 شهادة/);
  assert.strictEqual(certs[1].body.full, true); assert.deepStrictEqual(certs[1].body.certificates.map(x => x.certNo).sort(), [a.no, b.no]);
  assert.ok(env.api('adminRevoke', { token: ta, id: b.id, reason: 'خطأ' }).ok);
  assert.deepStrictEqual(certs[2].body, { certificates: [], removed: [b.no] });
  assert.ok(env.api('adminDelete', { token: ta, ids: [a.id] }).ok);
  assert.deepStrictEqual(certs[3].body, { certificates: [], removed: [a.no] });
  apply(env, 'c@x.com', { courseId: 'abat' }); assert.strictEqual(certs.length, 4, 'التقديم وحده لا يُبلَّغ');
  opts.opsCerts = 'throw'; issue('d@x.com'); assert.strictEqual(certs.length, 5);
  assert.ok(!env.api('adminOpsCerts', { token: login(env, 'x@x.com') }).ok);
});

test('النسخ الاحتياطي: نسختان كل ليلة، نسخة ناقصة أو مفتاح خاطئ ← تنبيه ولا يُحذف القديم', () => {
  let key = null, short = false, flaky = 0;
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: 'A' + i, name: 'سارة ' + i }));
  const env = fresh({ backup: (b, t) => {
    if (t !== key) return { code: 403, body: {} };
    if (flaky-- > 0) return { code: 500, body: {} };
    if (!b.table) return { body: { tables: [{ name: 'customers', sql: 'CREATE TABLE customers(id,name)', rows: 25 }, { name: 'staff_sessions', sql: 'x', rows: 0 }], extras: [] } };
    assert.strictEqual(b.table, 'customers');
    const p = rows.slice(b.after, b.after + 10); if (short) p.pop();
    return { body: { rows: p, next: b.after + 10 < 25 ? b.after + 10 : null } };
  } }), ta = adminLogin(env, ADMIN);
  const live = () => Object.values(env.files).filter(f => !f.trashed && /^(certificates-|oper-)/.test(f.blob.getName() || '')).map(f => f.blob.getName()).sort();
  assert.ok(env.api('adminBackupToken', { token: login(env, 'x@x.com') }).error);
  assert.match(env.api('adminBackupNow', { token: ta }).error, /نُسخت الشهادات فقط.*لم يُولَّد/);
  const tok = env.api('adminBackupToken', { token: ta }).data.token; assert.notStrictEqual(tok, env.props.OPS_TOKEN);
  assert.strictEqual(env.triggers.filter(x => x === 'backupNightly').length, 1);
  assert.match(env.api('adminBackupNow', { token: ta }).error, /Cloudflare/);
  key = tok; flaky = 2;
  assert.match(env.api('adminBackupNow', { token: ta }).data, /25 سجل/);
  assert.strictEqual(env.triggers.filter(x => x === 'backupNightly').length, 1);
  env.ctx.backupNightly();
  assert.strictEqual(live().length, 2, 'نسخة اليوم تُستبدل ولا تتكرر');
  const f = Object.values(env.files).filter(x => !x.trashed && /^oper-/.test(x.blob.getName()))[0];
  const j = JSON.parse(require('zlib').gunzipSync(Buffer.from(f.blob.getBytes().map(x => x & 255))).toString('utf8'));
  assert.deepStrictEqual(j.tables[0].data, rows);
  const folder = f.folder; assert.notStrictEqual(folder, env.props.ROOT_FOLDER); assert.ok(!env.shared[folder], 'المجلد غير مشارك');
  const put = n => { env.files[n] = { blob: { getName: () => n }, folder, trashed: false }; };
  put('oper-2020-01-01.json.gz'); put('certificates-2020-01-01'); put('ملف مهم.pdf');
  const mails = env.mails.length; short = true; env.ctx.backupNightly();
  assert.strictEqual(env.mails.length, mails + 1); assert.match(env.mails[mails].htmlBody, /ناقصة/);
  assert.ok(!env.files['oper-2020-01-01.json.gz'].trashed); assert.ok(env.files['certificates-2020-01-01'].trashed); assert.strictEqual(live().filter(n => /^oper/.test(n)).length, 2);
  short = false; env.ctx.backupNightly();
  assert.ok(env.files['oper-2020-01-01.json.gz'].trashed); assert.ok(!env.files['ملف مهم.pdf'].trashed);
  const st = env.api('adminBackupStatus', { token: ta }).data; assert.strictEqual(st.on, true); assert.ok(st.last.ops); assert.ok(!JSON.stringify(st).includes(tok));
});

console.log('\n' + passed + ' اختبار ناجح' + (process.exitCode ? ' — يوجد فشل' : ''));
