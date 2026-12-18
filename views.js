const { ATTRIBUTES, FRAMEWORKS, QUESTIONS } = require('./framework');

const fwHome = (fw) => fw === 'naac' ? '/app' : `/app/f/${fw}`;
const sectionUrl = (fw, no) => fw === 'naac' ? `/app/attr/${no}` : `/app/f/${fw}/${no}`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tone = (p) => p >= 75 ? 'good' : p >= 50 ? 'mid' : 'low';
const bar = (p) => `<div class="bar"><span class="${tone(p)}" style="width:${Number(p) || 0}%"></span></div>`;

function layout(title, body, user) {
  const principal = user && user.role === 'principal';
  const nav = principal
    ? `<a href="/app/overview">Overview</a><a href="/app">NAAC</a><a href="/app/f/nba">NBA</a><a href="/app/f/nirf">NIRF</a><a href="/app/f/iso">ISO</a><a href="/app/reports">AI reports</a><a href="/app/export.csv">Export</a><form method="post" action="/logout" class="inline"><button class="link">Log out</button></form>`
    : user
    ? `<a href="/app/overview">Overview</a><a href="/app">NAAC</a><a href="/app/f/nba">NBA</a><a href="/app/f/nirf">NIRF</a><a href="/app/f/iso">ISO</a><a href="/app/review">Review</a><a href="/app/reports">AI reports</a><a href="/app/faculty">Faculty</a><a href="/app/team">Team</a><a href="/app/export.csv">Export</a><form method="post" action="/logout" class="inline"><button class="link">Log out</button></form>`
    : `<a href="/check">Free readiness check</a><a href="/login">Log in</a><a class="btn small" href="/signup">Start free</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · IQAC One</title><link rel="stylesheet" href="/style.css"></head><body>
<header class="top"><a class="brand" href="/">IQAC One</a><nav>${nav}</nav></header>
<main class="wrap">${body}</main>
<footer class="foot">IQAC One · a ClassCoach product · NAAC · NBA · NIRF · ISO</footer></body></html>`;
}

const home = () => `
<section class="hero"><h1>Get NAAC-ready all year, not in a last-minute rush.</h1>
<p>Faculty send certificates and event photos on WhatsApp. AI files each one under the right NAAC, NBA, NIRF or ISO item, and one file counts everywhere it applies. Your IQAC sees live readiness for all four.</p>
<p><a class="btn" href="/check">Take the free 5-minute readiness check</a> <a class="btn ghost" href="/signup">Create college workspace</a></p></section>
<section class="grid3">
<div class="card"><h3>1. Capture</h3><p>WhatsApp, upload or forward. Photos, PDFs and captions all work.</p></div>
<div class="card"><h3>2. Auto-file</h3><p>AI reads each file and tags it to the NAAC checklist. IQAC approves in one tap.</p></div>
<div class="card"><h3>3. Track</h3><p>Readiness for every attribute, missing documents and a submission index you can export.</p></div>
</section>
<section id="pricing"><h2>Pricing</h2>
<div class="grid3">
<div class="card"><h3>Starter</h3><p><b>₹49,999 a year</b></p><p>Colleges with up to 1,000 students. NAAC, NBA, NIRF and ISO tracking, WhatsApp capture and AI filing for all faculty.</p></div>
<div class="card"><h3>Pro</h3><p><b>₹99,999 a year</b></p><p>Colleges with more than 1,000 students, or several departments running NBA.</p></div>
<div class="card"><h3>Institution</h3><p><b>Included in CampusOne Smart Campus</b></p><p>IQAC One comes with CampusOne's Smart Campus plan, together with placements, Senda and VasulBook.</p></div>
</div>
<p>Add-on: NAAC SSR writing help, <b>₹25,000</b> one-time per cycle. Start with the free readiness check, then a 30-day pilot before you pay for the year. <a href="/check">Take the free check</a></p></section>`;

