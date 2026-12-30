/**
 * سلوكيرا — نظام الشهادات: الخلفية (API بصيغة JSON)
 * ------------------------------------------------------------------
 * الواجهة على GitHub Pages (certificates.sulukera.com) ترسل:
 *   fetch(API_URL, { method:'POST', headers:{'Content-Type':'text/plain'},
 *                    body: JSON.stringify({ action, token, ...args }) })
 * والرد دائماً: { ok:true, data } أو { ok:false, error:'رسالة بالعربية' }
 *
 * النشر: من المستودع بـ  clasp push  ثم  clasp deploy  (Execute as: Me — Access: Anyone)
 * أول مرة فقط: شغّلي setup() ← تنشئ الشيت (الطلبات + الرضا) والمجلدات في Drive.
 *
 * كل إعداد قابل للتغيير موجود في DEFAULTS أدناه، ويمكن تجاوزه دون تعديل الكود
 * من: Project Settings ← Script Properties (نفس اسم المفتاح).
 */

/* ===================== الإعدادات ===================== */
const DEFAULTS = {
  // من يحق له فتح لوحة المراجعة (مفصولة بفواصل في Script Properties)
  ADMINS: 'maryam@sulukera.com,care@sulukera.com,ehamdan@sulukera.com,raljalajil@sulukera.com',
  // تذكير يومي (أيام العمل) بالطلبات التي مضى عليها يوما عمل بلا إجراء: مريم، إيمان (ehamdan@)، روان (raljalajil@)
  REMIND: 'maryam@sulukera.com,ehamdan@sulukera.com,raljalajil@sulukera.com',
  REMIND_DAYS: 2,
  // المالية: تأكيد السداد للمخالصة (البرامج الطويلة) ورسوم تعديل الاسم — تُستخدم في المرحلة القادمة
  FINANCE: 'raljalajil@sulukera.com',
  // رابط الموقع (ينتهي بـ /) — منه تُقرأ قائمة الدورات ويُبنى رابط التحقق في QR
  SITE_URL: 'https://certificates.sulukera.com/',
  // احتياطي لقراءة قائمة الدورات إن لم يعمل النطاق بعد (GitHub Pages)
  PAGES_URL: 'https://wida3tk.github.io/Certi/',
  // رابط الموقع الذي تفتحه الروابط في الإيميلات («شهاداتي»، تعيين كلمة المرور). يصير SITE_URL بعد ربط النطاق
  APP_URL: 'https://certificates.sulukera.com/',
  // شيت «رضا العملاء | البرنامج التدريبي (الردود)» — يُقرأ للعرض فقط في «📊 المتابعة» (يجب مشاركته مع care@ كعارض)
  PROGRAM_SAT_SHEET: '1BIUV9SEFUbuDR8hi_8mGZObYXcXj91rBtebcv-PHx30',
  // مركز العمليات (Oper، ops.sulukera.com): حالة السداد (قراءة)، والشهادات الصادرة (إرسال، certificates-issued). المفتاح في Script Properties (OPS_TOKEN)
  // ويُنسخ لـ Cloudflare كسر باسم SULUKERA_CERTIFICATES_INTEGRATION_TOKEN
  OPS_URL: 'https://ops.sulukera.com/api/integrations/certificates-finance',
  // النسخ الاحتياطي اليومي للنظامين (Drive حساب care@، مجلد غير مشارك): من يُنبَّه عند الفشل، وكم يوماً يُحتفظ به
  BACKUP_ALERT: 'maryam@sulukera.com',
  BACKUP_DAYS: 30,
};

const CONFIG = {
  SENDER_NAME: 'سلوكيرا | Sulukera',
  REPLY_TO: 'care@sulukera.com',
  SUBJECT: '🎓 مبارك! شهادتك في «{{course}}» جاهزة',
  COLOR_PRIMARY: '#0C40FB',
  COLOR_DARK: '#031233',
  LOGO_URL: 'https://sulukera.com/wp-content/uploads/2026/10/%D8%B4%D8%B9%D8%A7%D8%B1-%D8%A7%D8%A8%D9%8A%D8%B6.png', // الشعار الأبيض من موقع سلوكيرا
  CERT_PREFIX: 'SLK',           // رقم الشهادة: SLK-2026-000001
  // استبيان رضا المتدربين (إلزامي قبل الطلب) — من نموذج «استبيان رضا المتدربين - دورات مسجلة»
  // max: أعلى درجة (5 = ضعيف جداً..ممتاز، 10 = مقياس التوصية). التعليق في آخره إلزامي.
  SURVEY: [
    { section: 'المحتوى العلمي', q: 'كان محتوى الدورة منظماً ومتسلسلاً بصورة مناسبة', max: 5 },
    { section: 'المحتوى العلمي', q: 'كانت المصادر التعليمية المرفقة داعمة لعملية التعلم', max: 5 },
    { section: 'المحتوى العلمي', q: 'حققت الدورة الأهداف التعليمية التي توقعتها', max: 5 },
    { section: 'تجربة التعلم عبر المنصة', q: 'كانت المنصة التعليمية سهلة الاستخدام', max: 5 },
    { section: 'تجربة التعلم عبر المنصة', q: 'كان الوصول إلى المحاضرات والمواد التعليمية واضحاً', max: 5 },
    { section: 'الاستفادة', q: 'اكتسبت معارف أو مهارات جديدة من خلال هذه الدورة', max: 5 },
    { section: 'الاستفادة', q: 'أرى أن الدورة قدّمت قيمة تعليمية مناسبة', max: 5 },
    { section: 'الدعم الأكاديمي', q: 'كان الوصول إلى فريق الدعم سهلاً عند الحاجة', max: 5 },
    { section: 'الدعم الأكاديمي', q: 'كانت استجابة فريق الدعم مناسبة من حيث الوقت', max: 5 },
    { section: 'الدعم الأكاديمي', q: 'كانت إجابات فريق الدعم واضحة ومفيدة', max: 5 },
    { section: 'صوتك يهمنا', q: 'ما مدى احتمالية أن توصي بهذا البرنامج لشخص مهتم بنفس المجال؟', max: 10 },
  ],
  SURVEY_COMMENT: 'هل لديك أي ملاحظات أو مقترحات إضافية؟',
  ISSUE_DAYS: 'يومين إلى ثلاثة أيام عمل',  // مدة الإصدار كما تظهر للمتدرب وفي الإيميلات (الدورات القصيرة)
  ISSUE_DAYS_PROGRAMS: 'ثلاثة إلى خمسة أيام عمل', // شهادات تحليل السلوك وإدارة السلوك التنظيمي (بعد المخالصة المالية)
  SESSION_HOURS: 6,          // جلسة المتدرب (رمز البريد)
  REMEMBER_DAYS: 30,         // «تذكّرني على هذا الجهاز»: جلسة موقّعة تبقى على جهاز المتدرب
  ADMIN_SESSION_HOURS: 6,    // جلسة الإدارة (كلمة المرور) — تتجدد مع كل استخدام
  NEW_CODES_PER_HOUR: 150,   // بعد هذا العدد من رموز الدخول في الساعة لا تُرسل إلا لمن لديه طلب سابق
  MAIL_RESERVE: 50,          // إيميلات محجوزة يومياً للشهادات والفريق (لا تُستهلك برموز الدخول)
  ADMIN_DEVICE_DAYS: 180,    // جهاز دخل منه عضو الفريق سابقاً: لا يتأثر بقفل يسببه غريب
  PW_MIN: 10,                // أقل طول لكلمة مرور الإدارة
  PW_ITER: 3000,             // تكرار التجزئة (يبطّئ التخمين)
};

function setting_(k) {
  const v = PropertiesService.getScriptProperties().getProperty(k);
  return v != null && v !== '' ? v : DEFAULTS[k];
}
function siteUrl_() { return String(setting_('SITE_URL')).replace(/\/?$/, '/'); }
function verifyUrl_(certNo) { return siteUrl_() + '?v=' + encodeURIComponent(certNo); }
function appUrl_() { return String(setting_('APP_URL')).replace(/\/?$/, '/'); }

/* ===================== الأوراق ===================== */
const TABS = { REQ: 'الطلبات', SURVEY: 'الرضا', LOG: 'السجل', DEL: 'المحذوفة', SUPV: 'المشرفون', STITLES: 'عناوين الإشراف' };
const STITLE_HEADERS = ['المعرّف', 'النوع', 'العنوان', 'التاريخ', 'إلى تاريخ', 'الساعات', 'آخر استخدام'];
// عناوين سابقة أدخلتها مريم (2026-12-07) — تُضاف عند إنشاء التبويب أول مرة
const STITLE_SEED = [
  { kind: 'session', title: 'Developing Self-Monitoring Skills in Trainees: A Supervision Philosophy', ceus: '0.5', used: '2026-10-31 00:00' },
  { kind: 'session', title: 'Resurgence: When Problem Behavior Returns', ceus: '0.5', used: '2026-11-30 00:00' },
];
const SUPV_HEADERS = ['المعرّف', 'الاسم بالإنجليزي', 'البريد', 'الاسم بالعربي', 'أضيف', 'بواسطة'];
const LOG_HEADERS = ['التاريخ', 'بواسطة', 'الإجراء', 'رقم الطلب', 'تفاصيل'];
const REQ_HEADERS = [
  'رقم الطلب', 'تاريخ الطلب', 'الاسم بالإنجليزي', 'الاسم بالعربي', 'البريد', 'البريد في المنصة', 'الجوال', 'المدينة',
  'معرّف الدورة', 'اسم الدورة', 'اسم الدورة (EN)', 'نوع البرنامج', 'رقم المجموعة',
  'الحالة', 'تاريخ البدء', 'تاريخ الإتمام', 'القالب', 'رقم الشهادة', 'ملف الشهادة', 'تاريخ الإصدار',
  'اعتمدها', 'ملاحظات',
  'المخالصة', 'بيانات المخالصة', 'ملف المخالصة', 'تاريخ التوقيع', 'سجل التوقيع',
  'تعديل الاسم', 'بيانات تعديل الاسم',
  'آخر إجراء', 'بانتظار بيانات', 'تاريخ التعليق', 'المشروع',
  'المبلغ المستحق', 'العمليات',
];
// شهادات المستشار والخبير: «هل تم إتمام المشروع؟» — «لا» يُقبل الطلب مع ملاحظة بالتواصل مع خدمة العملاء
const PROJECT = { DONE: 'تم', NOT: 'لم يتم', NOTE: 'يُرجى التواصل مع خدمة العملاء للبدء في المشروع' };
// أعمدة تُحفظ نصاً كما هي (حتى لا يحوّل الشيت الجوال لرقم أو التاريخ لكائن تاريخ)
const TEXT_COLS = ['تاريخ الطلب', 'الجوال', 'تاريخ البدء', 'تاريخ الإتمام', 'رقم الشهادة', 'تاريخ الإصدار'];
const SURVEY_HEADERS = ['رقم الطلب', 'التاريخ', 'البريد', 'الدورة']
  .concat(CONFIG.SURVEY.map(s => s.q)).concat([CONFIG.SURVEY_COMMENT]);
const TYPE_LABEL = { short: 'دورة قصيرة', long: 'برنامج طويل' };

const ST = { PENDING: 'بانتظار المراجعة', ISSUED: 'صادرة', REJECTED: 'مرفوضة', REVOKED: 'ملغاة', HELD: 'معتمدة بانتظار المخالصة' };
// حالات المخالصة المالية (البرامج التي فيها clearance: true في courses.json)
const CLR = { FINANCE: 'بانتظار المالية', DUE: 'بانتظار السداد', SIGN: 'بانتظار التوقيع', SIGNED: 'موقّعة', NONE: 'لا تحتاج مخالصة' };
// طلب تعديل الاسم بعد الإصدار (برسوم): المتدرب يطلب ← المحاسب يؤكد السداد أو يعفي ← إعادة الإصدار بنفس الرقم
const NC = { PAY: 'بانتظار تأكيد السداد', DONE: 'تم التعديل', REJECTED: 'مرفوض' };

/* ===================== الإعداد (مرة واحدة) ===================== */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  if (props.getProperty('SHEET_ID')) {
    ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  } else {
    ss = SpreadsheetApp.create('سلوكيرا — نظام الشهادات');
    props.setProperty('SHEET_ID', ss.getId());
  }
  ensureTab_(ss, TABS.REQ, REQ_HEADERS, TEXT_COLS);
  ensureTab_(ss, TABS.SURVEY, SURVEY_HEADERS, ['التاريخ']);
  ensureTab_(ss, TABS.LOG, LOG_HEADERS, ['التاريخ']);
  const first = ss.getSheets()[0];
  if (ss.getSheets().length > 3 && (first.getName() === 'Sheet1' || first.getName() === 'الورقة1')) ss.deleteSheet(first);

  if (!props.getProperty('ROOT_FOLDER')) {
    const root = DriveApp.createFolder('سلوكيرا — نظام الشهادات');
    props.setProperty('ROOT_FOLDER', root.getId());
    props.setProperty('CERTS_FOLDER', root.createFolder('الشهادات الصادرة').getId());
    props.setProperty('CLEARANCE_FOLDER', root.createFolder('المخالصات المالية').getId());
    DriveApp.getFileById(ss.getId()).moveTo(root);
  }
  // الفريق يرى الشيت والملفات في Drive (محرّرون). الحساب المالك (care@) يملك كل شيء
  const owner = cleanEmail_(Session.getEffectiveUser().getEmail());
  const root = DriveApp.getFolderById(props.getProperty('ROOT_FOLDER'));
  admins_().filter(e => e !== owner).forEach(e => { try { root.addEditor(e); } catch (err) { Logger.log('share ' + e + ': ' + err); } });
  Logger.log('الشيت: ' + ss.getUrl());
  Logger.log('المجلد: ' + DriveApp.getFolderById(props.getProperty('ROOT_FOLDER')).getUrl());
  return ss.getUrl();
}

function ensureTab_(ss, name, headers, textCols) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#1F3A5F').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  (textCols || []).forEach(h => {
    const c = headers.indexOf(h);
    if (c >= 0) sh.getRange(2, c + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  });
  return sh;
}

/* ===================== أدوات عامة ===================== */
function prop_(k) {
  const v = PropertiesService.getScriptProperties().getProperty(k);
  if (!v) throw new Error('النظام غير مُعدّ بعد. شغّلي setup() من المحرر.');
  return v;
}
// ذاكرة داخل الطلب الواحد: الشيت يُفتح مرة، وكل تبويب يُقرأ مرة (تُمسح عند أي كتابة)
const MEMO_ = { ss: null, sheets: {}, rows: {}, head: {}, certs: { ids: [], gone: [] } };
function ss_() { return MEMO_.ss || (MEMO_.ss = SpreadsheetApp.openById(prop_('SHEET_ID'))); }
function sheet_(name) { return MEMO_.sheets[name] || (MEMO_.sheets[name] = ss_().getSheetByName(name)); }
function dirty_(name) { delete MEMO_.rows[name]; delete MEMO_.head[name]; }
function tz_() { return Session.getScriptTimeZone(); }
function now_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm'); }
function cleanEmail_(e) { return String(e || '').trim().toLowerCase(); }
function isEmail_(e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 200; }
function isIsoDate_(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')); }
/** عدد أيام الإتمام شاملاً يومي البدء والانتهاء: من 1 إلى 10 = 10 أيام */
function daysInclusive_(start, end) {
  const t = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(end) - t(start)) / 86400000) + 1;
}
function esc_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
/** نص من المستخدم: يُقصّ ويُمنع أن يُفسَّر كمعادلة في الشيت */
function safe_(s, max) {
  s = String(s == null ? '' : s).replace(/[\u0000-\u001F]/g, ' ').trim().slice(0, max || 500);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function rows_(name) {
  if (MEMO_.rows[name]) return MEMO_.rows[name];
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const head = values.shift();
  MEMO_.head[name] = head;
  return (MEMO_.rows[name] = values.map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => o[h] = r[j] instanceof Date
      ? Utilities.formatDate(r[j], tz_(), 'yyyy-MM-dd') : r[j]);
    return o;
  }));
}
/** قفل واحد لكل ما يكتب في الشيت. متداخل بأمان: القفل الداخلي لا يحرّر الخارجي.
 * عند أخذه تُمسح الذاكرة المؤقتة، فتُقرأ الصفوف كما هي الآن لا كما كانت قبل الانتظار. */
let LOCK_DEPTH_ = 0;
function lock_(ms) {
  const lock = LockService.getScriptLock();
  if (!LOCK_DEPTH_) {
    try { lock.waitLock(ms || 30000); }
    catch (e) { throw new Error('النظام مشغول الآن. انتظر لحظات ثم أعد المحاولة.'); }
    MEMO_.rows = {}; MEMO_.head = {};
  }
  LOCK_DEPTH_++;
  return { releaseLock() {
    if (--LOCK_DEPTH_) return;
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } // تُحفظ الكتابة قبل أن يقرأ غيرنا
  } };
}
/** رقم صف الطلب الآن: قد يتغير منذ قراءته إذا حذف زميل طلباً فوقه. يُحدَّد برقم الطلب لا بالموضع */
function reqRow_(sh, head, r) {
  const id = String(r['رقم الطلب']), c = head.indexOf('رقم الطلب') + 1, last = sh.getLastRow();
  if (r._row <= last && String(sh.getRange(r._row, c).getValues()[0][0]) === id) return r._row;
  const ids = last > 1 ? sh.getRange(2, c, last - 1, 1).getValues() : [];
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
  throw new Error('الطلب غير موجود (ربما حُذف أثناء العمل عليه). حدّثي القائمة.');
}
/** target: رقم الصف، أو سجل الطلب نفسه لتبويب «الطلبات» (فيُتحقق من صفه لحظة الكتابة) */
function setCells_(name, target, obj) {
  const lock = lock_(30000);
  try { writeCells_(name, target, obj); } finally { lock.releaseLock(); }
}
function writeCells_(name, target, obj) {
  if (name === TABS.REQ && typeof target === 'object' && [ST.ISSUED, ST.REVOKED].indexOf(obj['الحالة']) >= 0) MEMO_.certs.ids.push(String(target['رقم الطلب'])); // يُبلَّغ مركز العمليات بعد الإجراء
  const sh = sheet_(name);
  let head = MEMO_.head[name] || sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const row = typeof target === 'object' ? reqRow_(sh, head, target) : target;
  dirty_(name);
  const missing = Object.keys(obj).filter(k => head.indexOf(k) < 0);
  if (missing.length) { // عمود جديد (مثل «القالب») في شيت أُنشئ قبل إضافته
    sh.getRange(1, head.length + 1, 1, missing.length).setValues([missing]);
    head = head.concat(missing);
  }
  if (name === TABS.REQ && !('آخر إجراء' in obj)) { // كل تعديل على طلب = إجراء (يُستخدم في التذكير)
    obj = Object.assign({}, obj, { 'آخر إجراء': now_() });
    if (head.indexOf('آخر إجراء') < 0) { sh.getRange(1, head.length + 1).setValue('آخر إجراء'); head = head.concat(['آخر إجراء']); }
  }
  Object.keys(obj).forEach(k => {
    const c = head.indexOf(k);
    if (c >= 0) sh.getRange(row, c + 1).setValue(obj[k]);
  });
}
function appendObj_(name, headers, obj) {
  const sh = sheet_(name);
  dirty_(name);
  let head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const missing = headers.filter(h => head.indexOf(h) < 0);
  if (missing.length) {
    sh.getRange(1, head.length + 1, 1, missing.length).setValues([missing]);
    head = head.concat(missing);
  }
  sh.appendRow(head.map(h => obj[h] == null ? '' : obj[h]));
}
function findReq_(id) {
  const r = rows_(TABS.REQ).filter(x => String(x['رقم الطلب']) === String(id))[0];
  if (!r) throw new Error('الطلب غير موجود.');
  return r;
}

/* ===================== الدورات (من الموقع) ===================== */
/** templates/courses.json على الموقع هو المصدر الوحيد لقائمة الدورات */
function courses_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('courses');
  if (hit) return JSON.parse(hit);
  let res = null;
  // النطاق ← GitHub Pages ← نسخة GitHub الخام (تعمل دائماً حتى أثناء إصدار شهادة HTTPS للنطاق)
  for (const base of [siteUrl_(), String(setting_('PAGES_URL')).replace(/\/?$/, '/'), 'https://raw.githubusercontent.com/Wida3tk/Certi/main/']) {
    try { res = UrlFetchApp.fetch(base + 'templates/courses.json?t=' + Date.now(), { muteHttpExceptions: true }); }
    catch (e) { res = null; }
    if (res && res.getResponseCode() === 200) break;
  }
  if (!res || res.getResponseCode() !== 200) throw new Error('تعذّرت قراءة قائمة الدورات من الموقع.');
  const list = JSON.parse(res.getContentText())
    .filter(c => c && c.id && c.name && c.nameAr)
    .map(c => ({ id: String(c.id), nameAr: String(c.nameAr), name: String(c.name),
      type: c.type === 'long' ? 'long' : 'short', minDays: Number(c.minDays) || 0, active: c.active === true,
      // أسماء بديلة (كما في الفورم القديم) للمطابقة عند الاستيراد، ونسخ القالب (مثل اختلاف المدرب) — الافتراضي مجلد بنفس المعرّف
      aliases: (Array.isArray(c.aliases) ? c.aliases : []).map(String),
      // مطابقة الدورة ببرنامجها في مركز العمليات (لاقتراح تاريخ البدء)
      ops: c.ops && c.ops.program ? { program: String(c.ops.program), track: String(c.ops.track || '') } : null, opsNames: (Array.isArray(c.opsNames) ? c.opsNames : []).map(String),
      // دورة بتاريخين ثابتين (دفعة مباشرة واحدة، مثل «فن الإقناع والتأثير» 7–9 سبتمبر 2026): التاريخان مقفلان في اللوحة ويُفرضان عند الاعتماد
      fixedDates: c.fixedDates && isIsoDate_(c.fixedDates.start) && isIsoDate_(c.fixedDates.end) ? { start: c.fixedDates.start, end: c.fixedDates.end } : null,
      clearance: c.clearance === true, projectQuestion: c.projectQuestion === true, // سؤال «هل تم إتمام المشروع؟» (المستشار والخبير)
      // تصنيف ما يراه المتدرب: short (الدورات القصيرة) | aba (تحليل السلوك التطبيقي) | obm (إدارة السلوك التنظيمي)، و label اسم مختصر داخل التصنيف
      category: ['aba', 'obm'].indexOf(c.category) >= 0 ? c.category : 'short', label: String(c.label || c.nameAr),
      // templates: [] صريحة = لا قالب بعد (يُقبل الطلب ويُؤجَّل الإصدار)؛ بلا الحقل = مجلد بنفس المعرّف
      templates: (Array.isArray(c.templates) ? c.templates : [{ dir: c.id, label: '' }])
        .filter(t => t && /^[a-z0-9-]+$/.test(String(t.dir))).map(t => ({ dir: String(t.dir), label: String(t.label || '') })) }));
  cache.put('courses', JSON.stringify(list), 600);
  return list;
}
function activeCourses_() {
  return courses_().filter(c => c.active).map(c => ({ id: c.id, nameAr: c.nameAr, name: c.name, type: c.type, minDays: c.minDays, clearance: c.clearance,
    category: c.category || 'short', label: c.label || c.nameAr, projectQuestion: !!c.projectQuestion }));
}
function courseById_(id) { return courses_().filter(c => c.id === String(id))[0] || null; }

