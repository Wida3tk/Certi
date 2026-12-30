/* لوحة المراجعة — كل الصلاحيات يتحقق منها الخادم، والواجهة للعرض فقط */
let SESSION, ALL = [], FILTER = ST.PENDING, CUR = null, GEN = null;

function showAdmin(on) { $('vLogin').classList.toggle('hide', on); $('vAdmin').classList.toggle('hide', !on); }

document.querySelectorAll('#aTabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#aTabs button').forEach(x => x.classList.toggle('on', x === b));
  FILTER = b.dataset.f;
  const dash = FILTER === '__dash', sup = FILTER === '__sup';
  $('aListCard').classList.toggle('hide', dash || sup); $('aDash').classList.toggle('hide', !dash); $('aSup').classList.toggle('hide', !sup);
  if (dash) loadDash(); else if (sup) supKindChanged(); else renderList();
});
$('aSearch').oninput = () => renderList();
/* التصنيف: النوع (قصيرة/طويلة/مباشر)، والحالة الفرعية داخل «بانتظار المراجعة»، والترتيب */
let TYPE = '', SUB = '';
const typeOf = r => r.sup || /^(SUP|DIR)-/.test(r.id) ? 'direct' : r.type === 'برنامج طويل' ? 'long' : 'short';
const subOf = r => r.hold ? 'data' : (r.clearance && [CLR.FINANCE, CLR.DUE, CLR.SIGN].indexOf(r.clearance) >= 0) ? 'clr'
  : (Array.isArray(r.templates) && !r.templates.length) ? 'notpl' : 'ready';
const SUBS = [['', 'الكل'], ['ready', 'جاهزة للمراجعة'], ['due', '💰 عليه مبلغ'], ['clr', 'تنتظر المخالصة'], ['data', 'تنتظر بيانات من المتدرب'], ['notpl', 'بلا قالب بعد'], ['late', '⏰ متأخرة (يوما عمل فأكثر)'], ['dup', '🔁 مكررة']];
/* المكرر: نفس البريد ونفس الدورة في أكثر من طلب غير مرفوض/ملغى */
const dupKey = r => String(r.email).toLowerCase() + '|' + r.courseId;
// نفس الاسم العربي (بعد تطبيع الحروف) ونفس الدورة ببريد مختلف: «قد يكون مكرراً» — القرار للفريق
const normAr = s => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
const nameKey = r => normAr(r.nameAr) + '|' + r.courseId;
let DUPS = {}, NAMES = {};
const live = r => [ST.REJECTED, ST.REVOKED].indexOf(r.status) < 0 && r.courseId !== 'supervision';
const isDupSure = r => live(r) && (DUPS[dupKey(r)] || 0) > 1;
const isDupMaybe = r => live(r) && !isDupSure(r) && normAr(r.nameAr).length > 4 && (NAMES[nameKey(r)] || new Set()).size > 1;
const isDup = r => isDupSure(r) || isDupMaybe(r);
const PICK = new Set();
function bulkBar() { $('aBulk').classList.toggle('hide', !PICK.size); $('aBulkN').textContent = 'محدد: ' + PICK.size; }
$('bBulkClear').onclick = () => { PICK.clear(); renderList(); };
$('bBulkDel').onclick = () => delReqs([...PICK]);
async function delReqs(ids) {
  const rows = ALL.filter(r => ids.indexOf(r.id) >= 0), issued = rows.filter(r => r.status === ST.ISSUED).length;
  if (!confirm('سيُحذف ' + rows.length + ' طلب نهائياً من القائمة (تُحفظ نسخة في تبويب «المحذوفة» في الشيت)، ولا يُرسل أي إيميل.' +
    (issued ? '\n\nتنبيه: بينها ' + issued + ' شهادة صادرة، وبعد الحذف تُظهر صفحة التحقق أرقامها «غير موجودة».' : '') + '\n\nمتابعة؟')) return false;
  try { const m = await api('adminDelete', { token: SESSION.token, ids }); PICK.clear(); await loadAdmin(); alert(m); return true; }
  catch (e) { alert(e.message); return false; }
}
const isLate = r => r.status === ST.PENDING && !r.hold && r.clearance !== CLR.SIGN && (r.waitDays || 0) >= 2;
document.querySelectorAll('#aType button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#aType button').forEach(x => x.classList.toggle('on', x === b)); TYPE = b.dataset.t; renderList(); });
$('aSort').onchange = () => renderList();
$('aSub').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) { SUB = b.dataset.s; renderList(); } });
$('bRemind').onclick = async () => { const b = $('bRemind'); busy(b, true);
  try { alert(await api('adminRemindNow', { token: SESSION.token })); } catch (e) { alert(e.message); } busy(b, false); };
$('bRefresh').onclick = () => loadAdmin();
$('bOpsScan').onclick = async () => { const b = $('bOpsScan'); busy(b, true);
  try { alert(await api('adminOpsScan', { token: SESSION.token })); await loadAdmin(); } catch (e) { alert(e.message); } busy(b, false); };

/* ---------- الاستيراد من Google Form ---------- */
$('bImportOpen').onclick = () => $('importBox').classList.toggle('hide');
$('bImpPreview').onclick = async () => {
  const b = $('bImpPreview'); busy(b, true); $('bImpGo').classList.add('hide'); $('impOut').innerHTML = '';
  try {
    const p = await api('adminImportPreview', { token: SESSION.token, url: $('impUrl').value.trim(), from: $('impFrom').value });
    $('impOut').innerHTML =
      '<p>التبويب: <b>' + esc(p.tab) + '</b> — الردود من التاريخ: <b>' + p.total + '</b> · جاهزة للاستيراد: <b>' + p.ready + '</b>' +
      (p.handled ? ' · عليها «الحالة» في الشيت (تُتخطّى): ' + p.handled : '') + (p.already ? ' · سبق استيرادها: ' + p.already : '') + (p.onSite ? ' · لأصحابها طلب أو شهادة على الموقع (تُتخطّى): ' + p.onSite : '') + (p.unmatched ? ' · <span style="color:var(--warn)">دورات غير مفعّلة أو غير معروفة: ' + p.unmatched + '</span>' : '') + '</p>' +
      '<div class="tablewrap"><table><tr><th>اسم الدورة في الفورم</th><th>الردود</th><th>الحالة في النظام</th></tr>' +
      p.courses.map(c => '<tr><td>' + esc(c.name) + '</td><td>' + c.count + '</td><td>' +
        (c.courseId ? '<span class="pill p-ok">مفعّلة</span>' : c.inactive ? '<span class="pill p-wait">موجودة وغير مفعّلة</span>' : '<span class="pill p-no">غير معروفة</span>') + '</td></tr>').join('') +
      '</table></div>';
    $('bImpGo').classList.toggle('hide', !p.ready);
    if (p.ready) $('bImpGo').textContent = 'استيراد الطلبات (' + p.ready + ')';
  } catch (e) { $('impOut').innerHTML = '<div class="msg err" style="display:block">' + esc(e.message) + '</div>'; }
  busy(b, false);
};
$('bImpGo').onclick = async () => {
  const b = $('bImpGo'); busy(b, true);
  try { const m = await api('adminImport', { token: SESSION.token, url: $('impUrl').value.trim(), from: $('impFrom').value });
    $('impOut').innerHTML = '<div class="msg ok" style="display:block">' + esc(m) + '</div>'; b.classList.add('hide'); loadAdmin(); }
  catch (e) { $('impOut').innerHTML = '<div class="msg err" style="display:block">' + esc(e.message) + '</div>'; }
  busy(b, false);
};

async function loadAdmin() {
  $('aList').innerHTML = '<p class="hint">جارٍ التحميل...</p>';
  try { ALL = await api('adminList', { token: SESSION.token }); renderList(); }
  catch (e) {
    $('aList').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>';
  }
}
function renderList() {
  const n = ALL.filter(r => r.status === ST.PENDING).length;
  $('cPending').textContent = n || ''; $('cPending').classList.toggle('hide', !n);
  const q = $('aSearch').value.trim().toLowerCase();
  const nc = ALL.filter(needsClr).length;
  $('cClr').textContent = nc || ''; $('cClr').classList.toggle('hide', !nc);
  const nn = ALL.filter(r => r.nameChange === NC.PAY).length;
  $('cNc').textContent = nn || ''; $('cNc').classList.toggle('hide', !nn);
  DUPS = {}; NAMES = {};
  ALL.forEach(r => { if (!live(r)) return; DUPS[dupKey(r)] = (DUPS[dupKey(r)] || 0) + 1; (NAMES[nameKey(r)] = NAMES[nameKey(r)] || new Set()).add(String(r.email).toLowerCase()); });
  const base = ALL.filter(r => (!FILTER || (FILTER === '__clr' ? needsClr(r) : FILTER === '__nc' ? r.nameChange === NC.PAY : r.status === FILTER)) &&
    (!TYPE || typeOf(r) === TYPE) && (!q || [r.nameEn, r.nameAr, r.email, r.certNo, r.id, r.course].some(x => String(x || '').toLowerCase().includes(q))));
  // الحالات الفرعية تظهر في «بانتظار المراجعة» فقط
  const pend = FILTER === ST.PENDING;
  if (!pend) SUB = '';
  $('aSub').classList.toggle('hide', !pend);
  if (pend) $('aSub').innerHTML = SUBS.map(([k, t]) => { const n = !k ? base.length : k === 'late' ? base.filter(isLate).length : k === 'dup' ? base.filter(isDup).length : k === 'due' ? base.filter(r => r.due > 0).length : base.filter(r => subOf(r) === k).length;
    return (k && !n) ? '' : '<button data-s="' + k + '" class="chip' + (SUB === k ? ' on' : '') + (k === 'late' ? ' late' : '') + '">' + t + ' <b>' + n + '</b></button>'; }).join('');
  const l = base.filter(r => !SUB || (SUB === 'late' ? isLate(r) : SUB === 'dup' ? isDup(r) : SUB === 'due' ? r.due > 0 : subOf(r) === SUB));
  const srt = $('aSort').value;
  l.sort(srt === 'new' ? (a, b) => String(b.lastAction || b.date).localeCompare(String(a.lastAction || a.date)) || String(b.date).localeCompare(String(a.date))
    : srt === 'course' ? (a, b) => String(a.course).localeCompare(String(b.course), 'ar') || String(a.date).localeCompare(String(b.date))
    : srt === 'wait' ? (a, b) => (b.waitDays || 0) - (a.waitDays || 0)
    : (a, b) => String(a.date).localeCompare(String(b.date)));
  $('aList').innerHTML = !l.length ? '<p class="hint">لا توجد طلبات.</p>' :
    '<table><tr><th class="pickc"><input type="checkbox" id="pickAll" aria-label="تحديد الكل"></th><th>التاريخ</th><th>الاسم</th><th>الدورة</th><th>الحالة</th></tr>' +
    l.map(r => '<tr class="click" data-id="' + esc(r.id) + '"><td class="pickc"><input type="checkbox" class="pick" value="' + esc(r.id) + '"' + (PICK.has(r.id) ? ' checked' : '') + ' aria-label="تحديد"></td><td dir="ltr" style="text-align:right">' + esc(r.date) + '</td><td>' +
      esc(r.nameAr || '') + '<div dir="ltr" style="text-align:right">' + esc(r.nameEn) + '</div><div class="hint" dir="ltr" style="text-align:right">' + esc(r.email) + '</div></td><td>' + esc(r.course) +
      (r.type ? '<div class="hint">' + esc(r.type) + '</div>' : '') +
      (r.group ? '<div class="hint">🗂️ ضمن طلب مجمّع (' + ALL.filter(x => x.group === r.group).length + ')</div>' : '') + '</td><td>' + pill(r.status) +
      (r.due > 0 && [ST.PENDING, ST.HELD].indexOf(r.status) >= 0 ? '<div><span class="pill p-due" title="من مركز العمليات">💰 عليه مبلغ: ' + sar(r.due) + '</span></div>' : '') +
      (r.clearance ? '<div class="hint">المخالصة: ' + esc(r.clearance) + '</div>' : '') +
      (r.nameChange === NC.PAY ? '<div class="hint">✏️ تعديل الاسم: ' + esc(r.nameChange) + '</div>' : '') +
      (r.startSug && r.startSug.sure && r.status === ST.PENDING ? '<div class="hint">📅 البدء المقترح: <span dir="ltr">' + usDate(r.startSug.options[0].date) + '</span></div>' : '') +
      (r.mailFailed ? '<div class="hint" style="color:var(--err)">⚠️ لم يصل إيميل الشهادة</div>' : '') +
      (r.hold && r.status === ST.PENDING ? '<div class="hint" style="color:var(--warn)">⏸ تنتظر بيانات من المتدرب</div>' : '') +
      (isLate(r) ? '<div class="hint" style="color:var(--err)">⏰ بلا إجراء منذ ' + r.waitDays + ' أيام عمل</div>' : '') +
      (r.project === 'لم يتم' && r.status === ST.PENDING ? '<div class="hint" style="color:var(--warn)">📁 المشروع لم يتم</div>' : '') +
      (isDupSure(r) ? '<div class="hint" style="color:var(--err)">🔁 مكرر (نفس البريد والدورة)</div>' : '') +
      (isDupMaybe(r) ? '<div class="hint" style="color:var(--warn)">🔁 قد يكون مكرراً (نفس الاسم والدورة ببريد آخر)</div>' : '') +
      (r.certNo ? '<div class="hint" dir="ltr" style="text-align:right">' + esc(r.certNo) + '</div>' : '') + '</td></tr>').join('') + '</table>';
  document.querySelectorAll('tr.click').forEach(tr => tr.onclick = e => { if (e.target.closest('.pickc')) return; openReq(tr.dataset.id); });
  document.querySelectorAll('input.pick').forEach(c => c.onchange = () => { c.checked ? PICK.add(c.value) : PICK.delete(c.value); bulkBar(); });
  if ($('pickAll')) $('pickAll').onchange = e => { l.forEach(r => e.target.checked ? PICK.add(r.id) : PICK.delete(r.id)); renderList(); };
  bulkBar();
}
$('bCloseD').onclick = () => { $('aDetail').classList.add('hide'); $('aTabs').classList.remove('hide');
  if (FILTER === '__dash') { $('aDash').classList.remove('hide'); loadDash(); } else { $('aListCard').classList.remove('hide'); loadAdmin(); } };

