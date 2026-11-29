const { ATTRIBUTES, QUESTIONS } = require('./framework');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tone = (p) => p >= 75 ? 'good' : p >= 50 ? 'mid' : 'low';
const bar = (p) => `<div class="bar"><span class="${tone(p)}" style="width:${Number(p) || 0}%"></span></div>`;

function layout(title, body, user) {
  const nav = user
    ? `<a href="/app">Dashboard</a><a href="/app/review">Review</a><a href="/app/reports">AI reports</a><a href="/app/faculty">Faculty</a><a href="/app/export.csv">Export</a><form method="post" action="/logout" class="inline"><button class="link">Log out</button></form>`
    : `<a href="/check">Free readiness check</a><a href="/login">Log in</a><a class="btn small" href="/signup">Start free</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · IQAC One</title><link rel="stylesheet" href="/style.css"></head><body>
<header class="top"><a class="brand" href="/">IQAC One</a><nav>${nav}</nav></header>
<main class="wrap">${body}</main>
<footer class="foot">IQAC One · a ClassCoach product · NAAC · NBA · NIRF · ISO</footer></body></html>`;
}

const home = () => `
<section class="hero"><h1>Get NAAC-ready all year, not in a last-minute rush.</h1>
<p>Faculty send certificates and event photos on WhatsApp. AI files each one under the right NAAC attribute. Your IQAC sees readiness for all 10 binary attributes, live.</p>
<p><a class="btn" href="/check">Take the free 5-minute readiness check</a> <a class="btn ghost" href="/signup">Create college workspace</a></p></section>
<section class="grid3">
<div class="card"><h3>1. Capture</h3><p>WhatsApp, upload or forward. Photos, PDFs and captions all work.</p></div>
<div class="card"><h3>2. Auto-file</h3><p>AI reads each file and tags it to the NAAC checklist. IQAC approves in one tap.</p></div>
<div class="card"><h3>3. Track</h3><p>Readiness for every attribute, missing documents and a submission index you can export.</p></div>
</section>`;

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

function dashboard(college, r, pending) {
  const cards = r.attrs.map(a => `<a class="card attr" href="/app/attr/${a.no}"><div class="row"><span class="muted small">${a.no} · ${esc(a.type)}</span><span class="tag ${tone(a.pct)}">${a.pct}%</span></div>
<h3>${esc(a.name)}</h3>${bar(a.pct)}<p class="muted small">${a.done}/${a.total} items with evidence · ${a.approved} approved</p></a>`).join('');
  return `<div class="row wrapgap"><div><p class="muted">${esc(college.name)}${college.city ? ' · ' + esc(college.city) : ''}</p><h1>NAAC Basic (Binary) readiness</h1></div>
<div class="row wrapgap"><a class="btn ghost" href="/app/review">Review queue (${pending})</a><a class="btn" href="/app/upload">Upload evidence</a></div></div>
<div class="card verdict ${r.ready ? 'ok' : ''}"><b>${esc(r.verdict)}</b><span>Overall ${r.overall}% · ${r.missing} checklist items still missing</span></div>
<div class="grid2">${cards}</div>`;
}

// Dropdown of all 40 checklist items, grouped by attribute
const itemOptions = (selected) => ATTRIBUTES.map(a => `<optgroup label="${a.no}. ${esc(a.name)}">${a.items.map(i => `<option value="${i.key}" ${i.key === selected ? 'selected' : ''}>${esc(i.label)}</option>`).join('')}</optgroup>`).join('');

// Lets IQAC fix the AI's choice (or tag an untagged file) without re-uploading
const retagForm = (e, back) => `<form method="post" action="/app/evidence/${e.id}/retag" class="row wrapgap retag">
<input type="hidden" name="back" value="${esc(back)}">
<label class="small">Checklist item<select name="item" aria-label="Checklist item for ${esc(e.title)}"><option value="">Choose…</option>${itemOptions(e.item_key)}</select></label>
<button class="btn small ghost">Change item</button></form>`;

function evidenceRow(e, withActions, back) {
  const file = e.stored_name ? `<a href="/app/file/${e.id}">open</a>` : '';
  const actions = withActions ? `<form method="post" action="/app/evidence/${e.id}/approve" class="inline"><button class="btn small">Approve</button></form>
<form method="post" action="/app/evidence/${e.id}/reject" class="inline"><button class="btn small ghost">Reject</button></form>` : `<span class="tag ${e.status === 'approved' ? 'good' : e.status === 'rejected' ? 'low' : 'mid'}">${esc(e.status)}</span>`;
  return `<li class="ev"><div><b>${esc(e.title)}</b><div class="muted small">${esc(e.itemLabel || 'Not tagged yet')} · ${esc(e.source)}${e.submitted_by ? ' · ' + esc(e.submitted_by) : ''}${e.ai_tagged ? ' · AI-tagged' : ''} ${file}</div>${retagForm(e, back || '/app/review')}</div><div class="row">${actions}</div></li>`;
}

