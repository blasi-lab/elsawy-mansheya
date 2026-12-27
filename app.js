/* نظام إدارة السنتر — النواة: الحالة، التحميل، التنقل، الشاشة الرئيسية والقاعات */
/* globals supabase, SUPABASE_URL, SUPABASE_ANON_KEY */
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { db: { schema: 'center' } });

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const SHORT_DAYS = ['سبت', 'أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة'];

const state = {
  me: null, centre: null, rooms: [], teachers: [], groups: [], students: [],
  enrollments: [], exams: [], committees: [], cs: [], inv: [], sessions: [], attendance: [],
  loading: true, route: 'home', filter: {}
};

/* ---------- أدوات ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('en-US');
const arDate = (d) => new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
const iso = (d) => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return x.toISOString().slice(0, 10); };
const today = () => iso(new Date());
const hm = (t) => (t ? String(t).slice(0, 5) : '');
const dayIdx = (d) => (d.getDay() + 1) % 7; // 0=السبت
function toast(msg, err) {
  const el = $('#toast'); el.textContent = msg; el.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(el._t); el._t = setTimeout(() => (el.className = 'toast'), 2600);
}
function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
function barClass(p) { return p > 100 ? 'over' : p >= 95 ? 'full' : p >= 80 ? 'warn' : ''; }
function bar(a, b, label) {
  const p = pct(a, b);
  return `<div class="bar ${barClass(p)}"><i style="width:${Math.min(p, 100)}%"></i></div>` +
    (label === false ? '' : `<div class="muted" style="margin-top:4px">${num(a)} من ${num(b)} · ${p}%</div>`);
}
const roomById = (id) => state.rooms.find((r) => r.id === id);
const teacherById = (id) => state.teachers.find((t) => t.id === id);
const groupById = (id) => state.groups.find((g) => g.id === id);
const studentById = (id) => state.students.find((s) => s.id === id);

/* ---------- المودال ---------- */
function openModal(html) {
  $('#modal-card').innerHTML = html;
  $('#modal').classList.add('open');
  const first = $('#modal-card input, #modal-card select');
  if (first && window.innerWidth > 720) setTimeout(() => first.focus(), 60);
}
function closeModal() { $('#modal').classList.remove('open'); $('#modal-card').innerHTML = ''; }
$('#modal')?.addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });

/* ---------- التحميل ---------- */
async function loadAll() {
  const q = (t, cols = '*') => sb.from(t).select(cols);
  const [rooms, teachers, groups, students, enr, exams, comm, cs, inv, sess] = await Promise.all([
    q('rooms'), q('teachers'), q('group_stats'), q('students'), q('enrollments'),
    q('exams'), q('committees'), q('committee_students'), q('invigilators'),
    sb.from('sessions').select('*').eq('session_date', today())
  ]);
  const err = [rooms, teachers, groups, students, enr, exams, comm, cs, inv, sess].find((r) => r.error);
  if (err) { toast('مشكلة في تحميل البيانات: ' + err.error.message, true); return false; }
  state.rooms = rooms.data || [];
  state.teachers = teachers.data || [];
  // group_stats بيرجّع group_id — نطبّعه على id عشان باقي الكود يستخدمه
  state.groups = (groups.data || []).map((g) => ({ ...g, id: g.group_id }));
  state.students = students.data || [];
  state.enrollments = enr.data || [];
  state.exams = exams.data || [];
  state.committees = comm.data || [];
  state.cs = cs.data || [];
  state.inv = inv.data || [];
  state.sessions = sess.data || [];
  const ids = state.sessions.map((s) => s.id);
  const att = ids.length ? await sb.from('attendance').select('*').in('session_id', ids) : { data: [] };
  state.attendance = att.data || [];
  state.loading = false;
  return true;
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace('index.html'); return; }
  const prof = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (!prof.data) { document.getElementById('view').innerHTML = `<div class="card panel"><p>الحساب ده مش مربوط بأي سنتر. كلّم صاحب السنتر يضيفك.</p></div>`; return; }
  state.me = prof.data;

  // السناتر اللي الحساب عضو فيها
  const mine = await sb.rpc('my_centres');
  if (mine.error) { toast('مشكلة في تحميل السناتر: ' + mine.error.message, true); return; }
  state.centres = mine.data || [];
  const active = state.centres.find((c) => c.centre_id === prof.data.active_centre_id) || state.centres[0];
  if (!active) { document.getElementById('view').innerHTML = `<div class="card panel"><p>الحساب ده مش عضو في أي سنتر.</p></div>`; return; }
  // كل لينك بيفتح سنتره: لو النسخة ليها سنتر افتراضي والحساب عضو فيه، بننقله عليه مرة واحدة
  if (typeof BRAND !== 'undefined' && BRAND && BRAND.defaultCentre) {
    const want = state.centres.find((x) => x.name === BRAND.defaultCentre);
    const tried = sessionStorage.getItem('centre-default-tried');
    if (want && want.centre_id !== active.centre_id && !tried) {
      sessionStorage.setItem('centre-default-tried', '1');
      const sw = await sb.rpc('switch_centre', { p_centre: want.centre_id });
      if (!sw.error) { location.reload(); return; }
    }
  }
  state.role = active.role;
  state.readonly = active.role === 'viewer';
  if (state.readonly) {
    document.body.classList.add('readonly');
    const bar = document.createElement('div');
    bar.className = 'ro-banner no-print';
    bar.textContent = 'عرض فقط — مش هتقدر تعدّل';
    document.querySelector('header.topbar').after(bar);
  }
  const c = await sb.from('centres').select('*').eq('id', active.centre_id).maybeSingle();
  state.centre = c.data || { id: active.centre_id, name: active.name };
  $('#centre-name').textContent = state.centre.name || 'السنتر';
  $('#centre-sub').textContent = 'إدارة القاعات والأعداد والمراقبة';
  $('#user-chip').textContent = (state.me.full_name || '') + ' · ' + ({ owner: 'صاحب السنتر', secretary: 'سكرتارية', teacher: 'مدرس', viewer: 'عرض فقط' }[state.role] || '');

  // مبدّل السنتر: يظهر بس لو الحساب عنده أكتر من سنتر
  if (state.centres.length > 1) {
    const sel = document.createElement('select');
    sel.id = 'centre-switch';
    sel.className = 'centre-switch';
    sel.setAttribute('aria-label', 'تبديل السنتر');
    state.centres.forEach((x) => {
      const o = document.createElement('option');
      o.value = x.centre_id; o.textContent = x.name;
      if (x.centre_id === active.centre_id) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', async () => {
      sel.disabled = true;
      const r = await sb.rpc('switch_centre', { p_centre: sel.value });
      if (r.error) { toast(r.error.message, true); sel.disabled = false; return; }
      location.reload();
    });
    document.querySelector('.topbar-actions').prepend(sel);
  }
  const ok = await loadAll();
  if (!ok) return;
  renderTabs();
  route();
  window.addEventListener('hashchange', route);
}

/* ---------- التنقل ---------- */
const TABS = [
  ['home', 'الرئيسية', '⌂'], ['timetable', 'الجدول', '▤'], ['rooms', 'القاعات', '▢'],
  ['groups', 'المجموعات', '◉'], ['students', 'الطلاب', '☺'], ['attendance', 'الحضور', '✓'],
  ['exams', 'الامتحانات والمراقبة', '⚑'], ['teachers', 'المدرسين', '✎'], ['settings', 'الإعدادات', '⚙']
];
function renderTabs() {
  $('#tabs').innerHTML = TABS.map(([k, label, ico]) =>
    `<button class="tab ${state.route === k ? 'active' : ''}" data-go="${k}"><span class="ico">${ico}</span>${label}</button>`).join('');
}
function go(r) { if (location.hash !== '#/' + r) location.hash = '#/' + r; else route(); }
function route() {
  const r = (location.hash || '#/home').replace('#/', '') || 'home';
  state.route = r; renderTabs();
  const fn = { home: renderHome, timetable: renderTimetable, rooms: renderRooms, groups: renderGroups,
    students: renderStudents, attendance: renderAttendance, exams: renderExams, teachers: renderTeachers,
    settings: renderSettings }[r] || renderHome;
  window.scrollTo(0, 0);
  fn();
}