/* ---------- تعديل الاسم بعد الإصدار (برسوم) ---------- */
function renderNc(r) {
  const box = $('dNc'), d = r.nameChangeData || {};
  if (!r.nameChange) { box.classList.add('hide'); box.innerHTML = ''; return; }
  box.classList.remove('hide');
  const names = '<div dir="ltr" style="text-align:right;margin:6px 0"><span class="hint">' + esc(d.oldNameEn || '') + '</span> ← <b>' + esc(d.nameEn || '') + '</b></div>';
  const head = '<b>طلب تعديل الاسم</b> ' + pill(r.nameChange);
  if (r.nameChange !== NC.PAY) {
    box.innerHTML = head + names + '<p class="hint" style="margin:0">' + (r.nameChange === NC.DONE
      ? 'أُعيد إصدار الشهادة بالاسم الجديد في ' + esc(d.doneAt || '') + (d.outcome === 'waived' ? ' (إعفاء من الرسوم)' : ' بعد السداد') + ' — ' + esc(d.by || '')
      : 'رُفض: ' + esc(d.reason || '') + ' — ' + esc(d.by || '')) + '</p>';
    return;
  }
  box.innerHTML = head + names +
    '<p class="hint" style="margin:0 0 10px">السبب: ' + esc(d.reason || '') + ' · طُلب في ' + esc(d.at || '') + '. بعد تأكيد السداد تُولَّد الشهادة بالاسم الجديد وتُرسل للمتدرب بنفس الرقم، وتعرض صفحة التحقق الاسم الجديد.</p>' +
    '<div class="actions"><button class="ok" data-nc="paid">تم السداد — إعادة الإصدار بالاسم الجديد</button><button class="ghost" data-nc="waived">إعفاء من الرسوم — إعادة الإصدار</button><button class="danger" data-nc="reject">رفض الطلب</button></div>' +
    '<div id="ncRej" class="hide"><label for="ncReason">سبب الرفض <span class="hint">(يصل للمتدرب)</span></label><textarea id="ncReason" placeholder="مثال: لم يتم سداد رسوم التعديل."></textarea>' +
    '<div class="actions"><button class="danger" id="bNcRejGo">تأكيد الرفض</button></div></div>';
  box.querySelectorAll('[data-nc]').forEach(b => b.onclick = async () => {
    const o = b.dataset.nc;
    if (o === 'reject') { $('ncRej').classList.toggle('hide'); $('ncReason').focus(); return; }
    if (!confirm('ستُعاد الشهادة ' + r.certNo + ' بالاسم «' + d.nameEn + '» وتُرسل إلى ' + r.email + (o === 'waived' ? ' (إعفاء من الرسوم)' : '') + '. متابعة؟')) return;
    box.querySelectorAll('button').forEach(x => x.disabled = true);
    try {
      $('dNameEn').value = d.nameEn;
      msg($('dMsg'), 'جارٍ توليد الشهادة بالاسم الجديد...', 'info');
      await genCert();
      msg($('dMsg'), 'جارٍ إعادة الإصدار والإرسال...', 'info');
      const m = await api('adminApprove', { token: SESSION.token, data: { id: r.id, certNo: GEN.certNo, pdf: GEN.pdf, resend: true, nameChange: o,
        template: GEN.template, start: GEN.start, end: GEN.end, nameEn: GEN.nameEn } });
      await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok');
    } catch (e) { msg($('dMsg'), e.message, 'err'); box.querySelectorAll('button').forEach(x => x.disabled = false); }
  });
  $('bNcRejGo').onclick = async () => {
    const b = $('bNcRejGo'); busy(b, true);
    try { const m = await api('adminNameChangeReject', { token: SESSION.token, id: r.id, reason: $('ncReason').value }); await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok'); }
    catch (e) { msg($('dMsg'), e.message, 'err'); }
    busy(b, false);
  };
}

/* ---------- المخالصة المالية (للمحاسب والفريق) ---------- */
const needsClr = r => r.clearance && r.clearance !== CLR.SIGNED && r.clearance !== CLR.NONE && [ST.REJECTED, ST.REVOKED].indexOf(r.status) < 0;
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const sar = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ر.س';
/** بطاقة «من مركز العمليات»: حالة السداد لطلبات المتدرب */
function opsCard(r) {
  const o = r.ops;
  if (!o) return '';
  const head = '<b>من مركز العمليات</b>' + (o.at ? ' <span class="hint">(' + esc(o.at) + ')</span>' : '');
  if (o.off) return '<div class="tag none" style="margin-top:8px">' + head + ': الربط غير مفعّل بعد (📊 المتابعة ← الربط مع مركز العمليات).</div>';
  if (o.error) return '<div class="tag none" style="margin-top:8px">' + head + ': ' + esc(o.error) + ' الطلب يكمل عادي، ويُعاد الفحص تلقائياً.</div>';
  if (!o.found || !o.orders.length) return '<div class="tag" style="margin-top:8px">' + head + ': لا يوجد ملف بهذا البريد أو الجوال.</div>';
  return '<div class="opsbox' + (o.remaining > 0 ? ' owe' : '') + '">' + head + (o.remaining > 0 ? ' <span class="pill p-due">💰 عليه مبلغ: ' + sar(o.remaining) + '</span>' : ' <span class="pill p-ok">✓ مسدد</span>') +
    '<div class="tablewrap"><table><tr><th>البرنامج</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الأقساط</th></tr>' +
    o.orders.map(x => '<tr><td>' + esc(x.program) + '<div class="hint" dir="ltr" style="text-align:right">' + esc(x.no) + (x.plan ? ' · ' + esc(x.plan) : '') + '</div></td><td>' + sar(x.total) + '</td><td>' + sar(x.paid) +
      '</td><td><b' + (x.remaining > 0 ? ' style="color:var(--err)"' : '') + '>' + sar(x.remaining) + '</b></td><td>' + (x.withdrawn ? 'منسحب' : x.overdue ? '<span style="color:var(--err)">' + x.overdue + ' متأخر (' + sar(x.overdueAmount) + ')</span>' :
      x.nextDate ? '<span class="hint">القادم ' + esc(x.nextDate) + '</span>' : '—') + '</td></tr>').join('') + '</table></div></div>';
}
/** تاريخ البدء المقترح من مركز العمليات: يُعبّأ وحده إن كانت المطابقة مؤكدة والخانة فارغة، وإلا يظهر كخيار */
const sugWhy = o => (o.by === 'cohort' ? 'بدء الدفعة' : 'تفعيل البرنامج') + ' «' + o.program + '»';
function renderSug(r) {
  const box = $('dSug'), s = !r.start && r.startSug;
  box.classList.toggle('hide', !s || s.sure); box.innerHTML = '';
  if (!s) return;
  const use = o => { $('dStart').value = o.date; setSrc('dStartSrc', 'مقترح من مركز العمليات: ' + sugWhy(o) + '. راجعيه قبل الاعتماد'); $('dStart').dispatchEvent(new Event('input')); };
  if (s.sure) { if (!$('dStart').value) use(s.options[0]); return; }
  box.innerHTML = '<span class="hint">تواريخ محتملة من مركز العمليات (المطابقة غير مؤكدة، اختاري إن كان صحيحاً):</span>' +
    s.options.map((o, i) => '<button type="button" class="ghost" data-i="' + i + '"><span dir="ltr">' + usDate(o.date) + '</span> — ' + esc(sugWhy(o)) + '</button>').join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => use(s.options[+b.dataset.i]));
}
/** قراءة حيّة من مركز العمليات عند فتح طلب مفتوح (الخادم يحوّله للمخالصة إن ظهر عليه مبلغ) */
async function refreshOps(r) {
  if ([ST.PENDING, ST.HELD].indexOf(r.status) < 0 || r.sup || /^(SUP|DIR)-/.test(r.id)) return;
  try {
    const g = await api('adminGet', { token: SESSION.token, id: r.id });
    if (!CUR || CUR.id !== r.id) return;
    const i = ALL.findIndex(x => x.id === r.id); if (i >= 0) ALL[i] = Object.assign({}, ALL[i], g, { ops: g.ops && !g.ops.off ? g.ops : ALL[i].ops });
    if (g.clearance !== CUR.clearance) { await openReq(r.id); msg($('dMsg'), 'عليه مبلغ في مركز العمليات، فحُوّل الطلب للمخالصة المالية تلقائياً وأُبلغ المحاسب.', 'info'); return; }
    CUR.ops = g.ops; CUR.due = g.due;
    CUR.startSug = g.startSug; renderSug(CUR);
    if ($('dOps')) $('dOps').innerHTML = opsCard(CUR);
  } catch (e) { }
}
function renderClr(r) {
  const box = $('dClr');
  const startBtn = '<button class="ghost" id="bClrStart">تحويل للمخالصة المالية</button>';
  const bindStart = () => { const b = $('bClrStart'); if (!b) return; b.onclick = async () => {
    if (!confirm('سيُحوَّل الطلب للمخالصة ويُبلَّغ المحاسب، ولن تُرسل الشهادة إلا بعد توقيع المتدرب المخالصة. متابعة؟')) return;
    busy(b, true);
    try { const m = await api('adminClearanceStart', { token: SESSION.token, id: r.id }); await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok'); }
    catch (e) { msg($('dMsg'), e.message, 'err'); }
    busy(b, false); }; };
  if (!r.clearance) {
    // برنامج طويل بلا مخالصة تلقائية (مثل OBM-P): التحويل اختياري لكل طلب
    if (r.canStartClr && r.type === 'برنامج طويل') {
      box.classList.remove('hide');
      box.innerHTML = '<b>المخالصة المالية</b><p class="hint" style="margin:6px 0">هذا البرنامج لا يحتاج مخالصة لكل المتدربين. إن كان هذا المتدرب يحتاجها حوّليه للمحاسب.</p>' + startBtn;
      bindStart();
    } else { box.classList.add('hide'); box.innerHTML = ''; }
    return;
  }
  box.classList.remove('hide');
  const c = r.clearanceData || {};
  const head = '<b>المخالصة المالية</b> ' + pill(r.clearance) + (c.docId ? ' <span class="hint" dir="ltr">' + esc(c.docId) + '</span>' : '');
  if (r.clearance === CLR.SIGNED) {
    box.innerHTML = head + '<p class="hint" style="margin:6px 0">وقّعها المتدرب في ' + esc(r.clearanceSigned) + '.</p><button class="ghost" id="bClrDl">تحميل المخالصة الموقّعة</button>';
    $('bClrDl').onclick = async () => { const b = $('bClrDl'); busy(b, true);
      try { const f = await api('adminDownloadClearance', { token: SESSION.token, id: r.id }); downloadB64(f.name, f.data); } catch (e) { msg($('dMsg'), e.message, 'err'); } busy(b, false); };
    return;
  }
  if (r.clearance === CLR.NONE) {
    box.innerHTML = head + '<p class="hint" style="margin:6px 0">سُجّل أن هذا المتدرب لا يحتاج مخالصة، فتُرسل شهادته مباشرة عند اعتمادها.</p>' + (r.canStartClr ? startBtn : '');
    bindStart();
    return;
  }
  if (r.clearance === CLR.SIGN) {
    box.innerHTML = head + '<p class="hint" style="margin:6px 0">أُرسلت للمتدرب ليوقّعها. البرنامج: ' + esc(c.program) + ' · الإجمالي: <span dir="ltr">' + esc(c.total) +
      '</span></p><div class="actions" style="margin-top:0"><button class="ghost" id="bClrResend">إعادة إرسال رابط التوقيع</button><button class="ghost" id="bClrPrev">معاينة المخالصة (PDF)</button></div>';
    $('bClrPrev').onclick = async () => { const b = $('bClrPrev'); busy(b, true);
      try { const f = await api('adminClearancePreview', { token: SESSION.token, id: r.id }); downloadB64(f.name, f.data); } catch (e) { msg($('dMsg'), e.message, 'err'); } busy(b, false); };
    $('bClrResend').onclick = async () => { const b = $('bClrResend'); busy(b, true);
      try { msg($('dMsg'), await api('adminClearanceResend', { token: SESSION.token, id: r.id }), 'ok'); } catch (e) { msg($('dMsg'), e.message, 'err'); } busy(b, false); };
    return;
  }
  const v = (k, def) => esc(c[k] != null && c[k] !== '' ? c[k] : def || '');
  box.innerHTML = head +
    '<p class="hint" style="margin:6px 0 10px">أكملي بيانات المخالصة ثم اختاري النتيجة. عند «لا يوجد مبلغ» أو «تم السداد» تُرسل المخالصة للمتدرب ليوقّعها، وتُرسل شهادته تلقائياً بعد التوقيع إن كانت معتمدة.</p>' +
    // اقتراح من مركز العمليات: البرنامج والإجمالي من الطلب الذي عليه مبلغ (أو أحدث طلب)
    (() => { const oo = r.ops && r.ops.orders && (r.ops.orders.find(x => x.remaining > 0) || r.ops.orders[0]); if (oo && !c.program) { c.program = oo.program; c.total = 'SR ' + oo.total; } return ''; })() +
    '<div class="row"><div><label for="cProg">البرنامج / الخدمة</label><input id="cProg" value="' + v('program', r.course) + '"></div>' +
    '<div><label for="cHours">عدد المواد</label><input id="cHours" value="' + v('hours') + '" placeholder="مثال: 6 مواد"></div>' +
    '<div><label for="cTotal">الإجمالي</label><input id="cTotal" dir="ltr" value="' + v('total') + '" placeholder="SR 3957.15"></div></div>' +
    '<div class="row"><div><label for="cStart">تاريخ البدء</label><input id="cStart" type="date" value="' + v('start', r.start) + '"></div>' +
    '<div><label for="cClear">تاريخ الإخلاء</label><input id="cClear" type="date" value="' + v('clearDate', today()) + '"></div><div></div></div>' +
    '<div class="actions">' +
      (r.clearance === CLR.DUE ? '<button class="ok" data-o="paid">تم السداد — إصدار المخالصة للتوقيع</button>'
        : '<button class="ok" data-o="nodue">لا يوجد مبلغ مستحق — إصدار المخالصة للتوقيع</button><button class="ghost" data-o="due">يوجد مبلغ مستحق — بانتظار السداد</button>') +
    '</div><div class="actions" style="margin-top:6px"><button class="ghost" data-o="none" title="مثلاً: متدرب دفع المبلغ كاملاً من البداية">لا يحتاج مخالصة (مدفوع بالكامل مسبقاً)</button></div>';
  box.querySelectorAll('[data-o]').forEach(b => b.onclick = async () => {
    const o = b.dataset.o;
    if (o === 'none' && !confirm('سيُسجَّل أن المتدرب لا يحتاج مخالصة' + (r.status === ST.HELD ? '، وتُرسل شهادته المعتمدة إليه الآن' : '') + '. متابعة؟')) return;
    if ((o === 'nodue' || o === 'paid') && !confirm('ستُرسل المخالصة إلى ' + r.email + ' ليوقّعها. متابعة؟')) return;
    busy(b, true);
    try {
      const m = await api('adminClearance', { token: SESSION.token, id: r.id, data: { outcome: o, program: $('cProg').value, hours: $('cHours').value,
        total: $('cTotal').value, start: $('cStart').value, clearDate: $('cClear').value } });
      await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok');
    } catch (e) { msg($('dMsg'), e.message, 'err'); }
    busy(b, false);
  });
}
/** طلب مجمّع: بقية الدورات التي طلبها المتدرب في النموذج نفسه */
function groupInfo(r) {
  if (!r.group) return '';
  const sib = ALL.filter(x => x.group === r.group && x.id !== r.id);
  if (!sib.length) return '';
  return '<div class="tag" style="margin-top:8px">ضمن طلب مجمّع (' + (sib.length + 1) + ' دورات). البقية: ' +
    sib.map(x => '<a href="#" data-open="' + esc(x.id) + '">' + esc(x.course) + '</a> ' + pill(x.status)).join('، ') + '</div>';
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-open]'); if (!a) return;
  e.preventDefault(); openReq(a.dataset.open);
});
function setSrc(id, text, none) { $(id).textContent = text; $(id).classList.toggle('none', !!none); }

