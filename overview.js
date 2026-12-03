// Principal's overall dashboard: every framework, departments, faculty activity and what needs attention.
const { db } = require('./db');
const { FRAMEWORKS } = require('./framework');
const { readiness } = require('./core');
const nba = require('./nba');
const nirf = require('./nirf');
const { esc, fwHome, sectionUrl } = require('./views');

const one = (sql, ...a) => db.prepare(sql).get(...a).n;

function data(collegeId) {
  const fws = Object.keys(FRAMEWORKS).map(f => readiness(collegeId, f));
  const month = "date('now','start of month')", prevMonth = "date('now','start of month','-1 month')";
  const activity = {
    thisMonth: one(`SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND created_at >= ${month}`, collegeId),
    lastMonth: one(`SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND created_at >= ${prevMonth} AND created_at < ${month}`, collegeId),
    total: one('SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND status != \'rejected\'', collegeId),
    approved: one("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND status = 'approved'", collegeId),
    pending: one("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND status = 'pending'", collegeId),
    whatsapp: one("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND source = 'whatsapp'", collegeId),
    reportsApproved: one("SELECT COUNT(*) n FROM reports WHERE college_id = ? AND status = 'approved'", collegeId),
    reportsDraft: one("SELECT COUNT(*) n FROM reports WHERE college_id = ? AND status != 'approved'", collegeId)
  };
  // Departments: faculty registered vs faculty who sent something, and files sent
  const depts = db.prepare(`SELECT COALESCE(NULLIF(trim(f.dept), ''), 'Other') dept, COUNT(*) faculty,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM evidence e WHERE e.college_id = f.college_id AND e.submitted_by LIKE f.name || ' (%') THEN 1 ELSE 0 END) active
    FROM faculty f WHERE f.college_id = ? GROUP BY 1 ORDER BY 1`).all(collegeId);
  const files = Object.fromEntries(db.prepare(`SELECT COALESCE(NULLIF(trim(dept), ''), 'Other') dept, COUNT(*) n FROM evidence
    WHERE college_id = ? AND source = 'whatsapp' AND status != 'rejected' GROUP BY 1`).all(collegeId).map(r => [r.dept, r.n]));
  for (const d of depts) d.files = files[d.dept] || 0;
  const topFaculty = db.prepare(`SELECT submitted_by who, COUNT(*) n FROM evidence WHERE college_id = ? AND source = 'whatsapp'
    AND status != 'rejected' AND created_at >= date('now','-90 days') GROUP BY submitted_by ORDER BY n DESC LIMIT 5`).all(collegeId);
  const silent = db.prepare(`SELECT f.name, f.dept FROM faculty f WHERE f.college_id = ? AND NOT EXISTS
    (SELECT 1 FROM evidence e WHERE e.college_id = f.college_id AND e.submitted_by LIKE f.name || ' (%') ORDER BY f.dept, f.name LIMIT 12`).all(collegeId);
  // Weakest sections across all frameworks
  const weakest = fws.flatMap(r => r.attrs.map(a => ({ fw: r.fw, no: a.no, name: a.name, pct: a.pct, missing: a.total - a.done })))
    .filter(a => a.pct < 50).sort((a, b) => a.pct - b.pct || b.missing - a.missing).slice(0, 6);
  const po = nba.programmeSummary(collegeId);
  const year = nirf.years(collegeId)[0];
  const nirfRatios = year ? nirf.derive(nirf.get(collegeId, year)).filter(x => x.value !== null).slice(0, 5) : [];
  return { fws, activity, depts, topFaculty, silent, weakest, po, nirfYear: year, nirfRatios };
}

const tone = (p) => p >= 75 ? 'good' : p >= 50 ? 'mid' : 'low';
const bar = (p) => `<div class="bar"><span class="${tone(p)}" style="width:${Number(p) || 0}%"></span></div>`;