function checkForm() {
  const qs = QUESTIONS.map((q, i) => {
    const a = ATTRIBUTES[q.attribute - 1];
    return `<fieldset class="q"><legend><span class="muted">${a.no}. ${esc(a.name)}</span><br>${i + 1}. ${esc(q.text)}</legend>
${['yes', 'partly', 'no'].map(v => `<label class="pill"><input type="radio" name="${q.id}" value="${v}" ${v === 'no' ? 'checked' : ''}> ${v[0].toUpperCase() + v.slice(1)}</label>`).join('')}</fieldset>`;
  }).join('');
  return `<h1>Free NAAC readiness check</h1><p class="muted">20 questions across the 10 binary accreditation attributes. You'll see your gap report right away.</p>
<form method="post" action="/check" class="stack">${qs}
<div class="card stack"><h3>Where should we send your report?</h3>
<label>College name<input name="college" required maxlength="160"></label>
<label>Your name<input name="name" required maxlength="100"></label>
<label>WhatsApp number<input name="phone" required maxlength="20" inputmode="tel"></label>
<label>Email<input name="email" type="email" maxlength="160"></label>
<button class="btn">See my readiness report</button></div></form>`;
}

function checkResult(r, college) {
  const rows = r.attrs.map(a => `<tr><td>${a.no}. ${esc(a.name)}</td><td class="w40">${bar(a.pct)}</td><td>${a.pct}%</td></tr>`).join('');
  const gaps = r.gaps.slice(0, 3).map(g => `<li><b>${esc(g.name)}</b> (${g.pct}%): collect its evidence first.</li>`).join('');
  return `<h1>${esc(college)}: ${r.score}% ready</h1>
<p class="lead">${r.score >= 75 ? 'You look close to ready for NAAC Basic (Binary) Accreditation.' : r.score >= 50 ? 'You have a base to build on. A few attributes need work before applying.' : 'Start collecting evidence now. Most attributes need work before applying.'}</p>
<div class="card"><table class="t"><tbody>${rows}</tbody></table></div>
${gaps ? `<div class="card"><h3>Fix these first</h3><ol>${gaps}</ol></div>` : ''}
<p><a class="btn" href="/signup">Create your free workspace and start fixing gaps</a></p>
<p class="muted small">This check is a self-assessment guide, not an official NAAC score.</p>`;
}

const authForm = (mode, err) => `<div class="narrow card stack"><h1>${mode === 'signup' ? 'Create college workspace' : 'Log in'}</h1>
${err ? `<p class="err">${esc(err)}</p>` : ''}
<form method="post" action="/${mode}" class="stack">
${mode === 'signup' ? `<label>College name<input name="college" required maxlength="160"></label>
<label>City<input name="city" maxlength="80"></label>
<label>College type<select name="kind"><option>Affiliated college</option><option>Autonomous college</option><option>University</option><option>Engineering college</option></select></label>
<label>Your name<input name="name" required maxlength="100"></label>` : ''}
<label>Email<input name="email" type="email" required maxlength="160"></label>
<label>Password<input name="password" type="password" required minlength="8"></label>
<button class="btn">${mode === 'signup' ? 'Create workspace' : 'Log in'}</button></form>
<p class="muted small">${mode === 'signup' ? 'Already have one? <a href="/login">Log in</a>' : 'New college? <a href="/signup">Create a workspace</a>'}</p></div>`;

// Tabs across the four frameworks, each with its overall %
const fwTabs = (active, summary) => `<nav class="tabs" aria-label="Frameworks">${Object.values(FRAMEWORKS).map(f =>
  `<a href="${fwHome(f.id)}" class="${f.id === active ? 'on' : ''}">${f.short} <b>${summary[f.id] ?? 0}%</b></a>`).join('')}</nav>`;