function prefetchTpl() { loadTemplate($('dTpl').value).then(t => loadTemplateFonts(t.layout.fields || [])).catch(() => { }); }
$('dTpl').addEventListener('change', () => {
  prefetchTpl();
  if (GEN) { GEN = null; $('prev').innerHTML = ''; renderActs(); msg($('dMsg'), 'تغيّرت نسخة القالب — أعيدي التوليد.', 'info'); }
});
/** بعد أي إجراء: تحديث القائمة من الخادم ثم إعادة فتح الطلب بحالته الجديدة */
async function refreshAndOpen(id) {
  try { ALL = await api('adminList', { token: SESSION.token }); } catch (e) { }
  await openReq(id);
}
async function openReq(id) {
  $('aListCard').classList.add('hide'); $('aDash').classList.add('hide'); $('aSup').classList.add('hide'); $('aTabs').classList.add('hide'); $('aDetail').classList.remove('hide');
  $('dTitle').textContent = 'جارٍ التحميل...'; $('prev').innerHTML = ''; $('dActs').innerHTML = '';
  $('dRej').classList.add('hide'); $('dReason').value = ''; $('dPreset').value = ''; $('dInfo').innerHTML = '';
  clearMsg($('dMsg')); GEN = null; CUR = null;
  try {
    // الطلب موجود في القائمة المحمّلة: يُفتح فوراً بلا رحلة للخادم
    const r = CUR = Object.assign({}, ALL.find(x => x.id === id) || await api('adminGet', { token: SESSION.token, id: id }));
    // تحميل القالب والخطوط مسبقاً ليكون «توليد ومعاينة» أسرع
    // نسخة القالب: المحفوظة عند إصدار سابق، وإلا الأولى
    const noTpl = Array.isArray(r.templates) && !r.templates.length; // شهادة بلا قالب بعد: الطلب والمخالصة يمشيان، والإصدار مؤجّل
    const tpls = noTpl ? [] : r.templates && r.templates.length ? r.templates : [{ dir: r.courseId, label: '' }];
    $('dTpl').innerHTML = tpls.map(t => '<option value="' + esc(t.dir) + '">' + esc(t.label || t.dir) + '</option>').join('');
    if (tpls.length) $('dTpl').value = tpls.some(t => t.dir === r.template) ? r.template : tpls[0].dir;
    $('dTplBox').classList.toggle('hide', tpls.length < 2);
    $('dNoTpl').classList.toggle('hide', !noTpl);
    if (!noTpl && (r.status === ST.PENDING || r.status === ST.ISSUED || r.status === ST.HELD)) prefetchTpl();
    $('dTitle').innerHTML = esc(r.nameAr || r.nameEn) + ' ' + pill(r.status);
    // الاسم يُعرض موحّداً (أول حرف كبير)، ويمكن تعديله يدوياً قبل التوليد
    $('dNameEn').value = titleName(r.nameEn || ''); $('dNameAr').value = r.nameAr || '';
    // التواريخ: البدء يُدخل يدوياً بعد التحقق من المنصة، والانتهاء افتراضياً تاريخ تقديم الطلب
    if (r.start) { $('dStart').value = r.start; setSrc('dStartSrc', 'محفوظ عند الإصدار السابق'); }
    else { $('dStart').value = ''; setSrc('dStartSrc', 'أدخليه بعد التحقق من المنصة', true); }
    renderSug(r);
    if (r.end) { $('dEnd').value = r.end; setSrc('dEndSrc', 'محفوظ عند الإصدار السابق'); }
    else { $('dEnd').value = r.date; setSrc('dEndSrc', 'افتراضياً: تاريخ تقديم الطلب'); }
    // دورة بتاريخين ثابتين (كما في قالبها): يُعبّآن ويُقفلان، والخادم يرفض غيرهما
    const fx = r.fixedDates;
    ['dStart', 'dEnd'].forEach(i => $(i).readOnly = !!fx);
    if (fx) {
      $('dStart').value = fx.start; $('dEnd').value = fx.end; $('dSug').classList.add('hide');
      setSrc('dStartSrc', 'تاريخ ثابت لهذه الدورة (كما في قالبها)'); setSrc('dEndSrc', 'تاريخ ثابت لهذه الدورة (كما في قالبها)');
    }
    const row = (k, v, ltr) => v ? '<div><span class="hint">' + k + ':</span> ' + (ltr ? '<span dir="ltr">' + esc(v) + '</span>' : esc(v)) + '</div>' : '';
    $('dInfo').innerHTML = (r.mailFailed ? '<div class="tag none">⚠️ الشهادة صادرة لكن إيميلها لم يُرسل للمتدرب</div>' : '') +
      row('الدورة', r.course) + (r.courseEn ? '<div dir="ltr" class="hint" style="text-align:right">' + esc(r.courseEn) + '</div>' : '') +
      row('النوع', r.type) + (r.minDays ? '<div class="tag none">شرط الإصدار: مدة إتمام ' + r.minDays + ' أيام على الأقل</div>' : '') +
      row('البريد', r.email, true) + row('بريد المنصة', r.platformEmail, true) + row('الجوال', r.phone, true) + row('المدينة', r.city) +
      row('رقم الطلب', r.id, true) + row('تاريخ الطلب', r.date, true) + row('رقم الشهادة', r.certNo, true) +
      row('آخر إجراء بواسطة', r.approvedBy, true) + (r.project ? '<div class="tag' + (r.project === 'لم يتم' ? ' none' : '') + '">هل تم إتمام المشروع؟ ' + (r.project === 'تم' ? 'نعم' : 'لا — نُبّه للتواصل مع خدمة العملاء للبدء في المشروع') + '</div>' : '') + row('ملاحظات', r.note) + groupInfo(r) + '<div id="dOps">' + opsCard(r) + '</div>';
    renderClr(r); renderNc(r); renderHold(r);
    refreshOps(r);
    checkDays();
    const canGen = !noTpl && !r.sup && (r.status === ST.PENDING || r.status === ST.ISSUED || r.status === ST.HELD);
    $('dNoTpl').classList.toggle('hide', !noTpl && !r.sup);
    $('dNoTpl').textContent = r.sup ? 'شهادة إشراف صدرت من تبويب «شهادات الإشراف». لإعادتها بتعديل، ألغيها ثم أصدري واحدة جديدة.' : 'لا يوجد قالب لهذه الشهادة بعد. الطلب والمخالصة يمشيان كالمعتاد، والإصدار بعد إضافة القالب.';
    $('bGen').classList.toggle('hide', !canGen);
    ['dNameEn', 'dStart', 'dEnd'].forEach(i => $(i).disabled = !canGen);
    renderActs();
  } catch (e) { $('dTitle').textContent = 'تعذّر فتح الطلب'; msg($('dMsg'), e.message, 'err'); }
}