function page(college, d) {
  const fwCards = d.fws.map(r => `<a class="card attr" href="${fwHome(r.fw.id)}"><div class="row"><b>${r.fw.short}</b><span class="tag ${tone(r.overall)}">${r.overall}%</span></div>
${bar(r.overall)}<p class="small" style="margin:6px 0 0">${esc(r.verdict)}</p><p class="muted small" style="margin:4px 0 0">${r.missing} checklist items missing</p></a>`).join('');
  const a = d.activity;
  const trend = a.lastMonth ? Math.round(((a.thisMonth - a.lastMonth) / a.lastMonth) * 100) : null;
  const tile = (label, value, sub) => `<div class="card"><div class="muted small">${label}</div><div style="font-size:28px;font-weight:700">${value}</div>${sub ? `<div class="muted small">${sub}</div>` : ''}</div>`;
  const deptRows = d.depts.map(x => `<tr><td>${esc(x.dept)}</td><td>${x.active} / ${x.faculty}</td><td>${x.files}</td><td style="width:35%">${bar(x.faculty ? Math.round((x.active / x.faculty) * 100) : 0)}</td></tr>`).join('');
  const weak = d.weakest.map(w => `<li class="ev"><span><a href="${sectionUrl(w.fw.id, w.no)}">${w.fw.short} ${w.fw.unit} ${w.no}. ${esc(w.name)}</a><div class="muted small">${w.missing} item${w.missing === 1 ? '' : 's'} missing</div></span><span class="tag ${tone(w.pct)}">${w.pct}%</span></li>`).join('');
  const po = d.po.map(p => { const vals = p.pos.filter(x => x.value !== null); const avg = vals.length ? (vals.reduce((s, x) => s + x.value, 0) / vals.length).toFixed(2) : '–';
    return `<li class="ev"><span>${esc(p.programme)}<div class="muted small">${p.courses} course${p.courses > 1 ? 's' : ''} calculated</div></span><b>avg PO ${avg} / 3</b></li>`; }).join('');
  return `<p class="muted">${esc(college.name)}${college.city ? ' · ' + esc(college.city) : ''}</p><h1>Overall accreditation status</h1>
<div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${fwCards}</div>
<div class="grid3" style="margin-top:14px">
${tile('Evidence this month', a.thisMonth, trend === null ? (a.lastMonth === 0 && a.thisMonth ? 'first month of activity' : '') : `${trend >= 0 ? '+' : ''}${trend}% vs last month (${a.lastMonth})`)}
${tile('Evidence in total', a.total, `${a.approved} approved · ${a.whatsapp} via faculty WhatsApp`)}
${tile('Waiting for IQAC review', a.pending, a.pending > 20 ? 'Ask IQAC to clear the queue' : '')}
${tile('AI reports', a.reportsApproved + ' approved', `${a.reportsDraft} still drafts`)}
</div>
<div class="grid2">
<div class="card"><h3>Needs attention</h3><p class="muted small">Sections below 50% evidence, weakest first</p><ul class="list">${weak || '<li class="muted small">Every section is at 50% or more.</li>'}</ul></div>
<div class="card"><h3>Departments</h3><div class="scroll"><table class="t"><thead><tr><th>Department</th><th>Faculty sending</th><th>Files</th><th>Participation</th></tr></thead><tbody>${deptRows || '<tr><td colspan="4" class="muted">No faculty registered yet.</td></tr>'}</tbody></table></div></div>
<div class="card"><h3>Most active faculty (90 days)</h3><ul class="list">${d.topFaculty.map(t => `<li class="ev"><span>${esc(t.who)}</span><b>${t.n} files</b></li>`).join('') || '<li class="muted small">No WhatsApp evidence yet.</li>'}</ul></div>
<div class="card"><h3>Faculty yet to send anything</h3><ul class="list">${d.silent.map(f => `<li class="ev"><span>${esc(f.name)}</span><span class="muted small">${esc(f.dept || '')}</span></li>`).join('') || '<li class="muted small">Everyone has contributed.</li>'}</ul></div>
${po ? `<div class="card"><h3>NBA PO attainment</h3><ul class="list">${po}</ul><a class="small" href="/app/nba/courses">Course details</a></div>` : ''}
${d.nirfRatios.length ? `<div class="card"><h3>NIRF key ratios ${esc(d.nirfYear)}</h3><ul class="list">${d.nirfRatios.map(x => `<li class="ev"><span>${esc(x.label)}</span><b>${esc(x.value)}${x.unit || ''}</b></li>`).join('')}</ul><p class="muted small">Guides, not an official NIRF score.</p></div>` : ''}
</div>`;
}

module.exports = { data, page };
