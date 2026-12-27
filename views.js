/* نظام إدارة السنتر — الجدول، المجموعات، الطلاب، الحضور */
/* globals state, sb, $, $$, esc, num, arDate, today, hm, DAYS, SHORT_DAYS, dayIdx, toMin, go, toast, openModal, closeModal, bar, pct, barClass, roomById, teacherById, groupById, studentById, loadAll, ACTIONS, renderTabs */

/* ============================ الجدول ============================ */
state.ttDay = state.ttDay == null ? dayIdx(new Date()) : state.ttDay;

function renderTimetable() {
  const d = state.ttDay;
  const gs = state.groups.filter((g) => (g.days || []).includes(d));
  const rooms = state.rooms.filter((r) => gs.some((g) => g.room_id === r.id));
  const noRoom = gs.filter((g) => !g.room_id);
  const clashes = new Set();
  rooms.forEach((r) => {
    const list = gs.filter((g) => g.room_id === r.id).sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
    list.forEach((g, i) => list.slice(i + 1).forEach((h) => {
      if (toMin(g.start_time) < toMin(h.end_time) && toMin(h.start_time) < toMin(g.end_time)) { clashes.add(g.id); clashes.add(h.id); }
    }));
  });

  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">الجدول الأسبوعي</div><h1>${DAYS[d]}</h1>
      <div class="sub">${gs.length} مجموعة · ${rooms.length} قاعة مستخدمة</div></div>
    <button class="btn btn-lime btn-sm" data-act="group-new">+ مجموعة</button>
  </div>
  <div class="chips">${DAYS.map((n, i) => `<button class="chip ${i === d ? 'on' : ''}" data-act="tt-day" data-i="${i}">${SHORT_DAYS[i]}</button>`).join('')}</div>

  ${gs.length ? `<div class="split">
    ${rooms.map((r) => {
      const list = gs.filter((g) => g.room_id === r.id).sort((a, b) => toMin(a.start_time) - toMin(b.start_time));
      const peak = Math.max(...list.map((g) => g.enrolled || 0));
      return `<div class="card panel">
        <div class="panel-head"><h2>${esc(r.name)}</h2><span class="pill ${peak > r.capacity ? 'danger' : 'ghost'}">${num(peak)} من ${num(r.capacity)}</span></div>
        <div class="tt">${list.map((g) => `
          <div class="tt-slot ${clashes.has(g.id) ? 'clash' : ''}">
            <span class="t">${hm(g.start_time)}</span>
            <span class="n">${esc(g.name)}${clashes.has(g.id) ? ' ⚠ تعارض' : ''}</span>
            <span class="muted">${num(g.enrolled)}</span>
          </div>`).join('')}</div>
      </div>`;
    }).join('')}
    ${noRoom.length ? `<div class="card panel"><div class="panel-head"><h2>من غير قاعة</h2></div>
      <div class="tt">${noRoom.map((g) => `<div class="tt-slot clash"><span class="t">${hm(g.start_time) || '—'}</span><span class="n">${esc(g.name)}</span></div>`).join('')}</div></div>` : ''}
  </div>` : `<div class="card panel"><div class="empty">مفيش حصص يوم ${DAYS[d]}.<br>غيّر اليوم من الشرائح فوق.</div></div>`}`;
}

ACTIONS['tt-day'] = (el) => { state.ttDay = Number(el.dataset.i); renderTimetable(); };

/* ============================ المجموعات ============================ */
function renderGroups() {
  const f = state.filter.groupStage || 'الكل';
  const list = state.groups.filter((g) => f === 'الكل' || g.stage === f)
    .sort((a, b) => (a.stage || '').localeCompare(b.stage || '') || (a.grade || '').localeCompare(b.grade || ''));
  const totalSeats = state.groups.reduce((a, g) => a + (g.enrolled || 0), 0);
  const over = state.groups.filter((g) => g.capacity && g.enrolled > g.capacity).length;
  const waiting = state.enrollments.filter((e) => e.status === 'انتظار').length;

  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">المجموعات</div><h1>المجموعات والأعداد</h1>
      <div class="sub">${state.groups.length} مجموعة · ${num(totalSeats)} طالب مسجّل${waiting ? ' · ' + num(waiting) + ' في الانتظار' : ''}</div></div>
    <button class="btn btn-lime btn-sm" data-act="group-new">+ مجموعة</button>
  </div>
  ${over ? `<div class="card panel" style="border-color:#B4402F55"><b style="font-size:12.5px;color:#B4402F">${over} مجموعة عدّت السعة</b><div class="muted">شوف التنبيهات في الرئيسية.</div></div>` : ''}
  <div class="chips">
    ${['الكل', 'إعدادي', 'ثانوي'].map((s) => `<button class="chip ${f === s ? 'on' : ''}" data-act="g-filter" data-s="${s}">${s}</button>`).join('')}
  </div>
  <div class="list">${list.map((g) => {
    const p = g.capacity ? pct(g.enrolled, g.capacity) : 0;
    const days = (g.days || []).map((i) => SHORT_DAYS[i]).join(' · ');
    return `<div class="card panel" style="margin-bottom:9px">
      <div style="display:flex;gap:8px;align-items:flex-start">
        <div style="flex:1;min-width:0">
          <b style="font-size:13.5px">${esc(g.name)}</b>
          <div class="muted">${esc(g.grade || '')} · ${esc(g.subject || '')} · ${esc(g.teacher_name || 'بدون مدرس')}</div>
          <div class="muted">${esc(g.room_name || 'بدون قاعة')} · ${esc(days || 'بدون أيام')}${g.start_time ? ' · ' + hm(g.start_time) + '–' + hm(g.end_time) : ''}</div>
          ${g.monthly_price != null ? `<div class="muted"><b style="color:#33501F">${num(g.monthly_price)} ${esc((state.centre && state.centre.currency) || 'ج.م')}</b> في الشهر</div>` : '<div class="muted">مفيش سعر شهري متحدد</div>'}
          ${g.capacity ? bar(g.enrolled, g.capacity) : `<div class="muted" style="margin-top:4px">${num(g.enrolled)} طالب · السعة مش محددة</div>`}
        </div>
        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">
          <span class="pill ${p > 100 ? 'danger' : p >= 95 ? 'warn' : 'ok'}">${num(g.enrolled)} من ${num(g.capacity || '—')}</span>
          ${g.waiting ? `<span class="pill warn">${num(g.waiting)} انتظار</span>` : ''}
          <button class="btn btn-ghost btn-sm" data-act="group-open" data-id="${g.id}">إدارة</button>
        </div>
      </div>
    </div>`;
  }).join('') || '<div class="empty">مفيش مجموعات في القسم ده.</div>'}</div>`;
}

