// Owner's admin dashboard: all colleges, readiness-check leads, usage and plans.
// Protected by ADMIN_KEY (Railway variable). Visit /admin/login and enter the key.
const crypto = require('crypto');
const { db } = require('./db');
const { FRAMEWORKS } = require('./framework');
const { readiness } = require('./core');
const { esc } = require('./views');
const aiStatus = require('./aiStatus');

// v0.3: lead follow-up and college plan fields
const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
if (!cols('leads').includes('status')) db.exec("ALTER TABLE leads ADD COLUMN status TEXT NOT NULL DEFAULT 'new'; ALTER TABLE leads ADD COLUMN note TEXT;");
if (!cols('colleges').includes('plan')) db.exec("ALTER TABLE colleges ADD COLUMN plan TEXT NOT NULL DEFAULT 'Free'; ALTER TABLE colleges ADD COLUMN plan_until TEXT; ALTER TABLE colleges ADD COLUMN note TEXT;");

const PLANS = ['Free', 'Trial', 'Starter', 'Pro', 'Institution'];
const LEAD_STATUS = ['new', 'contacted', 'demo booked', 'won', 'lost'];

function keyOk(given) {
  const key = process.env.ADMIN_KEY || '';
  if (key.length < 16) return false; // admin is off until a strong key is set
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(key).digest();
  return crypto.timingSafeEqual(a, b);
}
const isAdmin = (req) => req.session?.admin === true && (process.env.ADMIN_KEY || '').length >= 16;
const guard = (req, res, next) => (isAdmin(req) ? next() : res.redirect('/admin/login'));