/* ---------- الرئيسية ---------- */
function renderHome() {
  const d = new Date();
  const di = dayIdx(d);
  const todays = state.groups.filter((g) => (g.days || []).includes(di));
  const seats = todays.reduce((a, g) => a + (g.enrolled || 0), 0);
  const usedRooms = new Set(todays.map((g) => g.room_id).filter(Boolean));
  const capToday = todays.reduce((a, g) => a + ((roomById(g.room_id) || {}).capacity || 0), 0);
  const alerts = buildAlerts();
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const sessionsToday = todays.map((g) => ({ g, s: toMin(g.start_time), e: toMin(g.end_time) })).sort((a, b) => a.s - b.s);

  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">لوحة اليوم</div><h1>${esc(state.centre.name || 'السنتر')}</h1>
      <div class="sub">${esc(arDate(d))}</div></div>
    <span class="date-chip">${todays.length} مجموعة النهاردة</span>
  </div>
  <div class="metrics">
    <div class="card metric"><span>حصص النهاردة</span><strong>${num(todays.length)}</strong><small>${DAYS[di]}</small></div>
    <div class="card metric"><span>طلاب متوقّعين</span><strong>${num(seats)}</strong><small>على ${num(capToday)} كرسي</small></div>
    <div class="card metric"><span>قاعات مستخدمة</span><strong>${num(usedRooms.size)}</strong><small>من ${num(state.rooms.length)} قاعة</small></div>
    <div class="card metric ${alerts.length ? 'is-alert' : ''}"><span>تنبيهات</span><strong>${num(alerts.length)}</strong><small>${alerts.length ? 'محتاجة نظرة' : 'كله تمام'}</small></div>
  </div>

  <div class="split split-wide">
    <div>
      <div class="card panel">
        <div class="panel-head"><h2>حصص النهاردة</h2><span class="muted">بالترتيب</span></div>
        ${sessionsToday.length ? `<div class="list">${sessionsToday.map(({ g, s, e }) => {
          const live = nowMin >= s && nowMin < e;
          const rm = roomById(g.room_id);
          return `<button class="row is-btn" data-act="attend" data-group="${g.id}">
            <span class="time-badge">${hm(g.start_time)}<small>${hm(g.end_time)}</small></span>
            <span class="row-main"><b>${esc(g.name)}</b>
              <small>${esc(rm ? rm.name : 'بدون قاعة')} · ${esc(g.teacher_name || 'بدون مدرس')}</small></span>
            <span class="row-side">${live ? '<span class="pill ok">شغالة دلوقتي</span>' : `<span class="pill ghost">${num(g.enrolled)} طالب</span>`}</span>
          </button>`;
        }).join('')}</div>` : `<div class="empty">مفيش حصص مجدولة النهاردة.<br>الجدول فيه ${num(state.groups.length)} مجموعة على أيام الأسبوع.</div>`}
      </div>

      <div class="card panel">
        <div class="panel-head"><h2>إشغال القاعات</h2><button class="btn btn-ghost btn-sm" data-go="rooms">كل القاعات</button></div>
        <div class="list">${state.rooms.slice(0, 6).map((r) => {
          const st = roomLoad(r.id);
          return `<div class="row"><span class="row-main"><b>${esc(r.name)}</b>
            <small>${num(st.groups)} مجموعة · أعلى مجموعة ${num(st.peak)}</small>
            ${bar(st.peak, r.capacity)}</span>
            <span class="row-side"><span class="pill ${st.peak > r.capacity ? 'danger' : 'ok'}">${num(r.capacity)} كرسي</span></span></div>`;
        }).join('') || '<div class="empty">مفيش قاعات لسه.</div>'}</div>
      </div>
    </div>

    <div>
      <div class="card panel">
        <div class="panel-head"><h2>تنبيهات</h2><span class="muted">${alerts.length ? alerts.length + ' حاجة' : 'مفيش'}</span></div>
        ${alerts.length ? `<div class="list">${alerts.slice(0, 8).map((a) => `
          <div class="row"><span class="row-main"><b>${esc(a.title)}</b><small>${esc(a.body)}</small></span>
          <span class="row-side"><span class="pill ${a.level}">${a.tag}</span></span></div>`).join('')}</div>`
        : `<div class="empty">مفيش تعارض في القاعات ولا مجموعة عدّت السعة.</div>`}
      </div>
      <div class="card panel">
        <div class="panel-head"><h2>الامتحانات القادمة</h2><button class="btn btn-ghost btn-sm" data-go="exams">الكل</button></div>
        <div class="list">${upcomingExams().map((e) => {
          const cs = state.committees.filter((c) => c.exam_id === e.id);
          const missing = cs.length === 0;
          return `<button class="row is-btn" data-act="open-exam" data-id="${e.id}">
            <span class="row-main"><b>${esc(e.title)}</b><small>${esc(arDate(new Date(e.exam_date + 'T00:00:00')))} · ${hm(e.start_time)}</small></span>
            <span class="row-side"><span class="pill ${missing ? 'warn' : 'ok'}">${missing ? 'بدون توزيع' : num(cs.length) + ' لجنة'}</span></span></button>`;
        }).join('') || '<div class="empty">مفيش امتحانات مسجلة.</div>'}</div>
      </div>
    </div>
  </div>`;
}

function toMin(t) { if (!t) return 0; const [h, m] = String(t).split(':').map(Number); return h * 60 + m; }
function roomLoad(roomId) {
  const gs = state.groups.filter((g) => g.room_id === roomId);
  return { groups: gs.length, peak: Math.max(0, ...gs.map((g) => g.enrolled || 0)) };
}
function upcomingExams() {
  return state.exams.filter((e) => e.exam_date >= today()).sort((a, b) => a.exam_date.localeCompare(b.exam_date));
}

/* ---------- التنبيهات ---------- */
function buildAlerts() {
  const out = [];
  state.groups.forEach((g) => {
    if (g.capacity && g.enrolled > g.capacity) out.push({ level: 'danger', tag: 'السعة', title: g.name, body: `فيها ${num(g.enrolled)} طالب على ${num(g.capacity)} كرسي` });
    else if (g.capacity && g.enrolled === g.capacity) out.push({ level: 'warn', tag: 'كاملة', title: g.name, body: 'المجموعة كاملة — تسجيل جديد يروح قايمة الانتظار' });
    if (!g.room_id) out.push({ level: 'warn', tag: 'قاعة', title: g.name, body: 'مفيش قاعة متحددة للمجموعة' });
    const rm = g.room_id && roomById(g.room_id);
    if (rm && g.capacity && g.capacity > rm.capacity) out.push({ level: 'danger', tag: 'سعة القاعة', title: g.name, body: `سعة المجموعة ${num(g.capacity)} أكبر من سعة ${rm.name} (${num(rm.capacity)})` });
  });
  // تعارض القاعات
  const byDay = {};
  state.groups.forEach((g) => (g.days || []).forEach((d) => {
    if (!g.room_id || !g.start_time) return;
    const k = d + '|' + g.room_id;
    (byDay[k] = byDay[k] || []).push(g);
  }));
  Object.entries(byDay).forEach(([k, gs]) => {
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const a = gs[i], b = gs[j];
      if (toMin(a.start_time) < toMin(b.end_time) && toMin(b.start_time) < toMin(a.end_time)) {
        const d = Number(k.split('|')[0]);
        out.push({ level: 'danger', tag: 'تعارض', title: `${roomById(a.room_id).name} — ${DAYS[d]}`, body: `${a.name} و${b.name} في نفس الوقت` });
      }
    }
  });
  upcomingExams().forEach((e) => {
    const cs = state.committees.filter((c) => c.exam_id === e.id);
    if (!cs.length) out.push({ level: 'warn', tag: 'مراقبة', title: e.title, body: 'الامتحان لسه من غير توزيع على لجان' });
    else {
      const noChief = cs.filter((c) => !c.chief_teacher_id).length;
      if (noChief) out.push({ level: 'warn', tag: 'مراقبة', title: e.title, body: `${num(noChief)} لجنة من غير رئيس لجنة` });
    }
  });
  return out;
}

/* ---------- القاعات ---------- */
function renderRooms() {
  const rooms = state.rooms;
  const totalCap = rooms.reduce((a, r) => a + r.capacity, 0);
  const over = rooms.filter((r) => roomLoad(r.id).peak > r.capacity).length;
  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">القاعات</div><h1>القاعات والسعة</h1><div class="sub">${rooms.length} قاعة · ${num(totalCap)} كرسي</div></div>
    <button class="btn btn-lime btn-sm" data-act="room-new">+ قاعة</button>
  </div>
  ${over ? `<div class="card panel" style="border-color:#B4402F55"><b style="font-size:12.5px;color:#B4402F">${over} قاعة فيها مجموعة أكبر من سعتها</b><div class="muted">عدّل سعة القاعة أو وزّع المجموعة على قاعة تانية.</div></div>` : ''}
  <div class="list">${rooms.map((r) => {
    const st = roomLoad(r.id);
    const p = pct(st.peak, r.capacity);
    return `<div class="card panel" style="margin-bottom:9px">
      <div style="display:flex;align-items:flex-start;gap:10px">
        <div style="flex:1;min-width:0">
          <b style="font-size:13.5px">${esc(r.name)}</b>
          <div class="muted">${esc(r.floor || 'بدون دور')} · ${num(r.capacity)} كرسي · ${num(st.groups)} مجموعة</div>
          ${bar(st.peak, r.capacity)}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">
          <span class="pill ${p > 100 ? 'danger' : p >= 95 ? 'warn' : 'ok'}">${p}% إشغال</span>
          <button class="btn btn-ghost btn-sm" data-act="room-edit" data-id="${r.id}">تعديل</button>
        </div>
      </div>
    </div>`;
  }).join('') || '<div class="empty">مفيش قاعات. ابدأ بإضافة قاعة.</div>'}</div>`;
}