/* ===================== الدخول برمز ===================== */
function otp_() {
  // 6 أرقام من UUID عشوائي (أقوى من Math.random)
  const hex = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  return String(100000 + (parseInt(hex, 16) % 900000));
}

/** يحمي حد الإرسال اليومي من طلب رموز لعناوين عشوائية: سقف كل ساعة للعناوين الجديدة، وحصة محجوزة لإيميلات الشهادات */
function guardCodeMail_(email) {
  const busy = 'تعذّر إرسال الرمز الآن بسبب ضغط الطلبات. حاول بعد ساعة، أو تواصل معنا على ' + CONFIG.REPLY_TO + '.';
  if (MailApp.getRemainingDailyQuota() <= CONFIG.MAIL_RESERVE) throw new Error(busy);
  const cache = CacheService.getScriptCache(), k = 'newcodes:' + Math.floor(Date.now() / 3600000);
  const n = Number(cache.get(k) || 0);
  // من لديه طلب سابق لا يتأثر بالسقف
  if (n >= CONFIG.NEW_CODES_PER_HOUR && !rows_(TABS.REQ).some(r => cleanEmail_(r['البريد']) === email)) throw new Error(busy);
  cache.put(k, String(n + 1), 3600);
}
function requestCode(email) {
  email = cleanEmail_(email);
  if (!isEmail_(email)) throw new Error('البريد الإلكتروني غير صحيح.');
  const cache = CacheService.getScriptCache();
  if (cache.get('lock:' + email)) throw new Error('محاولات خاطئة كثيرة. حاول بعد 15 دقيقة.');
  const n = Number(cache.get('cnt:' + email) || 0);
  if (n >= 5) throw new Error('طلبت رموزاً كثيرة. حاول بعد نصف ساعة.');
  guardCodeMail_(email);
  cache.put('cnt:' + email, String(n + 1), 1800);

  const code = otp_();
  cache.put('otp:' + email, code, 600);
  cache.remove('try:' + email);
  sendMail_({
    to: email,
    name: CONFIG.SENDER_NAME,
    replyTo: CONFIG.REPLY_TO,
    subject: 'رمز الدخول إلى شهادات سلوكيرا: ' + code,
    htmlBody: shell_('رمز الدخول',
      '<p>رمز الدخول الخاص بك:</p>' +
      '<p style="font-size:32px;font-weight:bold;letter-spacing:6px;color:' + CONFIG.COLOR_DARK + '">' + code + '</p>' +
      '<p style="color:#666">صالح لمدة 10 دقائق. إذا لم تطلب هذا الرمز تجاهل الرسالة.</p>'),
  });
  return true;
}

function verifyCode(email, code, remember) {
  email = cleanEmail_(email);
  const cache = CacheService.getScriptCache();
  if (cache.get('lock:' + email)) throw new Error('محاولات خاطئة كثيرة. حاول بعد 15 دقيقة.');
  const k = 'otp:' + email;
  const expected = cache.get(k);
  if (!expected || String(code || '').trim() !== expected) {
    const tries = Number(cache.get('try:' + email) || 0) + 1;
    if (tries >= 5) {
      // القفل: الرمز الحالي يُلغى ولا يُقبل أي رمز لمدة 15 دقيقة
      cache.remove(k); cache.remove('try:' + email);
      cache.put('lock:' + email, '1', 900);
      throw new Error('محاولات خاطئة كثيرة. أُقفل الدخول 15 دقيقة.');
    }
    cache.put('try:' + email, String(tries), 600);
    throw new Error('الرمز غير صحيح أو انتهت صلاحيته.');
  }
  cache.remove(k); cache.remove('try:' + email); cache.remove('cnt:' + email);
  let token;
  if (remember) token = signedToken_(email, Date.now() + CONFIG.REMEMBER_DAYS * 86400000);
  else { token = Utilities.getUuid() + Utilities.getUuid(); cache.put('tok:' + token, email, CONFIG.SESSION_HOURS * 3600); }
  let data = null;
  try { data = getMyData(token); } catch (e) { }
  return { token: token, email: email, data: data };
}

/* جلسة «تذكّرني»: r1.<البريد وتاريخ الانتهاء>.<توقيع HMAC بسرّ في Script Properties> — لا تُخزَّن في الخادم ولا يمكن تزويرها */
function sessionSecret_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SESSION_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SESSION_SECRET', s); }
  return s;
}
function sign_(v) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(v, sessionSecret_())).replace(/=+$/, ''); }
function signedToken_(email, exp) {
  const body = Utilities.base64EncodeWebSafe(Utilities.newBlob(email + '|' + exp).getBytes()).replace(/=+$/, '');
  return 'r1.' + body + '.' + sign_(body);
}
function readSignedToken_(t) {
  const parts = String(t).split('.');
  if (parts.length !== 3 || parts[0] !== 'r1' || !sameStr_(sign_(parts[1]), parts[2])) return null;
  const pad = parts[1] + '==='.slice((parts[1].length + 3) % 4);
  const [email, exp] = Utilities.newBlob(Utilities.base64DecodeWebSafe(pad)).getDataAsString().split('|');
  return Number(exp) > Date.now() ? email : null;
}
function who_(token) {
  const email = token && typeof token === 'string' && (token.indexOf('r1.') === 0 ? readSignedToken_(token) : CacheService.getScriptCache().get('tok:' + token));
  if (!email) throw new Error('انتهت الجلسة. سجّل الدخول من جديد.');
  return email;
}
function admins_() { return String(setting_('ADMINS')).split(/[,\s]+/).map(cleanEmail_).filter(String); }
function isAdmin_(email) { return admins_().indexOf(cleanEmail_(email)) >= 0; }
/* ===================== دخول الإدارة (بريد + كلمة مرور) =====================
 * كلمات المرور لا تُحفظ أبداً: يُحفظ ملح عشوائي + تجزئة SHA-256 مكررة في Script Properties (pw:<email>).
 * التعيين أو الاستعادة برابط لمرة واحدة يصل إلى بريد عضو الفريق نفسه (صالح 30 دقيقة).
 * 5 محاولات خاطئة ← قفل 15 دقيقة. جلسات الإدارة منفصلة عن جلسات المتدربين ولا تُقبل رموز المتدربين في أي إجراء إداري. */
function hashPw_(salt, pw) {
  let h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  for (let i = 0; i < CONFIG.PW_ITER; i++) h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h.concat(Utilities.newBlob(salt).getBytes()));
  return Utilities.base64Encode(h);
}
function sameStr_(a, b) { // مقارنة بزمن ثابت
  a = String(a); b = String(b); let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
/* جهاز معروف: بعد أول دخول ناجح يُحفظ على الجهاز إثبات موقّع، فيكون له عدّاد محاولات منفصل.
 * بهذا لا يستطيع غريب يعرف بريد عضو الفريق أن يقفل دخوله. الإثبات ليس جلسة ولا يغني عن كلمة المرور. */
function deviceToken_(email) {
  const exp = Date.now() + CONFIG.ADMIN_DEVICE_DAYS * 86400000;
  return 'd1.' + exp + '.' + sign_('adev|' + email + '|' + exp);
}
function knownDevice_(email, t) {
  const p = String(t || '').split('.');
  return p.length === 3 && p[0] === 'd1' && Number(p[1]) > Date.now() && sameStr_(sign_('adev|' + email + '|' + p[1]), p[2]);
}
function adminLogin(email, password, device) {
  email = cleanEmail_(email);
  const cache = CacheService.getScriptCache();
  const who = (knownDevice_(email, device) ? 'dev:' : '') + email;
  if (cache.get('alock:' + who)) throw new Error('محاولات خاطئة كثيرة. حاول بعد 15 دقيقة.');
  const stored = isAdmin_(email) ? PropertiesService.getScriptProperties().getProperty('pw:' + email) : null;
  const ok = stored && (() => { const [salt, hash] = stored.split('$'); return sameStr_(hashPw_(salt, String(password || '')), hash); })();
  if (!ok) {
    const n = Number(cache.get('atry:' + who) || 0) + 1;
    if (n >= 5) { cache.remove('atry:' + who); cache.put('alock:' + who, '1', 900); throw new Error('محاولات خاطئة كثيرة. أُقفل الدخول 15 دقيقة.'); }
    cache.put('atry:' + who, String(n), 900);
    throw new Error('البريد أو كلمة المرور غير صحيحة. أول مرة؟ اضغط «تعيين / نسيت كلمة المرور».');
  }
  cache.remove('atry:' + who);
  log_(email, 'دخول اللوحة', '', '');
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('atok:' + token, email, CONFIG.ADMIN_SESSION_HOURS * 3600);
  return { token: token, email: email, device: deviceToken_(email) };
}
/** يرسل رابط تعيين كلمة المرور لعضو الفريق فقط — والرد واحد دائماً حتى لا يكشف من هو في الفريق */
function adminResetRequest(email) {
  email = cleanEmail_(email);
  const done = 'إذا كان هذا البريد من فريق الإدارة فقد أرسلنا إليه رابط تعيين كلمة المرور (صالح 30 دقيقة).';
  if (!isEmail_(email) || !isAdmin_(email)) return done;
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get('rcnt:' + email) || 0);
  if (n >= 3) throw new Error('طلبت روابط كثيرة. حاول بعد ساعة.');
  cache.put('rcnt:' + email, String(n + 1), 3600);
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  cache.put('reset:' + t, email, 1800);
  const link = appUrl_() + 'admin.html?reset=' + t;
  sendMail_({
    to: email,
    subject: 'تعيين كلمة مرور لوحة شهادات سلوكيرا',
    htmlBody: shell_('تعيين كلمة المرور',
      '<p>طُلب تعيين كلمة مرور لدخول لوحة إدارة الشهادات بهذا البريد.</p>' +
      '<p><a href="' + link + '" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY + ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">تعيين كلمة المرور</a></p>' +
      '<p style="color:#666">الرابط صالح لمدة 30 دقيقة ولمرة واحدة. إذا لم تطلبه تجاهل الرسالة، ولن يتغير شيء.</p>'),
  });
  return done;
}
function adminSetPassword(resetToken, password) {
  const cache = CacheService.getScriptCache();
  const email = resetToken && cache.get('reset:' + resetToken);
  if (!email || !isAdmin_(email)) throw new Error('الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً.');
  password = String(password || '');
  if (password.length < CONFIG.PW_MIN) throw new Error('كلمة المرور قصيرة: ' + CONFIG.PW_MIN + ' أحرف على الأقل.');
  if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/\d/.test(password)) throw new Error('كلمة المرور يجب أن تحتوي حروفاً وأرقاماً.');
  const salt = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('pw:' + email, salt + '$' + hashPw_(salt, password));
  cache.remove('reset:' + resetToken);
  ['', 'dev:'].forEach(d => { cache.remove('alock:' + d + email); cache.remove('atry:' + d + email); });
  return adminLogin(email, password);
}
function admin_(token) {
  const cache = CacheService.getScriptCache();
  const email = token && typeof token === 'string' && cache.get('atok:' + token);
  if (!email) throw new Error('غير مصرّح. سجّل الدخول إلى لوحة الإدارة.');
  if (!isAdmin_(email)) { cache.remove('atok:' + token); throw new Error('غير مصرّح.'); }
  cache.put('atok:' + token, email, CONFIG.ADMIN_SESSION_HOURS * 3600); // تجديد الجلسة مع الاستخدام
  return email;
}
function adminLogout(token) { if (token) CacheService.getScriptCache().remove('atok:' + token); return true; }
function adminMe(token) { return { email: admin_(token) }; }
function logout(token) {
  if (token) CacheService.getScriptCache().remove('tok:' + token);
  return true;
}

/* ===================== المتدرب ===================== */
function getMyData(token) {
  const email = who_(token);
  const mine = rows_(TABS.REQ).filter(r => cleanEmail_(r['البريد']) === email && r['الحالة'] !== SUP.DRAFT);
  return {
    email: email,
    courses: activeCourses_(),
    survey: CONFIG.SURVEY,
    surveyComment: CONFIG.SURVEY_COMMENT,
    issueDays: CONFIG.ISSUE_DAYS, issueDaysPrograms: CONFIG.ISSUE_DAYS_PROGRAMS,
    requests: mine.map(r => { const clr = clrState_(r), fh = finHidden_(clr); return {
      id: r['رقم الطلب'], course: r['اسم الدورة'], courseId: String(r['معرّف الدورة']), date: String(r['تاريخ الطلب']).slice(0, 10),
      blockReason: ACTIVE_ST_.indexOf(r['الحالة']) >= 0 ? dupReason_(r) : '',
      status: r['الحالة'] === ST.HELD && fh ? ST.PENDING : r['الحالة'], certNo: r['الحالة'] === ST.ISSUED ? r['رقم الشهادة'] : '',
      issued: r['تاريخ الإصدار'],
      note: r['الحالة'] === ST.REJECTED ? r['ملاحظات'] : '',
      clearance: fh ? '' : clr, clearanceFile: !!r['ملف المخالصة'],
      nameEn: r['الاسم بالإنجليزي'], nameChange: r['تعديل الاسم'] || '', sup: r['معرّف الدورة'] === SUP.ID,
      hold: r['الحالة'] === ST.PENDING ? (r['بانتظار بيانات'] || '') : '',
      projectNote: r['المشروع'] === PROJECT.NOT && ACTIVE_ST_.indexOf(r['الحالة']) >= 0 && r['الحالة'] !== ST.ISSUED ? PROJECT.NOTE : '',
      nameChangeTo: (jsonOr_(r['بيانات تعديل الاسم'], {}) || {}).nameEn || '',
      nameChangeNote: r['تعديل الاسم'] === NC.REJECTED ? ((jsonOr_(r['بيانات تعديل الاسم'], {}) || {}).reason || '') : '',
    }; }).reverse(),
  };
}

