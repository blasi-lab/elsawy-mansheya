/* نظام إدارة السنتر — الامتحانات والمراقبة، المدرسين، الإعدادات، الطباعة */
/* globals state, sb, $, $$, esc, num, arDate, today, hm, DAYS, toast, openModal, closeModal, go, groupById, roomById, teacherById, studentById, loadAll, ACTIONS, renderTabs */

/* ============================ الامتحانات ============================ */
function renderExams() {
  if (state.filter.exam) return renderExamDetail(state.filter.exam);
  const list = state.exams.slice().sort((a, b) => b.exam_date.localeCompare(a.exam_date));
  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">الامتحانات والمراقبة</div><h1>الامتحانات</h1>
      <div class="sub">${num(state.exams.length)} امتحان · ${num(state.committees.length)} لجنة</div></div>
    <button class="btn btn-lime btn-sm" data-act="exam-new">+ امتحان</button>
  </div>
  <div class="list">${list.map((e) => {
    const cs = state.committees.filter((c) => c.exam_id === e.id);
    const studs = state.cs.filter((r) => cs.some((c) => c.id === r.committee_id)).length;
    const future = e.exam_date >= today();
    return `<button class="row is-btn" data-act="exam-open" data-id="${e.id}">
      <span class="row-main"><b>${esc(e.title)}</b>
        <small>${esc(arDate(new Date(e.exam_date + 'T00:00:00')))} · ${hm(e.start_time)}–${hm(e.end_time)} · ${num((e.group_ids || []).length)} مجموعة</small></span>
      <span class="row-side">
        ${cs.length ? `<span class="pill ok">${num(cs.length)} لجنة</span><span class="pill ghost">${num(studs)} طالب</span>` : `<span class="pill warn">لسه من غير توزيع</span>`}
        ${future ? '' : '<span class="pill ghost">خلص</span>'}
      </span></button>`;
  }).join('') || '<div class="empty">مفيش امتحانات. اعمل امتحان الأول وحدد مجموعاته، وبعدها وزّع اللجان.</div>'}</div>`;
}

ACTIONS['exam-new'] = () => examForm();
ACTIONS['exam-open'] = (el) => { state.filter.exam = el.dataset.id; renderExams(); };
ACTIONS['exam-back'] = () => { state.filter.exam = null; renderExams(); };

function examForm() {
  openModal(`
    <div class="modal-head"><h2>امتحان جديد</h2><button class="modal-close" data-close>×</button></div>
    <form id="exam-form" class="form-grid">
      <label class="field">اسم الامتحان<input name="title" required placeholder="امتحان نصف الترم — أحياء أولى ثانوي"></label>
      <div class="form-grid two">
        <label class="field">التاريخ<input name="exam_date" type="date" required value="${today()}"></label>
        <label class="field">من<input name="start_time" type="time" value="10:00"></label>
      </div>
      <div class="form-grid two">
        <label class="field">إلى<input name="end_time" type="time" value="12:00"></label>
        <label class="field">ملاحظات<input name="notes" placeholder="ورقة واحدة، بدون آلة حاسبة…"></label>
      </div>
      <div class="field">المجموعات اللي بتدخل الامتحان
        <div class="list" style="max-height:34vh;overflow:auto;margin-top:4px">
          ${state.groups.map((g) => `<label class="row" style="cursor:pointer">
            <input type="checkbox" name="groups" value="${g.id}" style="width:auto">
            <span class="row-main"><b>${esc(g.name)}</b><small>${num(g.enrolled)} طالب · ${esc(g.room_name || 'بدون قاعة')}</small></span></label>`).join('')}
        </div>
      </div>
      <div class="modal-actions"><button class="btn" type="submit">حفظ</button></div>
    </form>`);
  $('#exam-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const gids = f.getAll('groups');
    if (!gids.length) return toast('اختار مجموعة واحدة على الأقل', true);
    const row = {
      title: String(f.get('title')).trim(), exam_date: f.get('exam_date'),
      start_time: f.get('start_time') || null, end_time: f.get('end_time') || null,
      notes: String(f.get('notes') || '').trim() || null, group_ids: gids
    };
    const { data, error } = await sb.from('exams').insert(row).select().single();
    if (error) return toast(error.message, true);
    closeModal(); await loadAll(); state.filter.exam = data.id; renderExams(); toast('اتعمل الامتحان — وزّع اللجان دلوقتي');
  });
}

/* ---------- تفاصيل الامتحان ---------- */
function renderExamDetail(examId) {
  const e = state.exams.find((x) => x.id === examId);
  if (!e) { state.filter.exam = null; return renderExams(); }
  const cs = state.committees.filter((c) => c.exam_id === e.id);
  const examStudents = examStudentIds(e);
  const seated = new Set(state.cs.filter((r) => cs.some((c) => c.id === r.committee_id)).map((r) => r.student_id));
  const notSeated = examStudents.filter((id) => !seated.has(id));
  const duty = cs.map((c) => ({ c, inv: state.inv.filter((i) => i.committee_id === c.id) }));
  const doubleBooked = {};
  duty.forEach(({ inv }) => inv.forEach((i) => { doubleBooked[i.teacher_id] = (doubleBooked[i.teacher_id] || 0) + 1; }));
  const doubles = Object.entries(doubleBooked).filter(([, n]) => n > 1);

  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">امتحان</div><h1>${esc(e.title)}</h1>
      <div class="sub">${esc(arDate(new Date(e.exam_date + 'T00:00:00')))} · ${hm(e.start_time)}–${hm(e.end_time)} · ${num(examStudents.length)} طالب</div></div>
    <button class="btn btn-ghost btn-sm" data-act="exam-back">رجوع</button>
  </div>

  <div class="metrics">
    <div class="card metric"><span>طلاب الامتحان</span><strong>${num(examStudents.length)}</strong><small>${num((e.group_ids || []).length)} مجموعة</small></div>
    <div class="card metric"><span>اللجان</span><strong>${num(cs.length)}</strong><small>${num(seated.size)} طالب موزّع</small></div>
    <div class="card metric ${notSeated.length ? 'is-alert' : ''}"><span>لسه من غير لجنة</span><strong>${num(notSeated.length)}</strong><small>${notSeated.length ? 'محتاجين توزيع' : 'كله موزّع'}</small></div>
    <div class="card metric ${doubles.length ? 'is-warn' : ''}"><span>مراقب في لجنتين</span><strong>${num(doubles.length)}</strong><small>${doubles.length ? 'تعارض في المراقبة' : 'مفيش تعارض'}</small></div>
  </div>

  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
    <button class="btn btn-sm" data-act="exam-distribute" data-id="${e.id}">${cs.length ? 'إعادة التوزيع' : 'وزّع على اللجان'}</button>
    ${cs.length ? `<button class="btn btn-ghost btn-sm" data-act="exam-print-duty" data-id="${e.id}">طباعة كشف المراقبة</button>
      <button class="btn btn-ghost btn-sm" data-act="exam-print-all" data-id="${e.id}">طباعة كشوف اللجان</button>` : ''}
    <button class="btn btn-danger btn-sm" data-act="exam-del" data-id="${e.id}" style="margin-inline-start:auto">حذف الامتحان</button>
  </div>

  ${cs.length ? `<div class="split">${duty.map(({ c, inv }) => {
    const studs = state.cs.filter((r) => r.committee_id === c.id).length;
    const room = roomById(c.room_id);
    const chief = inv.find((i) => i.role === 'رئيس لجنة');
    const sups = inv.filter((i) => i.role !== 'رئيس لجنة');
    return `<div class="card panel">
      <div class="panel-head"><h2>${esc(c.name || (room && room.name) || 'لجنة')}</h2>
        <span class="pill ${studs > (c.capacity || 0) ? 'danger' : 'ok'}">${num(studs)} من ${num(c.capacity || 0)}</span></div>
      <div class="field" style="margin-bottom:8px">رئيس اللجنة
        <select data-act="chief" data-cid="${c.id}">
          <option value="">— مش محدد —</option>
          ${state.teachers.map((t) => `<option value="${t.id}" ${chief && chief.teacher_id === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
        </select></div>
      <div class="muted">المراقبين: ${sups.length ? sups.map((i) => esc((teacherById(i.teacher_id) || {}).name || '')).join(' · ') : 'مفيش'}</div>
      <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-act="exam-print-committee" data-id="${c.id}">كشف اللجنة</button></div>
    </div>`;
  }).join('')}</div>` : `<div class="card panel"><div class="empty">الامتحان لسه من غير لجان.<br>اضغط «وزّع على اللجان» والنظام هيقسّم الطلاب على القاعات حسب سعتها، ويحدد رئيس لجنة ومراقبين.</div></div>`}

  ${doubles.length ? `<div class="card panel" style="border-color:#A9720F55;margin-top:12px">
    <b style="font-size:12.5px;color:#A9720F">مراقبين متكررين</b>
    <div class="muted">${doubles.map(([tid]) => esc((teacherById(tid) || {}).name || '')).join(' · ')} — كل واحد في أكتر من لجنة. عدّل التوزيع يدوي من الكروت فوق.</div></div>` : ''}
  `;
}

function examStudentIds(e) {
  const gids = e.group_ids || [];
  const set = new Set();
  state.enrollments.filter((x) => gids.includes(x.group_id) && x.status === 'مسجل').forEach((x) => set.add(x.student_id));
  return Array.from(set);
}

/* ---------- التوزيع التلقائي ---------- */
ACTIONS['exam-distribute'] = async (el) => {
  const e = state.exams.find((x) => x.id === el.dataset.id);
  const old = state.committees.filter((c) => c.exam_id === e.id);
  if (old.length && !confirm('في توزيع موجود بالفعل. نمسحه ونعيد التوزيع من الأول؟')) return;
  const studentIds = examStudentIds(e).map((id) => studentById(id)).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  if (!studentIds.length) return toast('مفيش طلاب مسجلين في مجموعات الامتحان', true);
  const rooms = state.rooms.filter((r) => r.active !== false).slice().sort((a, b) => b.capacity - a.capacity);
  if (!rooms.length) return toast('مفيش قاعات — ضيف قاعة الأول', true);

  if (old.length) {
    const del = await sb.from('committees').delete().eq('exam_id', e.id);
    if (del.error) return toast(del.error.message, true);
  }

  // توزيع الطلاب: أصغر قاعة تكفي العدد كله، ولو مفيش، نكمّل في أكبر قاعة
  const roomsAsc = state.rooms.filter((r) => r.active !== false).slice().sort((a, b) => a.capacity - b.capacity);
  const biggest = roomsAsc[roomsAsc.length - 1];
  let remaining = studentIds.slice();
  const plan = [];
  while (remaining.length && roomsAsc.length) {
    const fit = roomsAsc.find((r) => r.capacity >= remaining.length);
    if (fit) { plan.push({ room: fit, students: remaining }); remaining = []; }
    else { plan.push({ room: biggest, students: remaining.slice(0, biggest.capacity) }); remaining = remaining.slice(biggest.capacity); }
  }
  const left = remaining;

  const teachers = state.teachers.slice();
  const used = new Set();
  const pick = () => { const t = teachers.find((x) => !used.has(x.id)); if (t) used.add(t.id); return t; };

  for (const p of plan) {
    const { data: c, error } = await sb.from('committees')
      .insert({ exam_id: e.id, room_id: p.room.id, name: p.room.name, capacity: p.room.capacity })
      .select().single();
    if (error) return toast(error.message, true);
    const rows = p.students.map((s) => ({ committee_id: c.id, student_id: s.id }));
    const ins = await sb.from('committee_students').insert(rows);
    if (ins.error) return toast(ins.error.message, true);
    // رئيس لجنة + مراقب لكل 25 طالب
    const chief = pick();
    const inv = [];
    if (chief) inv.push({ committee_id: c.id, teacher_id: chief.id, role: 'رئيس لجنة' });
    const supsNeeded = Math.max(1, Math.ceil(p.students.length / 25));
    for (let k = 0; k < supsNeeded; k++) { const t = pick(); if (t) inv.push({ committee_id: c.id, teacher_id: t.id, role: 'مراقب' }); }
    if (inv.length) {
      const ri = await sb.from('invigilators').insert(inv);
      if (ri.error) return toast(ri.error.message, true);
    }
    const cu = await sb.from('committees').update({ chief_teacher_id: chief ? chief.id : null }).eq('id', c.id);
    if (cu.error) return toast(cu.error.message, true);
  }
  await loadAll(); renderExamDetail(e.id);
  toast(left.length ? `اتوزّع ${studentIds.length - left.length} طالب — ${left.length} مش لاقيين مكان` : 'التوزيع خلص');
};

ACTIONS['chief'] = async (el) => {
  const cid = el.dataset.cid; const tid = el.value || null;
  const cur = state.inv.filter((i) => i.committee_id === cid && i.role === 'رئيس لجنة');
  for (const c of cur) { const d = await sb.from('invigilators').delete().eq('id', c.id); if (d.error) return toast(d.error.message, true); }
  if (tid) {
    // لو المدرس ده مراقب في نفس اللجنة، بنرقّيه بدل ما نضيفه تاني
    const up = await sb.from('invigilators').upsert({ committee_id: cid, teacher_id: tid, role: 'رئيس لجنة' }, { onConflict: 'committee_id,teacher_id' });
    if (up.error) return toast(up.error.message, true);
  }
  const u = await sb.from('committees').update({ chief_teacher_id: tid }).eq('id', cid);
  if (u.error) return toast(u.error.message, true);
  await loadAll(); renderExamDetail(state.filter.exam); toast('اتحدد');
};

ACTIONS['exam-del'] = async (el) => {
  if (!confirm('تحذف الامتحان وتوزيعه؟')) return;
  const { error } = await sb.from('exams').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  state.filter.exam = null; await loadAll(); renderExams(); toast('اتحذف');
};

/* ---------- الطباعة ---------- */
function printArea(html) {
  let el = document.getElementById('print-area');
  if (!el) { el = document.createElement('div'); el.id = 'print-area'; el.className = 'print-only'; document.body.appendChild(el); }
  el.innerHTML = html;
  window.print();
}
const sheetHead = (e, title) => `<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">
  <div><h2>${esc(state.centre.name || '')}</h2><b>${esc(e.title)}</b>
  <div style="font-size:11px">${esc(arDate(new Date(e.exam_date + 'T00:00:00')))} · ${hm(e.start_time)}–${hm(e.end_time)}</div></div>
  <div style="font-size:11px">${esc(title)}</div></div>`;

ACTIONS['exam-print-duty'] = (el) => {
  const e = state.exams.find((x) => x.id === el.dataset.id);
  const cs = state.committees.filter((c) => c.exam_id === e.id);
  const rows = cs.map((c) => {
    const inv = state.inv.filter((i) => i.committee_id === c.id);
    const chief = inv.find((i) => i.role === 'رئيس لجنة');
    const sups = inv.filter((i) => i.role !== 'رئيس لجنة');
    const studs = state.cs.filter((r) => r.committee_id === c.id).length;
    return `<tr><td>${esc(c.name || '')}</td><td>${num(studs)}</td><td>${num(c.capacity || 0)}</td>
      <td>${esc((teacherById(chief && chief.teacher_id) || {}).name || '—')}</td>
      <td>${sups.map((i) => esc((teacherById(i.teacher_id) || {}).name || '')).join(' · ') || '—'}</td></tr>`;
  }).join('');
  printArea(`<div class="sheet">${sheetHead(e, 'كشف المراقبة')}
    <table><thead><tr><th>اللجنة</th><th>عدد الطلاب</th><th>السعة</th><th>رئيس اللجنة</th><th>المراقبون</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <p style="font-size:10px;margin-top:14px">توقيع المسؤول: ____________________</p></div>`);
};

ACTIONS['exam-print-all'] = (el) => {
  const e = state.exams.find((x) => x.id === el.dataset.id);
  const cs = state.committees.filter((c) => c.exam_id === e.id);
  const sheets = cs.map((c) => {
    const ids = state.cs.filter((r) => r.committee_id === c.id).map((r) => r.student_id);
    const studs = ids.map((id) => studentById(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    const chief = state.inv.find((i) => i.committee_id === c.id && i.role === 'رئيس لجنة');
    return `<div class="sheet">${sheetHead(e, 'كشف لجنة')}
      <div style="font-size:11px;margin-bottom:4px"><b>${esc(c.name || '')}</b> · رئيس اللجنة: ${esc((teacherById(chief && chief.teacher_id) || {}).name || '—')}</div>
      <table><thead><tr><th>#</th><th>الاسم</th><th>الكود</th><th>الصف</th><th>توقيع</th></tr></thead>
      <tbody>${studs.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${esc(s.code || '')}</td><td>${esc(s.grade || '')}</td><td style="width:90px"></td></tr>`).join('')}</tbody></table></div>`;
  }).join('');
  printArea(sheets);
};

ACTIONS['exam-print-committee'] = (el) => {
  const c = state.committees.find((x) => x.id === el.dataset.id);
  const e = state.exams.find((x) => x.id === c.exam_id);
  const ids = state.cs.filter((r) => r.committee_id === c.id).map((r) => r.student_id);
  const studs = ids.map((id) => studentById(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const chief = state.inv.find((i) => i.committee_id === c.id && i.role === 'رئيس لجنة');
  printArea(`<div class="sheet">${sheetHead(e, 'كشف لجنة')}
    <div style="font-size:11px;margin-bottom:4px"><b>${esc(c.name || '')}</b> · رئيس اللجنة: ${esc((teacherById(chief && chief.teacher_id) || {}).name || '—')}</div>
    <table><thead><tr><th>#</th><th>الاسم</th><th>الكود</th><th>الصف</th><th>توقيع</th></tr></thead>
    <tbody>${studs.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${esc(s.code || '')}</td><td>${esc(s.grade || '')}</td><td style="width:90px"></td></tr>`).join('')}</tbody></table></div>`);
};

/* ============================ المدرسين ============================ */
function renderTeachers() {
  const list = state.teachers;
  $('#view').innerHTML = `
  <div class="page-head">
    <div><div class="eyebrow">المدرسين</div><h1>المدرسين</h1><div class="sub">${num(list.length)} مدرس</div></div>
    <button class="btn btn-lime btn-sm" data-act="teacher-new">+ مدرس</button>
  </div>
  <div class="list">${list.map((t) => {
    const gs = state.groups.filter((g) => g.teacher_id === t.id);
    const studs = gs.reduce((a, g) => a + (g.enrolled || 0), 0);
    return `<div class="row"><span class="row-main"><b>${esc(t.name)}</b>
      <small>${esc(t.subject || '')} · ${num(gs.length)} مجموعة · ${num(studs)} طالب${t.phone ? ' · ' + esc(t.phone) : ''}</small></span>
      <span class="row-side"><button class="btn btn-ghost btn-sm" data-act="teacher-edit" data-id="${t.id}">تعديل</button></span></div>`;
  }).join('') || '<div class="empty">مفيش مدرسين.</div>'}</div>`;
}
function teacherForm(t) {
  const isNew = !t;
  openModal(`
    <div class="modal-head"><h2>${isNew ? 'مدرس جديد' : 'تعديل المدرس'}</h2><button class="modal-close" data-close>×</button></div>
    <form id="teacher-form" class="form-grid">
      <label class="field">الاسم<input name="name" required value="${esc(t ? t.name : '')}"></label>
      <div class="form-grid two">
        <label class="field">المادة<input name="subject" value="${esc(t ? t.subject || '' : '')}" placeholder="أحياء"></label>
        <label class="field">الموبايل<input name="phone" value="${esc(t ? t.phone || '' : '')}" placeholder="01xxxxxxxxx"></label>
      </div>
      <div class="modal-actions"><button class="btn" type="submit">حفظ</button>
        ${isNew ? '' : `<button class="btn btn-danger" type="button" data-act="teacher-del" data-id="${t.id}">حذف</button>`}</div>
    </form>`);
  $('#teacher-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target).entries());
    const row = { name: f.name.trim(), subject: f.subject.trim() || null, phone: f.phone.trim() || null };
    const res = isNew ? await sb.from('teachers').insert(row) : await sb.from('teachers').update(row).eq('id', t.id);
    if (res.error) return toast(res.error.message, true);
    closeModal(); await loadAll(); renderTeachers(); toast('اتحفظ');
  });
}
ACTIONS['teacher-new'] = () => teacherForm(null);
ACTIONS['teacher-edit'] = (el) => teacherForm(teacherById(el.dataset.id));
ACTIONS['teacher-del'] = async (el) => {
  if (!confirm('تحذف المدرس؟ المجموعات هتفضل من غير مدرس.')) return;
  const { error } = await sb.from('teachers').delete().eq('id', el.dataset.id);
  if (error) return toast(error.message, true);
  closeModal(); await loadAll(); renderTeachers(); toast('اتحذف');
};

/* ============================ الإعدادات ============================ */
function renderSettings() {
  const c = state.centre;
  const owner = state.role === 'owner';
  $('#view').innerHTML = `
  <div class="page-head"><div><div class="eyebrow">الإعدادات</div><h1>إعدادات السنتر</h1></div></div>
  <div class="card panel">
    <form id="centre-form" class="form-grid">
      <label class="field">اسم السنتر<input name="name" required value="${esc(c.name || '')}" ${owner ? '' : 'disabled'}></label>
      <div class="form-grid two">
        <label class="field">التليفون<input name="phone" value="${esc(c.phone || '')}" ${owner ? '' : 'disabled'}></label>
        <label class="field">العملة<input name="currency" value="${esc(c.currency || 'ج.م')}" ${owner ? '' : 'disabled'}></label>
      </div>
      ${owner ? '<button class="btn" type="submit">حفظ</button>' : '<div class="muted">التعديل لصاحب السنتر بس.</div>'}
    </form>
  </div>
  <div class="card panel">
    <div class="panel-head"><h2>الحساب</h2></div>
    <div class="muted">${esc(state.me.full_name || '')} · ${esc({ owner: 'صاحب السنتر', secretary: 'سكرتارية', teacher: 'مدرس', viewer: 'عرض فقط' }[state.role] || '')}</div>
    <div class="modal-actions"><button class="btn btn-ghost" data-act="logout">خروج</button></div>
  </div>
  <div class="card panel" style="border-color:#B4402F44">
    <div class="panel-head"><h2>مسح البيانات</h2></div>
    <div class="muted">بيمسح القاعات والمجموعات والطلاب والامتحانات من السنتر ده. مفيش رجوع بعد المسح.</div>
    <div class="modal-actions"><button class="btn btn-danger btn-sm" data-act="wipe">مسح كل البيانات</button></div>
  </div>`;
  $('#centre-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target).entries());
    const { error } = await sb.from('centres').update({ name: f.name.trim(), phone: f.phone.trim() || null, currency: f.currency.trim() || 'ج.م' }).eq('id', c.id);
    if (error) return toast(error.message, true);
    await loadAll(); $('#centre-name').textContent = state.centre.name; renderSettings(); toast('اتحفظ');
  });
}

ACTIONS['wipe'] = async () => {
  if (!confirm('متأكد؟ ده هيمسح كل بيانات السنتر.')) return;
  const cid = state.centre.id;
  const order = ['invigilators', 'committee_students', 'committees', 'exams', 'attendance', 'sessions', 'enrollments', 'students', 'groups', 'teachers', 'rooms'];
  for (const t of order) {
    const { error } = await sb.from(t).delete().eq('centre_id', cid);
    if (error) return toast(t + ': ' + error.message, true);
  }
  await loadAll(); renderSettings(); toast('اتمسح');
};

ACTIONS['logout'] = async () => { await sb.auth.signOut(); location.replace('index.html'); };
document.getElementById('logout')?.addEventListener('click', () => ACTIONS['logout']());

/* بدء التشغيل */
boot();