function dashboard(college, r, pending, summary, extra = '', canEdit = true) {
  const fw = r.fw;
  const cards = r.attrs.map(a => `<a class="card attr" href="${sectionUrl(fw.id, a.no)}"><div class="row"><span class="muted small">${fw.unit} ${a.no}${a.type ? ' · ' + esc(a.type) : ''}</span><span class="tag ${tone(a.pct)}">${a.pct}%</span></div>
<h3>${esc(a.name)}</h3>${bar(a.pct)}<p class="muted small">${a.done}/${a.total} items with evidence · ${a.approved} approved</p></a>`).join('');
  return `<div class="row wrapgap"><div><p class="muted">${esc(college.name)}${college.city ? ' · ' + esc(college.city) : ''}</p><h1>${esc(fw.name)} readiness</h1></div>
${canEdit ? `<div class="row wrapgap"><a class="btn ghost" href="/app/review">Review queue (${pending})</a><a class="btn" href="/app/upload">Upload evidence</a></div>` : `<a class="btn ghost" href="/app/overview">Overall view</a>`}</div>
${fwTabs(fw.id, summary)}
<div class="card verdict ${r.ready ? 'ok' : ''}"><b>${esc(r.verdict)}</b><span>Overall ${r.overall}% · ${r.missing} checklist items still missing</span></div>
${extra}<div class="grid2">${cards}</div>
<p class="muted small">One file counts everywhere it applies: an FDP certificate filed for NAAC also counts for NBA Criterion 5 and ISO Clause 7.</p>`;
}

// Dropdown of every checklist item, grouped by framework and section
const itemOptions = (selected) => Object.values(FRAMEWORKS).map(fw => fw.sections.map(a => `<optgroup label="${fw.short} ${a.no}. ${esc(a.name)}">${a.items.map(i => `<option value="${i.key}" ${i.key === selected ? 'selected' : ''}>${esc(i.label)}</option>`).join('')}</optgroup>`).join('')).join('');

// Lets IQAC fix the AI's choice (or tag an untagged file) without re-uploading
const retagForm = (e, back) => `<form method="post" action="/app/evidence/${e.id}/retag" class="row wrapgap retag">
<input type="hidden" name="back" value="${esc(back)}">
<label class="small">Checklist item<select name="item" aria-label="Checklist item for ${esc(e.title)}"><option value="">Choose…</option>${itemOptions(e.item_key)}</select></label>
<button class="btn small ghost">Change item</button></form>`;

function evidenceRow(e, withActions, back, canEdit = true) {
  const file = e.stored_name ? `<a href="/app/file/${e.id}">open</a>` : '';
  const actions = withActions ? `<form method="post" action="/app/evidence/${e.id}/approve" class="inline"><button class="btn small">Approve</button></form>
<form method="post" action="/app/evidence/${e.id}/reject" class="inline"><button class="btn small ghost">Reject</button></form>` : `<span class="tag ${e.status === 'approved' ? 'good' : e.status === 'rejected' ? 'low' : 'mid'}">${esc(e.status)}</span>`;
  return `<li class="ev"><div><b>${esc(e.title)}</b><div class="muted small">${esc(e.itemLabel || 'Not tagged yet')} · ${esc(e.source)}${e.submitted_by ? ' · ' + esc(e.submitted_by) : ''}${e.ai_tagged ? ' · AI-tagged' : ''} ${file}</div>${canEdit ? retagForm(e, back || '/app/review') : ''}</div><div class="row">${actions}</div></li>`;
}