const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · IQAC One admin</title><link rel="stylesheet" href="/style.css"></head><body>
<header class="top"><a class="brand" href="/admin">IQAC One · Admin</a><nav><a href="/admin">Overview</a><a href="/admin/leads">Leads</a><a href="/admin/colleges">Colleges</a><a href="/admin/leads.csv">Leads CSV</a>
<form method="post" action="/admin/logout" class="inline"><button class="link">Log out</button></form></nav></header><main class="wrap">${body}</main></body></html>`;

const waLink = (phone) => { const d = String(phone || '').replace(/\D/g, ''); return d.length >= 10 ? `https://wa.me/91${d.slice(-10)}` : null; };
const ago = (iso) => { if (!iso) return '—'; const d = Math.floor((Date.now() - Date.parse(iso.replace(' ', 'T') + 'Z')) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
const count = (sql, ...a) => db.prepare(sql).get(...a).n;

function collegeRows() {
  const list = db.prepare('SELECT * FROM colleges ORDER BY created_at DESC').all();
  return list.map(c => ({
    ...c,
    users: count('SELECT COUNT(*) n FROM users WHERE college_id = ?', c.id),
    faculty: count('SELECT COUNT(*) n FROM faculty WHERE college_id = ?', c.id),
    evidence: count('SELECT COUNT(*) n FROM evidence WHERE college_id = ?', c.id),
    whatsapp: count("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND source = 'whatsapp'", c.id),
    drafts: count('SELECT COUNT(*) n FROM reports WHERE college_id = ?', c.id),
    last: db.prepare('SELECT MAX(created_at) t FROM evidence WHERE college_id = ?').get(c.id).t,
    email: db.prepare('SELECT email FROM users WHERE college_id = ? ORDER BY id LIMIT 1').get(c.id)?.email,
    ready: Object.fromEntries(Object.keys(FRAMEWORKS).map(f => [f, readiness(c.id, f).overall]))
  }));
}

function overview() {
  const k = {
    colleges: count('SELECT COUNT(*) n FROM colleges'),
    paying: count("SELECT COUNT(*) n FROM colleges WHERE plan IN ('Starter','Pro','Institution')"),
    leads: count('SELECT COUNT(*) n FROM leads'),
    leads7: count("SELECT COUNT(*) n FROM leads WHERE created_at >= datetime('now','-7 days')"),
    newLeads: count("SELECT COUNT(*) n FROM leads WHERE status = 'new'"),
    faculty: count('SELECT COUNT(*) n FROM faculty'),
    evidence: count('SELECT COUNT(*) n FROM evidence'),
    evidence7: count("SELECT COUNT(*) n FROM evidence WHERE created_at >= datetime('now','-7 days')"),
    whatsapp: count("SELECT COUNT(*) n FROM evidence WHERE source = 'whatsapp'"),
    aiTagged: count('SELECT COUNT(*) n FROM evidence WHERE ai_tagged = 1'),
    drafts: count('SELECT COUNT(*) n FROM reports'),
    courses: count('SELECT COUNT(*) n FROM nba_courses')
  };
  const expiring = db.prepare("SELECT id, name, plan, plan_until FROM colleges WHERE plan_until IS NOT NULL AND plan_until != '' AND plan_until <= date('now','+30 days') ORDER BY plan_until").all();
  const recent = db.prepare(`SELECT e.title, e.source, e.created_at, c.name college FROM evidence e JOIN colleges c ON c.id = e.college_id ORDER BY e.id DESC LIMIT 12`).all();
  const tile = (label, value, sub) => `<div class="card"><div class="muted small">${label}</div><div style="font-size:30px;font-weight:700">${value}</div>${sub ? `<div class="muted small">${sub}</div>` : ''}</div>`;
  const ai = aiStatus.get();
  const aiBanner = !ai.configured ? '<div class="card verdict"><b>AI is off</b><span>Set ANTHROPIC_API_KEY in Railway. Tagging uses keywords and reports give outlines until then.</span></div>'
    : !ai.healthy ? `<div class="card verdict" style="background:#FDE8E8;border-color:#F5B5B5"><b>AI is failing</b><span>${esc(ai.lastError)} · ${esc(ai.lastErrorAt)}. Check ANTHROPIC_API_KEY and Anthropic credit.</span></div>`
    : `<div class="card verdict ok"><b>AI working</b><span>Last success ${esc(ai.lastOk || 'not yet used since restart')}</span></div>`;
  return `<h1>Overview</h1>${aiBanner}
<div class="grid3">
${tile('Colleges', k.colleges, `${k.paying} on a paid plan`)}
${tile('Readiness-check leads', k.leads, `${k.leads7} in the last 7 days · <a href="/admin/leads?status=new">${k.newLeads} not contacted</a>`)}
${tile('Faculty on WhatsApp', k.faculty, '')}
${tile('Evidence files', k.evidence, `${k.evidence7} in the last 7 days · ${k.whatsapp} via WhatsApp`)}
${tile('AI work', k.aiTagged + ' tagged', `${k.drafts} report drafts`)}
${tile('NBA courses', k.courses, 'with CO-PO attainment')}
</div>
<div class="grid2">
<div class="card"><h3>Plans ending in 30 days</h3><ul class="list">${expiring.map(c => `<li class="ev"><span><a href="/admin/colleges#c${c.id}">${esc(c.name)}</a> · ${esc(c.plan)}</span><b>${esc(c.plan_until)}</b></li>`).join('') || '<li class="muted small">None.</li>'}</ul></div>
<div class="card"><h3>Latest evidence, all colleges</h3><ul class="list">${recent.map(e => `<li class="ev"><span><b>${esc(e.title)}</b><div class="muted small">${esc(e.college)} · ${esc(e.source)}</div></span><span class="muted small">${ago(e.created_at)}</span></li>`).join('') || '<li class="muted small">Nothing yet.</li>'}</ul></div>
</div>`;
}

function leadsPage(status) {
  const where = LEAD_STATUS.includes(status) ? 'WHERE status = ?' : '';
  const rows = db.prepare(`SELECT * FROM leads ${where} ORDER BY id DESC LIMIT 500`).all(...(where ? [status] : []));
  const signedUp = new Set(db.prepare('SELECT lower(name) n FROM colleges').all().map(r => r.n));
  const filters = ['all', ...LEAD_STATUS].map(s => `<a class="${(status || 'all') === s ? 'on' : ''}" href="/admin/leads${s === 'all' ? '' : '?status=' + encodeURIComponent(s)}">${s}</a>`).join('');
  const tr = rows.map(l => {
    const wa = waLink(l.phone);
    return `<tr><td>${esc(l.created_at.slice(0, 10))}</td><td><b>${esc(l.college)}</b>${signedUp.has(String(l.college || '').toLowerCase()) ? ' <span class="tag good">signed up</span>' : ''}</td>
<td>${esc(l.name)}<div class="muted small">${esc(l.email || '')}</div></td>
<td>${wa ? `<a href="${wa}" target="_blank" rel="noopener">${esc(l.phone)}</a>` : esc(l.phone)}</td><td><span class="tag ${l.score >= 75 ? 'good' : l.score >= 50 ? 'mid' : 'low'}">${l.score}%</span></td>
<td><form method="post" action="/admin/leads/${l.id}" class="row wrapgap retag"><select name="status" aria-label="Status for ${esc(l.college)}">${LEAD_STATUS.map(s => `<option ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
<input name="note" value="${esc(l.note || '')}" maxlength="300" placeholder="Note" aria-label="Note for ${esc(l.college)}"><button class="btn small ghost">Save</button></form></td></tr>`;
  }).join('');
  return `<h1>Readiness-check leads</h1><p class="muted">Colleges that took the free check. Tap a number to open WhatsApp. Low scores need help most: they are your best prospects.</p>
<nav class="tabs" aria-label="Lead status">${filters}</nav>
<div class="card scroll"><table class="t"><thead><tr><th>Date</th><th>College</th><th>Contact</th><th>WhatsApp</th><th>Score</th><th>Follow-up</th></tr></thead><tbody>${tr || '<tr><td colspan="6" class="muted">No leads.</td></tr>'}</tbody></table></div>`;
}

function collegesPage() {
  const rows = collegeRows();
  const tr = rows.map(c => `<tr id="c${c.id}"><td><b>${esc(c.name)}</b><div class="muted small">${esc(c.city || '')}${c.kind ? ' · ' + esc(c.kind) : ''}</div><div class="muted small">${esc(c.email || '')} · joined ${esc(String(c.created_at).slice(0, 10))}</div></td>
<td>${c.faculty}</td><td>${c.evidence}<div class="muted small">${c.whatsapp} WhatsApp</div></td><td>${c.drafts}</td><td>${ago(c.last)}</td>
<td class="small">${Object.entries(c.ready).map(([f, p]) => `${FRAMEWORKS[f].short} ${p}%`).join('<br>')}</td>
<td><form method="post" action="/admin/colleges/${c.id}" class="stack retag" style="min-width:190px">
<select name="plan" aria-label="Plan for ${esc(c.name)}">${PLANS.map(p => `<option ${p === c.plan ? 'selected' : ''}>${p}</option>`).join('')}</select>
<label class="small">Paid until<input type="date" name="plan_until" value="${esc(c.plan_until || '')}"></label>
<input name="note" value="${esc(c.note || '')}" maxlength="300" placeholder="Note" aria-label="Note for ${esc(c.name)}"><button class="btn small ghost">Save</button></form></td></tr>`).join('');
  return `<h1>Colleges</h1><p class="muted">Every workspace, its usage and plan. Mark payments here until online billing is added.</p>
<div class="card scroll"><table class="t"><thead><tr><th>College</th><th>Faculty</th><th>Evidence</th><th>AI drafts</th><th>Last upload</th><th>Readiness</th><th>Plan</th></tr></thead><tbody>${tr || '<tr><td colspan="7" class="muted">No colleges yet.</td></tr>'}</tbody></table></div>`;
}

function mount(app) {
  app.get('/admin/login', (req, res) => res.send(shell('Log in', `<div class="narrow card stack"><h1>Admin log in</h1>
${(process.env.ADMIN_KEY || '').length < 16 ? '<p class="err">Admin is switched off: set ADMIN_KEY (16+ characters) in Railway.</p>' : ''}
${req.query.e ? '<p class="err">Wrong key.</p>' : ''}
<form method="post" action="/admin/login" class="stack"><label>Admin key<input type="password" name="key" required autocomplete="current-password"></label><button class="btn">Log in</button></form></div>`)));
  app.post('/admin/login', (req, res) => {
    if (!keyOk(req.body.key)) return res.redirect('/admin/login?e=1');
    req.session.admin = true;
    res.redirect('/admin');
  });
  app.post('/admin/logout', (req, res) => { if (req.session) req.session.admin = false; res.redirect('/admin/login'); });
  app.get('/admin', guard, (req, res) => res.send(shell('Overview', overview())));
  app.get('/admin/leads', guard, (req, res) => res.send(shell('Leads', leadsPage(req.query.status))));
  app.post('/admin/leads/:id', guard, (req, res) => {
    const status = LEAD_STATUS.includes(req.body.status) ? req.body.status : 'new';
    db.prepare('UPDATE leads SET status = ?, note = ? WHERE id = ?').run(status, String(req.body.note || '').slice(0, 300), Number(req.params.id));
    res.redirect('/admin/leads');
  });
  app.get('/admin/colleges', guard, (req, res) => res.send(shell('Colleges', collegesPage())));
  app.post('/admin/colleges/:id', guard, (req, res) => {
    const plan = PLANS.includes(req.body.plan) ? req.body.plan : 'Free';
    const until = /^\d{4}-\d{2}-\d{2}$/.test(req.body.plan_until || '') ? req.body.plan_until : null;
    db.prepare('UPDATE colleges SET plan = ?, plan_until = ?, note = ? WHERE id = ?').run(plan, until, String(req.body.note || '').slice(0, 300), Number(req.params.id));
    res.redirect(`/admin/colleges#c${Number(req.params.id)}`);
  });
  app.get('/admin/leads.csv', guard, (req, res) => {
    const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
    const rows = db.prepare('SELECT * FROM leads ORDER BY id DESC').all();
    const lines = [['Date', 'College', 'Name', 'Phone', 'Email', 'Score', 'Status', 'Note'].map(q).join(',')]
      .concat(rows.map(l => [l.created_at, l.college, l.name, l.phone, l.email, l.score, l.status, l.note].map(q).join(',')));
    res.type('text/csv').attachment('iqac-one-leads.csv').send(lines.join('\n'));
  });
}

module.exports = { mount, keyOk };