/* ---------- أحداث عامة ---------- */
document.addEventListener('click', async (e) => {
  const goEl = e.target.closest('[data-go]');
  if (goEl) { go(goEl.dataset.go); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'SELECT') return;
  const act = el.dataset.act;
  if (state.readonly && WRITE_ACTS.has(act)) { toast('عرض فقط — مش هتقدر تعدّل', true); return; }
  const id = el.dataset.id;
  if (act === 'room-new') roomForm();
  else if (act === 'room-edit') roomForm(roomById(id));
  else if (act === 'attend') attendanceFor(el.dataset.group);
  else if (act === 'open-exam') { state.filter.exam = id; go('exams'); }
  else if (ACTIONS[act]) ACTIONS[act](el);
});

const ACTIONS = {};

// القوائم المنسدلة بتشتغل بـ change مش click
document.addEventListener('change', (e) => {
  const el = e.target.closest('select[data-act]');
  if (!el) return;
  if (state.readonly) { toast('عرض فقط — مش هتقدر تعدّل', true); el.blur(); return; }
  if (ACTIONS[el.dataset.act]) ACTIONS[el.dataset.act](el);
});

/* ---------- وضع العرض فقط ---------- */
const WRITE_ACTS = new Set(['room-new', 'room-edit', 'room-del', 'group-new', 'group-edit', 'group-del',
  'group-add', 'group-remove', 'student-new', 'student-edit', 'student-del', 'teacher-new', 'teacher-edit',
  'teacher-del', 'exam-new', 'exam-distribute', 'exam-del', 'att-save', 'att-all', 'att-mark', 'chief', 'wipe']);