function renderActs() {
  if (!CUR) return;
  const s = CUR.status, a = [];
  if (GEN) {
    a.push('<button class="ghost" id="bTest">إرسال تجريبي لبريدي</button>');
    const held = CUR.clearance && CUR.clearance !== CLR.SIGNED && CUR.clearance !== CLR.NONE;
    a.push('<button class="ok" id="bOk">' + (s === ST.ISSUED ? 'إعادة الإصدار والإرسال' : held ? 'اعتماد (تُرسل بعد توقيع المخالصة)' : 'اعتماد وإرسال للمتدرب') + '</button>');
  }
  if (s === ST.PENDING) a.push('<button class="danger" id="bRej">رفض</button>');
  if (CUR.mailFailed) a.push('<button class="ok" id="bResend">إعادة إرسال الإيميل</button>');
  if (s === ST.ISSUED) a.push('<button class="danger" id="bRevoke">إلغاء الشهادة</button>');
  a.push('<button class="ghost" id="bDel" title="للطلبات المكررة والتجريبية — بلا إيميل">🗑 حذف الطلب</button>');
  $('dActs').innerHTML = a.join('');
  if ($('bTest')) $('bTest').onclick = () => approve(true);
  if ($('bOk')) $('bOk').onclick = () => approve(false);
  if ($('bDel')) $('bDel').onclick = async () => { if (await delReqs([CUR.id])) { $('aDetail').classList.add('hide'); $('aTabs').classList.remove('hide'); $('aListCard').classList.remove('hide'); } };
  if ($('bRej')) $('bRej').onclick = () => { $('dRej').classList.toggle('hide'); $('dReason').focus(); };
  if ($('bResend')) $('bResend').onclick = async () => {
    const b = $('bResend'); busy(b, true);
    try { const t = await api('adminResendCert', { token: SESSION.token, id: CUR.id }); await refreshAndOpen(CUR.id); msg($('dMsg'), t, 'ok'); }
    catch (e) { msg($('dMsg'), e.message, 'err'); busy(b, false); }
  };
  if ($('bRevoke')) $('bRevoke').onclick = async () => {
    const why = prompt('سبب إلغاء الشهادة ' + CUR.certNo + ' (للسجل). بعد الإلغاء تظهر صفحة التحقق «ملغاة»:');
    if (why === null) return;
    try { const t = await api('adminRevoke', { token: SESSION.token, id: CUR.id, reason: why }); await refreshAndOpen(CUR.id); msg($('dMsg'), t, 'ok'); }
    catch (e) { msg($('dMsg'), e.message, 'err'); }
  };
}
/** شرط الحد الأدنى لمدة الإتمام (يومي البدء والانتهاء محسوبان): يُعرض ويمنع التوليد. الخادم يتحقق أيضاً */
function daysInclusive(a, b) { const t = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); return Math.round((t(b) - t(a)) / 864e5) + 1; }
function checkDays() {
  const box = $('dDays'), a = $('dStart').value, b = $('dEnd').value;
  if (!CUR || !a || !b) { box.className = 'hide'; return true; }
  const n = daysInclusive(a, b);
  const bad = CUR.minDays && n < CUR.minDays;
  box.className = bad ? 'errbox' : 'tag';
  box.textContent = 'مدة الإتمام: ' + n + (n === 1 ? ' يوم' : ' أيام') + (bad ? ' — أقل من ' + CUR.minDays + ' أيام المشروطة لهذه الشهادة، لا يمكن إصدارها.' : '');
  return !bad;
}
['dStart', 'dEnd'].forEach(i => $(i).addEventListener('input', checkDays));
['dNameEn', 'dStart', 'dEnd'].forEach(i => $(i).addEventListener('input', () => {
  if (GEN) { GEN = null; $('prev').innerHTML = ''; renderActs(); msg($('dMsg'), 'تغيّرت البيانات — أعيدي التوليد.', 'info'); }
}));
$('dPreset').onchange = () => { if ($('dPreset').value) { $('dReason').value = $('dPreset').value; $('dReason').focus(); } };
$('bRejGo').onclick = async () => {
  const b = $('bRejGo'); busy(b, true);
  try { const t = await api('adminReject', { token: SESSION.token, id: CUR.id, reason: $('dReason').value }); await refreshAndOpen(CUR.id); msg($('dMsg'), t, 'ok'); }
  catch (e) { msg($('dMsg'), e.message, 'err'); }
  busy(b, false);
};

/** توليد الشهادة في المتصفح بالبيانات الحالية في النموذج (يحجز الرقم أولاً) */
async function genCert() {
    const nameEn = $('dNameEn').value.replace(/\s+/g, ' ').trim();
    if (!nameEn) throw new Error('الاسم فارغ.');
    if (!$('dStart').value || !$('dEnd').value) throw new Error('حددي تاريخ البدء وتاريخ الانتهاء.');
    if ($('dStart').value > $('dEnd').value) throw new Error('تاريخ البدء بعد تاريخ الانتهاء!');
    if (!checkDays()) throw new Error('مدة الإتمام أقل من المشروط لهذه الشهادة.');
    // يُحجز رقم الشهادة أولاً حتى يُطبع على الشهادة وفي رمز QR
    const num = await api('adminReserveNumber', { token: SESSION.token, id: CUR.id });
    CUR.certNo = num.certNo;
    const out = await generateCertificate($('dTpl').value, { nameEn: nameEn, course: CUR.course,
      start: $('dStart').value, end: $('dEnd').value, certNo: num.certNo, verifyUrl: num.verifyUrl });
    GEN = { certNo: num.certNo, pdf: out.pdfBase64, nameEn: nameEn, start: $('dStart').value, end: $('dEnd').value , template: $('dTpl').value };
    $('prev').innerHTML = ''; $('prev').appendChild(out.canvas);
    return num;
}
$('bGen').onclick = async () => {
  const b = $('bGen'); busy(b, true); msg($('dMsg'), 'جارٍ توليد الشهادة...', 'info');
  try {
    const num = await genCert();
    msg($('dMsg'), 'راجعي المعاينة. رقم الشهادة: ' + num.certNo + ' — رابط التحقق: ' + num.verifyUrl, 'info');
    renderActs();
  } catch (e) { msg($('dMsg'), e.message, 'err'); }
  busy(b, false);
};

async function approve(test) {
  if (!GEN) return;
  const held = CUR.clearance && CUR.clearance !== CLR.SIGNED && CUR.clearance !== CLR.NONE;
  if (!test && CUR.due > 0 && !held && !confirm('تنبيه: على المتدرب مبلغ في مركز العمليات (' + sar(CUR.due) + ').\nهل تريدين إصدار الشهادة رغم ذلك؟')) return;
  if (!test && !confirm(held ? 'ستُعتمد الشهادة ' + GEN.certNo + ' وتُحفظ، وتُرسل إلى ' + CUR.email + ' تلقائياً بعد توقيعه المخالصة المالية. متابعة؟'
    : 'سيتم إصدار الشهادة ' + GEN.certNo + ' وإرسالها إلى ' + CUR.email + '. متابعة؟')) return;
  document.querySelectorAll('#dActs button').forEach(x => x.disabled = true);
  msg($('dMsg'), test ? 'جارٍ الإرسال التجريبي...' : 'جارٍ الإصدار والإرسال...', 'info');
  try {
    const r = await api('adminApprove', { token: SESSION.token, data: { id: CUR.id, certNo: GEN.certNo, pdf: GEN.pdf, test: test,
      resend: CUR.status === ST.ISSUED, template: GEN.template, start: GEN.start, end: GEN.end, nameEn: GEN.nameEn } });
    msg($('dMsg'), r, 'ok');
    if (!test) { await refreshAndOpen(CUR.id); msg($('dMsg'), r, 'ok'); } else renderActs();
  } catch (e) { msg($('dMsg'), e.message, 'err'); renderActs(); }
}