ACTIONS['g-filter'] = (el) => { state.filter.groupStage = el.dataset.s; renderGroups(); };

function groupForm(g) {
  const isNew = !g;
  const gd = (g && g.days) || [];
  openModal(`
    <div class="modal-head"><h2>${isNew ? 'مجموعة جديدة' : 'تعديل المجموعة'}</h2><button class="modal-close" data-close>×</button></div>
    <form id="group-form" class="form-grid">
      <label class="field">اسم المجموعة<input name="name" required value="${esc(g ? g.name : '')}" placeholder="أولى ثانوي — أحياء (أ)"></label>
      <div class="form-grid two">
        <label class="field">المرحلة<select name="stage"><option ${g && g.stage === 'إعدادي' ? 'selected' : ''}>إعدادي</option><option ${!g || g.stage === 'ثانوي' ? 'selected' : ''}>ثانوي</option></select></label>
        <label class="field">الصف<input name="grade" value="${esc(g ? g.grade || '' : '')}" placeholder="أولى ثانوي"></label>
      </div>
      <div class="form-grid two">
        <label class="field">المادة<input name="subject" value="${esc(g ? g.subject || '' : '')}" placeholder="أحياء"></label>
        <label class="field">سعر شهري (بالشهر)<input name="monthly_price" type="number" min="0" step="1" value="${g && g.monthly_price != null ? g.monthly_price : ''}" placeholder="400"></label>
      </div>
      <div class="form-grid two">
        <label class="field">المدرس<select name="teacher_id"><option value="">بدون</option>${state.teachers.map((t) => `<option value="${t.id}" ${g && g.teacher_id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
        <label class="field">القاعة<select name="room_id"><option value="">بدون</option>${state.rooms.map((r) => `<option value="${r.id}" ${g && g.room_id === r.id ? 'selected' : ''}>${esc(r.name)} (${num(r.capacity)})</option>`).join('')}</select></label>
      </div>
      <div class="field">الأيام<div class="days-picker">${SHORT_DAYS.map((d, i) => `<button type="button" class="day-btn ${gd.includes(i) ? 'on' : ''}" data-day="${i}">${d}</button>`).join('')}</div></div>
      <div class="form-grid two">
        <label class="field">من<input name="start_time" type="time" value="${g && g.start_time ? hm(g.start_time) : '16:00'}"></label>
        <label class="field">إلى<input name="end_time" type="time" value="${g && g.end_time ? hm(g.end_time) : '18:00'}"></label>
      </div>
      <label class="field">أقصى عدد<input name="capacity" type="number" min="1" value="${g && g.capacity ? g.capacity : 30}"><span class="hint">ده اللي بيحدد التنبيه لما المجموعة تتملي.</span></label>
      <div class="modal-actions"><button class="btn" type="submit">حفظ</button>
        ${isNew ? '' : `<button class="btn btn-danger" type="button" data-act="group-del" data-id="${g.id}">حذف</button>`}</div>
    </form>`);
  $$('#group-form .day-btn').forEach((b) => b.addEventListener('click', () => b.classList.toggle('on')));
  $('#group-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target).entries());
    const row = {
      name: f.name.trim(), stage: f.stage, grade: f.grade.trim() || null, subject: f.subject.trim() || null,
      teacher_id: f.teacher_id || null, room_id: f.room_id || null,
      days: $$('#group-form .day-btn.on').map((b) => Number(b.dataset.day)),
      start_time: f.start_time || null, end_time: f.end_time || null,
      capacity: f.capacity ? Number(f.capacity) : null, monthly_price: f.monthly_price ? Number(f.monthly_price) : null
    };
    const res = isNew ? await sb.from('groups').insert(row) : await sb.from('groups').update(row).eq('id', g.id);
    if (res.error) return toast(res.error.message, true);
    closeModal(); await loadAll(); renderGroups(); toast('اتحفظت');
  });
}

ACTIONS['group-del'] = async (el) => {
  if (!confirm('تحذف المجموعة؟ التسجيلات والحضور بتاعها هيتمسحوا.')) return;
  const { error } = await sb.from('groups').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  closeModal(); await loadAll(); renderGroups(); toast('اتحذفت');
};

/* ---------- إدارة مجموعة: طلابها ---------- */
ACTIONS['group-open'] = (el) => groupSheet(el.dataset.id);

function groupSheet(id) {
  const g = groupById(id);
  const rows = state.enrollments.filter((e) => e.group_id === id);
  const enrolled = rows.filter((r) => r.status === 'مسجل');
  const waiting = rows.filter((r) => r.status === 'انتظار');
  const inGroup = new Set(rows.map((r) => r.student_id));
  const candidates = state.students.filter((s) => !inGroup.has(s.id));
  openModal(`
    <div class="modal-head"><h2>${esc(g.name)}</h2><button class="modal-close" data-close>×</button></div>
    <div class="muted" style="margin-bottom:8px">${num(enrolled.length)} مسجّل${g.capacity ? ' من ' + num(g.capacity) : ''}${waiting.length ? ' · ' + num(waiting.length) + ' في الانتظار' : ''}</div>
    ${g.capacity ? bar(enrolled.length, g.capacity) : ''}
    <div class="panel-head" style="margin-top:14px"><h2 style="font-size:13px">أضف طالب</h2></div>
    <div style="display:flex;gap:6px">
      <select id="add-student" class="field" style="flex:1;border:1px solid rgba(28,36,19,.14);border-radius:11px;padding:9px">
        <option value="">اختار طالب…</option>
        ${candidates.map((s) => `<option value="${s.id}">${esc(s.name)} — ${esc(s.grade || '')}</option>`).join('')}
      </select>
      <button class="btn btn-sm" data-act="group-add" data-id="${g.id}">إضافة</button>
    </div>
    <div class="list" style="margin-top:14px;max-height:42vh;overflow:auto">
      ${enrolled.map((r) => { const s = studentById(r.student_id); return s ? `<div class="row"><span class="row-main"><b>${esc(s.name)}</b><small>${esc(s.grade || '')} · ${esc(s.code || '')}</small></span>
        <span class="row-side"><button class="btn btn-ghost btn-sm" data-act="group-remove" data-id="${r.id}">شيل</button></span></div>` : ''; }).join('')}
      ${waiting.length ? `<div class="muted" style="margin-top:8px">قايمة الانتظار</div>` : ''}
      ${waiting.map((r) => { const s = studentById(r.student_id); return s ? `<div class="row"><span class="row-main"><b>${esc(s.name)}</b><small>مستني مكان</small></span>
        <span class="row-side"><span class="pill warn">انتظار</span></span></div>` : ''; }).join('')}
    </div>
    <div class="modal-actions"><button class="btn btn-ghost" data-act="group-edit" data-id="${g.id}">تعديل بيانات المجموعة</button></div>`);
}

ACTIONS['group-edit'] = (el) => groupForm(groupById(el.dataset.id));

ACTIONS['group-add'] = async (el) => {
  const sel = $('#add-student'); const sid = sel.value;
  if (!sid) return toast('اختار طالب الأول', true);
  const g = groupById(el.dataset.id);
  const count = state.enrollments.filter((e) => e.group_id === g.id && e.status === 'مسجل').length;
  const status = g.capacity && count >= g.capacity ? 'انتظار' : 'مسجل';
  const { error } = await sb.from('enrollments').insert({ student_id: sid, group_id: g.id, status });
  if (error) return toast(error.message, true);
  await loadAll(); groupSheet(g.id);
  toast(status === 'انتظار' ? 'المجموعة كاملة — راح لقايمة الانتظار' : 'اتضاف');
};

ACTIONS['group-remove'] = async (el) => {
  const { error } = await sb.from('enrollments').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  await loadAll();
  closeModal(); renderGroups(); toast('اتشال من المجموعة');
};

ACTIONS['group-new'] = () => groupForm(null);

/* ============================ الطلاب ============================ */
state.q = '';
function renderStudents() {
  const q = (state.q || '').trim();
  const list = state.students.filter((s) => !q || s.name.includes(q) || (s.phone || '').includes(q) || (s.code || '').includes(q));
  const counts = {};
  state.enrollments.filter((e) => e.status === 'مسجل').forEach((e) => { counts[e.student_id] = (counts[e.student_id] || 0) + 1; });
  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">الطلاب</div><h1>الطلاب</h1><div class="sub">${num(state.students.length)} طالب</div></div>
    <button class="btn btn-lime btn-sm" data-act="student-new">+ طالب</button>
  </div>
  <div class="search-box"><input id="student-q" placeholder="دوّر بالاسم أو الموبايل أو الكود" value="${esc(q)}"></div>
  <div class="list">${list.slice(0, 200).map((s) => `
    <div class="row"><span class="row-main"><b>${esc(s.name)}</b>
      <small>${esc(s.grade || '')} · ${esc(s.code || '')} · ${num(counts[s.id] || 0)} مجموعة</small></span>
      <span class="row-side"><button class="btn btn-ghost btn-sm" data-act="student-edit" data-id="${s.id}">تعديل</button></span></div>`).join('')
    || '<div class="empty">مفيش طلاب مطابقين.</div>'}</div>`;
  const inp = $('#student-q');
  if (inp) { inp.addEventListener('input', () => { state.q = inp.value; const p = inp.selectionStart; renderStudents(); const n = $('#student-q'); n.focus(); n.setSelectionRange(p, p); }); }
}

function studentForm(s) {
  const isNew = !s;
  openModal(`
    <div class="modal-head"><h2>${isNew ? 'طالب جديد' : 'تعديل الطالب'}</h2><button class="modal-close" data-close>×</button></div>
    <form id="student-form" class="form-grid">
      <label class="field">الاسم<input name="name" required value="${esc(s ? s.name : '')}"></label>
      <div class="form-grid two">
        <label class="field">موبايل الطالب<input name="phone" value="${esc(s ? s.phone || '' : '')}" placeholder="01xxxxxxxxx"></label>
        <label class="field">موبايل ولي الأمر<input name="parent_phone" value="${esc(s ? s.parent_phone || '' : '')}" placeholder="01xxxxxxxxx"></label>
      </div>
      <div class="form-grid two">
        <label class="field">المرحلة<select name="stage"><option value="">—</option><option ${s && s.stage === 'إعدادي' ? 'selected' : ''}>إعدادي</option><option ${s && s.stage === 'ثانوي' ? 'selected' : ''}>ثانوي</option></select></label>
        <label class="field">الصف<input name="grade" value="${esc(s ? s.grade || '' : '')}" placeholder="تانية ثانوي"></label>
      </div>
      <label class="field">ملاحظات<input name="notes" value="${esc(s ? s.notes || '' : '')}"></label>
      <div class="modal-actions"><button class="btn" type="submit">حفظ</button>
        ${isNew ? '' : `<button class="btn btn-danger" type="button" data-act="student-del" data-id="${s.id}">حذف</button>`}</div>
    </form>`);
  $('#student-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target).entries());
    const row = { name: f.name.trim(), phone: f.phone.trim() || null, parent_phone: f.parent_phone.trim() || null, stage: f.stage || null, grade: f.grade.trim() || null, notes: f.notes.trim() || null };
    if (isNew) row.code = 'S-' + String(Date.now()).slice(-6);
    const res = isNew ? await sb.from('students').insert(row) : await sb.from('students').update(row).eq('id', s.id);
    if (res.error) return toast(res.error.message, true);
    closeModal(); await loadAll(); renderStudents(); toast('اتحفظ');
  });
}
ACTIONS['student-new'] = () => studentForm(null);
ACTIONS['student-edit'] = (el) => studentForm(studentById(el.dataset.id));
ACTIONS['student-del'] = async (el) => {
  if (!confirm('تحذف الطالب وكل تسجيلاته؟')) return;
  const { error } = await sb.from('students').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  closeModal(); await loadAll(); renderStudents(); toast('اتحذف');
};

/* ============================ الحضور ============================ */
function renderAttendance() {
  const d = dayIdx(new Date());
  const todays = state.groups.filter((g) => (g.days || []).includes(d));
  const sess = state.sessions;
  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">الحضور</div><h1>تحضير النهاردة</h1><div class="sub">${esc(arDate(new Date()))}</div></div>
  </div>
  <div class="card panel">
    <div class="panel-head"><h2>حصص ${DAYS[d]}</h2><span class="muted">${todays.length} حصة</span></div>
    <div class="list">${todays.map((g) => {
      const s = sess.find((x) => x.group_id === g.id);
      const marked = s ? state.attendance.filter((a) => a.session_id === s.id).length : 0;
      return `<button class="row is-btn" data-act="attend" data-group="${g.id}">
        <span class="time-badge">${hm(g.start_time)}<small>${hm(g.end_time)}</small></span>
        <span class="row-main"><b>${esc(g.name)}</b><small>${esc(g.room_name || 'بدون قاعة')} · ${num(g.enrolled)} طالب</small></span>
        <span class="row-side">${marked ? `<span class="pill ok">${num(marked)} متحضّر</span>` : '<span class="pill ghost">لسه</span>'}</span></button>`;
    }).join('') || '<div class="empty">مفيش حصص النهاردة.</div>'}</div>
  </div>`;
}

async function attendanceFor(groupId, dateStr) {
  const date = dateStr || today();
  const g = groupById(groupId);
  if (!g) return;
  const rpc = await sb.rpc('ensure_session', { p_group_id: groupId, p_date: date });
  if (rpc.error) return toast(rpc.error.message, true);
  const sessionId = rpc.data;
  const [enr, att] = await Promise.all([
    sb.from('enrollments').select('*').eq('group_id', groupId).eq('status', 'مسجل'),
    sb.from('attendance').select('*').eq('session_id', sessionId)
  ]);
  if (enr.error) return toast(enr.error.message, true);
  const students = (enr.data || []).map((e) => studentById(e.student_id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const marks = {};
  (att.data || []).forEach((a) => { marks[a.student_id] = a.status; });
  const existing = (att.data || []).length > 0;
  students.forEach((s) => { if (!marks[s.id]) marks[s.id] = null; });

  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">تحضير</div><h1>${esc(g.name)}</h1>
      <div class="sub">${esc(arDate(new Date(date + 'T00:00:00')))} · ${esc(g.room_name || 'بدون قاعة')} · ${num(students.length)} طالب</div></div>
    <button class="btn btn-ghost btn-sm" data-act="att-back">رجوع</button>
  </div>
  <div class="card panel">
    <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap">
      <button class="btn btn-sm" data-act="att-all" data-s="حاضر">الكل حاضر</button>
      <button class="btn btn-ghost btn-sm" data-act="att-all" data-s="غائب">الكل غايب</button>
      <span class="muted" style="align-self:center;margin-inline-start:auto" id="att-count"></span>
    </div>
    <div class="list" id="att-list">${students.map((s) => state.readonly ? `
      <div class="att-row" data-sid="${s.id}">
        <span class="nm">${esc(s.name)}</span>
        <span class="pill ${marks[s.id] === 'غائب' ? 'danger' : marks[s.id] === 'متأخر' ? 'warn' : 'ok'}">${esc(marks[s.id] || '—')}</span>
      </div>` : `
      <div class="att-row" data-sid="${s.id}">
        <span class="nm">${esc(s.name)}</span>
        <span class="att-btns">${['حاضر', 'غائب', 'متأخر', 'بعذر'].map((st) => `<button class="att-b ${marks[s.id] === st ? 'on' : ''}" data-s="${st}" data-act="att-mark" data-sid="${s.id}">${st}</button>`).join('')}</span>
      </div>`).join('') || '<div class="empty">مفيش طلاب مسجلين في المجموعة.</div>'}</div>
    ${state.readonly ? '' : `<div class="modal-actions"><button class="btn btn-full" data-act="att-save" data-session="${sessionId}" data-group="${g.id}">حفظ التحضير</button></div>`}
  </div>`;

  state.attSession = { sessionId, groupId, date, marks, students };
  updateAttCount();
  window.scrollTo(0, 0);
}

function updateAttCount() {
  const m = state.attSession ? state.attSession.marks : {};
  const vals = Object.values(m);
  const present = vals.filter((v) => v === 'حاضر').length;
  const absent = vals.filter((v) => v === 'غائب').length;
  const late = vals.filter((v) => v === 'متأخر').length;
  const exc = vals.filter((v) => v === 'بعذر').length;
  const none = vals.filter((v) => !v).length;
  const el = $('#att-count');
  if (el) el.textContent = `حاضر ${present} · غايب ${absent} · متأخر ${late} · بعذر ${exc}` + (none ? ` · لسه ${none}` : '');
}

ACTIONS['att-mark'] = (el) => {
  const sid = el.dataset.sid;
  state.attSession.marks[sid] = el.dataset.s;
  const row = el.closest('.att-row');
  row.querySelectorAll('.att-b').forEach((b) => b.classList.toggle('on', b.dataset.s === el.dataset.s));
  updateAttCount();
};
ACTIONS['att-all'] = (el) => {
  const st = el.dataset.s;
  state.attSession.students.forEach((s) => { state.attSession.marks[s.id] = st; });
  $$('#att-list .att-row').forEach((row) => {
    row.querySelectorAll('.att-b').forEach((b) => b.classList.toggle('on', b.dataset.s === st));
  });
  updateAttCount();
};
ACTIONS['att-save'] = async (el) => {
  const { sessionId, marks, students } = state.attSession;
  const rows = students.filter((s) => marks[s.id]).map((s) => ({ session_id: sessionId, student_id: s.id, status: marks[s.id] }));
  if (!rows.length) return toast('لسه محددتش حد', true);
  const { error } = await sb.from('attendance').upsert(rows, { onConflict: 'session_id,student_id' });
  if (error) return toast(error.message, true);
  const upd = await sb.from('sessions').update({ status: 'اتعقدت' }).eq('id', sessionId);
  if (upd.error) toast(upd.error.message, true);
  await loadAll(); toast('التحضير اتحفظ');
};
ACTIONS['att-back'] = () => go('attendance');