function attrPage(a, evidenceByItem) {
  const items = a.items.map(i => {
    const list = (evidenceByItem[i.key] || []).map(e => evidenceRow(e, false, `/app/attr/${a.no}`)).join('');
    return `<div class="card"><div class="row"><h3>${esc(i.label)}</h3><span class="tag ${i.approved ? 'good' : i.covered ? 'mid' : 'low'}">${i.approved ? 'Approved' : i.covered ? 'Submitted' : 'Missing'}</span></div>
<ul class="list">${list || '<li class="muted small">No evidence yet.</li>'}</ul>
<a class="small" href="/app/upload?item=${i.key}">Add evidence</a></div>`;
  }).join('');
  return `<p><a href="/app">← Dashboard</a></p><h1>${a.no}. ${esc(a.name)} <span class="tag ${tone(a.pct)}">${a.pct}%</span></h1><div class="stack">${items}</div>`;
}

function uploadPage(selected, msg) {
  const opts = ATTRIBUTES.map(a => `<optgroup label="${a.no}. ${esc(a.name)}">${a.items.map(i => `<option value="${i.key}" ${i.key === selected ? 'selected' : ''}>${esc(i.label)}</option>`).join('')}</optgroup>`).join('');
  return `<div class="narrow card stack"><h1>Upload evidence</h1>${msg ? `<p class="ok">${msg}</p>` : ''}
<form method="post" action="/app/upload" enctype="multipart/form-data" class="stack">
<label>File (PDF or image, up to 20 MB)<input type="file" name="file" accept=".pdf,image/*" required></label>
<label>Short description<input name="text" maxlength="200" placeholder="e.g. FDP on AI in Teaching, Dr. R. Kumar, March 2026"></label>
<label>Checklist item<select name="item"><option value="">Let AI decide</option>${opts}</select></label>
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

function reportsPage(list, kinds, aiOn) {
  const attrOpts = ATTRIBUTES.map(a => `<option value="${a.no}">${a.no}. ${esc(a.name)}</option>`).join('');
  const kindOpts = Object.entries(kinds).map(([k, label]) => `<option value="${k}">${esc(label)}</option>`).join('');
  const rows = list.map(r => `<li class="ev"><div><a href="/app/reports/${r.id}"><b>${esc(r.title)}</b></a><div class="muted small">${esc(r.created_at)} · ${r.model ? 'AI: ' + esc(r.model) : 'outline'}</div></div>
<span class="tag ${r.status === 'approved' ? 'good' : 'mid'}">${r.status === 'approved' ? 'Approved' : 'AI draft'}</span></li>`).join('');
  return `<h1>AI report writer</h1>
<p class="muted">Drafts are written only from your evidence. Every claim cites its file, e.g. [E12], and missing items show as [MISSING]. ${aiOn ? '' : '<b>AI is off:</b> add ANTHROPIC_API_KEY to get written drafts; until then you get a structured outline.'}</p>
<div class="card"><form method="post" action="/app/reports" class="row wrapgap">
<label>Document<select name="kind">${kindOpts}</select></label>
<label>Attribute (for narratives)<select name="attribute">${attrOpts}</select></label>
<button class="btn">Write draft</button></form><p class="muted small">Takes up to a minute.</p></div>
<div class="card"><ul class="list">${rows || '<li class="muted">No drafts yet.</li>'}</ul></div>`;
}

function reportPage(r) {
  return `<p><a href="/app/reports">← Reports</a></p>
<div class="row wrapgap"><h1>${esc(r.title)}</h1><span class="tag ${r.status === 'approved' ? 'good' : 'mid'}">${r.status === 'approved' ? 'Approved' : 'AI draft — check before use'}</span></div>
<form method="post" action="/app/reports/${r.id}" class="stack">
<textarea name="content" rows="28" style="width:100%;padding:14px;border:1px solid #CBD3DD;border-radius:10px;font:15px/1.6 Inter,system-ui,sans-serif">${esc(r.content)}</textarea>
<div class="row wrapgap"><button class="btn ghost" name="action" value="save">Save edits</button><button class="btn" name="action" value="approve">Approve</button>
<a class="btn ghost" href="/app/reports/${r.id}/download">Download .txt</a></div></form>`;
}

module.exports = { reportsPage, reportPage, esc, layout, home, checkForm, checkResult, authForm, dashboard, attrPage, uploadPage, reviewPage, facultyPage };