const NAME_EN_RE = /^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'\-]{1,79}$/;
const NAME_AR_RE = /^[؀-ۿ][؀-ۿ\s]{1,79}$/;
const clean_ = s => String(s || '').replace(/\s+/g, ' ').trim();
/** توحيد الاسم الإنجليزي: أول حرف من كل اسم كبير والباقي صغير (REEM AL-HARBI ← Reem Al-Harbi) — قاعدة سلوكيرا */
function titleName_(s) {
  return clean_(s).toLowerCase().replace(/(^|[\s\-'.])([a-z\u00E0-\u024F])/g, (m, p, c) => p + c.toUpperCase());
}

/** قرار مريم (2026-12-20): لا يرى المتدرب شيئاً عن السداد — مرحلتا المالية تظهران له «قيد المراجعة» (الفريق يتواصل معه بالواتساب) */
const finHidden_ = c => c === CLR.FINANCE || c === CLR.DUE;
/** حالات تمنع طلباً جديداً لنفس الدورة بنفس البريد */
const ACTIVE_ST_ = ['بانتظار المراجعة', 'صادرة', 'معتمدة بانتظار المخالصة'];
/** وصف واضح للمتدرب لحالة طلبه السابق (التاريخ + ما ينتظره) */
function dupReason_(r) {
  const d = arDate_(String(r['تاريخ الطلب']).slice(0, 10));
  if (r['الحالة'] === ST.ISSUED) return 'شهادتها صادرة لك مسبقاً، تجدها في «شهاداتي»';
  const c = clrState_(r);
  if (r['الحالة'] === ST.HELD && !finHidden_(c)) return 'شهادتها معتمدة، وتُرسل لك فور توقيعك المخالصة المالية من «شهاداتي»';
  const st = r['بانتظار بيانات'] ? 'بانتظار بيانات منك (راجع بريدك)' : c === CLR.SIGN ? 'بانتظار توقيعك للمخالصة المالية من «شهاداتي»'
    : 'قيد المراجعة، وتُصدر الشهادات خلال ' + CONFIG.ISSUE_DAYS;
  return 'لديك طلب لها منذ ' + d + '، وهو ' + st;
}
/** طلب شهادة لدورة أو أكثر في نموذج واحد. كل دورة = طلب مستقل يُراجَع ويُعتمد أو يُرفض وحده، وتجمعها «رقم المجموعة» */
const MAX_COURSES_PER_REQUEST = 15;
function submitRequest(token, d) {
  const email = who_(token);
  d = d || {};
  const nameEn = titleName_(d.nameEn), nameAr = clean_(d.nameAr), city = clean_(d.city);
  const platformEmail = cleanEmail_(d.platformEmail);
  if (!nameAr || !NAME_AR_RE.test(nameAr)) throw new Error('اكتب اسمك الثلاثي بالعربية.');
  if (!nameEn) throw new Error('اكتب اسمك بالإنجليزية كما تريده على الشهادة.');
  if (!NAME_EN_RE.test(nameEn)) throw new Error('الاسم يُكتب بالحروف الإنجليزية فقط (مثال: Sara Ahmed Al-Harbi).');
  if (!isEmail_(platformEmail)) throw new Error('اكتب البريد الإلكتروني المستخدم في المنصة.');
  if (!city) throw new Error('اكتب المدينة.');
  const phone = String(d.phone || '').replace(/[\s\-()]/g, '');
  if (!/^\+?\d{8,15}$/.test(phone)) throw new Error('اكتب رقم الجوال (أرقام فقط، مثال: 0501234567 أو +966501234567).');
  const wanted = (Array.isArray(d.courseIds) ? d.courseIds : [d.courseId]).map(String).filter(Boolean)
    .filter((x, i, a) => a.indexOf(x) === i);
  if (!wanted.length) throw new Error('اختر الدورة.');
  if (wanted.length > MAX_COURSES_PER_REQUEST) throw new Error('يمكن طلب ' + MAX_COURSES_PER_REQUEST + ' شهادة كحد أقصى في الطلب الواحد.');
  const active = activeCourses_();
  const courses = wanted.map(id => active.filter(c => c.id === id)[0]);
  if (courses.some(c => !c)) throw new Error((courses.length > 1 ? 'إحدى الدورات المختارة' : 'الدورة المختارة') + ' غير متاحة. حدّث الصفحة واختر من جديد.');
  // شهادات التصنيفين (تحليل السلوك / إدارة السلوك التنظيمي): شهادة واحدة فقط في الطلب
  if (courses.length > 1 && courses.some(c => (c.category || 'short') !== 'short')) throw new Error('هذه الشهادة تُطلب وحدها. اختر شهادة واحدة في كل طلب.');
  if (!Array.isArray(d.survey) || d.survey.length !== CONFIG.SURVEY.length ||
    d.survey.some((v, i) => !(Number(v) >= 1 && Number(v) <= CONFIG.SURVEY[i].max && Number(v) % 1 === 0)))
    throw new Error('أكمل جميع أسئلة استبيان الرضا.');
  if (!clean_(d.comment)) throw new Error('اكتب ملاحظاتك أو مقترحاتك في آخر الاستبيان.');
  const askProject = courses.some(c => c.projectQuestion);
  if (askProject && ['yes', 'no'].indexOf(d.project) < 0) throw new Error('أجب على سؤال: هل تم إتمام المشروع؟');
  const projectVal = askProject ? (d.project === 'yes' ? PROJECT.DONE : PROJECT.NOT) : '';
  // حالة السداد من مركز العمليات (قبل القفل): عليه مبلغ ← المخالصة تلقائياً
  const ops = opsLookup_([email, platformEmail], [phone]);
  const owes = !ops.error && ops.remaining > 0;

  const lock = lock_(20000);
  try {
    const mine = rows_(TABS.REQ).filter(r => cleanEmail_(r['البريد']) === email && ACTIVE_ST_.indexOf(r['الحالة']) >= 0);
    const skipped = [], fresh = [];
    courses.forEach(c => {
      const dup = mine.filter(r => String(r['معرّف الدورة']) === c.id)[0];
      if (dup) skipped.push({ course: c.nameAr, reason: dupReason_(dup) });
      else fresh.push(c);
    });
    if (!fresh.length) {
      if (skipped.length === 1) throw new Error(skipped[0].reason + '. لا حاجة لتقديم طلب جديد، ويمكنك متابعته من «شهاداتي».');
      throw new Error('كل الدورات المختارة لديك طلب أو شهادة لها:\n' + skipped.map(x => '• ' + x.course + ': ' + x.reason).join('\n'));
    }
    const stamp = Utilities.formatDate(new Date(), tz_(), 'yyMMdd');
    const group = fresh.length > 1 ? 'GRP-' + stamp + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase() : '';
    const ids = fresh.map(c => {
      const id = 'REQ-' + stamp + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
      appendObj_(TABS.REQ, REQ_HEADERS, {
        'رقم الطلب': id, 'تاريخ الطلب': now_(), 'الاسم بالإنجليزي': safe_(nameEn, 80), 'الاسم بالعربي': safe_(nameAr, 80),
        'البريد': email, 'البريد في المنصة': safe_(platformEmail, 200), 'الجوال': safe_(phone, 20), 'المدينة': safe_(city, 60),
        'معرّف الدورة': c.id, 'اسم الدورة': c.nameAr, 'اسم الدورة (EN)': c.name,
        'نوع البرنامج': TYPE_LABEL[c.type], 'رقم المجموعة': group,
        'الحالة': ST.PENDING, 'المخالصة': c.clearance || owes ? CLR.FINANCE : '', 'المشروع': c.projectQuestion ? projectVal : '',
        'المبلغ المستحق': owes ? ops.remaining : '', 'العمليات': ops.off ? '' : opsSnap_(ops),
      });
      if (c.clearance || owes) notifyFinance_(id, nameAr, email, c.nameAr, owes ? ops : null);
      if (owes) log_('النظام', 'تحويل تلقائي للمخالصة (عليه مبلغ في العمليات)', id, c.nameAr + ' — المتبقي ' + ops.remaining);
      // الاستبيان: نفس الإجابات تُسجَّل لكل دورة حتى تبقى إحصاءات كل دورة صحيحة
      const sv = {}; sv['رقم الطلب'] = id; sv['التاريخ'] = now_(); sv['البريد'] = email; sv['الدورة'] = c.nameAr;
      CONFIG.SURVEY.forEach((x, i) => sv[x.q] = Number(d.survey[i]));
      sv[CONFIG.SURVEY_COMMENT] = safe_(d.comment, 2000);
      appendObj_(TABS.SURVEY, SURVEY_HEADERS, sv);
      return id;
    });
    try {
      const list = fresh.map((c, i) => '<li><b>' + esc_(c.nameAr) + '</b> <span dir="ltr" style="color:#888;font-size:12px">(' + ids[i] + ')</span></li>').join('');
      sendMail_({
        to: email,
        subject: 'استلمنا طلب ' + (fresh.length > 1 ? fresh.length + ' شهادات' : 'شهادتك | ' + fresh[0].nameAr),
        htmlBody: shell_('استلمنا طلبك',
          '<p>مرحباً ' + esc_(nameAr) + '،</p>' +
          '<p>وصلنا طلب ' + (fresh.length > 1 ? 'الشهادات التالية' : 'الشهادة التالية') + ':</p><ul style="padding-right:20px">' + list + '</ul>' +
          '<p style="background:#EEF4FB;padding:12px 16px;border-radius:8px">' + (fresh.some(c => (c.category || 'short') !== 'short')
            ? 'تُصدر الشهادة بعد إصدار المخالصة المالية، خلال ' + CONFIG.ISSUE_DAYS_PROGRAMS + '، علماً بأن يومي الجمعة والسبت عطلة رسمية. عند جاهزية المخالصة يصلك بريد لمراجعتها وتوقيعها إلكترونياً. '
            : 'تُصدر الشهادة خلال ' + CONFIG.ISSUE_DAYS + '، علماً بأن يومي الجمعة والسبت عطلة رسمية. ') + (fresh.length > 1 ? 'تُراجَع كل شهادة على حدة، وتصلك كل واحدة فور اعتمادها' : 'ستصلك على بريدك هذا') +
          '، وتجدها أيضاً في «شهاداتي».</p>' +
          (projectVal === PROJECT.NOT ? '<p style="background:#FFF4E5;padding:12px 16px;border-radius:8px"><b>ملاحظة:</b> أفدت بأن المشروع لم يتم بعد. ' + PROJECT.NOTE + ' على ' + CONFIG.REPLY_TO + '، أو بالرد على هذه الرسالة.</p>' : '') +
          '<p>الاسم كما سيظهر على الشهادة: <b dir="ltr">' + esc_(nameEn) + '</b></p>' +
          '<p style="color:#666;font-size:13px">إذا كان في الاسم خطأ، يُرجى الرد على هذه الرسالة قبل إصدار الشهادة؛ فتعديل الاسم بعد الإصدار يترتب عليه رسوم إضافية.</p>'),
      });
    } catch (e) { console.error('confirm mail: ' + e); }
    return { id: ids[0], ids: ids, group: group, skipped: skipped, project: projectVal, requests: getMyData(token).requests };
  } finally { lock.releaseLock(); }
}

function downloadMyCert(token, certNo) {
  const email = who_(token);
  const r = rows_(TABS.REQ).filter(x => x['رقم الشهادة'] && x['رقم الشهادة'] === String(certNo))[0];
  if (!r || cleanEmail_(r['البريد']) !== email) throw new Error('الشهادة غير موجودة.');
  if (r['الحالة'] !== ST.ISSUED) throw new Error('هذه الشهادة غير متاحة.');
  const f = DriveApp.getFileById(r['ملف الشهادة']);
  return { name: f.getName(), data: Utilities.base64Encode(f.getBlob().getBytes()) };
}

/* ===================== التحقق العام (رمز QR) ===================== */
function verifyCert(certNo) {
  certNo = String(certNo || '').trim().toUpperCase();
  if (!/^[A-Z]{2,5}-\d{4}-\d{6}$/.test(certNo)) return { status: 'notfound', certNo: certNo };
  const r = rows_(TABS.REQ).filter(x => x['رقم الشهادة'] === certNo)[0];
  if (r && r['الحالة'] === ST.ISSUED) {
    return { status: 'valid', certNo: certNo, name: r['الاسم بالإنجليزي'], course: r['اسم الدورة (EN)'] || r['اسم الدورة'], courseAr: r['اسم الدورة'],
      start: r['تاريخ البدء'], end: r['تاريخ الإتمام'], issued: String(r['تاريخ الإصدار']).slice(0, 10) };
  }
  if (r && r['الحالة'] === ST.REVOKED) return { status: 'revoked', certNo: certNo };
  return { status: 'notfound', certNo: certNo };
}

/* ===================== لوحة المراجعة ===================== */
function reqView_(r) {
  const c = courseById_(r['معرّف الدورة']), open = [ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0;
  return {
    id: r['رقم الطلب'], nameEn: r['الاسم بالإنجليزي'], nameAr: r['الاسم بالعربي'], email: r['البريد'],
    platformEmail: r['البريد في المنصة'], city: r['المدينة'],
    phone: r['الجوال'], courseId: String(r['معرّف الدورة']), course: r['اسم الدورة'], courseEn: r['اسم الدورة (EN)'],
    type: r['نوع البرنامج'], minDays: c ? c.minDays : 0, fixedDates: c ? c.fixedDates : null,
    date: String(r['تاريخ الطلب']).slice(0, 10), status: r['الحالة'],
    start: r['تاريخ البدء'], end: r['تاريخ الإتمام'], certNo: r['رقم الشهادة'], note: r['ملاحظات'],
    approvedBy: r['اعتمدها'], issued: r['تاريخ الإصدار'], group: r['رقم المجموعة'] || '',
    templates: c ? c.templates : [{ dir: String(r['معرّف الدورة']), label: '' }], template: r['القالب'] || '',
    clearance: clrState_(r), clearanceData: jsonOr_(r['بيانات المخالصة'], null), clearanceSigned: r['تاريخ التوقيع'] || '',
    clearanceFile: !!r['ملف المخالصة'], mailFailed: r['الحالة'] === ST.ISSUED && r[MAIL.COL] === MAIL.FAIL,
    // يمكن تحويل طلب البرنامج الطويل للمخالصة يدوياً (مثل OBM-P: بعض المتدربين فقط)
    nameChange: r['تعديل الاسم'] || '', nameChangeData: jsonOr_(r['بيانات تعديل الاسم'], null), sup: r['معرّف الدورة'] === SUP.ID,
    hold: r['بانتظار بيانات'] || '', holdAt: r['تاريخ التعليق'] || '', project: r['المشروع'] || '', lastAction: String(r['آخر إجراء'] || r['تاريخ الطلب'] || ''),
    waitDays: workDays_(ymd_(r['آخر إجراء'] || r['تاريخ الطلب']), ymd_(Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'))) || 0,
    canStartClr: (!clrState_(r) || clrState_(r) === CLR.NONE) && [ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0,
    due: Number(r['المبلغ المستحق']) || 0, startSug: open && !r['تاريخ البدء'] ? opsStart_(r, jsonOr_(r['العمليات'], null)) : null,
    ops: open ? jsonOr_(r['العمليات'], null) : null,
  };
}
function adminList(token) {
  admin_(token);
  return rows_(TABS.REQ).map(reqView_).reverse();
}

function adminGet(token, id) {
  const by = admin_(token);
  let r = findReq_(id), ops = null;
  // الطلبات المفتوحة: قراءة حيّة من مركز العمليات (مع كاش 10 دقائق)، وتحويل تلقائي للمخالصة إن ظهر عليه مبلغ
  if ([ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0 && r['معرّف الدورة'] !== SUP.ID && !/^(SUP|DIR)-/.test(r['رقم الطلب'])) {
    ops = opsForReq_(r);
    if (!ops.off) {
      try { opsApply_(r, ops, by); } catch (e) { console.error('ops apply: ' + e); } // الشيت مشغول: يُفتح الطلب عادياً ويُحفظ في الفحص التالي
      r = findReq_(id);
    }
  }
  if (!ops || ops.off) ops = jsonOr_(r['العمليات'], null) || (ops && ops.off ? ops : null);
  return Object.assign(reqView_(r), { ops: ops }, r['تاريخ البدء'] || !ops || ops.off ? {} : { startSug: opsStart_(r, ops) });
}

/** رقم الشهادة يُحجز قبل التوليد حتى يُطبع على الشهادة ورمز QR — LockService يمنع التكرار */
function adminReserveNumber(token, id) {
  admin_(token);
  const lock = lock_(20000);
  try {
    const all = rows_(TABS.REQ);
    const r = all.filter(x => String(x['رقم الطلب']) === String(id))[0];
    if (!r) throw new Error('الطلب غير موجود.');
    if ([ST.REJECTED, ST.REVOKED].indexOf(r['الحالة']) >= 0) throw new Error('الطلب ' + r['الحالة'] + '.');
    if (r['رقم الشهادة']) return { certNo: r['رقم الشهادة'], verifyUrl: verifyUrl_(r['رقم الشهادة']) };
    const certNo = nextCertNo_(all);
    setCells_(TABS.REQ, r, { 'رقم الشهادة': certNo });
    SpreadsheetApp.flush();
    return { certNo: certNo, verifyUrl: verifyUrl_(certNo) };
  } finally { lock.releaseLock(); }
}

function nextCertNo_(all) {
  const pre = CONFIG.CERT_PREFIX + '-' + Utilities.formatDate(new Date(), tz_(), 'yyyy') + '-';
  // رقم الشهادة لا يُعاد استخدامه أبداً، حتى لو حُذف طلبها: رمز QR المطبوع قد يبقى متداولاً
  const props = PropertiesService.getScriptProperties(), key = 'CERT_SEQ:' + pre;
  const deleted = sheet_(TABS.DEL) ? rows_(TABS.DEL) : [];
  const next = 1 + all.concat(deleted).map(x => String(x['رقم الشهادة'] || ''))
    .filter(n => n.indexOf(pre) === 0).map(n => Number(n.slice(pre.length)) || 0)
    .reduce((a, b) => Math.max(a, b), Number(props.getProperty(key)) || 0);
  props.setProperty(key, String(next));
  return pre + ('00000' + next).slice(-6);
}

/* ===================== شهادات الإشراف (إصدار مباشر بلا طلب) =====================
 * الفريق يدخل: النوع (حضور جلسة نقاش / تقديم دورة)، العنوان، التاريخ (يوم أو من–إلى)، الساعات، والمستلمين (الاسم + البريد).
 * لكل مستلم: adminSupReserve (سجل + رقم شهادة) ← التوليد في المتصفح بقالب sup-<النوع> ← adminSupSend (حفظ + إيميل الشهادة فقط).
 * لا تظهر للمتدربين كخيار طلب، ولا يُرسل «استلمنا طلبك». الشهادة تظهر للمستلم في «شهاداتي» ويتحقق منها برمز QR كغيرها. */
const SUP = { ID: 'supervision', DRAFT: 'قيد الإصدار', KINDS: { session: 'حضور جلسة نقاش', course: 'تقديم دورة' } };
function supHeld_(d) {
  const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const f = iso => { const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m[3] + ' ' + M[Number(m[2]) - 1] + ' ' + m[1]; };
  return (d.end && d.end !== d.start ? 'Held From ' + f(d.start) + ' to ' + f(d.end) : 'Held on ' + f(d.start)) + ' | ' + d.ceus + ' Learning CEUs';
}
function supCheck_(d) {
  d = d || {};
  const out = { kind: String(d.kind || ''), title: clean_(d.title), start: String(d.start || ''), end: String(d.end || ''), ceus: clean_(d.ceus) };
  if (!SUP.KINDS[out.kind]) throw new Error('اختاري نوع الشهادة.');
  if (!out.title || !/^[\x20-\x7E\u00C0-\u024F]{3,140}$/.test(out.title)) throw new Error('اكتبي عنوان الشهادة بالإنجليزية (كما يُطبع، حتى 140 حرفاً).');
  if (!isIsoDate_(out.start)) throw new Error('حددي التاريخ.');
  if (out.end && (!isIsoDate_(out.end) || out.end < out.start)) throw new Error('تاريخ النهاية قبل تاريخ البداية.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(out.ceus)) throw new Error('اكتبي عدد الساعات (Learning CEUs) رقماً، مثل 0.5.');
  out.held = supHeld_(out);
  return out;
}
/** إنشاء سجل شهادة إشراف وحجز رقمها (يعيد ما يلزم للتوليد في المتصفح) */
function adminSupReserve(token, d) {
  const by = admin_(token);
  const c = supCheck_(d);
  const nameEn = titleName_(d && d.nameEn), email = cleanEmail_(d && d.email);
  if (!NAME_EN_RE.test(nameEn)) throw new Error('اسم غير صالح: ' + (d && d.nameEn || '') + ' (يُكتب بالإنجليزية).');
  if (!isEmail_(email)) throw new Error('بريد غير صالح: ' + (d && d.email || ''));
  const lock = lock_(20000);
  try {
    const all = rows_(TABS.REQ);
    const certNo = nextCertNo_(all);
    const id = 'SUP-' + Utilities.formatDate(new Date(), tz_(), 'yyMMdd') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
    appendObj_(TABS.REQ, REQ_HEADERS.concat(['بيانات الإشراف', 'المصدر']), {
      'رقم الطلب': id, 'تاريخ الطلب': now_(), 'الاسم بالإنجليزي': safe_(nameEn, 80), 'الاسم بالعربي': safe_(clean_(d.nameAr), 80), 'البريد': email,
      'معرّف الدورة': SUP.ID, 'اسم الدورة': c.title, 'اسم الدورة (EN)': c.title, 'نوع البرنامج': 'شهادة إشراف — ' + SUP.KINDS[c.kind],
      'الحالة': SUP.DRAFT, 'تاريخ البدء': c.start, 'تاريخ الإتمام': c.end || c.start, 'القالب': 'sup-' + c.kind, 'رقم الشهادة': certNo,
      'اعتمدها': by, 'بيانات الإشراف': JSON.stringify(c), 'المصدر': 'إصدار مباشر (إشراف)',
    });
    try { stitleUpsert_(c); } catch (e) { console.error('stitle: ' + e); }
    SpreadsheetApp.flush();
    return { id: id, certNo: certNo, verifyUrl: verifyUrl_(certNo), template: 'sup-' + c.kind, nameEn: nameEn, title: c.title, held: c.held };
  } finally { lock.releaseLock(); }
}
/** إصدار مباشر لشهادة دورة/برنامج من الكتالوج (استثناء مؤقت لشهادات تحليل السلوك التطبيقي): بلا طلب ولا مخالصة ولا «استلمنا طلبك» */
function adminDirectReserve(token, d) {
  const by = admin_(token);
  d = d || {};
  const c = courseById_(d.courseId);
  if (!c || ['aba', 'obm'].indexOf(c.category) < 0) throw new Error('الإصدار المباشر متاح لشهادات تحليل السلوك التطبيقي وإدارة السلوك التنظيمي فقط.');
  if (!c.templates.length) throw new Error('لا يوجد قالب لشهادة «' + c.nameAr + '» بعد.');
  const tpl = String(d.template || c.templates[0].dir);
  if (!c.templates.some(t => t.dir === tpl)) throw new Error('القالب المختار لا يخص هذه الشهادة.');
  if (!isIsoDate_(d.start) || !isIsoDate_(d.end)) throw new Error('حددي تاريخ البدء وتاريخ الإتمام.');
  if (d.start > d.end) throw new Error('تاريخ البدء بعد تاريخ الإتمام.');
  const nameEn = titleName_(d.nameEn), email = cleanEmail_(d.email);
  if (!NAME_EN_RE.test(nameEn)) throw new Error('اسم غير صالح: ' + (d.nameEn || '') + ' (يُكتب بالإنجليزية).');
  if (!isEmail_(email)) throw new Error('بريد غير صالح: ' + (d.email || ''));
  const lock = lock_(20000);
  try {
    const certNo = nextCertNo_(rows_(TABS.REQ));
    const id = 'DIR-' + Utilities.formatDate(new Date(), tz_(), 'yyMMdd') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
    appendObj_(TABS.REQ, REQ_HEADERS.concat(['المصدر']), {
      'رقم الطلب': id, 'تاريخ الطلب': now_(), 'الاسم بالإنجليزي': safe_(nameEn, 80), 'الاسم بالعربي': safe_(clean_(d.nameAr), 80), 'البريد': email,
      'معرّف الدورة': c.id, 'اسم الدورة': c.nameAr, 'اسم الدورة (EN)': c.name, 'نوع البرنامج': TYPE_LABEL[c.type],
      'الحالة': SUP.DRAFT, 'تاريخ البدء': d.start, 'تاريخ الإتمام': d.end, 'القالب': tpl, 'رقم الشهادة': certNo, 'اعتمدها': by,
      'المخالصة': CLR.NONE, 'المصدر': 'إصدار مباشر (استثناء)',
    });
    SpreadsheetApp.flush();
    return { id: id, certNo: certNo, verifyUrl: verifyUrl_(certNo), template: tpl, nameEn: nameEn, course: c.nameAr, start: d.start, end: d.end };
  } finally { lock.releaseLock(); }
}
/* ===================== تسليم الشهادة بالإيميل =====================
 * الشهادة تُسجَّل «صادرة» مع علامة «لم يُرسل»، ولا تُزال العلامة إلا بعد نجاح الإرسال.
 * فإن انتهى الحد اليومي أو تعطل البريد يظهر ذلك في اللوحة مع زر إعادة الإرسال، ويُعاد تلقائياً كل يوم. */
const MAIL = { COL: 'إيميل الشهادة', FAIL: 'لم يُرسل' };
const NC_NOTE = 'تم تعديل الاسم على شهادتك بناءً على طلبك، وهذه الشهادة المحدّثة بنفس رقمها. النسخة السابقة لم تعد معتمدة.';
const MAIL_WARN = ' ⚠️ لكن تعذّر إرسال الإيميل الآن. سيُعاد إرساله تلقائياً غداً صباحاً، أو من زر «إعادة إرسال الإيميل» داخل الطلب. ';
function deliverCert_(r, blob, note) {
  const to = cleanEmail_(r['البريد']);
  try {
    if (r['معرّف الدورة'] === SUP.ID) {
      const c = jsonOr_(r['بيانات الإشراف'], {}) || {};
      sendCertEmail_(to, r, r['رقم الشهادة'], blob, false, '', {
        lead: c.kind === 'course' ? 'نشكرك على تقديمك، وهذه شهادتك عن:' : 'نشكرك على حضورك، وهذه شهادتك عن:',
        dateRow: ['التاريخ', c.held ? c.held.split(' | ')[0].replace(/^Held (on|From) /, '').replace(' to ', ' – ') : ''],
        extraRows: [['الساعات', (c.ceus || '') + ' Learning CEUs']], noDateNote: true });
    } else sendCertEmail_(to, r, r['رقم الشهادة'], blob, false, note || '');
  } catch (e) {
    console.error('cert mail ' + r['رقم الشهادة'] + ': ' + e);
    log_('النظام', 'تعذّر إرسال إيميل الشهادة', r['رقم الطلب'], r['رقم الشهادة'] + ' — ' + e);
    return false;
  }
  setCells_(TABS.REQ, r, { [MAIL.COL]: '' });
  return true;
}
function resendCert_(r) {
  if (r['الحالة'] !== ST.ISSUED || !r['ملف الشهادة']) throw new Error('هذه الشهادة غير صادرة.');
  const f = DriveApp.getFileById(r['ملف الشهادة']);
  return deliverCert_(r, f.getBlob().setName(f.getName()), r['تعديل الاسم'] === NC.DONE ? NC_NOTE : '');
}
function adminResendCert(token, id) {
  const by = admin_(token);
  const r = findReq_(id);
  if (!resendCert_(r)) throw new Error('ما زال الإرسال متعذّراً. حاولي لاحقاً، وسيُعاد تلقائياً غداً صباحاً.');
  log_(by, 'إعادة إرسال إيميل الشهادة', r['رقم الطلب'], r['رقم الشهادة']);
  return 'أُرسلت الشهادة ' + r['رقم الشهادة'] + ' إلى ' + r['البريد'];
}
/** يومياً قبل التذكير: إرسال الشهادات الصادرة التي لم يصل إيميلها */
function retryCertMails_() {
  const failed = rows_(TABS.REQ).filter(r => r['الحالة'] === ST.ISSUED && r[MAIL.COL] === MAIL.FAIL).slice(0, 50);
  let n = 0;
  for (const x of failed) {
    const lock = lock_(30000);
    try {
      const r = findReq_(x['رقم الطلب']);
      if (r['الحالة'] !== ST.ISSUED || r[MAIL.COL] !== MAIL.FAIL) continue; // أرسلها زميل في الأثناء
      if (!resendCert_(r)) break; // البريد ما زال متعطلاً
      n++;
    } catch (e) { console.error('retry cert mail: ' + e); }
    finally { lock.releaseLock(); }
  }
  return n;
}
/** إيميل يرافق إجراءً تم حفظه: فشله لا يُظهر الإجراء كأنه لم يتم */
function mailOr_(m) {
  try { sendMail_(m); return ''; }
  catch (e) { console.error('mail: ' + e); return ' ⚠️ لكن تعذّر إرسال الإيميل إلى ' + m.to + '، فيلزم التواصل معه مباشرة.'; }
}

/** حفظ شهادة الإشراف (أو الإصدار المباشر) المولّدة وإرسالها للمستلم */
function adminSupSend(token, d) {
  const by = admin_(token);
  d = d || {};
  const r = findReq_(d.id);
  if (r['الحالة'] !== SUP.DRAFT) throw new Error('هذه الشهادة ليست قيد الإصدار.');
  const isSup = r['معرّف الدورة'] === SUP.ID;
  if (r['رقم الشهادة'] !== d.certNo) throw new Error('رقم الشهادة غير مطابق.');
  const fileName = (d.certNo + ' - ' + r['الاسم بالإنجليزي'] + ' - ' + r['اسم الدورة (EN)']).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 150).trim() + '.pdf';
  const blob = Utilities.newBlob(Utilities.base64Decode(String(d.pdf || '')), 'application/pdf', fileName);
  if (blob.getBytes().slice(0, 4).map(b => String.fromCharCode(b)).join('') !== '%PDF') throw new Error('ملف الشهادة غير صالح.');
  const file = DriveApp.getFolderById(prop_('CERTS_FOLDER')).createFile(blob);
  setCells_(TABS.REQ, r, { 'الحالة': ST.ISSUED, 'ملف الشهادة': file.getId(), 'تاريخ الإصدار': now_(), 'اعتمدها': by, [MAIL.COL]: MAIL.FAIL });
  const sent = deliverCert_(r, blob);
  if (!isSup) {
    log_(by, 'إصدار مباشر', r['رقم الطلب'], d.certNo + ' — ' + r['اسم الدورة'] + ' — ' + r['الاسم بالإنجليزي']);
    return 'صدرت ' + d.certNo + (sent ? ' وأُرسلت إلى ' + r['البريد'] : MAIL_WARN);
  }
  log_(by, 'إصدار شهادة إشراف', r['رقم الطلب'], d.certNo + ' — ' + r['اسم الدورة'] + ' — ' + r['الاسم بالإنجليزي']);
  return 'صدرت ' + d.certNo + (sent ? ' وأُرسلت إلى ' + r['البريد'] : MAIL_WARN);
}

/** الاعتماد: حفظ الملف + الإيميل + تحديث السجل. test=true يرسل للمراجِعة فقط ولا يغيّر شيئاً */
function adminApprove(token, d) {
  const by = admin_(token);
  d = d || {};
  const r = findReq_(d.id);
  if ([ST.REJECTED, ST.REVOKED].indexOf(r['الحالة']) >= 0) throw new Error('لا يمكن إصدار طلب ' + r['الحالة'] + '.');
  if (r['الحالة'] === ST.ISSUED && !d.resend && !d.test) throw new Error('الشهادة صادرة مسبقاً.');
  if (!r['رقم الشهادة'] || r['رقم الشهادة'] !== d.certNo) throw new Error('رقم الشهادة غير مطابق. أعيدي التوليد.');
  if (!isIsoDate_(d.start) || !isIsoDate_(d.end)) throw new Error('حددي تاريخ البدء وتاريخ الإتمام.');
  if (d.start > d.end) throw new Error('تاريخ البدء بعد تاريخ الإتمام.');
  if (r['معرّف الدورة'] === SUP.ID) throw new Error('شهادات الإشراف تُصدر من تبويب «شهادات الإشراف».');
  const course = courseById_(r['معرّف الدورة']);
  if (course && course.fixedDates && (d.start !== course.fixedDates.start || d.end !== course.fixedDates.end))
    throw new Error('تاريخا هذه الدورة ثابتان (' + course.fixedDates.start + ' إلى ' + course.fixedDates.end + '). أعيدي فتح الطلب والتوليد.');
  if (course && course.minDays && daysInclusive_(d.start, d.end) < course.minDays)
    throw new Error('مدة الإتمام ' + daysInclusive_(d.start, d.end) + ' أيام، وهذه الشهادة تشترط ' + course.minDays + ' أيام على الأقل. لا يمكن إصدارها.');
  const tpls = course ? course.templates : [{ dir: String(r['معرّف الدورة']), label: '' }];
  if (!tpls.length) throw new Error('لا يوجد قالب لهذه الشهادة بعد. يُصدر بعد إضافة القالب.');
  const tpl = String(d.template || tpls[0].dir);
  if (!tpls.some(t => t.dir === tpl)) throw new Error('القالب المختار لا يخص هذه الدورة.');
  const nameEn = String(d.nameEn || r['الاسم بالإنجليزي']).replace(/\s+/g, ' ').trim();
  if (!NAME_EN_RE.test(nameEn)) throw new Error('الاسم بالإنجليزية غير صالح.');
  if (!d.pdf) throw new Error('لم تتولد الشهادة.');

  const fileName = (d.certNo + ' - ' + nameEn + ' - ' + (r['اسم الدورة (EN)'] || r['معرّف الدورة']))
    .replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').slice(0, 150).trim() + '.pdf';
  const blob = Utilities.newBlob(Utilities.base64Decode(String(d.pdf)), 'application/pdf', fileName);
  if (blob.getBytes().slice(0, 4).map(b => String.fromCharCode(b)).join('') !== '%PDF') throw new Error('ملف الشهادة غير صالح.');

  const view = Object.assign({}, r, { 'الاسم بالإنجليزي': nameEn, 'تاريخ البدء': d.start, 'تاريخ الإتمام': d.end });
  const nc = d.nameChange && !d.test ? String(d.nameChange) : '';
  if (nc) {
    if (r['تعديل الاسم'] !== NC.PAY) throw new Error('لا يوجد طلب تعديل اسم بانتظار السداد على هذه الشهادة.');
    if (['paid', 'waived'].indexOf(nc) < 0) throw new Error('حددي: تم السداد أو إعفاء من الرسوم.');
    if (r['الحالة'] !== ST.ISSUED) throw new Error('تعديل الاسم للشهادات الصادرة فقط.');
  }
  if (d.test) {
    sendCertEmail_(cleanEmail_(by), view, d.certNo, blob, true);
    return 'تم إرسال نسخة تجريبية إلى ' + by + ' (لم تتغير حالة الطلب).';
  }

  const file = DriveApp.getFolderById(prop_('CERTS_FOLDER')).createFile(blob);
  if (r['ملف الشهادة']) { try { DriveApp.getFileById(r['ملف الشهادة']).setTrashed(true); } catch (e) { } }
  const hold = clrHolds_(r);
  if (hold) {
    setCells_(TABS.REQ, r, {
      'الحالة': ST.HELD, 'تاريخ البدء': d.start, 'تاريخ الإتمام': d.end,
      'ملف الشهادة': file.getId(), 'اعتمدها': by, 'القالب': tpl, 'الاسم بالإنجليزي': safe_(nameEn, 80), 'المخالصة': clrState_(r),
    });
    log_(by, 'اعتماد بانتظار المخالصة', r['رقم الطلب'], d.certNo + ' — ' + r['اسم الدورة']);
    return 'اعتُمدت الشهادة ' + d.certNo + ' وحُفظت. ستُرسل للمتدرب تلقائياً فور توقيعه المخالصة المالية (حالتها الآن: ' + clrState_(r) + ').';
  }
  setCells_(TABS.REQ, r, {
    'الحالة': ST.ISSUED, 'تاريخ البدء': d.start, 'تاريخ الإتمام': d.end,
    'ملف الشهادة': file.getId(), 'تاريخ الإصدار': now_(), 'اعتمدها': by, 'القالب': tpl,
    'الاسم بالإنجليزي': safe_(nameEn, 80), [MAIL.COL]: MAIL.FAIL,
  });
  if (nc) {
    const ncd = jsonOr_(r['بيانات تعديل الاسم'], {}) || {};
    Object.assign(ncd, { outcome: nc, by: by, doneAt: now_(), finalNameEn: nameEn });
    setCells_(TABS.REQ, r, { 'تعديل الاسم': NC.DONE, 'بيانات تعديل الاسم': JSON.stringify(ncd) });
    const sent = deliverCert_(view, blob, NC_NOTE);
    log_(by, 'تعديل الاسم وإعادة الإصدار', r['رقم الطلب'], d.certNo + ': ' + (ncd.oldNameEn || r['الاسم بالإنجليزي']) + ' ← ' + nameEn + (nc === 'waived' ? ' (إعفاء من الرسوم)' : ' (تم السداد)'));
    return 'عُدّل الاسم وأُعيد إصدار الشهادة ' + d.certNo + (!sent ? MAIL_WARN : ' وأُرسلت إلى ' + r['البريد']);
  }
  const sent = deliverCert_(view, blob);
  log_(by, r['الحالة'] === ST.ISSUED ? 'إعادة إصدار' : 'إصدار', r['رقم الطلب'], d.certNo + ' — ' + r['اسم الدورة']);
  return 'صدرت الشهادة ' + d.certNo + (sent ? ' وأُرسلت إلى ' + r['البريد'] : MAIL_WARN);
}

function adminReject(token, id, reason) {
  const by = admin_(token);
  const r = findReq_(id);
  if (r['الحالة'] !== ST.PENDING) throw new Error('لا يمكن رفض طلب حالته «' + r['الحالة'] + '».');
  reason = String(reason || '').trim();
  if (!reason) throw new Error('اكتبي سبب الرفض ليظهر للمتدرب.');
  setCells_(TABS.REQ, r, { 'الحالة': ST.REJECTED, 'ملاحظات': safe_(reason, 1000), 'اعتمدها': by });
  const warn = mailOr_({
    to: r['البريد'],
    subject: 'بخصوص طلب شهادة ' + r['اسم الدورة'],
    htmlBody: shell_('بخصوص طلب الشهادة',
      '<p>مرحباً ' + esc_(r['الاسم بالعربي'] || r['الاسم بالإنجليزي']) + '،</p>' +
      '<p>راجعنا طلب شهادة <b>' + esc_(r['اسم الدورة']) + '</b> ولم نتمكن من إصدارها حالياً للسبب التالي:</p>' +
      '<p style="background:#FFF4E5;padding:12px 16px;border-radius:8px">' + esc_(reason) + '</p>' +
      '<p>يمكنك تقديم طلب جديد بعد المعالجة من <a href="' + appUrl_() + '">موقع الشهادات</a>، أو الرد على هذه الرسالة.</p>'),
  });
  log_(by, 'رفض', r['رقم الطلب'], r['اسم الدورة'] + ' — ' + safe_(reason, 200));
  return warn ? 'تم الرفض.' + warn : 'تم الرفض وإبلاغ المتدرب.';
}

function adminRevoke(token, id, reason) {
  const by = admin_(token);
  const r = findReq_(id);
  if (r['الحالة'] !== ST.ISSUED) throw new Error('الإلغاء للشهادات الصادرة فقط.');
  setCells_(TABS.REQ, r, { 'الحالة': ST.REVOKED, 'ملاحظات': safe_(reason, 1000), 'اعتمدها': by });
  log_(by, 'إلغاء شهادة', r['رقم الطلب'], r['رقم الشهادة'] + ' — ' + safe_(reason, 200));
  return 'أُلغيت الشهادة ' + r['رقم الشهادة'] + '. صفحة التحقق ستظهرها ملغاة.';
}


/* ===================== سجل النشاط ===================== */
/** يسجّل إجراءات الفريق المهمة في تبويب «السجل». لا يوقف العملية إن فشل */
function log_(by, action, id, detail) {
  try {
    if (!sheet_(TABS.LOG)) { ensureTab_(ss_(), TABS.LOG, LOG_HEADERS, ['التاريخ']); delete MEMO_.sheets[TABS.LOG]; }
    appendObj_(TABS.LOG, LOG_HEADERS, { 'التاريخ': now_(), 'بواسطة': by || '', 'الإجراء': action, 'رقم الطلب': id || '', 'تفاصيل': safe_(String(detail || ''), 300) });
  } catch (e) { console.error('log: ' + e); }
}

/* ===================== تعديل الاسم بعد الإصدار (برسوم) =====================
 * المتدرب يطلب من «شهاداتي» ← «بانتظار تأكيد السداد» (إيميل للمحاسب) ← المحاسب في تبويب «تعديل الاسم»:
 * «تم السداد» أو «إعفاء من الرسوم» ← تُولَّد الشهادة بالاسم الجديد في متصفحه وتُعاد بنفس الرقم (adminApprove مع nameChange)،
 * أو «رفض» بسبب يصل للمتدرب. صفحة التحقق تعرض الاسم الجديد تلقائياً. */
function requestNameChange(token, id, d) {
  const email = who_(token);
  d = d || {};
  const lock = lock_(20000);
  try {
    const r = myReq_(token, id);
    if (r['الحالة'] !== ST.ISSUED) throw new Error('تعديل الاسم متاح للشهادات الصادرة فقط.');
    if (r['معرّف الدورة'] === SUP.ID) throw new Error('لتعديل الاسم على شهادة الإشراف تواصل معنا على care@sulukera.com.');
    if (r['تعديل الاسم'] === NC.PAY) throw new Error('لديك طلب تعديل اسم قيد المعالجة لهذه الشهادة.');
    const nameEn = titleName_(d.nameEn);
    if (!NAME_EN_RE.test(nameEn) || nameEn.split(' ').length < 2) throw new Error('اكتب الاسم الجديد بالإنجليزية (اسمان على الأقل، حروف إنجليزية فقط).');
    if (nameEn === titleName_(r['الاسم بالإنجليزي'])) throw new Error('الاسم الجديد مطابق للاسم الحالي على الشهادة.');
    const reason = safe_(clean_(d.reason), 300);
    if (!reason) throw new Error('اكتب سبب التعديل باختصار (مثل: خطأ إملائي في الاسم).');
    const data = { nameEn: nameEn, oldNameEn: r['الاسم بالإنجليزي'], reason: reason, at: now_() };
    setCells_(TABS.REQ, r, { 'تعديل الاسم': NC.PAY, 'بيانات تعديل الاسم': JSON.stringify(data) });
    log_(email, 'طلب تعديل اسم (المتدرب)', r['رقم الطلب'], r['الاسم بالإنجليزي'] + ' ← ' + nameEn);
    const who = r['الاسم بالعربي'] || r['الاسم بالإنجليزي'];
    try {
      sendMail_({ to: setting_('FINANCE'), subject: 'طلب تعديل اسم (برسوم) | ' + who + ' | ' + r['اسم الدورة'],
        htmlBody: shell_('طلب تعديل اسم على شهادة',
          '<p><b>' + esc_(who) + '</b> (<span dir="ltr">' + esc_(r['البريد']) + '</span>' + (r['الجوال'] ? '، <span dir="ltr">' + esc_(String(r['الجوال']).replace(/^'/, '')) + '</span>' : '') + ') يطلب تعديل الاسم على شهادة <b>' + esc_(r['اسم الدورة']) + '</b>:</p>' +
          '<p dir="ltr" style="text-align:right">' + esc_(r['الاسم بالإنجليزي']) + ' ← <b>' + esc_(nameEn) + '</b></p><p>السبب: ' + esc_(reason) + '</p>' +
          '<p>بعد التواصل معه وتأكيد سداد الرسوم اختر «تم السداد» من لوحة الإدارة، فتُعاد الشهادة بالاسم الجديد تلقائياً.</p>' +
          '<p><a href="' + appUrl_() + 'admin.html" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY + ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">فتح لوحة الإدارة ← تعديل الاسم</a></p>') });
      sendMail_({ to: r['البريد'], subject: 'استلمنا طلب تعديل الاسم | ' + r['اسم الدورة'],
        htmlBody: shell_('استلمنا طلب تعديل الاسم',
          '<p>مرحباً ' + esc_(who) + '،</p><p>استلمنا طلبك لتعديل الاسم على شهادة <b>' + esc_(r['اسم الدورة']) + '</b> إلى:</p>' +
          '<p dir="ltr" style="text-align:right;font-size:17px"><b>' + esc_(nameEn) + '</b></p>' +
          '<p>تعديل الاسم بعد الإصدار يترتب عليه رسوم، وسيتواصل معك فريق المالية لإتمام السداد. بعد التأكيد تصلك الشهادة المحدّثة بنفس رقمها.</p>') });
    } catch (e) { console.error('name change mail: ' + e); }
    return { ok: true, requests: getMyData(token).requests };
  } finally { lock.releaseLock(); }
}
/** رفض طلب تعديل الاسم (أو إلغاؤه) مع سبب يصل للمتدرب. القبول يتم عبر adminApprove بعد توليد الشهادة الجديدة */
function adminNameChangeReject(token, id, reason) {
  const by = admin_(token);
  const r = findReq_(id);
  if (r['تعديل الاسم'] !== NC.PAY) throw new Error('لا يوجد طلب تعديل اسم قائم على هذه الشهادة.');
  reason = safe_(clean_(reason), 500);
  if (!reason) throw new Error('اكتبي سبب الرفض ليصل للمتدرب.');
  const d = jsonOr_(r['بيانات تعديل الاسم'], {}) || {};
  Object.assign(d, { outcome: 'rejected', reason: reason, by: by, doneAt: now_() });
  setCells_(TABS.REQ, r, { 'تعديل الاسم': NC.REJECTED, 'بيانات تعديل الاسم': JSON.stringify(d) });
  log_(by, 'رفض تعديل اسم', r['رقم الطلب'], reason);
  const warn = mailOr_({ to: r['البريد'], subject: 'بخصوص طلب تعديل الاسم | ' + r['اسم الدورة'],
    htmlBody: shell_('بخصوص طلب تعديل الاسم', '<p>مرحباً ' + esc_(r['الاسم بالعربي'] || r['الاسم بالإنجليزي']) + '،</p>' +
      '<p>لم نتمكن من إتمام طلب تعديل الاسم على شهادة <b>' + esc_(r['اسم الدورة']) + '</b> للسبب التالي:</p>' +
      '<p style="background:#FFF4E5;padding:12px 16px;border-radius:8px">' + esc_(reason) + '</p><p>شهادتك الحالية ما زالت صالحة. للاستفسار يمكنك الرد على هذه الرسالة.</p>') });
  return warn ? 'رُفض طلب تعديل الاسم.' + warn : 'رُفض طلب تعديل الاسم وأُبلغ المتدرب.';
}

/* ===================== لوحة المتابعة ===================== */
function ymd_(s) { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
/** أيام العمل بين تاريخين (الجمعة والسبت عطلة). يوم الطلب نفسه لا يُحسب */
function workDays_(a, b) {
  if (a == null || b == null || b < a) return null;
  let n = 0;
  for (let t = a + 864e5; t <= b; t += 864e5) { const w = new Date(t).getUTCDay(); if (w !== 5 && w !== 6) n++; }
  return n;
}
/** رضا متدربي الدورات القصيرة شهرياً كنسبة مئوية (آخر 12 شهراً):
 * pct = متوسط أسئلة التقييم (1–5) ÷ 5 × 100، وcsat = نسبة الإجابات 4 أو 5 («راضٍ»/«راضٍ جداً») */
function monthlySat_(sv, reqs) {
  const cat = {}; courses_().forEach(c => cat[c.id] = c.category || 'short');
  const byId = {}; reqs.forEach(r => byId[String(r['رقم الطلب'])] = r);
  const byName = {}; courses_().forEach(c => byName[c.nameAr] = c.id);
  const five = CONFIG.SURVEY.filter(q => q.max === 5);
  const months = {};
  sv.forEach(x => {
    const req = byId[String(x['رقم الطلب'])];
    const cid = req ? String(req['معرّف الدورة']) : byName[x['الدورة']];
    if (!cid || (cat[cid] || 'short') !== 'short') return; // الدورات القصيرة فقط
    const m = String(x['التاريخ'] || (req && req['تاريخ الطلب']) || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(m)) return;
    const o = months[m] = months[m] || { month: m, n: 0, sum: 0, cnt: 0, good: 0 };
    o.n++;
    five.forEach(q => { const v = Number(x[q.q]); if (v >= 1 && v <= 5) { o.sum += v; o.cnt++; if (v >= 4) o.good++; } });
  });
  return Object.keys(months).sort().slice(-12).map(k => { const o = months[k];
    return { month: k, n: o.n, pct: o.cnt ? Math.round(o.sum / o.cnt / 5 * 1000) / 10 : null, csat: o.cnt ? Math.round(o.good / o.cnt * 1000) / 10 : null }; });
}
/* رضا العملاء من نموذج Google الخارجي (البرامج التدريبية) — نسب شهرية.
 * الأسئلة: تلبية التوقعات (1–5)، سهولة التجربة التقنية (1–5)، التوصية (1–5 قبل 2025-05-17، ثم 1–10). */
const PSAT_REC10_FROM = '2025-05-17';
function parseArTime_(v) {
  if (v instanceof Date) return isNaN(v) ? null : Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  const m = String(v || '').match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : null;
}
function programSat_() {
  const id = setting_('PROGRAM_SAT_SHEET');
  if (!id) return null;
  const ck = 'psat:' + id, cache = CacheService.getScriptCache();
  const hit = cache.get(ck); if (hit) return JSON.parse(hit);
  let ss;
  try { ss = SpreadsheetApp.openById(id); }
  catch (e) { return { error: 'لا يستطيع النظام فتح شيت «رضا العملاء». شاركيه مع care@sulukera.com (عارض).' }; }
  const sh = ss.getSheets()[0], v = sh.getDataRange().getValues();
  const head = v.shift().map(h => String(h).trim());
  const f = re => head.findIndex(h => re.test(h));
  const c = { time: f(/طابع زمني|timestamp/i), exp: f(/توقعات/), tech: f(/التقنية/), rec: f(/توصي/), prog: f(/اسم البرنامج/) };
  if (c.time < 0 || c.exp < 0) return { error: 'لم أجد أعمدة التقييم في شيت «رضا العملاء».' };
  const months = {}, tot = { n: 0 };
  const acc = (o, k, val, max) => { if (!(val >= 1 && val <= max)) return; o[k] = o[k] || { s: 0, n: 0, good: 0 }; o[k].s += val / max; o[k].n++; if (val / max >= 0.8) o[k].good++; };
  v.forEach(r => {
    const d = parseArTime_(r[c.time]); if (!d) return;
    const exp = Number(r[c.exp]), tech = c.tech >= 0 ? Number(r[c.tech]) : 0, rec = c.rec >= 0 ? Number(r[c.rec]) : 0;
    if (!(exp >= 1) && !(rec >= 1)) return;
    const recMax = d >= PSAT_REC10_FROM ? 10 : 5;
    [months[d.slice(0, 7)] = months[d.slice(0, 7)] || { month: d.slice(0, 7), n: 0, prom: 0, det: 0, n10: 0 }, tot].forEach(o => {
      o.n++; acc(o, 'exp', exp, 5); acc(o, 'tech', tech, 5); acc(o, 'rec', rec, recMax);
      if (recMax === 10 && rec >= 1 && rec <= 10) { o.n10 = (o.n10 || 0) + 1; if (rec >= 9) o.prom = (o.prom || 0) + 1; if (rec <= 6) o.det = (o.det || 0) + 1; }
    });
  });
  const pct = x => x && x.n ? Math.round(x.s / x.n * 1000) / 10 : null;
  const out = o => {
    const parts = ['exp', 'tech', 'rec'].map(k => pct(o[k])).filter(x => x != null);
    return { month: o.month, n: o.n, exp: pct(o.exp), tech: pct(o.tech), rec: pct(o.rec),
      overall: parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 10) / 10 : null,
      csat: o.exp && o.exp.n ? Math.round(o.exp.good / o.exp.n * 1000) / 10 : null,
      nps: o.n10 ? Math.round(((o.prom || 0) - (o.det || 0)) / o.n10 * 100) : null };
  };
  const res = { total: out(tot), monthly: Object.keys(months).sort().slice(-12).map(k => out(months[k])), updated: now_() };
  try { cache.put(ck, JSON.stringify(res), 1800); } catch (e) {}
  return res;
}
function adminStats(token) {
  admin_(token);
  const all = rows_(TABS.REQ);
  const today = ymd_(Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'));
  const month = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM');
  const prevMonth = (() => { const d = new Date(today); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
  const byStatus = {}; Object.keys(ST).forEach(k => byStatus[ST[k]] = 0);
  let newToday = 0, new7 = 0, newMonth = 0, issuedMonth = 0, issuedPrev = 0, issuedTotal = 0;
  const durations = [], overdue = [], courses = {}, reviewers = {};
  const weeks = []; for (let i = 7; i >= 0; i--) weeks.push({ start: today - (i * 7 + 6) * 864e5, end: today - i * 7 * 864e5, req: 0, issued: 0 });
  all.forEach(r => {
    const st = r['الحالة']; byStatus[st] = (byStatus[st] || 0) + 1;
    const rd = ymd_(r['تاريخ الطلب']), idt = ymd_(r['تاريخ الإصدار']);
    if (rd === today) newToday++;
    if (rd != null && rd > today - 7 * 864e5) new7++;
    if (String(r['تاريخ الطلب']).slice(0, 7) === month) newMonth++;
    const c = courses[r['اسم الدورة']] = courses[r['اسم الدورة']] || { name: r['اسم الدورة'], req: 0, issued: 0 };
    c.req++;
    weeks.forEach(w => { if (rd != null && rd >= w.start && rd <= w.end) w.req++; if (st === ST.ISSUED && idt != null && idt >= w.start && idt <= w.end) w.issued++; });
    if (st === ST.ISSUED || st === ST.REVOKED) {
      issuedTotal++; c.issued++;
      const im = String(r['تاريخ الإصدار']).slice(0, 7);
      if (im === month) { issuedMonth++; const who = r['اعتمدها'] || '—'; reviewers[who] = (reviewers[who] || 0) + 1; }
      if (im === prevMonth) issuedPrev++;
      const wd = workDays_(rd, idt);
      if (wd != null && idt > today - 90 * 864e5) durations.push(wd);
    }
    if (st === ST.PENDING) {
      const age = workDays_(rd, today);
      if (age != null && age > 3) overdue.push({ id: r['رقم الطلب'], name: r['الاسم بالعربي'] || r['الاسم بالإنجليزي'], course: r['اسم الدورة'], date: String(r['تاريخ الطلب']).slice(0, 10), age: age, clearance: clrState_(r) });
    }
  });
  durations.sort((a, b) => a - b);
  const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length * 10) / 10 : null;
  // الرضا
  let survey = { count: 0, questions: [], avg5: null, nps: null };
  try {
    const sv = rows_(TABS.SURVEY);
    const qs = CONFIG.SURVEY.map(q => {
      const v = sv.map(x => Number(x[q.q])).filter(n => n >= 1 && n <= q.max);
      return { q: q.q, section: q.section, max: q.max, n: v.length, avg: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : null, vals: v };
    });
    const five = qs.filter(q => q.max === 5 && q.avg != null);
    const rec = qs.filter(q => q.max === 10)[0];
    survey = {
      count: sv.length,
      questions: qs.map(q => ({ q: q.q, section: q.section, max: q.max, n: q.n, avg: q.avg })),
      avg5: five.length ? Math.round(five.reduce((a, q) => a + q.avg, 0) / five.length * 100) / 100 : null,
      // صافي نقاط الترويج على مقياس 1–10: المروّجون 9–10، والمنتقدون 6 فأقل
      nps: rec && rec.vals.length ? Math.round((rec.vals.filter(v => v >= 9).length - rec.vals.filter(v => v <= 6).length) / rec.vals.length * 100) : null,
      monthly: monthlySat_(sv, all),
    };
  } catch (e) { console.error('stats survey: ' + e); }
  let programSat = null;
  try { programSat = programSat_(); } catch (e) { console.error('stats psat: ' + e); programSat = { error: 'تعذّرت قراءة شيت «رضا العملاء».' }; }
  let activity = [];
  try { if (sheet_(TABS.LOG)) activity = rows_(TABS.LOG).slice(-40).reverse().map(x => ({ at: x['التاريخ'], by: x['بواسطة'], action: x['الإجراء'], id: x['رقم الطلب'], detail: x['تفاصيل'] })); }
  catch (e) { console.error('stats log: ' + e); }
  return {
    generated: now_(), total: all.length, byStatus: byStatus,
    clearancePending: all.filter(r => clrHolds_(r) && [ST.REJECTED, ST.REVOKED].indexOf(r['الحالة']) < 0).length,
    nameChangePending: all.filter(r => r['تعديل الاسم'] === NC.PAY).length,
    newToday: newToday, new7: new7, newMonth: newMonth,
    issuedMonth: issuedMonth, issuedPrev: issuedPrev, issuedTotal: issuedTotal,
    avgDays: avg, medianDays: durations.length ? durations[Math.floor(durations.length / 2)] : null,
    within3: durations.length ? Math.round(durations.filter(x => x <= 3).length / durations.length * 100) : null, sample: durations.length,
    overdue: overdue.sort((a, b) => b.age - a.age).slice(0, 25), overdueCount: overdue.length,
    courses: Object.keys(courses).map(k => courses[k]).sort((a, b) => b.req - a.req).slice(0, 10),
    reviewers: Object.keys(reviewers).map(k => ({ by: k, n: reviewers[k] })).sort((a, b) => b.n - a.n),
    weeks: weeks.map(w => ({ start: new Date(w.start).toISOString().slice(0, 10), end: new Date(w.end).toISOString().slice(0, 10), req: w.req, issued: w.issued })),
    survey: survey, programSat: programSat, activity: activity,
  };
}

/* ===================== عناوين شهادات الإشراف السابقة =====================
 * تُحفظ تلقائياً مع كل إصدار (النوع + العنوان + التاريخ + الساعات)، ويُختار منها لاحقاً بدل إعادة الكتابة. */
function stitleSheet_() {
  if (!sheet_(TABS.STITLES)) {
    ensureTab_(ss_(), TABS.STITLES, STITLE_HEADERS, ['التاريخ', 'إلى تاريخ', 'الساعات', 'آخر استخدام']); delete MEMO_.sheets[TABS.STITLES];
    STITLE_SEED.forEach(x => appendObj_(TABS.STITLES, STITLE_HEADERS, { 'المعرّف': 'ST-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(),
      'النوع': x.kind, 'العنوان': x.title, 'الساعات': x.ceus, 'آخر استخدام': x.used }));
  }
  return sheet_(TABS.STITLES);
}
function stitleList_() {
  stitleSheet_();
  return rows_(TABS.STITLES).filter(r => r['العنوان']).map(r => ({ id: String(r['المعرّف']), kind: String(r['النوع']), title: String(r['العنوان']),
    start: String(r['التاريخ'] || ''), end: String(r['إلى تاريخ'] || ''), ceus: String(r['الساعات'] || ''), used: String(r['آخر استخدام'] || '') }))
    .map((t, i) => Object.assign(t, { _i: i })).sort((a, b) => b.used.localeCompare(a.used) || b._i - a._i);
}
/** حفظ/تحديث عنوان (المفتاح: النوع + العنوان) */
function stitleUpsert_(c) {
  stitleSheet_();
  const r = rows_(TABS.STITLES).filter(x => String(x['النوع']) === c.kind && String(x['العنوان']).toLowerCase() === c.title.toLowerCase())[0];
  const o = { 'النوع': c.kind, 'العنوان': c.title, 'التاريخ': c.start || '', 'إلى تاريخ': c.end || '', 'الساعات': c.ceus || '',
    'آخر استخدام': Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss') };
  if (r) setCells_(TABS.STITLES, r._row, o);
  else appendObj_(TABS.STITLES, STITLE_HEADERS, Object.assign({ 'المعرّف': 'ST-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase() }, o));
  dirty_(TABS.STITLES);
}
function adminSupTitles(token) { admin_(token); return stitleList_(); }
function adminSupTitleDelete(token, id) {
  admin_(token);
  stitleSheet_();
  const r = rows_(TABS.STITLES).filter(x => String(x['المعرّف']) === String(id))[0];
  if (!r) throw new Error('العنوان غير موجود.');
  sheet_(TABS.STITLES).deleteRow(r._row); dirty_(TABS.STITLES);
  return stitleList_();
}

/* ===================== قائمة المشرفين (لشهادات الإشراف) =====================
 * تُحفظ في تبويب «المشرفون»، ويُختار منها عند إصدار «حضور جلسة نقاش» / «تقديم دورة» بدل لصق الأسماء كل شهر. */
function supvSheet_() {
  if (!sheet_(TABS.SUPV)) { ensureTab_(ss_(), TABS.SUPV, SUPV_HEADERS, []); delete MEMO_.sheets[TABS.SUPV]; }
  return sheet_(TABS.SUPV);
}
function supvList_() {
  supvSheet_();
  return rows_(TABS.SUPV).filter(r => r['المعرّف']).map(r => ({ id: String(r['المعرّف']), nameEn: r['الاسم بالإنجليزي'], email: r['البريد'], nameAr: r['الاسم بالعربي'] || '' }))
    .sort((a, b) => String(a.nameEn).localeCompare(String(b.nameEn)));
}
function adminSupervisors(token) { admin_(token); return supvList_(); }
function adminSupervisorSave(token, d) {
  const by = admin_(token);
  d = d || {};
  const nameEn = titleName_(d.nameEn), email = cleanEmail_(d.email), nameAr = safe_(clean_(d.nameAr), 80);
  if (!NAME_EN_RE.test(nameEn)) throw new Error('اكتبي اسم المشرف بالإنجليزية كما يُطبع على الشهادة.');
  if (!isEmail_(email)) throw new Error('البريد غير صحيح.');
  const lock = lock_(20000);
  try {
    const list = supvList_();
    if (list.some(x => cleanEmail_(x.email) === email && x.id !== String(d.id || ''))) throw new Error('هذا البريد موجود في القائمة مسبقاً.');
    if (d.id) {
      const r = rows_(TABS.SUPV).filter(x => String(x['المعرّف']) === String(d.id))[0];
      if (!r) throw new Error('المشرف غير موجود.');
      setCells_(TABS.SUPV, r._row, { 'الاسم بالإنجليزي': nameEn, 'البريد': email, 'الاسم بالعربي': nameAr });
    } else {
      appendObj_(TABS.SUPV, SUPV_HEADERS, { 'المعرّف': 'SV-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(),
        'الاسم بالإنجليزي': nameEn, 'البريد': email, 'الاسم بالعربي': nameAr, 'أضيف': now_(), 'بواسطة': by });
    }
    dirty_(TABS.SUPV);
    return supvList_();
  } finally { lock.releaseLock(); }
}
function adminSupervisorDelete(token, id) {
  admin_(token);
  const lock = lock_(20000);
  try {
    supvSheet_();
    const r = rows_(TABS.SUPV).filter(x => String(x['المعرّف']) === String(id))[0];
    if (!r) throw new Error('المشرف غير موجود.');
    sheet_(TABS.SUPV).deleteRow(r._row); dirty_(TABS.SUPV);
    return supvList_();
  } finally { lock.releaseLock(); }
}

/* ===================== حذف الطلبات (المكررة والتجريبية) =====================
 * لا يُرسل أي إيميل. الصف يُنقل كما هو إلى تبويب «المحذوفة» (للرجوع إليه)، وملف الشهادة (إن وُجد) يُنقل لسلة Drive.
 * شهادة صادرة محذوفة: صفحة التحقق تعرض «غير موجودة». */
function adminDelete(token, ids) {
  const by = admin_(token);
  ids = (Array.isArray(ids) ? ids : [ids]).map(String).filter(Boolean);
  if (!ids.length) throw new Error('اختاري طلباً واحداً على الأقل.');
  if (ids.length > 200) throw new Error('يمكن حذف 200 طلب كحد أقصى في المرة الواحدة.');
  const lock = lock_(30000);
  try {
    const all = rows_(TABS.REQ), head = MEMO_.head[TABS.REQ].slice();
    const hit = all.filter(r => ids.indexOf(String(r['رقم الطلب'])) >= 0);
    if (!hit.length) throw new Error('الطلبات غير موجودة (ربما حُذفت مسبقاً).');
    if (!sheet_(TABS.DEL)) { ensureTab_(ss_(), TABS.DEL, head.concat(['حذفه', 'تاريخ الحذف']), []); delete MEMO_.sheets[TABS.DEL]; }
    hit.forEach(r => {
      const o = {}; head.forEach(h => o[h] = r[h]); o['حذفه'] = by; o['تاريخ الحذف'] = now_();
      appendObj_(TABS.DEL, head.concat(['حذفه', 'تاريخ الحذف']), o);
      if (r['ملف الشهادة']) { try { DriveApp.getFileById(r['ملف الشهادة']).setTrashed(true); } catch (e) { } }
    });
    const sh = sheet_(TABS.REQ);
    hit.map(r => r._row).sort((a, b) => b - a).forEach(row => sh.deleteRow(row)); // من الأسفل حتى لا تتغير أرقام الصفوف
    dirty_(TABS.REQ);
    hit.forEach(r => { if (r['رقم الشهادة']) MEMO_.certs.gone.push(r['رقم الشهادة']); });
    log_(by, 'حذف طلبات', '', hit.length + ': ' + hit.map(r => r['رقم الطلب'] + (r['رقم الشهادة'] ? ' (' + r['رقم الشهادة'] + ')' : '')).join('، ').slice(0, 280));
    return 'حُذف ' + hit.length + ' طلب، ونُقلت نسخة منها إلى تبويب «المحذوفة» في الشيت.';
  } finally { lock.releaseLock(); }
}

/* ===================== بانتظار بيانات من المتدرب (تعليق يدوي) ===================== */
function adminHold(token, id, d) {
  const by = admin_(token);
  d = d || {};
  const r = findReq_(id);
  if (r['الحالة'] !== ST.PENDING) throw new Error('التعليق للطلبات بانتظار المراجعة فقط.');
  const note = safe_(clean_(d.note), 600);
  if (!note) throw new Error('اكتبي ما الذي ننتظره من المتدرب.');
  setCells_(TABS.REQ, r, { 'بانتظار بيانات': note, 'تاريخ التعليق': now_() });
  log_(by, 'بانتظار بيانات', r['رقم الطلب'], note);
  if (d.notify) {
    const warn = mailOr_({ to: r['البريد'], subject: 'مطلوب لاستكمال شهادتك | ' + r['اسم الدورة'],
      htmlBody: shell_('مطلوب لاستكمال شهادتك', '<p>مرحباً ' + esc_(r['الاسم بالعربي'] || r['الاسم بالإنجليزي']) + '،</p>' +
        '<p>لاستكمال إصدار شهادة <b>' + esc_(r['اسم الدورة']) + '</b> نحتاج منك ما يلي:</p>' +
        '<p style="background:#FFF4E5;padding:12px 16px;border-radius:8px">' + esc_(note) + '</p>' +
        '<p>يُرجى الرد على هذه الرسالة بالمطلوب، وسنكمل إصدار شهادتك فور وصوله.</p>') });
    return warn ? 'عُلّق الطلب «بانتظار بيانات».' + warn : 'عُلّق الطلب «بانتظار بيانات» وأُرسل المطلوب للمتدرب.';
  }
  return 'عُلّق الطلب «بانتظار بيانات».';
}
function adminUnhold(token, id) {
  const by = admin_(token);
  const r = findReq_(id);
  setCells_(TABS.REQ, r, { 'بانتظار بيانات': '', 'تاريخ التعليق': '' });
  log_(by, 'استئناف المراجعة', r['رقم الطلب'], '');
  return 'عاد الطلب للمراجعة.';
}

/* ===================== تذكير يومي بالطلبات المتأخرة ===================== */
/** ما ينتظر إجراءً منا منذ يومي عمل أو أكثر (لا يشمل ما ينتظر المتدرب: التوقيع أو «بانتظار بيانات») */
function overdue_() {
  const today = ymd_(Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd')), days = Number(setting_('REMIND_DAYS')) || 2;
  const out = { review: [], finance: [], names: [] };
  rows_(TABS.REQ).forEach(r => {
    const age = workDays_(ymd_(r['آخر إجراء'] || r['تاريخ الطلب']), today);
    if (age == null || age < days) return;
    const item = { id: r['رقم الطلب'], name: r['الاسم بالعربي'] || r['الاسم بالإنجليزي'], course: r['اسم الدورة'], age: age };
    if (r['تعديل الاسم'] === NC.PAY) out.names.push(item);
    if (r['الحالة'] !== ST.PENDING || r['بانتظار بيانات']) return;
    const c = clrState_(r);
    if (c === CLR.FINANCE || c === CLR.DUE) out.finance.push(Object.assign(item, { clr: c }));
    else if (c !== CLR.SIGN) out.review.push(item);
  });
  return out;
}
/** يُشغَّل يومياً بمؤقت (installReminders) — أيام العمل فقط */
function sendReminders(force) {
  memoReset_();
  if (!force) { try { retryCertMails_(); memoReset_(); } catch (e) { console.error('retry mails: ' + e); } }
  if (!force) { try { opsCertsAll_(); } catch (e) { console.error('ops certs: ' + e); } }
  const wd = Number(Utilities.formatDate(new Date(), tz_(), 'u')); // 1=الاثنين ... 5=الجمعة 6=السبت 7=الأحد
  if (!force && (wd === 5 || wd === 6)) return 0;
  if (!force) { try { opsScan_('النظام', 150); memoReset_(); } catch (e) { console.error('ops scan: ' + e); } }
  const o = overdue_(), n = o.review.length + o.finance.length + o.names.length;
  if (!n) return 0;
  const list = (title, arr, extra) => !arr.length ? '' : '<h3 style="margin:16px 0 6px;color:' + CONFIG.COLOR_DARK + '">' + title + ' (' + arr.length + ')</h3><ul style="padding-right:18px;margin:0">' +
    arr.sort((a, b) => b.age - a.age).slice(0, 40).map(x => '<li>' + esc_(x.name) + ' — ' + esc_(x.course) + ' <span style="color:#B54708">(' + x.age + ' أيام عمل' + (extra ? '، ' + esc_(extra(x)) : '') + ')</span></li>').join('') +
    (arr.length > 40 ? '<li>و' + (arr.length - 40) + ' غيرها…</li>' : '') + '</ul>';
  sendMail_({ to: setting_('REMIND'), subject: '⏰ تذكير: ' + n + ' طلب شهادة بلا إجراء منذ يومي عمل أو أكثر',
    htmlBody: shell_('طلبات تنتظر إجراءً منا', '<p>هذه الطلبات لم يُتخذ عليها أي إجراء منذ ' + (Number(setting_('REMIND_DAYS')) || 2) + ' أيام عمل أو أكثر:</p>' +
      list('بانتظار المراجعة والإصدار', o.review) + list('بانتظار المالية (المخالصة)', o.finance, x => x.clr) + list('طلبات تعديل الاسم', o.names) +
      '<p style="margin-top:18px"><a href="' + appUrl_() + 'admin.html" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY + ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">فتح لوحة الإدارة</a></p>' +
      '<p style="color:#888;font-size:12px">يصل هذا التذكير صباح كل يوم عمل ما دامت هناك طلبات متأخرة.</p>') });
  log_('النظام', 'تذكير الطلبات المتأخرة', '', n + ' طلب');
  return n;
}
/** تثبيت المؤقت اليومي (8 صباحاً بتوقيت الرياض). يُشغَّل من authorize() */
function installReminders() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sendReminders').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Riyadh').create();
  return 'ok';
}
function adminRemindNow(token) {
  admin_(token);
  const n = sendReminders(true);
  return n ? 'أُرسل تذكير بـ ' + n + ' طلب إلى: ' + setting_('REMIND') : 'لا توجد طلبات متأخرة الآن، فلم يُرسل تذكير.';
}

/* ===================== الاستيراد من Google Form (الطلبات القديمة) =====================
 * يقرأ شيت ردود الفورم (يجب أن يكون care@ قادراً على فتحه)، ويحوّل كل رد من تاريخ معيّن إلى طلب «بانتظار المراجعة».
 * المعاينة لا تكتب شيئاً. الاستيراد يتخطى المكرر (نفس البريد + الدورة + وقت الرد) فإعادة تشغيله آمنة. لا تُرسل إيميلات. */
function normAr_(s) {
  return String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFA-Za-z0-9]+/g, '').toLowerCase();
}
function sheetIdFromUrl_(url) {
  const m = String(url || '').match(/\/d\/([A-Za-z0-9_-]{20,})/) || String(url || '').match(/^([A-Za-z0-9_-]{20,})$/);
  if (!m) throw new Error('رابط الشيت غير صحيح.');
  return m[1];
}
function readForm_(url, fromDate) {
  if (!isIsoDate_(fromDate)) throw new Error('حددي تاريخ البداية.');
  let ss;
  try { ss = SpreadsheetApp.openById(sheetIdFromUrl_(url)); }
  catch (e) { throw new Error('لا يستطيع النظام فتح الشيت. شاركيه مع care@sulukera.com (عارض) ثم أعيدي المحاولة.'); }
  const gid = (String(url).match(/[#&?]gid=(\d+)/) || [])[1];
  const sh = (gid && ss.getSheets().filter(x => String(x.getSheetId()) === gid)[0]) || ss.getSheets()[0];
  const v = sh.getDataRange().getValues();
  const head = v.shift().map(h => String(h).trim());
  const find = (re, not) => head.findIndex(h => re.test(h) && !(not && not.test(h)));
  const col = {
    time: find(/طابع زمني|timestamp/i),
    nameAr: find(/الاسم.*العربي/),
    nameEn: find(/الاسم.*(الإنجليزي|الانجليزي|english)/i),
    platform: find(/البريد.*المنصة|المنصة.*البريد/),
    email: find(/البريد|e-?mail/i, /المنصة/),
    phone: find(/الجوال|الهاتف|التواصل|phone/i),
    status: find(/^الحالة$/),
    city: find(/المدينة|city/i),
    course: head.reduce((best, h, i) => /الدورة|البرنامج/.test(h) && (best < 0 || h.length < head[best].length) ? i : best, -1),
  };
  const missing = Object.keys(col).filter(k => col[k] < 0 && ['time', 'email', 'nameEn', 'course'].indexOf(k) >= 0);
  if (missing.length) throw new Error('لم أجد في الشيت الأعمدة: ' + missing.join('، ') + '. العناوين الموجودة: ' + head.join(' | '));
  const sv = CONFIG.SURVEY.map(x => head.findIndex(h => normAr_(h).indexOf(normAr_(x.q)) >= 0));
  const cm = head.findIndex(h => /ملاحظات|مقترحات/.test(h));
  const from = new Date(fromDate + 'T00:00:00');
  const all = courses_();
  const byName = {}; all.forEach(c => { [c.nameAr].concat(c.aliases || []).forEach(n => { byName[normAr_(n)] = c; }); });
  return {
    tab: sh.getName(), headers: head,
    rows: v.map((r, i) => {
      const t = r[col.time] instanceof Date ? r[col.time] : new Date(r[col.time]);
      const courseName = String(r[col.course] || '').trim();
      const c = byName[normAr_(courseName)] || null;
      return {
        line: i + 2, time: t, email: cleanEmail_(r[col.email]), nameAr: col.nameAr >= 0 ? clean_(r[col.nameAr]) : '',
        nameEn: titleName_(r[col.nameEn]), platform: col.platform >= 0 ? cleanEmail_(r[col.platform]) : '',
        phone: col.phone >= 0 ? String(r[col.phone] || '').replace(/[\s\-()]/g, '') : '', city: col.city >= 0 ? clean_(r[col.city]) : '',
        courseName: courseName, course: c && c.active ? c : null, inactive: !!(c && !c.active),
        survey: sv.map(k => k >= 0 ? Number(r[k]) || '' : ''), comment: cm >= 0 ? String(r[cm] || '') : '',
        handled: col.status >= 0 ? String(r[col.status] || '').trim() : '',
      };
    }).filter(x => x.time instanceof Date && !isNaN(x.time) && x.time >= from && x.email),
  };
}
function importKey_(email, courseId, time) { return email + '|' + courseId + '|' + Utilities.formatDate(time, tz_(), 'yyyy-MM-dd HH:mm'); }
function adminImportPreview(token, url, fromDate) {
  admin_(token);
  const f = readForm_(url, fromDate);
  const existing = {}, active = activeKeys_();
  rows_(TABS.REQ).forEach(r => { if (r['مفتاح الاستيراد']) existing[r['مفتاح الاستيراد']] = 1; });
  const names = {};
  f.rows.forEach(x => {
    const k = x.courseName || '(فارغ)';
    names[k] = names[k] || { name: k, count: 0, courseId: x.course ? x.course.id : '', inactive: x.inactive };
    names[k].count++;
  });
  const handled = f.rows.filter(x => x.handled);
  f.rows = f.rows.filter(x => !x.handled);
  const onSite = f.rows.filter(x => x.course && !existing[importKey_(x.email, x.course.id, x.time)] && active[x.email + '|' + x.course.id]);
  const ready = f.rows.filter(x => x.course && !existing[importKey_(x.email, x.course.id, x.time)] && !active[x.email + '|' + x.course.id]);
  return {
    tab: f.tab, total: f.rows.length + handled.length, handled: handled.length, ready: ready.length, onSite: onSite.length,
    already: f.rows.filter(x => x.course && existing[importKey_(x.email, x.course.id, x.time)]).length,
    unmatched: f.rows.filter(x => !x.course).length,
    courses: Object.keys(names).map(k => names[k]).sort((a, b) => b.count - a.count),
    sample: ready.slice(0, 8).map(x => ({ line: x.line, date: Utilities.formatDate(x.time, tz_(), 'yyyy-MM-dd'), email: x.email, nameEn: x.nameEn, course: x.course.nameAr })),
  };
}
/** بريد|دورة لكل طلب قائم أو شهادة (لمنع التكرار عند الاستيراد) */
function activeKeys_() {
  const o = {};
  rows_(TABS.REQ).forEach(r => { if (ACTIVE_ST_.indexOf(r['الحالة']) >= 0) o[cleanEmail_(r['البريد']) + '|' + r['معرّف الدورة']] = 1; });
  return o;
}
function adminImport(token, url, fromDate) {
  const by = admin_(token);
  const f = readForm_(url, fromDate);
  const lock = lock_(30000);
  try {
    const existing = {}, active = activeKeys_();
    rows_(TABS.REQ).forEach(r => { if (r['مفتاح الاستيراد']) existing[r['مفتاح الاستيراد']] = 1; });
    let n = 0, onSite = 0;
    f.rows.forEach(x => {
      if (!x.course || x.handled) return;
      const key = importKey_(x.email, x.course.id, x.time);
      if (existing[key]) return;
      existing[key] = 1;
      const ak = x.email + '|' + x.course.id;
      if (active[ak]) { onSite++; return; } // لديه طلب أو شهادة لنفس الدورة على الموقع
      active[ak] = 1;
      const id = 'REQ-' + Utilities.formatDate(x.time, tz_(), 'yyMMdd') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
      appendObj_(TABS.REQ, REQ_HEADERS.concat(['مفتاح الاستيراد', 'المصدر']), {
        'رقم الطلب': id, 'تاريخ الطلب': Utilities.formatDate(x.time, tz_(), 'yyyy-MM-dd HH:mm'),
        'الاسم بالإنجليزي': safe_(x.nameEn, 80), 'الاسم بالعربي': safe_(x.nameAr, 80), 'البريد': x.email,
        'البريد في المنصة': safe_(x.platform, 200), 'الجوال': safe_(x.phone, 20), 'المدينة': safe_(x.city, 60),
        'معرّف الدورة': x.course.id, 'اسم الدورة': x.course.nameAr, 'اسم الدورة (EN)': x.course.name,
        'نوع البرنامج': TYPE_LABEL[x.course.type], 'الحالة': ST.PENDING, 'المخالصة': x.course.clearance ? CLR.FINANCE : '',
        'مفتاح الاستيراد': key, 'المصدر': 'Google Form (استيراد ' + by + ')',
      });
      if (x.survey.some(Boolean)) {
        const sv = {}; sv['رقم الطلب'] = id; sv['التاريخ'] = Utilities.formatDate(x.time, tz_(), 'yyyy-MM-dd HH:mm'); sv['البريد'] = x.email; sv['الدورة'] = x.course.nameAr;
        CONFIG.SURVEY.forEach((q, i) => sv[q.q] = x.survey[i]);
        sv[CONFIG.SURVEY_COMMENT] = safe_(x.comment, 2000);
        appendObj_(TABS.SURVEY, SURVEY_HEADERS, sv);
      }
      n++;
    });
    if (n) log_(by, 'استيراد من الفورم', '', 'عدد الطلبات: ' + n);
    return 'عدد الطلبات المستوردة: ' + n + '، وصارت «بانتظار المراجعة».' + (onSite ? ' تُخطّي ' + onSite + ' رداً لأن أصحابها لديهم طلب أو شهادة لنفس الدورة على الموقع.' : '') + (f.rows.filter(x => !x.course).length ? ' بقيت ردود لدورات غير مفعّلة أو غير معروفة؛ تُستورد عند تفعيلها بإعادة الاستيراد.' : '');
  } finally { lock.releaseLock(); }
}

/* ===================== المخالصة المالية (البرامج الطويلة) =====================
 * المسار: طلب ← «بانتظار المالية» (إشعار للمحاسب) ← المحاسب: «لا يوجد مبلغ» أو «يوجد مبلغ → تم السداد» مع بيانات المخالصة
 * ← «بانتظار التوقيع» (إيميل للمتدرب) ← المتدرب يراجع ويقرّ ويرسم توقيعه في «شهاداتي» ← PDF موقّع من قالب Google Docs + سجل التوقيع
 * ← «موقّعة» (نسخة للمتدرب والمالية) ← إن كانت الشهادة معتمدة («معتمدة بانتظار المخالصة») تُرسل تلقائياً. */
const CLEARANCE_TEXT = [
  'أنا الموقع أدناه، أقر وأؤكد بأنني قد قمت بسداد جميع الأقساط المستحقة للخدمة/ المنتج المذكور أعلاه، والتي كانت بذمتي لدى منصة رشد (سلوكيرا).',
  'وبموجب هذا الإقرار، أصرح بأنني قد استلمت جميع المستندات والوثائق المتعلقة بهذه الخدمة/المنتج، وأنني أعفي المنصة من أي التزامات أو مطالبات مستقبلية تتعلق بهذا الأمر.',
  'وعليه، فإنني أقر بإنهاء جميع الالتزامات والمطالبات بيني وبين المنصة فيما يتعلق بهذه الخدمة/المنتج.',
];
function jsonOr_(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }
/** حالة المخالصة: المسجلة، أو «بانتظار المالية» لطلب قائم لبرنامج فُعّلت مخالصته بعد تقديم الطلب (ما لم يكن صادراً) */
function clrState_(r) {
  if (r['المخالصة']) return r['المخالصة'];
  const c = courseById_(r['معرّف الدورة']);
  return c && c.clearance && [ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0 ? CLR.FINANCE : '';
}
/** المخالصة تمنع إرسال الشهادة ما لم تكن موقّعة أو «لا تحتاج مخالصة» */
function clrHolds_(r) { const s = clrState_(r); return !!s && s !== CLR.SIGNED && s !== CLR.NONE; }
/** إرسال شهادة معتمدة كانت محفوظة بانتظار المخالصة */
function releaseHeld_(r) {
  if (r['الحالة'] !== ST.HELD || !r['ملف الشهادة']) return false;
  const f = DriveApp.getFileById(r['ملف الشهادة']);
  setCells_(TABS.REQ, r, { 'الحالة': ST.ISSUED, 'تاريخ الإصدار': now_(), [MAIL.COL]: MAIL.FAIL });
  return deliverCert_(r, f.getBlob().setName(f.getName())) ? 'sent' : 'unsent';
}
/** تحويل طلب للمخالصة يدوياً (برامج تحتاجها لبعض المتدربين فقط، مثل OBM-P) */
function adminClearanceStart(token, id) {
  const by = admin_(token);
  const r = findReq_(id);
  if ([ST.PENDING, ST.HELD].indexOf(r['الحالة']) < 0) throw new Error('لا يمكن تحويل طلب حالته «' + r['الحالة'] + '» للمخالصة.');
  const s = clrState_(r);
  if (s && s !== CLR.NONE) throw new Error('الطلب في مسار المخالصة مسبقاً (' + s + ').');
  setCells_(TABS.REQ, r, { 'المخالصة': CLR.FINANCE });
  log_(by, 'تحويل للمخالصة', r['رقم الطلب'], r['اسم الدورة']);
  notifyFinance_(r['رقم الطلب'], r['الاسم بالعربي'] || r['الاسم بالإنجليزي'], r['البريد'], r['اسم الدورة']);
  return 'حُوّل الطلب للمخالصة المالية، وأُبلغ المحاسب. لن تُرسل الشهادة للمتدرب إلا بعد توقيعه المخالصة (أو اختيار «لا يحتاج مخالصة»).';
}
/* ===================== مركز العمليات (Oper): حالة السداد =====================
 * يُسأل بإيميلات المتدرب وجواله، ويرد بطلباته المالية فقط (البرنامج، الإجمالي، المدفوع، المتبقي، الأقساط المتأخرة).
 * عليه مبلغ ← شارة «💰 عليه مبلغ» + تحويل الطلب للمخالصة المالية تلقائياً (إن لم يكن في مسارها، ولم يُختر «لا تحتاج مخالصة»).
 * أي تعذّر في الاتصال لا يوقف الطلب: يُسجَّل «تعذّرت القراءة» ويُعاد الفحص لاحقاً. */
function opsToken_() { return PropertiesService.getScriptProperties().getProperty('OPS_TOKEN') || ''; }
function opsLookup_(emails, phones) {
  if (!opsToken_()) return { error: 'الربط مع مركز العمليات غير مفعّل بعد.', off: true };
  emails = emails.map(cleanEmail_).filter(isEmail_).filter((x, i, a) => a.indexOf(x) === i);
  phones = phones.map(x => String(x || '').replace(/^'/, '').replace(/\D/g, '')).filter(x => x.length >= 8).filter((x, i, a) => a.indexOf(x) === i);
  if (!emails.length && !phones.length) return { error: 'لا بريد ولا جوال للبحث.' };
  const key = 'ops:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, emails.join(',') + '|' + phones.join(','), Utilities.Charset.UTF_8));
  const cache = CacheService.getScriptCache(), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  let res;
  try {
    const r = UrlFetchApp.fetch(setting_('OPS_URL'), { method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'x-sulukera-integration-token': opsToken_() }, payload: JSON.stringify({ emails: emails, phones: phones }) });
    const code = r.getResponseCode(), body = jsonOr_(r.getContentText(), {}) || {};
    if (code !== 200) res = { error: code === 401 || code === 403 ? 'مفتاح الربط غير مطابق في مركز العمليات.' : 'تعذّرت القراءة من مركز العمليات (' + code + ').' };
    else res = { found: !!body.found, remaining: Number(body.remaining) || 0, at: now_(),
      orders: (body.orders || []).map(o => ({ no: o.orderNumber, program: [o.program, o.track].filter(Boolean).join(' — '), prog: o.program || '', track: o.track || '',
        start: isIsoDate_(o.startDate) ? o.startDate : '', startBy: o.startBasis || '', plan: o.paymentPlan, status: o.status,
        total: +o.total || 0, paid: +o.paid || 0, remaining: +o.remaining || 0, withdrawn: !!o.withdrawn,
        overdue: +o.overdueInstallments || 0, overdueAmount: +o.overdueAmount || 0, nextDate: o.nextDueDate || '', nextAmount: +o.nextDueAmount || 0 })) };
  } catch (e) { res = { error: 'تعذّر الاتصال بمركز العمليات.' }; }
  if (!res.error) { try { cache.put(key, JSON.stringify(res), 600); } catch (e) { } }
  return res;
}
/** اقتراح تاريخ البدء من مركز العمليات. sure = برنامج مطابق تماماً وتاريخ واحد: يُعبّأ تلقائياً. غير ذلك خيارات تختار منها المراجِعة.
 * الاعتماد يبقى للفريق دائماً، ولا يُصدر شيء تلقائياً. */
function opsStart_(r, ops) {
  const c = courseById_(r['معرّف الدورة']);
  if (!c || !ops || ops.error || !ops.orders) return null;
  const norm = x => normAr_(String(x || '').replace(/تعلم ذاتي/g, '')), names = [c.nameAr].concat(c.aliases, c.opsNames).map(norm).filter(Boolean);
  const kind = o => {
    const t = norm(o.track);
    if (c.ops) return norm(o.prog) !== norm(c.ops.program) ? '' : t === norm(c.ops.track) ? 'sure' : !t || t === norm('غير محدد') ? 'maybe' : '';
    if (!t) return '';
    // طلب واحد في العمليات قد يضم عدة دورات في خانة المسار: يُعرض كاحتمال
    return names.indexOf(t) >= 0 ? 'sure' : names.some(n => t.indexOf(n) >= 0) ? 'maybe' : '';
  };
  const reqDate = String(r['تاريخ الطلب']).slice(0, 10);
  let hit = ops.orders.filter(o => o.start && !o.withdrawn && o.start <= reqDate).map(o => ({ date: o.start, by: o.startBy, program: o.program, no: o.no, kind: kind(o) })).filter(o => o.kind);
  if (hit.some(o => o.kind === 'sure')) hit = hit.filter(o => o.kind === 'sure');
  hit = hit.filter((o, i) => hit.findIndex(x => x.date === o.date) === i).sort((a, b) => a.date < b.date ? 1 : -1);
  return hit.length ? { sure: hit.length === 1 && hit[0].kind === 'sure', options: hit.slice(0, 5) } : null;
}
function opsForReq_(r) { return opsLookup_([r['البريد'], r['البريد في المنصة']], [r['الجوال']]); }
function opsSnap_(res) { return JSON.stringify(res.error ? { error: res.error, at: now_() } : res).slice(0, 45000); }
/** تحديث لقطة العمليات على الطلب، وتحويله للمخالصة تلقائياً إن كان عليه مبلغ */
function opsApply_(r, res, by) {
  if (res.off) return false;
  if (Object.keys(opsCells_(r, res).cells).length < 2) return false; // لا جديد: لا حاجة للقفل
  const lock = lock_(30000);
  try {
    // الفحص الجماعي يستغرق دقائق: يُعاد قراءة الطلب الآن فقد يكون زميل أصدره أو حذفه في الأثناء
    const now = rows_(TABS.REQ).filter(x => String(x['رقم الطلب']) === String(r['رقم الطلب']))[0];
    return now && [ST.PENDING, ST.HELD].indexOf(now['الحالة']) >= 0 ? opsWrite_(now, res, by) : false;
  } finally { lock.releaseLock(); }
}
function opsCells_(r, res) {
  // لقطة القراءة لا تُعد «إجراءً» (لا تغيّر «آخر إجراء» الذي يعتمد عليه التذكير)، ولا تُكتب إن لم يتغير شيء
  const strip = x => { const o = Object.assign({}, jsonOr_(x, {}) || {}); delete o.at; return JSON.stringify(o); };
  const cells = { 'آخر إجراء': r['آخر إجراء'] || r['تاريخ الطلب'] || now_() };
  if (strip(opsSnap_(res)) !== strip(r['العمليات'])) cells['العمليات'] = opsSnap_(res);
  if (!res.error && String(res.remaining > 0 ? res.remaining : '') !== String(r['المبلغ المستحق'] || '')) cells['المبلغ المستحق'] = res.remaining > 0 ? res.remaining : '';
  let started = false;
  if (!res.error && res.remaining > 0 && [ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0 && !clrState_(r) && r['معرّف الدورة'] !== SUP.ID) {
    cells['المخالصة'] = CLR.FINANCE; cells['آخر إجراء'] = now_(); started = true;
  }
  return { cells: cells, started: started };
}
function opsWrite_(r, res, by) {
  const { cells, started } = opsCells_(r, res);
  if (Object.keys(cells).length > 1) setCells_(TABS.REQ, r, cells);
  if (started) {
    log_(by || 'النظام', 'تحويل تلقائي للمخالصة (عليه مبلغ في العمليات)', r['رقم الطلب'], r['اسم الدورة'] + ' — المتبقي ' + res.remaining);
    notifyFinance_(r['رقم الطلب'], r['الاسم بالعربي'] || r['الاسم بالإنجليزي'], r['البريد'], r['اسم الدورة'], res);
  }
  return started;
}
/** فحص الطلبات المفتوحة دفعة واحدة (زر في اللوحة + يومياً مع التذكير). الطلبات الأقدم فحصاً أولاً */
function opsScan_(by, limit) {
  if (!opsToken_()) return { checked: 0, due: 0, started: 0, errors: 0, off: true };
  const open = rows_(TABS.REQ).filter(r => [ST.PENDING, ST.HELD].indexOf(r['الحالة']) >= 0 && r['معرّف الدورة'] !== SUP.ID && !/^(SUP|DIR)-/.test(r['رقم الطلب']));
  const at = r => (jsonOr_(r['العمليات'], {}) || {}).at || '';
  open.sort((a, b) => at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0);
  const t0 = Date.now(), out = { checked: 0, due: 0, started: 0, errors: 0, left: 0 };
  for (let i = 0; i < open.length; i++) {
    if (out.checked >= (limit || 150) || Date.now() - t0 > 240000) { out.left = open.length - i; break; }
    const res = opsForReq_(open[i]);
    out.checked++;
    if (res.error) out.errors++; else if (res.remaining > 0) out.due++;
    try { if (opsApply_(open[i], res, by)) out.started++; } catch (e) { out.errors++; console.error('ops scan: ' + e); }
  }
  if (out.started || out.errors) log_(by || 'النظام', 'فحص المبالغ من مركز العمليات', '', out.checked + ' طلب، عليه مبلغ ' + out.due + '، حُوّل للمخالصة ' + out.started + (out.errors ? '، تعذّر ' + out.errors : ''));
  return out;
}
function adminOpsScan(token) {
  const by = admin_(token);
  const o = opsScan_(by);
  if (o.off) throw new Error('الربط مع مركز العمليات غير مفعّل بعد. فعّليه من «📊 المتابعة» ← الربط مع مركز العمليات.');
  return 'فُحص ' + o.checked + ' طلباً مفتوحاً: عليه مبلغ ' + o.due + '، وحُوّل للمخالصة تلقائياً ' + o.started + '.' +
    (o.errors ? ' تعذّرت قراءة ' + o.errors + '.' : '') + (o.left ? ' بقي ' + o.left + '، أعيدي الضغط لإكمالها.' : '');
}
/* ===== الشهادات الصادرة ← مركز العمليات: يظهر العميل هناك «متخرج · تم إصدار الشهادة» =====
 * بعد كل إصدار أو إلغاء أو حذف تُرسل الشهادة المتغيرة وحدها، وكل صباح تُرسل القائمة كاملة فتُصلح أي إرسال تعذّر
 * وتربط من سُجّل في العمليات بعد صدور شهادته. شهادات الإشراف لا تُرسل (ليست تخرجاً من برنامج). */
function opsCert_(r) {
  const c = courseById_(r['معرّف الدورة']), ops = c && c.ops;
  return { certNo: r['رقم الشهادة'], emails: [r['البريد'], r['البريد في المنصة']].map(cleanEmail_).filter(isEmail_),
    phones: [String(r['الجوال'] || '').replace(/\D/g, '')].filter(String), course: r['اسم الدورة'], program: ops ? ops.program : '', track: ops ? ops.track : '',
    names: ops ? [] : [r['اسم الدورة']].concat(c ? [c.nameAr].concat(c.aliases, c.opsNames) : []), issuedAt: String(r['تاريخ الإصدار']).slice(0, 10) };
}
const opsCertOk_ = r => r['الحالة'] === ST.ISSUED && !!r['رقم الشهادة'] && r['معرّف الدورة'] !== SUP.ID;
function opsCertsSend_(payload) {
  const r = UrlFetchApp.fetch(String(setting_('OPS_URL')).replace('certificates-finance', 'certificates-issued'), { method: 'post', contentType: 'application/json',
    muteHttpExceptions: true, headers: { 'x-sulukera-integration-token': opsToken_() }, payload: JSON.stringify(payload) });
  if (r.getResponseCode() !== 200) throw new Error('تعذّر إرسال الشهادات إلى مركز العمليات (' + r.getResponseCode() + ').');
  return jsonOr_(r.getContentText(), {}) || {};
}
/** بعد الإجراء: لا يُعطّل الإصدار إن تعذّر، ومزامنة الصباح تعوّضه */
function opsCertsChanged_() {
  const ch = MEMO_.certs;
  if (!ch || !(ch.ids.length + ch.gone.length)) return;
  MEMO_.certs = { ids: [], gone: [] };
  if (!opsToken_()) return;
  try {
    const rows = rows_(TABS.REQ).filter(r => ch.ids.indexOf(String(r['رقم الطلب'])) >= 0 && r['رقم الشهادة'] && r['معرّف الدورة'] !== SUP.ID);
    const certificates = rows.filter(opsCertOk_).map(opsCert_), removed = rows.filter(r => !opsCertOk_(r)).map(r => r['رقم الشهادة']).concat(ch.gone);
    if (certificates.length || removed.length) opsCertsSend_({ certificates: certificates, removed: removed });
  } catch (e) { console.error('ops certs: ' + e); }
}
function opsCertsAll_() {
  if (!opsToken_()) return null;
  const all = rows_(TABS.REQ).filter(opsCertOk_).map(opsCert_);
  return all.length ? opsCertsSend_({ full: true, certificates: all }) : { received: 0, linked: 0 };
}
function adminOpsCerts(token) {
  admin_(token);
  const o = opsCertsAll_();
  if (!o) throw new Error('الربط مع مركز العمليات غير مفعّل بعد.');
  return 'أُرسلت ' + o.received + ' شهادة صادرة، منها ' + o.linked + ' لعملاء موجودين في مركز العمليات.';
}
/* ===================== النسخ الاحتياطي اليومي للنظامين =====================
 * كل ليلة 3 صباحاً: نسخة من شيت الشهادات + ملف مضغوط بكل جداول مركز العمليات (oper-YYYY-MM-DD.json.gz) في مجلد خاص بحساب care@.
 * المجلد خارج مجلد النظام عمداً: ذاك مشارك مع الفريق. المفتاح (BACKUP_TOKEN) مستقل عن OPS_TOKEN لأنه يفتح كل البيانات.
 * الاسترجاع: scripts/restore-backup.mjs في مستودع Oper. */
const BACKUP_ = { SHEET: 'certificates-', OPS: 'oper-' };
function backupFolder_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('BACKUP_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  const f = DriveApp.createFolder('نسخ احتياطية — سلوكيرا (خاص)');
  props.setProperty('BACKUP_FOLDER', f.getId());
  return f;
}
function backupFetch_(token, body) {
  let why = '';
  for (let i = 0; i < 3; i++) { // انقطاع عابر لا يُضيّع نسخة الليلة
    if (i) Utilities.sleep(2000);
    try {
      const r = UrlFetchApp.fetch(String(setting_('OPS_URL')).replace('certificates-finance', 'backup'), { method: 'post', contentType: 'application/json',
        muteHttpExceptions: true, headers: { 'x-sulukera-integration-token': token }, payload: JSON.stringify(body) });
      const code = r.getResponseCode();
      if (code === 200) return JSON.parse(r.getContentText());
      why = code === 401 || code === 403 ? 'مفتاح النسخ غير موجود أو غير مطابق في Cloudflare' : 'رد مركز العمليات ' + code;
      if (code === 401 || code === 403) break;
    } catch (e) { why = 'تعذّر الاتصال بمركز العمليات'; }
  }
  throw new Error(why + '.');
}
function backupOps_(folder, name) {
  const token = PropertiesService.getScriptProperties().getProperty('BACKUP_TOKEN');
  if (!token) throw new Error('مفتاح النسخ لم يُولَّد بعد.');
  const b = backupFetch_(token, {});
  if (!b.tables || !b.tables.length) throw new Error('قائمة الجداول فارغة.');
  let n = 0;
  b.tables.forEach(t => {
    t.data = [];
    for (let after = 0; t.rows && after !== null;) {
      const p = backupFetch_(token, { table: t.name, after: after });
      p.rows.forEach(x => t.data.push(x)); after = p.next;
    }
    if (t.data.length < t.rows) throw new Error('نسخة ناقصة من جدول ' + t.name + ' (' + t.data.length + ' من ' + t.rows + ').');
    n += t.data.length;
  });
  folder.createFile(Utilities.gzip(Utilities.newBlob(JSON.stringify(b), 'application/json', name), name));
  return n;
}
/** المؤقت الليلي وزر «نسخة الآن». كل نظام على حدة: فشل أحدهما لا يمنع الآخر */
function backupRun_() {
  memoReset_();
  const folder = backupFolder_(), day = Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'), out = { at: now_(), errors: [] };
  const sheetName = BACKUP_.SHEET + day, opsName = BACKUP_.OPS + day + '.json.gz', old = [], today = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next(), m = f.getName().match(/^(certificates-|oper-)(\d{4}-\d{2}-\d{2})/);
    if (!m) continue; // ملف وضعه أحد هنا: لا يُلمس
    if (m[2] === day) today.push([m[1], f]); else old.push([m[1], m[2], f]);
  }
  const limit = Utilities.formatDate(new Date(Date.now() - (Number(setting_('BACKUP_DAYS')) || 30) * 864e5), tz_(), 'yyyy-MM-dd');
  const done = kind => { // لا يُحذف القديم إلا بعد نجاح نسخة جديدة من نفس النظام
    today.filter(x => x[0] === kind).forEach(x => x[1].setTrashed(true));
    old.filter(x => x[0] === kind && x[1] < limit).forEach(x => x[2].setTrashed(true));
  };
  try { DriveApp.getFileById(prop_('SHEET_ID')).makeCopy(sheetName, folder); done(BACKUP_.SHEET); out.sheet = true; }
  catch (e) { out.errors.push('الشهادات: ' + e.message); }
  try { out.rows = backupOps_(folder, opsName); done(BACKUP_.OPS); out.ops = true; }
  catch (e) { out.errors.push('العمليات: ' + e.message); }
  const props = PropertiesService.getScriptProperties(), last = jsonOr_(props.getProperty('BACKUP_LAST'), {}) || {};
  props.setProperty('BACKUP_LAST', JSON.stringify({ at: out.at, sheet: out.sheet ? out.at : last.sheet || '', ops: out.ops ? out.at : last.ops || '', rows: out.ops ? out.rows : last.rows || 0, errors: out.errors }));
  return out;
}
function backupNightly() {
  const o = backupRun_();
  if (o.errors.length) sendMail_({ to: setting_('BACKUP_ALERT'), subject: '⚠️ لم تكتمل النسخة الاحتياطية اليوم',
    htmlBody: shell_('لم تكتمل النسخة الاحتياطية', '<ul>' + o.errors.map(x => '<li>' + esc_(x) + '</li>').join('') + '</ul><p>النسخ السابقة محفوظة. جرّبي «نسخة الآن» من لوحة الشهادات ← «📊 المتابعة».</p>') });
}
function installBackup_() {
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'backupNightly')) return;
  ScriptApp.newTrigger('backupNightly').timeBased().everyDays(1).atHour(3).inTimezone('Asia/Riyadh').create();
}
function adminBackupStatus(token) {
  admin_(token);
  const props = PropertiesService.getScriptProperties();
  return { on: !!props.getProperty('BACKUP_TOKEN'), days: Number(setting_('BACKUP_DAYS')) || 30, last: jsonOr_(props.getProperty('BACKUP_LAST'), null) };
}
/** يولّد مفتاح النسخ (يُعرض مرة واحدة لنسخه إلى Cloudflare) ويشغّل المؤقت الليلي */
function adminBackupToken(token) {
  const by = admin_(token), t = 'slkb_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  installBackup_();
  PropertiesService.getScriptProperties().setProperty('BACKUP_TOKEN', t);
  log_(by, 'توليد مفتاح النسخ الاحتياطي', '', '');
  return { token: t };
}
function adminBackupNow(token) {
  const by = admin_(token);
  installBackup_();
  const o = backupRun_();
  log_(by, 'نسخة احتياطية', '', o.errors.join(' ') || 'تمت');
  if (o.errors.length) throw new Error((o.sheet ? 'نُسخت الشهادات فقط. ' : o.ops ? 'نُسخت العمليات فقط. ' : '') + o.errors.join(' '));
  return 'تمت النسخة: الشهادات، والعمليات (' + o.rows + ' سجل).';
}
/** حالة الربط + تجربة اتصال */
function adminOpsStatus(token) {
  admin_(token);
  if (!opsToken_()) return { on: false };
  const r = opsLookup_(['ops-link-check@sulukera.com'], []);
  return { on: true, ok: !r.error, error: r.error || '', since: PropertiesService.getScriptProperties().getProperty('OPS_TOKEN_AT') || '' };
}
/** مفتاح جديد: يُعرض مرة واحدة لنسخه إلى Cloudflare. لا يُكتب في الشيت ولا السجل */
function adminOpsToken(token) {
  const by = admin_(token);
  const t = 'slk_' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('OPS_TOKEN', t);
  PropertiesService.getScriptProperties().setProperty('OPS_TOKEN_AT', now_());
  log_(by, 'توليد مفتاح ربط مركز العمليات', '', '');
  return { token: t };
}

function notifyFinance_(id, nameAr, email, course, ops) {
  const money = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ر.س';
  const opsHtml = ops && ops.remaining > 0 ? '<p style="background:#FFF4E5;padding:12px 16px;border-radius:8px">حُوّل للمخالصة تلقائياً لأن عليه مبلغاً في مركز العمليات: <b>' + money(ops.remaining) + '</b><br>' +
    ops.orders.filter(o => o.remaining > 0).map(o => esc_(o.program) + ' (<span dir="ltr">' + esc_(o.no) + '</span>): الإجمالي ' + money(o.total) + '، المدفوع ' + money(o.paid) + '، المتبقي <b>' + money(o.remaining) + '</b>' +
      (o.overdue ? '، أقساط متأخرة ' + o.overdue : '')).join('<br>') + '</p>' : '';
  try {
    sendMail_({
      to: setting_('FINANCE'),
      subject: 'طلب مخالصة مالية جديد | ' + course,
      htmlBody: shell_('طلب مخالصة مالية',
        '<p>وصل طلب شهادة لبرنامج يحتاج مخالصة مالية:</p>' +
        '<p><b>' + esc_(nameAr) + '</b> — <span dir="ltr">' + esc_(email) + '</span><br>البرنامج: <b>' + esc_(course) + '</b><br>رقم الطلب: <span dir="ltr">' + id + '</span></p>' + opsHtml +
        '<p><a href="' + appUrl_() + 'admin.html" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY + ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">فتح لوحة الإدارة ← المخالصات</a></p>'),
    });
  } catch (e) { console.error('finance mail: ' + e); }
}
function clearanceData_(r) {
  const d = jsonOr_(r['بيانات المخالصة'], {});
  return {
    name: r['الاسم بالعربي'] || r['الاسم بالإنجليزي'], nameEn: r['الاسم بالإنجليزي'], phone: String(r['الجوال'] || '').replace(/^'/, ''), email: r['البريد'],
    program: d.program || r['اسم الدورة'], hours: d.hours || '', total: d.total || '', start: d.start || '', clearDate: d.clearDate || '',
    docId: d.docId || '', issuedAt: d.issuedAt || '',
  };
}
/** المحاسب يكمل بيانات المخالصة: outcome = nodue (لا يوجد مبلغ) | due (يوجد مبلغ — بانتظار السداد) | paid (تم السداد) */
function adminClearance(token, id, d) {
  const by = admin_(token);
  d = d || {};
  const r = findReq_(id);
  if (!clrState_(r)) throw new Error('هذا الطلب لا يحتاج مخالصة مالية.');
  if (clrState_(r) === CLR.SIGNED) throw new Error('المخالصة موقّعة مسبقاً.');
  if (clrState_(r) === CLR.NONE) throw new Error('سُجّل أن هذا الطلب لا يحتاج مخالصة.');
  if ([ST.REJECTED, ST.REVOKED].indexOf(r['الحالة']) >= 0) throw new Error('الطلب ' + r['الحالة'] + '.');
  if (d.outcome === 'none') { // مثل متدرب دفع المبلغ كاملاً من البداية
    const old0 = jsonOr_(r['بيانات المخالصة'], {});
    log_(by, 'مخالصة: لا يحتاج', r['رقم الطلب'], r['اسم الدورة']);
    setCells_(TABS.REQ, r, { 'المخالصة': CLR.NONE, 'بيانات المخالصة': JSON.stringify(Object.assign(old0, { outcome: 'none', by: by, at: now_() })) });
    const rel = releaseHeld_(r);
    if (rel) return 'سُجّل «لا يحتاج مخالصة»، ' + (rel === 'sent' ? 'وأُرسلت الشهادة المعتمدة للمتدرب.' : 'وصدرت الشهادة المعتمدة.' + MAIL_WARN);
    return 'سُجّل «لا يحتاج مخالصة». تُرسل الشهادة مباشرة عند اعتمادها.';
  }
  const old = jsonOr_(r['بيانات المخالصة'], {});
  const data = Object.assign(old, {
    program: safe_(clean_(d.program) || old.program || r['اسم الدورة'], 120), hours: safe_(clean_(d.hours), 40),
    total: safe_(clean_(d.total), 40), start: isIsoDate_(d.start) ? d.start : (old.start || ''), clearDate: isIsoDate_(d.clearDate) ? d.clearDate : (old.clearDate || ''),
    by: by, at: now_(),
  });
  if (d.outcome === 'due') {
    setCells_(TABS.REQ, r, { 'المخالصة': CLR.DUE, 'بيانات المخالصة': JSON.stringify(data) });
    log_(by, 'مخالصة: يوجد مبلغ', r['رقم الطلب'], r['اسم الدورة']);
    return 'سُجّل «يوجد مبلغ مستحق». بعد التواصل مع المتدرب والسداد اختاري «تم السداد» لإصدار المخالصة للتوقيع.';
  }
  if (['nodue', 'paid'].indexOf(d.outcome) < 0) throw new Error('اختاري نتيجة المخالصة.');
  if (!data.program || !data.hours || !data.total || !data.start || !data.clearDate) throw new Error('أكملي بيانات المخالصة: البرنامج، عدد المواد، الإجمالي، تاريخ البدء، تاريخ الإخلاء.');
  data.outcome = d.outcome;
  data.docId = data.docId || ('CLR-' + Utilities.formatDate(new Date(), tz_(), 'yyyy') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase());
  data.issuedAt = now_();
  const log = jsonOr_(r['سجل التوقيع'], []);
  log.push({ e: 'created', at: now_(), by: by });
  setCells_(TABS.REQ, r, { 'المخالصة': CLR.SIGN, 'بيانات المخالصة': JSON.stringify(data), 'سجل التوقيع': JSON.stringify(log) });
  const warn = mailOr_({
    to: r['البريد'],
    subject: 'المخالصة المالية جاهزة للتوقيع | ' + data.program,
    htmlBody: shell_('مخالصتك جاهزة للتوقيع',
      '<p>مرحباً ' + esc_(r['الاسم بالعربي'] || r['الاسم بالإنجليزي']) + '،</p>' +
      '<p>أعددنا لك المخالصة المالية الخاصة ببرنامج <b>' + esc_(data.program) + '</b>. يُرجى مراجعتها وتوقيعها إلكترونياً لاستكمال إصدار شهادتك.</p>' +
      '<p><a href="' + appUrl_() + '" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY + ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">مراجعة المخالصة وتوقيعها</a></p>' +
      '<p style="color:#666;font-size:13px">ادخل ببريدك هذا، ثم افتح «شهاداتي» واضغط «مراجعة وتوقيع المخالصة». تُرسل الشهادة إليك تلقائياً بعد التوقيع واعتمادها.</p>'),
  });
  if (!warn) log.push({ e: 'sent', at: now_(), to: r['البريد'] });
  log_(by, d.outcome === 'paid' ? 'مخالصة: تم السداد' : 'مخالصة: لا يوجد مبلغ', r['رقم الطلب'], data.docId);
  setCells_(TABS.REQ, r, { 'سجل التوقيع': JSON.stringify(log) });
  return 'أُصدرت المخالصة (' + data.docId + ')' + (warn ? '.' + warn + ' يمكن إعادة إرسال الرابط من الطلب.' : ' وأُرسلت للمتدرب لتوقيعها.');
}
/** إعادة إرسال رابط التوقيع */
function adminClearanceResend(token, id) {
  admin_(token);
  const r = findReq_(id);
  if (r['المخالصة'] !== CLR.SIGN) throw new Error('المخالصة ليست بانتظار التوقيع.');
  const d = clearanceData_(r);
  sendMail_({ to: r['البريد'], subject: 'تذكير: المخالصة المالية بانتظار توقيعك | ' + d.program,
    htmlBody: shell_('تذكير بتوقيع المخالصة', '<p>مرحباً ' + esc_(d.name) + '،</p><p>المخالصة المالية لبرنامج <b>' + esc_(d.program) +
      '</b> ما زالت بانتظار توقيعك.</p><p><a href="' + appUrl_() + '" style="display:inline-block;background:' + CONFIG.COLOR_PRIMARY +
      ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px">مراجعة المخالصة وتوقيعها</a></p>') });
  return 'أُعيد إرسال رابط التوقيع إلى ' + r['البريد'];
}
function myReq_(token, id) {
  const email = who_(token);
  const r = findReq_(id);
  if (cleanEmail_(r['البريد']) !== email) throw new Error('الطلب غير موجود.');
  return r;
}
/** المتدرب يفتح المخالصة للمراجعة (يُسجَّل الاطلاع) */
function clearanceView(token, id) {
  const r = myReq_(token, id);
  if ([CLR.SIGN, CLR.SIGNED].indexOf(r['المخالصة']) < 0) throw new Error('المخالصة غير جاهزة بعد.');
  if (r['المخالصة'] === CLR.SIGN) {
    const log = jsonOr_(r['سجل التوقيع'], []);
    if (!log.some(x => x.e === 'viewed')) { log.push({ e: 'viewed', at: now_() }); setCells_(TABS.REQ, r, { 'سجل التوقيع': JSON.stringify(log) }); }
  }
  return Object.assign(clearanceData_(r), { status: r['المخالصة'], text: CLEARANCE_TEXT, signedAt: r['تاريخ التوقيع'] || '' });
}
/** التوقيع: إقرار + صورة توقيع مرسومة (PNG). يُنشأ PDF موقّع من قالب Google Docs ويُحفظ ويُرسل، وتُطلق الشهادة المعلّقة */
function clearanceSign(token, id, d) {
  const email = who_(token);
  d = d || {};
  const lock = lock_(30000);
  try {
    const r = myReq_(token, id);
    if (r['المخالصة'] !== CLR.SIGN) throw new Error(r['المخالصة'] === CLR.SIGNED ? 'المخالصة موقّعة مسبقاً.' : 'المخالصة غير جاهزة للتوقيع.');
    if (d.agree !== true) throw new Error('يجب الإقرار بالاطلاع على المخالصة والموافقة على ما ورد فيها.');
    const m = String(d.signature || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
    if (!m) throw new Error('ارسم توقيعك في المربع.');
    const sigBytes = Utilities.base64Decode(m[1]);
    if (sigBytes.length < 800 || sigBytes.length > 400000) throw new Error('التوقيع غير واضح. ارسمه مرة أخرى.');
    const data = clearanceData_(r);
    const log = jsonOr_(r['سجل التوقيع'], []);
    const signedAt = now_();
    log.push({ e: 'signed', at: signedAt, by: email, ua: safe_(String(d.ua || ''), 200) });
    let pdf;
    try { pdf = buildClearancePdf_(data, Utilities.newBlob(sigBytes, 'image/png', 'signature.png'), log, signedAt); }
    catch (e) {
      console.error('clearance pdf: ' + e);
      throw new Error('تعذّر حفظ المخالصة الآن بسبب خلل فني لدينا، ولم يُحفظ توقيعك. أبلغنا الفريق، ويُرجى المحاولة لاحقاً.');
    }
    const file = DriveApp.getFolderById(clearanceFolder_()).createFile(pdf);
    setCells_(TABS.REQ, r, { 'المخالصة': CLR.SIGNED, 'ملف المخالصة': file.getId(), 'تاريخ التوقيع': signedAt, 'سجل التوقيع': JSON.stringify(log) });
    const copy = pdf.copyBlob().setName(pdf.getName());
    try {
      sendMail_({ to: email, subject: 'نسخة من مخالصتك المالية الموقّعة | ' + data.program, attachments: [copy],
        htmlBody: shell_('تم توقيع المخالصة', '<p>مرحباً ' + esc_(data.name) + '،</p><p>شكراً لك، تم توقيع المخالصة المالية لبرنامج <b>' + esc_(data.program) +
          '</b>، ونرفق لك نسخة منها.</p><p>' + (r['الحالة'] === ST.HELD ? 'شهادتك معتمدة، وستصلك في رسالة مستقلة الآن.' : 'ستصلك شهادتك بعد اعتمادها.') + '</p>') });
      sendMail_({ to: setting_('FINANCE'), subject: 'تم توقيع مخالصة | ' + data.name + ' | ' + data.program, attachments: [pdf],
        htmlBody: shell_('تم توقيع مخالصة', '<p><b>' + esc_(data.name) + '</b> (<span dir="ltr">' + esc_(email) + '</span>) وقّع مخالصة برنامج <b>' + esc_(data.program) +
          '</b> بتاريخ ' + signedAt + '.</p><p>رقم المستند: <span dir="ltr">' + data.docId + '</span></p>') });
    } catch (e) { console.error('clearance mail: ' + e); }
    log_(email, 'توقيع المخالصة (المتدرب)', r['رقم الطلب'], data.docId);
    releaseHeld_(r); // إطلاق الشهادة المعلّقة
    return { ok: true, requests: getMyData(token).requests };
  } finally { lock.releaseLock(); }
}
/** معاينة المخالصة للفريق قبل توقيع المتدرب (نفس التصميم، بلا توقيع، لا تُحفظ) */
function adminClearancePreview(token, id) {
  admin_(token);
  const r = findReq_(id);
  if (r['المخالصة'] !== CLR.SIGN) throw new Error('المعاينة متاحة بعد إصدار المخالصة وقبل التوقيع.');
  const pdf = buildClearancePdf_(clearanceData_(r), null, jsonOr_(r['سجل التوقيع'], []), now_());
  return { name: 'معاينة - ' + pdf.getName(), data: Utilities.base64Encode(pdf.getBytes()) };
}
function downloadMyClearance(token, id) {
  const r = myReq_(token, id);
  if (!r['ملف المخالصة']) throw new Error('لا توجد مخالصة موقّعة.');
  const f = DriveApp.getFileById(r['ملف المخالصة']);
  return { name: f.getName(), data: Utilities.base64Encode(f.getBlob().getBytes()) };
}
function adminDownloadClearance(token, id) {
  admin_(token);
  const r = findReq_(id);
  if (!r['ملف المخالصة']) throw new Error('لا توجد مخالصة موقّعة.');
  const f = DriveApp.getFileById(r['ملف المخالصة']);
  return { name: f.getName(), data: Utilities.base64Encode(f.getBlob().getBytes()) };
}
function clearanceFolder_() {
  const p = PropertiesService.getScriptProperties();
  let id = p.getProperty('CLEARANCE_FOLDER');
  if (!id) { id = DriveApp.getFolderById(prop_('ROOT_FOLDER')).createFolder('المخالصات المالية').getId(); p.setProperty('CLEARANCE_FOLDER', id); }
  return id;
}
/** صور المخالصة (الشعار، الختم، التذييل) من الموقع — تُحفظ في الذاكرة المؤقتة */
function clearanceAsset_(name) {
  const res = UrlFetchApp.fetch(appUrl_() + 'assets/img/clearance/' + name, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) return null;
  return res.getBlob().setName(name);
}
function usLong_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Number(m[3]) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] + ' ' + m[1] : String(iso || '');
}
/** HTML المخالصة: يُحوَّل إلى Google Docs (الاتجاه من اليمين لليسار والخط IBM Plex Sans Arabic يُحفظان في التحويل) ثم PDF */
const CLR_FONT = "font-family:'IBM Plex Sans Arabic';";
/** تاريخ عربي لا ينقلب اتجاهه داخل النص العربي: 1 مارس 2026 */
function arDate_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/);
  if (!m) return esc_(iso || '');
  const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  return Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + m[1] + (m[4] ? '، الساعة ' + m[4] : '');
}
function clearanceHtml_(d, img, log, signedAt) {
  const C = '#031233', M = '#5B6478', L = '#C9D3EA', B = '#E8EEFB';
  const p = (t, st) => '<p dir="rtl" style="' + CLR_FONT + 'text-align:right;color:' + C + ';font-size:10.5pt;line-height:1.45;margin:0 0 4pt 0;' + (st || '') + '">' + t + '</p>';
  const ltr = v => '<span dir="ltr">' + esc_(v) + '</span>';
  const cell = (v, head, w) => '<td dir="rtl" style="' + CLR_FONT + 'border:1px solid ' + L + ';padding:4pt 8pt;text-align:right;vertical-align:middle;color:' + C + ';font-size:10pt;' +
    (head ? 'background:' + B + ';font-weight:bold;' : '') + (w ? 'width:' + w + ';' : '') + '">' + v + '</td>';
  const table = (title, rows) => p(title, 'font-weight:bold;font-size:11.5pt;margin:9pt 0 4pt 0') +
    '<table dir="rtl" style="border-collapse:collapse;width:100%">' + rows.map(r => '<tr>' + cell(r[0], true, '32%') + cell(r[1]) + '</tr>').join('') + '</table>';
  const date = arDate_(String(signedAt).slice(0, 10));
  const label = { created: 'إنشاء المستند', sent: 'إرسال للتوقيع', viewed: 'اطلاع المتدرب', signed: 'التوقيع' };
  return '<html><head><meta charset="utf-8"></head><body dir="rtl">' +
    '<table dir="rtl" style="border-collapse:collapse;width:100%"><tr>' +
      '<td dir="rtl" style="width:50%;text-align:right;vertical-align:middle;border:0">' + (img.logo ? '<p dir="rtl" style="text-align:right;margin:0"><img src="' + img.logo + '" width="112" height="70"></p>' : '') + '</td>' +
      '<td dir="rtl" style="' + CLR_FONT + 'width:50%;text-align:left;vertical-align:middle;border:0;color:' + M + ';font-size:9pt">شركة حلول سلوك التقنية<br>س.ت 1010636715</td></tr></table>' +
    p('مخالصة مالية', 'text-align:center;font-size:19pt;font-weight:bold;margin:4pt 0 2pt 0') +
    p('رقم المستند: ' + ltr(d.docId), 'text-align:center;font-size:9pt;color:' + M + ';margin:0 0 6pt 0') +
    table('المعلومات الأولية', [['اسم العميل', esc_(d.name)], ['رقم الجوال', ltr(d.phone)], ['البريد الإلكتروني', ltr(d.email)]]) +
    table('ملخص الالتزامات المالية', [['البرنامج / الخدمة', esc_(d.program)], ['عدد المواد', esc_(d.hours)], ['الإجمالي', ltr(d.total)],
      ['تاريخ البدء', arDate_(d.start)], ['تاريخ الإخلاء', arDate_(d.clearDate)]]) +
    p('الإقرار', 'font-weight:bold;font-size:11.5pt;margin:10pt 0 4pt 0') +
    CLEARANCE_TEXT.map((x, i) => p(esc_(x), 'text-align:justify;line-height:1.6;' + (i === 0 ? 'font-weight:bold;' : ''))).join('') +
    p('وحُرّر هذا الإقرار بتاريخ ' + date + '.', 'margin:4pt 0 8pt 0') +
    '<table dir="rtl" style="border-collapse:collapse;width:100%"><tr>' +
      '<td dir="rtl" style="' + CLR_FONT + 'width:55%;text-align:right;vertical-align:top;border:0;color:' + C + ';font-size:11pt">' +
        '<p dir="rtl" style="' + CLR_FONT + 'text-align:right;margin:0 0 2pt 0;font-size:10.5pt"><b>المُقِر:</b> ' + esc_(d.name) + '</p>' +
        '<p dir="rtl" style="' + CLR_FONT + 'text-align:right;margin:0;font-size:10.5pt"><b>التوقيع:</b></p>' +
        (img.signature ? '<p dir="rtl" style="text-align:right;margin:0"><img alt="signature" src="' + img.signature + '" width="160" height="64"></p>' : '') + '</td>' +
      '<td dir="rtl" style="' + CLR_FONT + 'width:45%;text-align:center;vertical-align:top;border:0;color:' + C + ';font-size:11pt"><b>منصة سلوكيرا</b><br>' +
        (img.stamp ? '<img src="' + img.stamp + '" width="110" height="110">' : '') + '</td></tr></table>' +
    // سجل التوقيع الإلكتروني (صفحة مستقلة)
    p('سجل التوقيع الإلكتروني', 'text-align:center;font-size:16pt;font-weight:bold;margin:0 0 4pt 0') +
    p('مستند رقم ' + ltr(d.docId) + ' — ' + esc_(d.program), 'text-align:center;font-size:9.5pt;color:' + M + ';margin:0 0 10pt 0') +
    '<table dir="rtl" style="border-collapse:collapse;width:100%"><tr>' + cell('الإجراء', true, '20%') + cell('الوقت', true, '32%') + cell('التفاصيل', true) + '</tr>' +
      log.map(x => '<tr>' + cell(esc_(label[x.e] || x.e)) + cell(arDate_(x.at)) +
        cell([x.by || x.to ? ltr(x.by || x.to) : '', x.ua ? 'الجهاز: ' + ltr(x.ua) : ''].filter(String).join('<br>')) + '</tr>').join('') + '</table>' +
    p('التحقق من الهوية: دخول المتدرب ببريده الإلكتروني ' + ltr(d.email) + ' برمز مؤقت أُرسل إليه، ثم الإقرار بالاطلاع والموافقة ورسم التوقيع بيده على الشاشة.',
      'font-size:9pt;color:' + M + ';margin:10pt 0 0 0') +
    '</body></html>';
}
/** يحوّل HTML المخالصة إلى مستند Google Docs (عبر Drive API)، ويضيف تذييل سلوكيرا، ثم يصدّره PDF. المستند المؤقت يُحذف */
function buildClearancePdf_(d, signature, log, signedAt) {
  const name = (d.docId + ' - Financial Clearance - ' + (d.nameEn || d.email)).replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 140);
  const uri = b => b ? 'data:image/png;base64,' + Utilities.base64Encode(b.getBytes()) : '';
  const html = clearanceHtml_(d, { logo: uri(clearanceAsset_('logo-blue.png')), stamp: uri(clearanceAsset_('stamp.png')), signature: uri(signature) }, log, signedAt);
  const boundary = 'slk' + Utilities.getUuid().replace(/-/g, '');
  const meta = JSON.stringify({ name: name, mimeType: 'application/vnd.google-apps.document', parents: [clearanceFolder_()] });
  const payload = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n--' + boundary +
    '\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n' + html + '\r\n--' + boundary + '--';
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id&supportsAllDrives=true', {
    method: 'post', contentType: 'multipart/related; boundary=' + boundary, payload: Utilities.newBlob(payload).getBytes(),
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Drive convert ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  const id = JSON.parse(res.getContentText()).id;
  try {
    try { // التذييل: شريط سلوكيرا
      const doc = DocumentApp.openById(id);
      const body = doc.getBody(); body.setMarginTop(36).setMarginBottom(36).setMarginLeft(50).setMarginRight(50);
      // الخط موحّد لكل النص (التحويل من HTML لا يثبّته دائماً)، والتوقيع يميناً تحت «التوقيع»
      body.editAsText().setFontFamily('IBM Plex Sans Arabic');
      body.getParagraphs().forEach(par => {
        for (let i = 0; i < par.getNumChildren(); i++) {
          const ch = par.getChild(i);
          if (ch.getType() === DocumentApp.ElementType.INLINE_IMAGE && /signature/.test(ch.asInlineImage().getAltDescription() || ''))
            par.setAlignment(DocumentApp.HorizontalAlignment.RIGHT);
        }
      });
      // سجل التوقيع في صفحة مستقلة
      const hit = body.findText('سجل التوقيع الإلكتروني');
      if (hit) { const par = hit.getElement().getParent(); body.insertPageBreak(body.getChildIndex(par)); }
      const foot = clearanceAsset_('footer.png');
      if (foot) { const fp = doc.addFooter().getParagraphs()[0]; fp.setAlignment(DocumentApp.HorizontalAlignment.CENTER); fp.appendInlineImage(foot).setWidth(490).setHeight(48); }
      doc.saveAndClose();
    } catch (e) { console.error('clearance footer: ' + e); }
    return DriveApp.getFileById(id).getAs('application/pdf').setName(name + '.pdf');
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { }
  }
}

/* ===================== الإرسال ===================== */
/** كل الإيميلات تخرج من الحساب الذي يملك السكربت وينشره — care@sulukera.com — والرد إليه أيضاً */
function sendMail_(m) {
  const opts = { to: m.to, subject: m.subject, name: CONFIG.SENDER_NAME, replyTo: CONFIG.REPLY_TO, htmlBody: m.htmlBody };
  if (m.attachments) opts.attachments = m.attachments;
  MailApp.sendEmail(opts);
}

/* ===================== الإيميل ===================== */
function shell_(title, inner) {
  const logo = CONFIG.LOGO_URL
    ? '<img src="' + CONFIG.LOGO_URL + '" alt="سلوكيرا" style="height:44px">'
    : '<span style="font-size:22px;font-weight:bold;color:#fff">سلوكيرا | Sulukera</span>';
  return '<div dir="rtl" style="background:#F3F5F8;padding:24px 12px;font-family:Tahoma,Arial,sans-serif">' +
    '<div style="max-width:600px;margin:auto;background:#fff;border-radius:12px;overflow:hidden">' +
    '<div style="background:' + CONFIG.COLOR_DARK + ';padding:20px 24px;text-align:right">' + logo + '</div>' +
    '<div style="padding:28px 24px;color:#222;font-size:15px;line-height:1.9;text-align:right">' +
    '<h2 style="margin:0 0 12px;color:' + CONFIG.COLOR_DARK + '">' + esc_(title) + '</h2>' + inner + '</div>' +
    '<div style="padding:14px 24px;background:#F8F9FB;color:#888;font-size:12px;text-align:right">' +
    'للاستفسار: <a href="mailto:' + CONFIG.REPLY_TO + '">' + CONFIG.REPLY_TO + '</a></div></div></div>';
}

/** yyyy-MM-dd ← MM/dd/yyyy كما على الشهادة */
function usDate_(iso) { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[2] + '/' + m[3] + '/' + m[1] : String(iso || ''); }

/** إيميل الشهادة — النص المعتمد من مريم (الاقتراح «ب»، 2026-11-24) */
function sendCertEmail_(to, r, certNo, blob, test, note, o) {
  o = o || {};
  const verify = verifyUrl_(certNo);
  const btn = (href, label, bg) => '<a href="' + href + '" style="display:inline-block;background:' + bg +
    ';color:#fff;text-decoration:none;padding:10px 20px;border-radius:8px;margin:4px 0 4px 8px">' + label + '</a>';
  const cell = 'padding:9px 14px;border-bottom:1px solid #E3E8F2';
  const line = (k, v) => '<tr><td style="' + cell + ';color:#5B6478;width:42%">' + k + '</td><td style="' + cell + '"><b dir="ltr">' + esc_(v) + '</b></td></tr>';
  const start = usDate_(r['تاريخ البدء']), end = usDate_(r['تاريخ الإتمام']);
  const ex = (() => { const m = String(r['تاريخ البدء'] || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return m ? usDate_(r['تاريخ البدء']) + ' تعني ' + Number(m[3]) + ' ' + months[Number(m[2]) - 1] + ' ' + m[1] : '09/07/2026 تعني 7 سبتمبر 2026'; })();
  sendMail_({
    to: to,
    subject: (test ? '[تجربة] ' : '') + CONFIG.SUBJECT.replace('{{course}}', r['اسم الدورة']),
    attachments: [blob],
    htmlBody: shell_('مبارك! 🎓',
      (test ? '<p style="background:#FFF4E5;padding:8px 12px;border-radius:8px">نسخة تجريبية للمراجِعة — لم تُرسل للمتدرب.</p>' : '') +
      '<p>مرحباً ' + esc_(r['الاسم بالعربي'] || r['الاسم بالإنجليزي']) + '،</p>' +
      (note ? '<p style="background:#EAF0FF;padding:10px 14px;border-radius:8px">' + esc_(note) + '</p>' : '') +
      '<p>' + (o.lead || 'نهنئك لحصولك على شهادة التعليم المستمر في:') + '<br><b style="font-size:17px;color:' + CONFIG.COLOR_DARK + '">' + esc_(r['اسم الدورة']) + '</b></p>' +
      '<table style="width:100%;border-collapse:collapse;background:#F5F8FF;border-radius:10px;margin:14px 0;font-size:14px">' +
        line('رقم الشهادة', certNo) + line('الاسم على الشهادة', r['الاسم بالإنجليزي']) +
        (o.dateRow ? line(o.dateRow[0], o.dateRow[1]) : start && end ? line('مدة الدورة', start + ' – ' + end) : '') +
        (o.extraRows || []).map(x => line(x[0], x[1])).join('') + '</table>' +
      '<p>📎 مرفق لك الشهادة، ويمكنك تحميلها في أي وقت من «شهاداتي»، والتحقق منها برمز QR المطبوع عليها.</p>' +
      '<p>' + btn(verify, 'التحقق من الشهادة', CONFIG.COLOR_PRIMARY) + btn(appUrl_(), 'شهاداتي', CONFIG.COLOR_DARK) + '</p>' +
      (o.noDateNote ? '' : '<p style="background:#FFF8EB;padding:12px 16px;border-radius:8px;font-size:14px"><b>ملاحظة حول التاريخ:</b> التاريخ مكتوب بالصيغة الأمريكية المعتمدة لدى البورد: ' +
        'الشهر ثم اليوم ثم السنة (MM/DD/YYYY). فمثلاً <span dir="ltr">' + ex.split(' تعني ')[0] + '</span> تعني ' + ex.split(' تعني ')[1] + '.</p>') +
      '<p>يسعدنا أن نراك في برامج تدريبية قادمة تدعم مسارك المهني والعملي.</p>' +
      '<p>مع أطيب التمنيات،<br>فريق سلوكيرا</p>'),
  });
}

/* ===================== نقطة الدخول (API) ===================== */
const ACTIONS = {
  // عامة
  requestCode: b => requestCode(b.email),
  verifyCode: b => verifyCode(b.email, b.code, b.remember === true),
  verify: b => verifyCert(b.certNo),
  courses: () => activeCourses_(),
  // متدرب مسجّل
  logout: b => logout(b.token),
  getMyData: b => getMyData(b.token),
  submitRequest: b => submitRequest(b.token, b.data),
  downloadMyCert: b => downloadMyCert(b.token, b.certNo),
  // دخول الإدارة
  adminLogin: b => adminLogin(b.email, b.password, b.device),
  adminResetRequest: b => adminResetRequest(b.email),
  adminSetPassword: b => adminSetPassword(b.reset, b.password),
  adminLogout: b => adminLogout(b.token),
  adminMe: b => adminMe(b.token),
  // إداري (كل دالة تتحقق بنفسها عبر admin_)
  adminList: b => adminList(b.token),
  adminGet: b => adminGet(b.token, b.id),
  adminReserveNumber: b => adminReserveNumber(b.token, b.id),
  adminApprove: b => adminApprove(b.token, b.data),
  adminReject: b => adminReject(b.token, b.id, b.reason),
  adminResendCert: b => adminResendCert(b.token, b.id),
  adminRevoke: b => adminRevoke(b.token, b.id, b.reason),
  adminImportPreview: b => adminImportPreview(b.token, b.url, b.from),
  adminClearance: b => adminClearance(b.token, b.id, b.data),
  adminClearanceResend: b => adminClearanceResend(b.token, b.id),
  adminClearanceStart: b => adminClearanceStart(b.token, b.id),
  adminClearancePreview: b => adminClearancePreview(b.token, b.id),
  adminSupReserve: b => adminSupReserve(b.token, b.data),
  adminSupSend: b => adminSupSend(b.token, b.data),
  adminDirectReserve: b => adminDirectReserve(b.token, b.data),
  adminHold: b => adminHold(b.token, b.id, b.data),
  adminSupervisors: b => adminSupervisors(b.token),
  adminSupTitles: b => adminSupTitles(b.token),
  adminSupTitleDelete: b => adminSupTitleDelete(b.token, b.id),
  adminSupervisorSave: b => adminSupervisorSave(b.token, b.data),
  adminSupervisorDelete: b => adminSupervisorDelete(b.token, b.id),
  adminDelete: b => adminDelete(b.token, b.ids),
  adminUnhold: b => adminUnhold(b.token, b.id),
  adminRemindNow: b => adminRemindNow(b.token),
  adminOpsScan: b => adminOpsScan(b.token),
  adminOpsStatus: b => adminOpsStatus(b.token),
  adminBackupStatus: b => adminBackupStatus(b.token),
  adminBackupToken: b => adminBackupToken(b.token),
  adminBackupNow: b => adminBackupNow(b.token),
  adminOpsCerts: b => adminOpsCerts(b.token),
  adminOpsToken: b => adminOpsToken(b.token),
  adminCourses: b => (admin_(b.token), courses_()),
  adminNameChangeReject: b => adminNameChangeReject(b.token, b.id, b.reason),
  adminStats: b => adminStats(b.token),
  requestNameChange: b => requestNameChange(b.token, b.id, b.data),
  adminDownloadClearance: b => adminDownloadClearance(b.token, b.id),
  clearanceView: b => clearanceView(b.token, b.id),
  clearanceSign: b => clearanceSign(b.token, b.id, b.data),
  downloadMyClearance: b => downloadMyClearance(b.token, b.id),
  adminImport: b => adminImport(b.token, b.url, b.from),
};

/** إجراءات تقرأ الطلب ثم تكتبه: تُنفَّذ كاملة تحت القفل، فلا تتداخل مع إجراء زميل على الطلب نفسه أو مع الحذف */
const LOCKED_ = ['adminApprove', 'adminReject', 'adminRevoke', 'adminResendCert', 'adminClearance', 'adminClearanceStart', 'adminSupSend',
  'adminHold', 'adminUnhold', 'adminNameChangeReject', 'adminSupTitleDelete', 'clearanceView'];

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** الإعداد التلقائي: أول طلب بعد النشر ينشئ الشيت والمجلدات إن لم تكن موجودة */
function ensureSetup_() {
  if (PropertiesService.getScriptProperties().getProperty('SHEET_ID')) return;
  const lock = lock_(30000);
  try { if (!PropertiesService.getScriptProperties().getProperty('SHEET_ID')) setup(); }
  finally { lock.releaseLock(); }
}

function memoReset_() { MEMO_.certs = { ids: [], gone: [] }; MEMO_.ss = null; MEMO_.sheets = {}; MEMO_.rows = {}; MEMO_.head = {}; }

function doPost(e) {
  memoReset_();
  try { ensureSetup_(); } catch (err) { return json_({ ok: false, error: 'تعذّر تجهيز النظام: ' + err.message }); }
  let body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, error: 'طلب غير صالح.' }); }
  const fn = Object.prototype.hasOwnProperty.call(ACTIONS, body.action) ? ACTIONS[body.action] : null;
  if (!fn) return json_({ ok: false, error: 'إجراء غير معروف.' });
  let lock = null;
  try {
    if (LOCKED_.indexOf(body.action) >= 0) lock = lock_(30000);
    return json_({ ok: true, data: fn(body) });
  } catch (err) {
    console.error(body.action + ': ' + (err && err.stack || err));
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    if (lock) lock.releaseLock();
    opsCertsChanged_();
  }
}

/** GET يرجع حالة فقط (للتأكد أن النشر يعمل) */
/** للتفويض فقط: يُشغَّل مرة من محرر Apps Script بحساب care@ (Run) فتظهر نافذة الموافقة على كل الصلاحيات، ومنها Google Docs للمخالصة */
function authorize() {
  const doc = DocumentApp.create('اختبار صلاحية المخالصة — يُحذف تلقائياً');
  DriveApp.getFileById(doc.getId()).setTrashed(true);
  MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch(siteUrl_() + 'templates/courses.json', { muteHttpExceptions: true });
  installReminders();
  Logger.log('✅ الصلاحيات مكتملة (Google Docs، Drive، البريد، الشيت)، والتذكير اليومي مفعّل (8 صباحاً أيام العمل).');
  return 'ok';
}

function doGet() {
  memoReset_();
  ensureSetup_();
  return json_({ ok: true, service: 'sulukera-certificates', ready: true, time: new Date().toISOString() });
}