/* ---------- دخول الإدارة: بريد + كلمة مرور ---------- */
const ATOK = 'slk_admin';
const aStore = {
  get() { try { return JSON.parse(localStorage.getItem(ATOK) || 'null'); } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(ATOK, JSON.stringify(v)); } catch (e) { } },
  del() { try { localStorage.removeItem(ATOK); } catch (e) { } },
};
function showForm(id) { ['fLogin', 'fForgot', 'fNewPass'].forEach(f => $(f).classList.toggle('hide', f !== id)); }
// إثبات «جهاز معروف» لكل عضو: يبقى بعد الخروج حتى لا يقفل غريب دخوله بمحاولات خاطئة
const devKey = email => 'slk_adev:' + String(email || '').trim().toLowerCase();
function signedIn(s) {
  if (s.device) { try { localStorage.setItem(devKey(s.email), s.device); } catch (e) { } s = { token: s.token, email: s.email }; }
  SESSION = s; aStore.set(s);
  $('who').classList.remove('hide'); $('whoEmail').textContent = s.email;
  showAdmin(true); loadAdmin();
}
function signOut(note) {
  if (SESSION) api('adminLogout', { token: SESSION.token }).catch(() => { });
  SESSION = null; aStore.del();
  $('who').classList.add('hide'); showAdmin(false); showForm('fLogin');
  if (note) msg($('lMsg'), note, 'err'); else clearMsg($('lMsg'));
}
// أي رد «غير مصرّح» أثناء العمل = انتهت الجلسة
onSessionExpired = () => signOut('انتهت الجلسة. سجّلي الدخول من جديد.');
const _api = api;
api = async (action, body) => {
  try { return await _api(action, body); }
  catch (e) { if (SESSION && /غير مصرّح/.test(e.message) && !/^adminLogin|^adminSet|^adminReset/.test(action)) onSessionExpired(); throw e; }
};
$('logout').onclick = () => signOut();
$('fLogin').onsubmit = async e => {
  e.preventDefault(); const b = $('bLogin'); busy(b, true);
  try { let device = ''; try { device = localStorage.getItem(devKey($('lEmail').value)) || ''; } catch (e) { }
    signedIn(await api('adminLogin', { email: $('lEmail').value, password: $('lPass').value, device })); $('lPass').value = ''; clearMsg($('lMsg')); }
  catch (err) { msg($('lMsg'), err.message, 'err'); }
  busy(b, false);
};
$('bForgot').onclick = () => { $('rEmail').value = $('lEmail').value; showForm('fForgot'); clearMsg($('lMsg')); };
$('bBackLogin').onclick = () => { showForm('fLogin'); clearMsg($('lMsg')); };
$('fForgot').onsubmit = async e => {
  e.preventDefault(); const b = $('bSendReset'); busy(b, true);
  try { msg($('lMsg'), await api('adminResetRequest', { email: $('rEmail').value }), 'ok'); }
  catch (err) { msg($('lMsg'), err.message, 'err'); }
  busy(b, false);
};
const RESET = new URLSearchParams(location.search).get('reset');
$('fNewPass').onsubmit = async e => {
  e.preventDefault(); const b = $('bSetPass'); busy(b, true);
  try {
    if ($('nPass').value !== $('nPass2').value) throw new Error('كلمتا المرور غير متطابقتين.');
    const s = await api('adminSetPassword', { reset: RESET, password: $('nPass').value });
    history.replaceState(null, '', location.pathname); // إزالة الرابط من شريط العنوان
    $('nPass').value = $('nPass2').value = '';
    signedIn(s);
  } catch (err) { msg($('lMsg'), err.message, 'err'); }
  busy(b, false);
};

(async () => {
  if (RESET) { signOut(); showForm('fNewPass'); return; }
  const saved = aStore.get();
  if (!saved || !saved.token) { showAdmin(false); showForm('fLogin'); return; }
  try { await _api('adminMe', { token: saved.token }); signedIn(saved); }
  catch (e) { aStore.del(); showAdmin(false); showForm('fLogin'); }
})();