function applyReadonly() {
  if (!state.readonly) return;
  document.querySelectorAll('#view [data-act], #modal-card [data-act]').forEach((el) => {
    if (WRITE_ACTS.has(el.dataset.act)) {
      if (el.tagName === 'SELECT') { el.disabled = true; }
      else { el.style.display = 'none'; }
    }
  });
  document.querySelectorAll('#view input, #view select, #view textarea, #modal-card input, #modal-card select, #modal-card textarea').forEach((el) => { el.disabled = true; });
  document.querySelectorAll('#view form button[type="submit"], #modal-card form button[type="submit"]').forEach((el) => { el.style.display = 'none'; });
}

new MutationObserver(() => applyReadonly()).observe(document.body, { childList: true, subtree: true });

/* ---------- نموذج القاعة ---------- */
function roomForm(r) {
  const isNew = !r;
  openModal(`
    <div class="modal-head"><h2>${isNew ? 'قاعة جديدة' : 'تعديل ' + esc(r.name)}</h2>
      <button class="modal-close" data-close>×</button></div>
    <form id="room-form" class="form-grid">
      <label class="field">اسم القاعة<input name="name" required value="${esc(r ? r.name : '')}" placeholder="قاعة ١"></label>
      <div class="form-grid two">
        <label class="field">السعة (كرسي)<input name="capacity" type="number" min="1" required value="${r ? r.capacity : 30}"></label>
        <label class="field">الدور<input name="floor" value="${esc(r ? r.floor || '' : '')}" placeholder="الدور الأول"></label>
      </div>
      <label class="field">ملاحظات<input name="notes" value="${esc(r ? r.notes || '' : '')}" placeholder="سبورة، تكييف…"></label>
      <div class="modal-actions">
        <button class="btn" type="submit">حفظ</button>
        ${isNew ? '' : '<button class="btn btn-danger" type="button" data-act="room-del" data-id="' + r.id + '">حذف</button>'}
      </div>
    </form>`);
  $('#room-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target).entries());
    const row = { name: f.name.trim(), capacity: Number(f.capacity), floor: f.floor.trim() || null, notes: f.notes.trim() || null };
    const res = isNew ? await sb.from('rooms').insert(row) : await sb.from('rooms').update(row).eq('id', r.id);
    if (res.error) return toast(res.error.message, true);
    closeModal(); await loadAll(); renderRooms(); toast('اتحفظت');
  });
}

ACTIONS['room-del'] = async (el) => {
  if (!confirm('تحذف القاعة؟ المجموعات هتفضل من غير قاعة.')) return;
  const { error } = await sb.from('rooms').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  closeModal(); await loadAll(); renderRooms(); toast('اتحذفت');
};

document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(); });

/* boot() بيتنادى من آخر ملف الشاشات بعد ما كل الدوال تتحمّل */