function attrPage(a, evidenceByItem, fwId = 'naac', canEdit = true) {
  const fw = FRAMEWORKS[fwId];
  const back = sectionUrl(fwId, a.no);
  const items = a.items.map(i => {
    const list = (evidenceByItem[i.key] || []).map(e => evidenceRow(e, false, back, canEdit)).join('');
    return `<div class="card"><div class="row"><h3>${esc(i.label)}</h3><span class="tag ${i.approved ? 'good' : i.covered ? 'mid' : 'low'}">${i.approved ? 'Approved' : i.covered ? 'Submitted' : 'Missing'}</span></div>
<ul class="list">${list || '<li class="muted small">No evidence yet.</li>'}</ul>
${canEdit ? `<a class="small" href="/app/upload?item=${i.key}">Add evidence</a>` : ''}</div>`;
  }).join('');
  return `<p><a href="${fwHome(fwId)}">← ${fw.short} dashboard</a></p><h1>${fw.short} ${fw.unit} ${a.no}. ${esc(a.name)} <span class="tag ${tone(a.pct)}">${a.pct}%</span></h1><div class="stack">${items}</div>`;
}

function uploadPage(selected, msg) {
  return `<div class="narrow card stack"><h1>Upload evidence</h1>${msg ? `<p class="ok">${msg}</p>` : ''}
<form method="post" action="/app/upload" enctype="multipart/form-data" class="stack">
<label>File (PDF or image, up to 20 MB)<input type="file" name="file" accept=".pdf,image/*" required></label>
<label>Short description<input name="text" maxlength="200" placeholder="e.g. FDP on AI in Teaching, Dr. R. Kumar, March 2026"></label>
<label>Checklist item<select name="item"><option value="">Let AI decide</option>${itemOptions(selected)}</select></label>
<button class="btn">Upload</button></form></div>`;
}

function reviewPage(items) {
  return `<h1>Review queue</h1><p class="muted">Approve items to count them as verified. Rejected items stop counting toward readiness.</p>
<div class="card"><ul class="list">${items.map(e => evidenceRow(e, true)).join('') || '<li class="muted">Nothing to review.</li>'}</ul></div>`;
}