/* ---------- لوحة المتابعة ---------- */
const DASH_C = { req: '#D97706', issued: '#0C40FB' }; // سلسلتان (مُتحقق منهما لعمى الألوان)
const fmtN = n => n == null ? '—' : String(n);
function tile(label, value, sub, warn) {
  return '<div class="kpi' + (warn ? ' kpi-warn' : '') + '"><div class="kpi-l">' + label + '</div><div class="kpi-v">' + value + '</div>' + (sub ? '<div class="kpi-s">' + sub + '</div>' : '') + '</div>';
}
async function loadDash() {
  const el = $('aDash');
  if (!el.innerHTML) el.innerHTML = '<div class="card"><p class="hint">جارٍ تحميل المتابعة...</p></div>';
  try { renderDash(await api('adminStats', { token: SESSION.token })); }
  catch (e) { el.innerHTML = '<div class="card"><div class="msg err" style="display:block">' + esc(e.message) + '</div></div>'; }
}
function renderDash(d) {
  const S = d.byStatus || {};
  const diff = d.issuedMonth - d.issuedPrev;
  const tiles = '<div class="kpis">' +
    tile('بانتظار المراجعة', fmtN(S[ST.PENDING]), d.overdueCount ? '⚠️ ' + d.overdueCount + ' تجاوزت 3 أيام عمل' : 'لا متأخر', d.overdueCount > 0) +
    tile('مخالصات معلّقة', fmtN(d.clearancePending), 'بانتظار المالية أو السداد أو التوقيع') +
    tile('طلبات تعديل الاسم', fmtN(d.nameChangePending), 'بانتظار تأكيد السداد', d.nameChangePending > 0) +
    tile('صدرت هذا الشهر', fmtN(d.issuedMonth), 'الشهر الماضي: ' + d.issuedPrev + (d.issuedPrev || d.issuedMonth ? (diff >= 0 ? ' (+' + diff + ')' : ' (' + diff + ')') : '')) +
    tile('طلبات جديدة', fmtN(d.new7), 'آخر 7 أيام · اليوم: ' + d.newToday + ' · هذا الشهر: ' + d.newMonth) +
    tile('متوسط مدة الإصدار', d.avgDays == null ? '—' : d.avgDays + ' <small>يوم عمل</small>',
      d.within3 == null ? 'لا شهادات بعد' : d.within3 + '% خلال 3 أيام عمل (آخر 90 يوماً، ' + d.sample + ' شهادة)') +
    '</div>';

  // الطلبات مقابل الإصدار أسبوعياً
  const W = d.weeks || [], max = Math.max(1, ...W.map(w => Math.max(w.req, w.issued)));
  const md = s => s.slice(8, 10) + '/' + s.slice(5, 7);
  const weekChart = '<div class="card"><h3>الطلبات والإصدار أسبوعياً <span class="hint">(آخر 8 أسابيع)</span></h3>' +
    '<div class="legend"><span><i style="background:' + DASH_C.req + '"></i>طلبات جديدة</span><span><i style="background:' + DASH_C.issued + '"></i>شهادات صدرت</span></div>' +
    '<div class="wchart" role="img" aria-label="الطلبات والشهادات الصادرة لكل أسبوع">' + W.map(w =>
      '<div class="wcol" title="' + md(w.start) + ' – ' + md(w.end) + '\nطلبات جديدة: ' + w.req + '\nشهادات صدرت: ' + w.issued + '">' +
        '<div class="wbars"><div class="wbar" style="height:' + (w.req / max * 100) + '%;background:' + DASH_C.req + '"><span>' + (w.req || '') + '</span></div>' +
        '<div class="wbar" style="height:' + (w.issued / max * 100) + '%;background:' + DASH_C.issued + '"><span>' + (w.issued || '') + '</span></div></div>' +
        '<div class="wlab" dir="ltr">' + md(w.start) + '</div></div>').join('') + '</div></div>';

  const overdue = '<div class="card"><h3>طلبات متأخرة <span class="hint">(تجاوزت 3 أيام عمل بانتظار المراجعة)</span></h3>' +
    (!d.overdue.length ? '<p class="hint">لا توجد طلبات متأخرة. 👏</p>' :
      '<div class="tablewrap"><table><tr><th>تاريخ الطلب</th><th>المتدرب</th><th>الدورة</th><th>أيام العمل</th></tr>' +
      d.overdue.map(o => '<tr class="click" data-open="' + esc(o.id) + '"><td dir="ltr" style="text-align:right">' + esc(o.date) + '</td><td>' + esc(o.name) + '</td><td>' + esc(o.course) +
        (o.clearance ? '<div class="hint">المخالصة: ' + esc(o.clearance) + '</div>' : '') + '</td><td><span class="pill p-wait">' + o.age + '</span></td></tr>').join('') +
      '</table></div>' + (d.overdueCount > d.overdue.length ? '<p class="hint">يُعرض أقدم ' + d.overdue.length + ' من ' + d.overdueCount + '.</p>' : '')) + '</div>';

  const cmax = Math.max(1, ...d.courses.map(c => c.req));
  const courses = '<div class="card"><h3>الدورات الأكثر طلباً</h3>' + (!d.courses.length ? '<p class="hint">لا طلبات بعد.</p>' :
    d.courses.map(c => '<div class="hrow" title="طلبات: ' + c.req + ' · صدرت: ' + c.issued + '"><div class="hname">' + esc(c.name) + '</div>' +
      '<div class="htrack"><div class="hbar" style="width:' + (c.req / cmax * 100) + '%"></div></div><div class="hval">' + c.req + ' <span class="hint">(' + c.issued + ' صدرت)</span></div></div>').join('')) + '</div>';

  const team = '<div class="card"><h3>إنجاز الفريق هذا الشهر</h3>' + (!d.reviewers.length ? '<p class="hint">لم تصدر شهادات هذا الشهر بعد.</p>' :
    '<table>' + d.reviewers.map(x => '<tr><td dir="ltr" style="text-align:right">' + esc(x.by) + '</td><td><b>' + x.n + '</b> شهادة</td></tr>').join('') + '</table>') + '</div>';

  const sv = d.survey || {};
  // رضا الدورات القصيرة شهرياً (نسبة مئوية)
  const AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const mName = m => AR_M[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
  const mon = sv.monthly || [], cur = mon[mon.length - 1], prev = mon[mon.length - 2];
  const monthly = '<div class="card"><h3>رضا متدربي الدورات القصيرة شهرياً</h3>' + (!mon.length ? '<p class="hint">لا ردود بعد.</p>' :
    '<div class="kpis kpis-2">' + tile('نسبة الرضا — ' + mName(cur.month), (cur.pct == null ? '—' : cur.pct + '<small>%</small>'),
      (prev && prev.pct != null && cur.pct != null ? (cur.pct >= prev.pct ? '▲ ' : '▼ ') + Math.abs(Math.round((cur.pct - prev.pct) * 10) / 10) + ' نقطة عن ' + mName(prev.month) + ' · ' : '') + cur.n + ' رداً') +
      tile('نسبة الراضين — ' + mName(cur.month), (cur.csat == null ? '—' : cur.csat + '<small>%</small>'), 'من أجابوا 4 أو 5 على أسئلة التقييم') + '</div>' +
    '<div class="tablewrap"><table class="mtab"><tr><th>الشهر</th><th>نسبة الرضا</th><th></th><th>الراضون (4–5)</th><th>الردود</th></tr>' +
    mon.slice().reverse().map(m => '<tr><td>' + mName(m.month) + '</td><td><b>' + (m.pct == null ? '—' : m.pct + '%') + '</b></td>' +
      '<td style="width:34%"><div class="htrack"><div class="hbar" style="width:' + (m.pct || 0) + '%"></div></div></td><td>' + (m.csat == null ? '—' : m.csat + '%') + '</td><td>' + m.n + '</td></tr>').join('') +
    '</table></div><p class="hint" style="margin:8px 0 0">نسبة الرضا = متوسط أسئلة التقييم العشرة (من 5) محوّلاً إلى نسبة مئوية. تشمل الدورات القصيرة فقط.</p>') + '</div>';
  // رضا العملاء — البرامج التدريبية (شيت نموذج Google الخارجي)
  const ps = d.programSat;
  const pv = x => x == null ? '—' : x + '%';
  const psCard = !ps ? '' : '<div class="card"><h3>رضا العملاء — البرامج التدريبية <span class="hint">(نموذج «رضا العملاء | البرنامج التدريبي»)</span></h3>' +
    (ps.error ? '<p class="hint">' + esc(ps.error) + '</p>' : !ps.monthly.length ? '<p class="hint">لا ردود بعد.</p>' : (() => {
      const cm = ps.monthly[ps.monthly.length - 1], pm = ps.monthly[ps.monthly.length - 2], t = ps.total;
      return '<div class="kpis kpis-2">' +
        tile('نسبة الرضا العامة — ' + mName(cm.month), cm.overall == null ? '—' : cm.overall + '<small>%</small>',
          (pm && pm.overall != null && cm.overall != null ? (cm.overall >= pm.overall ? '▲ ' : '▼ ') + Math.abs(Math.round((cm.overall - pm.overall) * 10) / 10) + ' نقطة عن ' + mName(pm.month) + ' · ' : '') + cm.n + ' رداً') +
        tile('منذ البداية', t.overall == null ? '—' : t.overall + '<small>%</small>', t.n + ' رداً · الراضون ' + pv(t.csat) + (t.nps != null ? ' · NPS ' + (t.nps > 0 ? '+' : '') + t.nps : '')) + '</div>' +
        '<div class="tablewrap"><table class="mtab"><tr><th>الشهر</th><th>الرضا العام</th><th></th><th>تلبية التوقعات</th><th>سهولة التقنية</th><th>التوصية</th><th>الراضون (4–5)</th><th>الردود</th></tr>' +
        ps.monthly.slice().reverse().map(m => '<tr><td>' + mName(m.month) + '</td><td><b>' + pv(m.overall) + '</b></td>' +
          '<td style="width:20%"><div class="htrack"><div class="hbar" style="width:' + (m.overall || 0) + '%"></div></div></td>' +
          '<td>' + pv(m.exp) + '</td><td>' + pv(m.tech) + '</td><td>' + pv(m.rec) + '</td><td>' + pv(m.csat) + '</td><td>' + m.n + '</td></tr>').join('') +
        '</table></div><p class="hint" style="margin:8px 0 0">كل سؤال = متوسط الإجابات ÷ أعلى درجة × 100 (التوصية من 10، وقبل مايو 2025 كانت من 5). الرضا العام = متوسط الأسئلة الثلاثة. الراضون = من أجاب 4 أو 5 على «تلبية التوقعات». يُحدَّث كل 30 دقيقة.</p>';
    })()) + '</div>';
  const survey = '<div class="card"><h3>رضا المتدربين <span class="hint">(' + (sv.count || 0) + ' رداً)</span></h3>' +
    (!sv.count ? '<p class="hint">لا ردود بعد.</p>' :
      '<div class="kpis kpis-2">' + tile('متوسط التقييم', sv.avg5 == null ? '—' : sv.avg5 + ' <small>من 5</small>', 'متوسط أسئلة التقييم العشرة') +
        tile('صافي نقاط الترويج (NPS)', sv.nps == null ? '—' : (sv.nps > 0 ? '+' : '') + sv.nps, 'من −100 إلى +100: الموصون (9–10) ناقص غير الراضين (6 فأقل)') + '</div>' +
      sv.questions.filter(q => q.max === 5).map(q => '<div class="hrow"><div class="hname">' + esc(q.q) + '</div>' +
        '<div class="htrack"><div class="hbar" style="width:' + ((q.avg || 0) / 5 * 100) + '%"></div></div><div class="hval">' + (q.avg == null ? '—' : q.avg.toFixed(2)) + '</div></div>').join('')) + '</div>';

  const act = '<div class="card act"><h3>سجل النشاط <span class="hint">(آخر الإجراءات)</span></h3>' + (!d.activity.length ? '<p class="hint">لا يوجد نشاط مسجّل بعد. يبدأ التسجيل من هذا التحديث.</p>' :
    '<div class="tablewrap"><table><tr><th>الوقت</th><th>بواسطة</th><th>الإجراء</th><th>التفاصيل</th></tr>' +
    d.activity.map(a => '<tr' + (a.id ? ' class="click" data-open="' + esc(a.id) + '"' : '') + '><td dir="ltr" style="text-align:right;white-space:nowrap">' + esc(a.at) + '</td><td dir="ltr" style="text-align:right">' + esc(String(a.by).replace(/@sulukera\.com$/, '')) + '</td><td>' + esc(a.action) + '</td><td>' + esc(a.detail) + '</td></tr>').join('') +
    '</table></div>') + '</div>';

  $('aDash').innerHTML = '<div class="dash-head"><span class="hint">آخر تحديث: ' + esc(d.generated) + ' · إجمالي الطلبات: ' + d.total + '</span><button class="ghost" id="bDashRef">تحديث</button></div>' +
    '<div class="card" id="opsLink"><h3>الربط مع مركز العمليات</h3><p class="hint">جارٍ الفحص…</p></div><div class="card" id="backup"></div>' + tiles + monthly + psCard + weekChart + '<div class="grid2 dash-grid">' + overdue + courses + '</div><div class="grid2 dash-grid">' + survey + team + '</div>' + act;
  loadOpsLink(); loadBackup();
  $('bDashRef').onclick = () => { const b = $('bDashRef'); busy(b, true); loadDash().finally(() => busy(b, false)); };
}

/* ---------- شهادات الإشراف: إصدار مباشر بلا طلب ---------- */
const SUP_M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let ABA = null, PROGS = null; // ABA = شهادات الفئة المختارة (تحليل السلوك أو إدارة السلوك التنظيمي)
const isProg = k => k === 'aba' || k === 'obm';
async function supKindChanged() {
  const kind = (document.querySelector('input[name="supKind"]:checked') || {}).value, aba = isProg(kind);
  $('svBox').classList.toggle('hide', aba);
  $('supListL').innerHTML = aba ? 'المستلمون <span class="hint">(سطر لكل شخص: الاسم بالإنجليزية، ثم البريد. يمكن اللصق من Excel)</span>'
    : 'مستلمون من خارج القائمة <span class="hint">(اختياري — سطر لكل شخص: الاسم بالإنجليزية، ثم البريد)</span>';
  if (!aba) { loadSupv(); loadTitles(); }
  $('supAbaBox').classList.toggle('hide', !aba); $('supTitleBox').classList.toggle('hide', aba); $('supCeusBox').classList.toggle('hide', aba);
  $('supStartL').textContent = aba ? 'تاريخ البدء' : 'التاريخ';
  $('supEndL').innerHTML = aba ? 'تاريخ الإتمام' : 'إلى تاريخ <span class="hint">(اختياري، لأكثر من يوم)</span>';
  $('supPrev').innerHTML = '';
  if (aba) {
    if (!PROGS) { try { PROGS = await api('adminCourses', { token: SESSION.token }); } catch (e) { msg($('supMsg'), e.message, 'err'); return; } }
    ABA = PROGS.filter(c => c.category === kind && c.active);
    $('supProg').innerHTML = ABA.map(c => (c.templates.length ? c.templates : [{ dir: '', label: '' }]).map(t =>
      '<option value="' + esc(c.id) + '|' + esc(t.dir) + '">' + esc(c.nameAr) + (t.label ? ' — ' + esc(t.label) : '') + (t.dir ? '' : ' (لا يوجد قالب بعد)') + '</option>').join('')).join('');
    abaNote();
  }
}
function abaNote() {
  const tpl = ($('supProg').value || '').split('|')[1];
  $('supProgNote').classList.toggle('hide', !!tpl);
  $('supProgNote').textContent = 'لا يوجد قالب لهذه الشهادة بعد، فلا يمكن إصدارها الآن. تتفعّل تلقائياً عند إضافة القالب.';
  $('bSupGo').disabled = !tpl; $('bSupPrev').disabled = !tpl;
}
document.querySelectorAll('input[name="supKind"]').forEach(r => r.onchange = () => { $('bSupGo').disabled = false; $('bSupPrev').disabled = false; supKindChanged(); });
$('supProg').onchange = abaNote;
function supForm() {
  const kind = (document.querySelector('input[name="supKind"]:checked') || {}).value;
  if (isProg(kind)) {
    const [courseId, template] = ($('supProg').value || '').split('|'), start = $('supStart').value, end = $('supEnd').value;
    if (!template) throw new Error('لا يوجد قالب لهذه الشهادة بعد.');
    if (!start || !end) throw new Error('حددي تاريخ البدء وتاريخ الإتمام.');
    if (start > end) throw new Error('تاريخ البدء بعد تاريخ الإتمام.');
    const c = ABA.find(x => x.id === courseId);
    return { kind, courseId, template, start, end, title: c.nameAr };
  }
  const title = $('supTitle').value.replace(/\s+/g, ' ').trim(), start = $('supStart').value, end = $('supEnd').value, ceus = $('supCeus').value.trim();
  if (!title) throw new Error('اكتبي عنوان الشهادة.');
  if (/[؀-ۿ]/.test(title)) throw new Error('عنوان الشهادة يُكتب بالإنجليزية كما يُطبع.');
  if (!start) throw new Error('حددي التاريخ.');
  if (end && end < start) throw new Error('«إلى تاريخ» قبل التاريخ.');
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(ceus)) throw new Error('اكتبي الساعات رقماً، مثل 0.5.');
  const f = iso => iso.slice(8, 10) + ' ' + SUP_M[+iso.slice(5, 7) - 1] + ' ' + iso.slice(0, 4);
  const held = (end && end !== start ? 'Held From ' + f(start) + ' to ' + f(end) : 'Held on ' + f(start)) + ' | ' + ceus + ' Learning CEUs';
  return { kind, title, start, end: end && end !== start ? end : '', ceus, held };
}
function supPeople() {
  const ok = [], bad = [];
  const kind = (document.querySelector('input[name="supKind"]:checked') || {}).value;
  if (!isProg(kind)) (SUPV || []).filter(x => SV_PICK.has(x.id)).forEach(x => ok.push({ nameEn: x.nameEn, email: String(x.email).toLowerCase() }));
  $('supList').value.split(/\n/).map(l => l.trim()).filter(Boolean).forEach(l => {
    const m = l.match(/[^\s,;\t<>]+@[^\s,;\t<>]+\.[^\s,;\t<>]+/);
    const name = titleName(l.replace(m ? m[0] : '', '').replace(/[<>]/g, '').replace(/[,;\t]+/g, ' ').replace(/\s+/g, ' ').trim());
    if (!m || !/^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'\-]{1,79}$/.test(name)) bad.push(l); else if (!ok.some(x => x.email === m[0].toLowerCase())) ok.push({ nameEn: name, email: m[0].toLowerCase() });
  });
  return { ok, bad };
}
$('supList').oninput = () => {
  const p = supPeople();
  $('supParsed').innerHTML = !p.ok.length && !p.bad.length ? '' : 'جاهز: <b>' + p.ok.length + '</b>' +
    (p.bad.length ? ' · <span style="color:var(--err)">أسطر غير صحيحة (اسم إنجليزي + بريد): ' + p.bad.map(esc).join('، ') + '</span>' : '');
  $('bSupGo').textContent = 'إصدار وإرسال' + (p.ok.length ? ' (' + p.ok.length + ')' : '');
};
$('bSupPrev').onclick = async () => {
  const b = $('bSupPrev'); busy(b, true); clearMsg($('supMsg'));
  try {
    const c = supForm(), p = supPeople();
    const out = await generateCertificate(isProg(c.kind) ? c.template : 'sup-' + c.kind, { nameEn: (p.ok[0] || {}).nameEn || 'Recipient Name', title: c.title, held: c.held,
      course: c.title, start: c.start, end: c.end,
      certNo: 'SLK-0000-000000', verifyUrl: location.origin + '/?v=SLK-0000-000000' });
    $('supPrev').innerHTML = '<p class="hint">معاينة (الرقم ورمز QR الحقيقيان يُضافان عند الإصدار):</p>'; $('supPrev').appendChild(out.canvas);
  } catch (e) { msg($('supMsg'), e.message, 'err'); }
  busy(b, false);
};
$('bSupGo').onclick = async () => {
  const b = $('bSupGo'); clearMsg($('supMsg'));
  let c, p;
  try { c = supForm(); p = supPeople(); if (!p.ok.length) throw new Error('أضيفي مستلماً واحداً على الأقل (الاسم بالإنجليزية، البريد).');
    if (p.bad.length) throw new Error('صحّحي الأسطر غير الصحيحة أو احذفيها أولاً.'); }
  catch (e) { msg($('supMsg'), e.message, 'err'); return; }
  if (!confirm('ستُصدر ' + p.ok.length + ' شهادة «' + c.title + '» وتُرسل لكل مستلم على بريده. متابعة؟')) return;
  busy(b, true); $('bSupPrev').disabled = true;
  $('supOut').innerHTML = '<table><tr><th>الاسم</th><th>البريد</th><th>النتيجة</th></tr>' + p.ok.map((x, i) =>
    '<tr><td dir="ltr" style="text-align:right">' + esc(x.nameEn) + '</td><td dir="ltr" style="text-align:right">' + esc(x.email) + '</td><td id="supR' + i + '" class="hint">بالانتظار</td></tr>').join('') + '</table>';
  let done = 0;
  for (let i = 0; i < p.ok.length; i++) {
    const cell = $('supR' + i); cell.textContent = 'جارٍ الإصدار...';
    try {
      const r = await api(isProg(c.kind) ? 'adminDirectReserve' : 'adminSupReserve', { token: SESSION.token, data: Object.assign({}, c, p.ok[i]) });
      const out = await generateCertificate(r.template, { nameEn: r.nameEn, title: r.title, held: r.held, course: r.course, start: r.start, end: r.end,
        certNo: r.certNo, verifyUrl: r.verifyUrl });
      const sent = await api('adminSupSend', { token: SESSION.token, data: { id: r.id, certNo: r.certNo, pdf: out.pdfBase64 } });
      const late = /تعذّر إرسال الإيميل/.test(sent); // صدرت فعلاً: لا تُعاد، يُعاد إرسال إيميلها فقط
      cell.innerHTML = '<span class="pill p-ok">' + (late ? 'صدرت' : 'صدرت وأُرسلت') + '</span> <span dir="ltr" class="hint">' + esc(r.certNo) + '</span>' +
        (late ? '<div class="hint" style="color:var(--err)">⚠️ لم يصل الإيميل. لا تصدريها مرة أخرى، سيُعاد إرساله تلقائياً غداً أو من داخل الطلب.</div>' : ''); done++;
    } catch (e) { cell.innerHTML = '<span class="pill p-no">تعذّر</span> ' + esc(e.message); }
  }
  msg($('supMsg'), 'صدرت ' + done + ' من ' + p.ok.length + ' شهادة.' + (done < p.ok.length ? ' أعيدي إصدار من تعذّر بعد التصحيح.' : ''), done === p.ok.length ? 'ok' : 'err');
  if (!isProg(c.kind)) loadTitles(true); // العنوان صار محفوظاً للمرات القادمة
  if (done === p.ok.length) { $('supList').value = ''; SV_PICK.clear(); if (SUPV) renderSupv(); $('supParsed').innerHTML = ''; $('bSupGo').textContent = 'إصدار وإرسال'; }
  busy(b, false); $('bSupPrev').disabled = false;
  try { ALL = await api('adminList', { token: SESSION.token }); } catch (e) { }
};

/* ---------- تعليق الطلب: بانتظار بيانات من المتدرب ---------- */
function renderHold(r) {
  const box = $('dHold');
  if (r.status !== ST.PENDING) { box.classList.add('hide'); box.innerHTML = ''; return; }
  box.classList.remove('hide');
  if (r.hold) {
    box.innerHTML = '<b>⏸ الطلب ينتظر بيانات من المتدرب</b> <span class="hint">منذ ' + esc(r.holdAt) + '</span><p style="margin:6px 0">' + esc(r.hold) + '</p>' +
      '<button class="ghost" id="bUnhold">وصلت البيانات — استئناف المراجعة</button>';
    $('bUnhold').onclick = async () => { const b = $('bUnhold'); busy(b, true);
      try { const m = await api('adminUnhold', { token: SESSION.token, id: r.id }); await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok'); } catch (e) { msg($('dMsg'), e.message, 'err'); } busy(b, false); };
    return;
  }
  box.innerHTML = '<button class="ghost" id="bHoldOpen">⏸ تنتظر بيانات من المتدرب</button>' +
    '<div id="holdForm" class="hide" style="margin-top:10px"><label for="holdNote">ما المطلوب من المتدرب؟</label>' +
    '<textarea id="holdNote" placeholder="مثال: يُرجى إرسال صورة من المنصة توضح إتمام الدورة، أو تأكيد البريد المستخدم في المنصة."></textarea>' +
    '<label class="check"><input type="checkbox" id="holdNotify" checked> إرسال المطلوب للمتدرب بالإيميل (يرد على care@)</label>' +
    '<div class="actions"><button id="bHoldGo">تعليق الطلب</button></div></div>';
  $('bHoldOpen').onclick = () => { $('holdForm').classList.toggle('hide'); $('holdNote').focus(); };
  $('bHoldGo').onclick = async () => { const b = $('bHoldGo'); busy(b, true);
    try { const m = await api('adminHold', { token: SESSION.token, id: r.id, data: { note: $('holdNote').value, notify: $('holdNotify').checked } });
      await refreshAndOpen(r.id); msg($('dMsg'), m, 'ok'); } catch (e) { msg($('dMsg'), e.message, 'err'); } busy(b, false); };
}

/* ---------- قائمة المشرفين: تُحفظ مرة، ويُختار منها عند إصدار شهادات الإشراف ---------- */
let SUPV = null, SV_EDIT = '', SV_MANAGE = false;
const SV_PICK = new Set();
async function loadSupv(force) {
  if (SUPV && !force) return renderSupv();
  try { SUPV = await api('adminSupervisors', { token: SESSION.token }); } catch (e) { $('svList').innerHTML = '<div class="msg err" style="display:block">' + esc(e.message) + '</div>'; return; }
  renderSupv();
}
function renderSupv() {
  const q = $('svSearch').value.trim().toLowerCase();
  const l = (SUPV || []).filter(x => !q || [x.nameEn, x.email, x.nameAr].some(v => String(v || '').toLowerCase().includes(q)));
  $('svCount').textContent = SUPV && SUPV.length ? '(' + SUPV.length + ' · محدد ' + SV_PICK.size + ')' : '';
  $('svList').innerHTML = !SUPV || !SUPV.length
    ? '<p class="hint" style="margin:6px 0">القائمة فارغة. اضغطي «إدارة القائمة» لإضافة المشرفين مرة واحدة، ثم اختاريهم عند كل إصدار.</p>'
    : !l.length ? '<p class="hint">لا نتائج.</p>'
    : l.map(x => '<label class="sv-item"><input type="checkbox" class="svp" value="' + esc(x.id) + '"' + (SV_PICK.has(x.id) ? ' checked' : '') + '>' +
        '<span><b dir="ltr">' + esc(x.nameEn) + '</b>' + (x.nameAr ? ' <span class="hint">' + esc(x.nameAr) + '</span>' : '') + '<br><small dir="ltr" class="hint">' + esc(x.email) + '</small></span>' +
        (SV_MANAGE ? '<span class="sv-act"><button class="ghost" type="button" data-sve="' + esc(x.id) + '">تعديل</button><button class="danger" type="button" data-svd="' + esc(x.id) + '">حذف</button></span>' : '') +
        '</label>').join('');
  $('svAll').classList.toggle('hide', !l.length);
  $('svAll').textContent = l.length && l.every(x => SV_PICK.has(x.id)) ? 'إلغاء تحديد الكل' : 'تحديد الكل';
  $('supList').oninput();
}
$('svSearch').oninput = renderSupv;
$('svList').addEventListener('change', e => { if (!e.target.classList.contains('svp')) return; e.target.checked ? SV_PICK.add(e.target.value) : SV_PICK.delete(e.target.value); renderSupv(); });
$('svList').addEventListener('click', async e => {
  const ed = e.target.closest('[data-sve]'), del = e.target.closest('[data-svd]');
  if (!ed && !del) return;
  e.preventDefault();
  if (ed) { const x = SUPV.find(v => v.id === ed.dataset.sve); SV_EDIT = x.id;
    $('svName').value = x.nameEn; $('svEmail').value = x.email; $('svNameAr').value = x.nameAr || '';
    $('svSave').textContent = 'حفظ التعديل'; $('svCancel').classList.remove('hide'); $('svName').focus(); return; }
  const x = SUPV.find(v => v.id === del.dataset.svd);
  if (!confirm('حذف «' + x.nameEn + '» من قائمة المشرفين؟ (لا يؤثر على شهاداته الصادرة)')) return;
  try { SUPV = await api('adminSupervisorDelete', { token: SESSION.token, id: x.id }); SV_PICK.delete(x.id); renderSupv(); } catch (err) { msg($('svMsg'), err.message, 'err'); }
});
$('svAll').onclick = () => {
  const q = $('svSearch').value.trim().toLowerCase();
  const l = (SUPV || []).filter(x => !q || [x.nameEn, x.email, x.nameAr].some(v => String(v || '').toLowerCase().includes(q)));
  const all = l.every(x => SV_PICK.has(x.id));
  l.forEach(x => all ? SV_PICK.delete(x.id) : SV_PICK.add(x.id)); renderSupv();
};
$('svManage').onclick = () => { SV_MANAGE = !SV_MANAGE; $('svForm').classList.toggle('hide', !SV_MANAGE); $('svManage').textContent = SV_MANAGE ? 'إغلاق الإدارة' : 'إدارة القائمة'; renderSupv(); };
function svReset() { SV_EDIT = ''; $('svName').value = $('svEmail').value = $('svNameAr').value = ''; $('svSave').textContent = 'إضافة مشرف'; $('svCancel').classList.add('hide'); }
$('svCancel').onclick = svReset;
$('svSave').onclick = async () => {
  const b = $('svSave'); busy(b, true); clearMsg($('svMsg'));
  try {
    SUPV = await api('adminSupervisorSave', { token: SESSION.token, data: { id: SV_EDIT, nameEn: $('svName').value, email: $('svEmail').value, nameAr: $('svNameAr').value } });
    msg($('svMsg'), SV_EDIT ? 'حُفظ التعديل.' : 'أُضيف المشرف.', 'ok'); svReset(); renderSupv(); $('svName').focus();
  } catch (e) { msg($('svMsg'), e.message, 'err'); }
  busy(b, false);
};

/* ---------- عناوين الإشراف السابقة: اختيار بدل إعادة الكتابة ---------- */
let STITLES = null;
const KIND_AR = { session: 'جلسة نقاش', course: 'تقديم دورة' };
async function loadTitles(force) {
  if (!STITLES || force) { try { STITLES = await api('adminSupTitles', { token: SESSION.token }); } catch (e) { return; } }
  const cur = $('stPick').value;
  const fmt = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '';
  $('stPick').innerHTML = '<option value="">— عنوان جديد —</option>' + STITLES.map(t => '<option value="' + esc(t.id) + '">' +
    esc(t.title) + ' — ' + KIND_AR[t.kind] + (t.start ? ' · ' + fmt(t.start) + (t.end ? ' إلى ' + fmt(t.end) : '') : '') + (t.ceus ? ' · ' + esc(t.ceus) + ' CEUs' : '') + '</option>').join('');
  $('stPick').value = STITLES.some(t => t.id === cur) ? cur : '';
  $('stDel').classList.toggle('hide', !$('stPick').value);
}
$('stPick').onchange = () => {
  const t = (STITLES || []).find(x => x.id === $('stPick').value);
  $('stDel').classList.toggle('hide', !t);
  if (!t) return;
  const r = document.querySelector('input[name="supKind"][value="' + t.kind + '"]');
  if (r && !r.checked) { r.checked = true; }
  $('supTitle').value = t.title; $('supStart').value = t.start || ''; $('supEnd').value = t.end || ''; if (t.ceus) $('supCeus').value = t.ceus;
  $('supPrev').innerHTML = '';
};
$('stDel').onclick = async () => {
  const t = (STITLES || []).find(x => x.id === $('stPick').value); if (!t) return;
  if (!confirm('حذف «' + t.title + '» من قائمة العناوين السابقة؟ (لا يؤثر على الشهادات الصادرة)')) return;
  try { STITLES = await api('adminSupTitleDelete', { token: SESSION.token, id: t.id }); $('stPick').value = ''; loadTitles(); } catch (e) { alert(e.message); }
};

/* ---------- الربط مع مركز العمليات (Oper) ---------- */
async function loadBackup() {
  const box = $('backup'); if (!box) return;
  const head = '<h3>النسخ الاحتياطي اليومي</h3>';
  let st;
  try { st = await api('adminBackupStatus', { token: SESSION.token }); } catch (e) { box.innerHTML = head + '<p class="hint">' + esc(e.message) + '</p>'; return; }
  const l = st.last, when = x => x ? '<span dir="ltr">' + esc(x) + '</span>' : 'لا توجد بعد';
  box.innerHTML = head + '<p class="hint">كل ليلة تُحفظ نسخة من الشهادات والعمليات في مجلد خاص بحساب care@ في Google Drive، ويُحتفظ بآخر ' + st.days + ' يوماً.</p>' +
    '<p>آخر نسخة للشهادات: ' + when(l && l.sheet) + '<br>آخر نسخة للعمليات: ' + when(l && l.ops) + '</p>' +
    (l && l.errors && l.errors.length ? '<p><span class="pill p-wait">⚠ ' + esc(l.errors.join(' ')) + '</span></p>' : '') +
    '<div class="actions"><button class="ghost" id="bBakKey">' + (st.on ? 'توليد مفتاح جديد' : 'توليد مفتاح النسخ') + '</button>' + (st.on ? '<button class="ghost" id="bBakNow">نسخة الآن</button>' : '') + '</div><div id="bakOut" class="hint"></div>';
  $('bBakKey').onclick = async () => {
    if (st.on && !confirm('المفتاح الجديد يُلغي القديم، وتتوقف نسخ العمليات إلى أن تضعيه في Cloudflare. متابعة؟')) return;
    const b = $('bBakKey'); busy(b, true);
    try {
      const k = await api('adminBackupToken', { token: SESSION.token });
      await loadBackup();
      $('bakOut').innerHTML = '<div class="tag" style="margin-top:8px">انسخيه الآن (لن يظهر مرة أخرى) إلى Cloudflare ← <b dir="ltr">sulukera-operations</b> ← Settings ← Variables and Secrets ← Add، النوع <b>Secret</b>، والاسم <b dir="ltr">SULUKERA_BACKUP_TOKEN</b> ← Deploy. ثم اضغطي «نسخة الآن».<div style="display:flex;gap:8px;margin-top:6px"><input id="bakKeyVal" dir="ltr" readonly value="' + esc(k.token) + '"><button class="ghost" id="bBakCopy">نسخ</button></div></div>';
      $('bBakCopy').onclick = () => { $('bakKeyVal').select(); try { navigator.clipboard.writeText(k.token); } catch (e) { document.execCommand('copy'); } $('bBakCopy').textContent = 'نُسخ ✓'; };
    } catch (e) { alert(e.message); busy(b, false); }
  };
  if ($('bBakNow')) $('bBakNow').onclick = async () => {
    const b = $('bBakNow'); busy(b, true); $('bakOut').textContent = 'جارٍ النسخ، قد يستغرق دقيقة أو دقيقتين…';
    let m; try { m = await api('adminBackupNow', { token: SESSION.token }); } catch (e) { m = e.message; }
    await loadBackup(); $('bakOut').textContent = m;
  };
}
async function loadOpsLink() {
  const box = $('opsLink'); if (!box) return;
  let st;
  try { st = await api('adminOpsStatus', { token: SESSION.token }); } catch (e) { box.innerHTML = '<h3>الربط مع مركز العمليات</h3><p class="hint">' + esc(e.message) + '</p>'; return; }
  const steps = '<ol class="hint" style="margin:8px 0;padding-right:20px;line-height:1.9">' +
    '<li>اضغطي «توليد مفتاح» وانسخي المفتاح (يظهر مرة واحدة).</li>' +
    '<li>في Cloudflare: Workers &amp; Pages ← <b dir="ltr">sulukera-operations</b> ← Settings ← Variables and Secrets ← Add.</li>' +
    '<li>النوع <b>Secret</b>، والاسم <b dir="ltr">SULUKERA_CERTIFICATES_INTEGRATION_TOKEN</b>، والقيمة المفتاح المنسوخ ← Deploy.</li>' +
    '<li>ارجعي هنا واضغطي «تحديث»: يجب أن تظهر «✓ متصل».</li></ol>';
  box.innerHTML = '<h3>الربط مع مركز العمليات</h3>' +
    (!st.on ? '<p>غير مفعّل بعد. عند تفعيله: كل طلب عليه مبلغ في مركز العمليات تظهر عليه شارة «💰 عليه مبلغ» ويتحوّل للمخالصة المالية تلقائياً.</p>' + steps
      : st.ok ? '<p><span class="pill p-ok">✓ متصل</span> <span class="hint">' + (st.since ? 'المفتاح من ' + esc(st.since) + '. ' : '') + 'يُفحص كل طلب جديد، وكل الطلبات المفتوحة صباح كل يوم عمل.</span></p>'
      : '<p><span class="pill p-wait">⚠ ' + esc(st.error) + '</span></p>' + steps) +
    '<div class="actions" style="margin-top:6px"><button class="ghost" id="bOpsKey">' + (st.on ? 'توليد مفتاح جديد' : 'توليد مفتاح') + '</button>' + (st.ok ? '<button class="ghost" id="bOpsCerts" title="يظهر المتدرب «متخرج» في مركز العمليات. تتم تلقائياً مع كل إصدار وكل صباح">مزامنة الشهادات الصادرة</button>' : '') + '</div><div class="hint" id="opsCertsOut"></div><div id="opsKeyOut"></div>';
  if ($('bOpsCerts')) $('bOpsCerts').onclick = async () => {
    const b = $('bOpsCerts'); busy(b, true);
    try { $('opsCertsOut').textContent = await api('adminOpsCerts', { token: SESSION.token }); } catch (e) { $('opsCertsOut').textContent = e.message; }
    busy(b, false);
  };
  $('bOpsKey').onclick = async () => {
    if (st.on && !confirm('المفتاح الجديد يُلغي القديم، ويتوقف الربط إلى أن تضعيه في Cloudflare. متابعة؟')) return;
    const b = $('bOpsKey'); busy(b, true);
    try {
      const k = await api('adminOpsToken', { token: SESSION.token });
      $('opsKeyOut').innerHTML = '<div class="tag" style="margin-top:8px">انسخيه الآن إلى Cloudflare (لن يظهر مرة أخرى):<div style="display:flex;gap:8px;margin-top:6px"><input id="opsKeyVal" dir="ltr" readonly value="' + esc(k.token) + '"><button class="ghost" id="bOpsCopy">نسخ</button></div></div>';
      $('bOpsCopy').onclick = () => { $('opsKeyVal').select(); try { navigator.clipboard.writeText(k.token); } catch (e) { document.execCommand('copy'); } $('bOpsCopy').textContent = 'نُسخ ✓'; };
    } catch (e) { alert(e.message); }
    busy(b, false);
  };
}