function facultyPage(list, waNumber, msg) {
  return `<h1>Faculty on WhatsApp</h1>${msg ? `<p class="${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</p>` : ''}
<div class="card stack"><p>Registered faculty send certificates, event photos or reports${waNumber ? ` to <b>${esc(waNumber)}</b>` : ' to your IQAC One WhatsApp number'}. Each file is tagged and placed in your review queue.</p>
<form method="post" action="/app/faculty" class="row wrapgap">
<label>Name<input name="name" required maxlength="100"></label><label>WhatsApp number<input name="phone" required maxlength="20" inputmode="tel"></label><label>Department<input name="dept" maxlength="80"></label>
<button class="btn">Add</button></form></div>
<div class="card"><table class="t"><thead><tr><th>Name</th><th>Number</th><th>Department</th><th></th></tr></thead><tbody>
${list.map(f => `<tr><td>${esc(f.name)}</td><td>${esc(f.phone)}</td><td>${esc(f.dept || '')}</td>
<td><form method="post" action="/app/faculty/${f.id}/delete" class="inline"><button class="btn small ghost" aria-label="Remove ${esc(f.name)}">Remove</button></form></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No faculty added yet.</td></tr>'}</tbody></table>
<p class="muted small">Removing a number stops new WhatsApp evidence from it. Files already sent stay in your vault.</p></div>`;
}

function reportsPage(list, kinds, aiOn, canEdit = true) {
  const secOpts = Object.values(FRAMEWORKS).map(fw => `<optgroup label="${fw.name}">${fw.sections.map(a => `<option value="${fw.id}:${a.no}">${fw.short} ${a.no}. ${esc(a.name)}</option>`).join('')}</optgroup>`).join('');
  const kindOpts = Object.entries(kinds).map(([k, label]) => `<option value="${k}">${esc(label)}</option>`).join('');
  const rows = list.map(r => `<li class="ev"><div><a href="/app/reports/${r.id}"><b>${esc(r.title)}</b></a><div class="muted small">${esc(r.created_at)} · ${r.model ? 'AI: ' + esc(r.model) : 'outline'}</div></div>
<span class="tag ${r.status === 'approved' ? 'good' : 'mid'}">${r.status === 'approved' ? 'Approved' : 'AI draft'}</span></li>`).join('');
  return `<h1>AI report writer</h1>
<p class="muted">Drafts are written only from your evidence. Every claim cites its file, e.g. [E12], and missing items show as [MISSING]. ${aiOn ? '' : '<b>AI is off:</b> add ANTHROPIC_API_KEY to get written drafts; until then you get a structured outline.'}</p>
${canEdit ? `<div class="card"><form method="post" action="/app/reports" class="row wrapgap">
<label>Document<select name="kind">${kindOpts}</select></label>
<label>Section (narrative) or framework (gap report)<select name="section">${secOpts}</select></label>
<button class="btn">Write draft</button></form><p class="muted small">Takes up to a minute.</p></div>` : ''}
<div class="card"><ul class="list">${rows || '<li class="muted">No drafts yet.</li>'}</ul></div>`;
}

function reportPage(r, canEdit = true) {
  if (!canEdit) return `<p><a href="/app/reports">← Reports</a></p>
<div class="row wrapgap"><h1>${esc(r.title)}</h1><span class="tag ${r.status === 'approved' ? 'good' : 'mid'}">${r.status === 'approved' ? 'Approved by IQAC' : 'AI draft — not yet approved'}</span></div>
<div class="card" style="white-space:pre-wrap;line-height:1.6">${esc(r.content)}</div>
<a class="btn ghost" href="/app/reports/${r.id}/download">Download .txt</a>`;
  return `<p><a href="/app/reports">← Reports</a></p>
<div class="row wrapgap"><h1>${esc(r.title)}</h1><span class="tag ${r.status === 'approved' ? 'good' : 'mid'}">${r.status === 'approved' ? 'Approved' : 'AI draft — check before use'}</span></div>
<form method="post" action="/app/reports/${r.id}" class="stack">
<textarea name="content" rows="28" style="width:100%;padding:14px;border:1px solid #CBD3DD;border-radius:10px;font:15px/1.6 Inter,system-ui,sans-serif">${esc(r.content)}</textarea>
<div class="row wrapgap"><button class="btn ghost" name="action" value="save">Save edits</button><button class="btn" name="action" value="approve">Approve</button>
<a class="btn ghost" href="/app/reports/${r.id}/download">Download .txt</a></div></form>`;
}

// ---------- NBA: CO-PO attainment ----------
const nbaPanel = () => `<div class="card row wrapgap"><div><h3>CO–PO attainment calculator</h3><p class="muted small">Enter each course's CO–PO mapping and paste marks. IQAC One calculates CO and PO attainment for Criterion 3.</p></div><a class="btn" href="/app/nba/courses">Open courses</a></div>`;

const lvlTag = (l) => `<span class="tag ${l >= 3 ? 'good' : l >= 2 ? 'mid' : 'low'}">${l}</span>`;

function nbaCoursesPage(courses, summary, POS) {
  const rows = courses.map(c => `<tr><td><a href="/app/nba/courses/${c.id}">${esc(c.code)}</a></td><td>${esc(c.name)}</td><td>${esc(c.programme)}</td><td>${esc(c.year || '')}</td><td>${c.result ? 'Calculated' : 'Not yet'}</td></tr>`).join('');
  const sum = summary.map(p => `<div class="card"><h3>${esc(p.programme)} · PO attainment (${p.courses} course${p.courses > 1 ? 's' : ''})</h3><div class="scroll"><table class="t"><thead><tr>${POS.map(x => `<th>${x}</th>`).join('')}</tr></thead>
<tbody><tr>${p.pos.map(x => `<td>${x.value ?? '–'}</td>`).join('')}</tr></tbody></table></div></div>`).join('');
  return `<p><a href="/app/f/nba">← NBA dashboard</a></p><h1>NBA courses</h1>
<div class="card"><form method="post" action="/app/nba/courses" class="row wrapgap">
<label>Programme<input name="programme" required maxlength="80" placeholder="B.E. Computer Science"></label>
<label>Course code<input name="code" required maxlength="20" placeholder="CS301"></label>
<label>Course name<input name="name" required maxlength="120" placeholder="Data Structures"></label>
<label>Academic year<input name="year" maxlength="9" placeholder="2025-26"></label>
<label>Number of COs<select name="co_count">${[2, 3, 4, 5, 6, 7, 8].map(n => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
<button class="btn">Add course</button></form></div>
<div class="card scroll"><table class="t"><thead><tr><th>Code</th><th>Course</th><th>Programme</th><th>Year</th><th>Attainment</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">No courses yet.</td></tr>'}</tbody></table></div>
${sum}`;
}

function nbaCoursePage(c, POS, LEVELS, result, msg) {
  const mapping = JSON.parse(c.mapping || '{}');
  const cos = Array.from({ length: c.co_count }, (_, i) => `CO${i + 1}`);
  const grid = cos.map(co => `<tr><th>${co}</th>${POS.map(po => {
    const v = Number(mapping[co]?.[po]) || 0;
    return `<td><select name="m_${co}_${po}" aria-label="${co} to ${po}">${[0, 1, 2, 3].map(n => `<option value="${n}" ${n === v ? 'selected' : ''}>${n || '–'}</option>`).join('')}</select></td>`;
  }).join('')}</tr>`).join('');
  const res = result ? `<div class="card"><h3>CO attainment (${result.students} students, target ${result.target}% marks)</h3>
<div class="scroll"><table class="t"><thead><tr><th>CO</th><th>Students attaining</th><th>% of students</th><th>Level</th></tr></thead><tbody>
${result.cos.map(x => `<tr><td>${x.co}</td><td>${x.attained} / ${x.students}</td><td>${x.pct}%</td><td>${lvlTag(x.level)}</td></tr>`).join('')}</tbody></table></div>
<h3 style="margin-top:14px">PO / PSO attainment (0–3)</h3><div class="scroll"><table class="t"><thead><tr>${result.pos.map(x => `<th>${x.po}</th>`).join('')}</tr></thead>
<tbody><tr>${result.pos.map(x => `<td>${x.value ?? '–'}</td>`).join('')}</tr></tbody></table></div>
<p class="muted small">Level 3 if ≥${LEVELS[0][0]}% of students reach the target, 2 if ≥${LEVELS[1][0]}%, 1 if ≥${LEVELS[2][0]}%. PO = Σ(mapping × CO level) ÷ Σ mapping.</p></div>` : '';
  return `<p><a href="/app/nba/courses">← Courses</a></p><h1>${esc(c.code)} · ${esc(c.name)}</h1><p class="muted">${esc(c.programme)} ${c.year ? '· ' + esc(c.year) : ''}</p>
${msg ? `<p class="ok">${esc(msg)}</p>` : ''}${res}
<form method="post" action="/app/nba/courses/${c.id}" class="stack">
<div class="card"><h3>CO–PO mapping (1 = low, 2 = medium, 3 = high)</h3><div class="scroll"><table class="t grid"><thead><tr><th></th>${POS.map(p => `<th>${p}</th>`).join('')}</tr></thead><tbody>${grid}</tbody></table></div></div>
<div class="card stack"><h3>Marks</h3>
<p class="muted small">One student per line: name, then marks for ${cos.join(', ')}. Add a line starting with MAX for maximum marks per CO (default 100). Paste straight from Excel.</p>
<textarea name="marks" rows="10" style="width:100%;padding:12px;border:1px solid #CBD3DD;border-radius:10px;font:14px/1.5 ui-monospace,monospace" placeholder="Name,${cos.join(',')}&#10;MAX,${cos.map(() => '20').join(',')}&#10;Student 1,${cos.map(() => '15').join(',')}">${esc(c.marks || '')}</textarea>
<label>Target marks to attain a CO (%)<input name="target_pct" type="number" min="1" max="100" value="${Number(c.target_pct) || 60}"></label>
<button class="btn">Save and calculate</button></div></form>`;
}

// ---------- NIRF data sheet ----------
const nirfPanel = () => `<div class="card row wrapgap"><div><h3>NIRF data sheet</h3><p class="muted small">Enter your key numbers once a year. IQAC One works out the ratios NIRF parameters are built on.</p></div><a class="btn" href="/app/nirf/data">Open data sheet</a></div>`;

function nirfPage(year, years, data, fields, derived, msg) {
  const groups = ['TLR', 'RP', 'GO', 'OI', 'PR'];
  const inputs = groups.map(g => `<fieldset class="q"><legend>${g}</legend><div class="grid2">${fields.filter(f => f.param === g).map(f =>
    `<label>${esc(f.label)}<input name="${f.key}" type="number" min="0" step="any" value="${data[f.key] ?? ''}"></label>`).join('')}</div></fieldset>`).join('');
  const dv = derived.map(d => `<tr><td>${d.param}</td><td>${esc(d.label)}</td><td><b>${d.value === null ? '–' : esc(d.value) + (d.unit || '')}</b>${d.note ? `<div class="muted small">${esc(d.note)}</div>` : ''}</td></tr>`).join('');
  return `<p><a href="/app/f/nirf">← NIRF dashboard</a></p><h1>NIRF data sheet ${esc(year)}</h1>
${msg ? `<p class="ok">${esc(msg)}</p>` : ''}
<form method="get" action="/app/nirf/data" class="row wrapgap"><label>Year<select name="year">${years.map(y => `<option ${y === year ? 'selected' : ''}>${esc(y)}</option>`).join('')}</select></label><button class="btn small ghost">Open</button></form>
<div class="card"><h3>Key ratios</h3><div class="scroll"><table class="t"><tbody>${dv}</tbody></table></div>
<p class="muted small">Guides only, worked out from your numbers. They are not an official NIRF score or rank.</p></div>
<form method="post" action="/app/nirf/data?year=${encodeURIComponent(year)}" class="stack">${inputs}<button class="btn">Save data sheet</button></form>`;
}

function teamPage(users, me, msg) {
  const rows = users.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.role === 'principal' ? 'Principal (view only)' : 'IQAC (full access)'}</td>
<td>${u.id === me.id ? '<span class="muted small">you</span>' : `<form method="post" action="/app/team/${u.id}/delete" class="inline"><button class="btn small ghost" aria-label="Remove ${esc(u.name)}">Remove</button></form>`}</td></tr>`).join('');
  return `<h1>Team logins</h1>${msg ? `<p class="${msg.ok ? 'ok' : 'err'}">${esc(msg.text)}</p>` : ''}
<div class="card stack"><p>Give the principal a <b>view-only</b> login: they see the overall dashboard, every framework, reports and the export, but cannot change anything. Share the email and password with them yourself.</p>
<form method="post" action="/app/team" class="row wrapgap">
<label>Name<input name="name" required maxlength="100"></label><label>Email<input name="email" type="email" required maxlength="160"></label>
<label>Temporary password<input name="password" type="text" required minlength="8" autocomplete="off"></label>
<label>Access<select name="role"><option value="principal">Principal (view only)</option><option value="iqac">IQAC (full access)</option></select></label>
<button class="btn">Add login</button></form></div>
<div class="card scroll"><table class="t"><thead><tr><th>Name</th><th>Email</th><th>Access</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

module.exports = { teamPage, nbaPanel, nbaCoursesPage, nbaCoursePage, nirfPanel, nirfPage, fwHome, sectionUrl, reportsPage, reportPage, esc, layout, home, checkForm, checkResult, authForm, dashboard, attrPage, uploadPage, reviewPage, facultyPage };
