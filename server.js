const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieSession = require('cookie-session');
const multer = require('multer');
const { db, UPLOAD_DIR } = require('./db');
const { ATTRIBUTES, FRAMEWORKS, LINKED, ITEM_INDEX, where } = require('./framework');
const core = require('./core');
const v = require('./views');
const whatsapp = require('./whatsapp');
const reports = require('./reports');
const nba = require('./nba');
const nirf = require('./nirf');
const overview = require('./overview');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));
whatsapp.mount(app, express); // JSON routes before the form parser
app.use(express.urlencoded({ extended: false, limit: '200kb' }));
app.use(cookieSession({
  name: 'iqac1', keys: [process.env.SESSION_SECRET || 'dev-only-change-me'],
  maxAge: 30 * 24 * 3600 * 1000, sameSite: 'lax', httpOnly: true,
  secure: process.env.NODE_ENV === 'production'
}));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const page = (res, title, body, user) => res.send(v.layout(title, body, user));
require('./admin').mount(app);
const currentUser = (req) => req.session?.uid ? db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.uid) : null;
function auth(req, res, next) {
  const u = currentUser(req);
  if (!u) return res.redirect('/login');
  req.user = u;
  req.college = db.prepare('SELECT * FROM colleges WHERE id = ?').get(u.college_id);
  next();
}
const canEdit = (u) => !!u && u.role !== 'principal';
// Principals are view-only: block every change, and send them away from IQAC-only pages
app.use('/app', (req, res, next) => {
  const u = currentUser(req);
  if (!u || canEdit(u)) return next();
  if (req.method !== 'GET') return res.status(403).send(v.layout('View only', '<h1>View-only login</h1><p>Principal logins can see everything but cannot make changes. Ask your IQAC coordinator.</p><p><a href="/app/overview">Back to overview</a></p>', u));
  if (/^\/(review|upload|faculty|team)(\/|$)/.test(req.path)) return res.redirect('/app/overview');
  next();
});
const landing = (u) => (u.role === 'principal' ? '/app/overview' : '/app');
const withLabel = (e) => ({ ...e, itemLabel: e.item_key ? where(e.item_key) : null });

// ---------- public ----------
app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/', (req, res) => currentUser(req) ? res.redirect(landing(currentUser(req))) : page(res, 'NAAC readiness, automated', v.home()));
app.get('/check', (req, res) => page(res, 'Free readiness check', v.checkForm(), currentUser(req)));
app.post('/check', (req, res) => {
  const r = core.scoreCheck(req.body);
  const b = req.body;
  db.prepare('INSERT INTO leads (college, name, phone, email, answers, score) VALUES (?,?,?,?,?,?)')
    .run(String(b.college || '').slice(0, 160), String(b.name || '').slice(0, 100), core.normPhone(b.phone), String(b.email || '').slice(0, 160), JSON.stringify(b), r.score);
  page(res, 'Your readiness report', v.checkResult(r, b.college || 'Your college'), currentUser(req));
});

app.get('/signup', (req, res) => page(res, 'Sign up', v.authForm('signup')));
app.post('/signup', (req, res) => {
  const { college, city, kind, name, email, password } = req.body;
  const mail = String(email || '').trim().toLowerCase();
  if (!college || !name || !mail || String(password || '').length < 8) return page(res, 'Sign up', v.authForm('signup', 'Fill all fields; password needs 8+ characters.'));
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(mail)) return page(res, 'Sign up', v.authForm('signup', 'That email already has an account. Log in instead.'));
  const c = db.prepare('INSERT INTO colleges (name, city, kind) VALUES (?,?,?)').run(String(college).slice(0, 160), String(city || '').slice(0, 80), String(kind || '').slice(0, 40));
  const u = db.prepare('INSERT INTO users (college_id, name, email, pass_hash) VALUES (?,?,?,?)').run(c.lastInsertRowid, String(name).slice(0, 100), mail, core.hashPassword(password));
  req.session.uid = Number(u.lastInsertRowid);
  res.redirect('/app');
});
app.get('/login', (req, res) => page(res, 'Log in', v.authForm('login')));
app.post('/login', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(String(req.body.email || '').trim().toLowerCase());
  if (!u || !core.checkPassword(String(req.body.password || ''), u.pass_hash)) return page(res, 'Log in', v.authForm('login', 'Wrong email or password.'));
  req.session.uid = u.id;
  res.redirect(landing(u));
});
app.post('/logout', (req, res) => { req.session = null; res.redirect('/'); });

// ---------- college workspace ----------
const summaryOf = (collegeId) => Object.fromEntries(Object.keys(FRAMEWORKS).map(f => [f, core.readiness(collegeId, f).overall]));
const pendingCount = (collegeId) => db.prepare("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND status = 'pending'").get(collegeId).n;
// Extra panel on a framework dashboard (NBA attainment, NIRF data sheet)
const extraPanel = { nba: () => v.nbaPanel(), nirf: () => v.nirfPanel() };

function showDashboard(req, res, fwId) {
  const r = core.readiness(req.college.id, fwId);
  const extra = extraPanel[fwId] ? extraPanel[fwId](req) : '';
  page(res, `${FRAMEWORKS[fwId].short} dashboard`, v.dashboard(req.college, r, pendingCount(req.college.id), summaryOf(req.college.id), extra, canEdit(req.user)), req.user);
}
function showSection(req, res, fwId, no) {
  const r = core.readiness(req.college.id, fwId);
  const a = r.attrs.find(x => x.no === no);
  if (!a) return res.redirect(v.fwHome(fwId));
  const byItem = core.evidenceForSection(req.college.id, fwId, no);
  for (const k of Object.keys(byItem)) byItem[k] = byItem[k].map(withLabel);
  page(res, a.name, v.attrPage(a, byItem, fwId, canEdit(req.user)), req.user);
}
app.get('/app', auth, (req, res) => showDashboard(req, res, 'naac'));
app.get('/app/attr/:no', auth, (req, res) => showSection(req, res, 'naac', Number(req.params.no)));
app.get('/app/f/:fw', auth, (req, res) => FRAMEWORKS[req.params.fw] ? showDashboard(req, res, req.params.fw) : res.redirect('/app'));
app.get('/app/f/:fw/:no(\\d+)', auth, (req, res) => FRAMEWORKS[req.params.fw] ? showSection(req, res, req.params.fw, Number(req.params.no)) : res.redirect('/app'));
app.get('/app/upload', auth, (req, res) => page(res, 'Upload', v.uploadPage(req.query.item), req.user));
app.post('/app/upload', auth, upload.single('file'), async (req, res) => {
  if (!req.file) return page(res, 'Upload', v.uploadPage(null), req.user);
  const r = await core.saveEvidence(req.college.id, { buffer: req.file.buffer, mime: req.file.mimetype, originalName: req.file.originalname,
    text: req.body.text, source: 'upload', submittedBy: req.user.name, itemKey: req.body.item || null });
  const placed = r.item ? `${v.esc(where(r.item.key))}${r.ai ? ' (AI-tagged)' : ''}` : 'the review queue (not tagged yet)';
  page(res, 'Upload', v.uploadPage(null, `Saved "${v.esc(r.title)}" under ${placed}.`), req.user);
});
app.get('/app/review', auth, (req, res) => {
  const items = db.prepare("SELECT * FROM evidence WHERE college_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 200").all(req.college.id).map(withLabel);
  page(res, 'Review', v.reviewPage(items), req.user);
});
// IQAC changes an item's checklist tag (fixes the AI, or tags an untagged file)
app.post('/app/evidence/:id/retag', auth, (req, res) => {
  const item = ITEM_INDEX[req.body.item];
  if (item) db.prepare("UPDATE evidence SET item_key = ?, framework = ?, attribute_no = ?, ai_tagged = 0, ai_note = 'changed by IQAC' WHERE id = ? AND college_id = ?")
    .run(req.body.item, item.framework, item.attribute, Number(req.params.id), req.college.id);
  const back = String(req.body.back || '');
  res.redirect(/^\/app\/(review|attr\/\d{1,2}|f\/(nba|nirf|iso)(\/\d{1,2})?)$/.test(back) ? back : '/app/review');
});
app.post('/app/evidence/:id/:action', auth, (req, res) => {
  const status = { approve: 'approved', reject: 'rejected' }[req.params.action];
  if (status) db.prepare('UPDATE evidence SET status = ? WHERE id = ? AND college_id = ?').run(status, Number(req.params.id), req.college.id);
  res.redirect('/app/review');
});
app.get('/app/file/:id', auth, (req, res) => {
  const e = db.prepare('SELECT * FROM evidence WHERE id = ? AND college_id = ?').get(Number(req.params.id), req.college.id);
  if (!e || !e.stored_name) return res.sendStatus(404);
  const p = path.join(UPLOAD_DIR, path.basename(e.stored_name));
  if (!fs.existsSync(p)) return res.sendStatus(404);
  res.type(e.mime || 'application/octet-stream').sendFile(p);
});
app.get('/app/faculty', auth, (req, res) => {
  const list = db.prepare('SELECT * FROM faculty WHERE college_id = ? ORDER BY name').all(req.college.id);
  const msgs = {
    added: { ok: true, text: 'Faculty added. They can now send evidence on WhatsApp.' },
    removed: { ok: true, text: 'Number removed. Files it already sent stay in your vault.' },
    taken: { ok: false, text: 'That number is already registered, here or with another college. Ask them to use a different number, or have it removed there first.' },
    invalid: { ok: false, text: 'Enter a name and a 10-digit mobile number.' }
  };
  page(res, 'Faculty', v.facultyPage(list, process.env.WHATSAPP_DISPLAY_NUMBER, msgs[req.query.m]), req.user);
});
app.post('/app/faculty', auth, (req, res) => {
  const phone = core.normPhone(req.body.phone);
  if (!req.body.name || phone.length !== 10) return res.redirect('/app/faculty?m=invalid');
  if (db.prepare('SELECT 1 FROM faculty WHERE phone = ?').get(phone)) return res.redirect('/app/faculty?m=taken');
  db.prepare('INSERT INTO faculty (college_id, name, phone, dept) VALUES (?,?,?,?)').run(req.college.id, String(req.body.name).slice(0, 100), phone, String(req.body.dept || '').slice(0, 80));
  res.redirect('/app/faculty?m=added');
});
app.post('/app/faculty/:id/delete', auth, (req, res) => {
  db.prepare('DELETE FROM faculty WHERE id = ? AND college_id = ?').run(Number(req.params.id), req.college.id);
  res.redirect('/app/faculty?m=removed');
});
app.get('/app/export.csv', auth, (req, res) => {
  const rows = db.prepare('SELECT * FROM evidence WHERE college_id = ? ORDER BY framework, attribute_no, item_key, created_at').all(req.college.id);
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [['Framework', 'Section', 'Checklist item', 'Also counts for', 'Title', 'Status', 'Source', 'Submitted by', 'Date'].map(q).join(',')];
  for (const e of rows) {
    const it = e.item_key ? ITEM_INDEX[e.item_key] : null;
    const also = it ? [...LINKED[it.key]].filter(k => k !== it.key).map(k => `${ITEM_INDEX[k].fwShort} ${ITEM_INDEX[k].attribute}`).join('; ') : '';
    lines.push([it ? it.fwShort : 'Untagged', it ? `${it.unit} ${it.attribute}. ${it.attributeName}` : '', it ? it.label : '', also, e.title, e.status, e.source, e.submitted_by, e.created_at].map(q).join(','));
  }
  res.type('text/csv').attachment('iqac-one-evidence-index.csv').send(lines.join('\n'));
});

// ---------- Overall view (principal's landing page) ----------
app.get('/app/overview', auth, (req, res) => page(res, 'Overall status', overview.page(req.college, overview.data(req.college.id)), req.user));

// ---------- Team logins (IQAC adds the principal) ----------
app.get('/app/team', auth, (req, res) => {
  const users = db.prepare('SELECT id, name, email, role FROM users WHERE college_id = ? ORDER BY id').all(req.college.id);
  const msgs = { added: { ok: true, text: 'Login added. Share the email and password with them.' }, removed: { ok: true, text: 'Login removed.' },
    taken: { ok: false, text: 'That email already has a login.' }, invalid: { ok: false, text: 'Enter a name, an email and a password of 8+ characters.' } };
  page(res, 'Team', v.teamPage(users, req.user, msgs[req.query.m]), req.user);
});
app.post('/app/team', auth, (req, res) => {
  const mail = String(req.body.email || '').trim().toLowerCase();
  const role = req.body.role === 'iqac' ? 'iqac' : 'principal';
  if (!req.body.name || !/^[^@\s]+@[^@\s]+$/.test(mail) || String(req.body.password || '').length < 8) return res.redirect('/app/team?m=invalid');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(mail)) return res.redirect('/app/team?m=taken');
  db.prepare('INSERT INTO users (college_id, name, email, pass_hash, role) VALUES (?,?,?,?,?)').run(req.college.id, String(req.body.name).slice(0, 100), mail, core.hashPassword(req.body.password), role);
  res.redirect('/app/team?m=added');
});
app.post('/app/team/:id/delete', auth, (req, res) => {
  if (Number(req.params.id) !== req.user.id) db.prepare('DELETE FROM users WHERE id = ? AND college_id = ?').run(Number(req.params.id), req.college.id);
  res.redirect('/app/team?m=removed');
});

// ---------- NBA: courses and CO-PO attainment ----------
const ownCourse = (req) => db.prepare('SELECT * FROM nba_courses WHERE id = ? AND college_id = ?').get(Number(req.params.id), req.college.id);
app.get('/app/nba/courses', auth, (req, res) => {
  const courses = db.prepare('SELECT * FROM nba_courses WHERE college_id = ? ORDER BY programme, code').all(req.college.id);
  page(res, 'NBA courses', v.nbaCoursesPage(courses, nba.programmeSummary(req.college.id), nba.POS), req.user);
});
app.post('/app/nba/courses', auth, (req, res) => {
  const { programme, code, name, year } = req.body;
  const coCount = Math.min(8, Math.max(2, Number(req.body.co_count) || 5));
  if (!programme || !code || !name) return res.redirect('/app/nba/courses');
  const r = db.prepare('INSERT INTO nba_courses (college_id, programme, code, name, year, co_count) VALUES (?,?,?,?,?,?)')
    .run(req.college.id, String(programme).slice(0, 80), String(code).slice(0, 20), String(name).slice(0, 120), String(year || '').slice(0, 9), coCount);
  res.redirect(`/app/nba/courses/${r.lastInsertRowid}`);
});
app.get('/app/nba/courses/:id', auth, (req, res) => {
  const c = ownCourse(req);
  if (!c) return res.redirect('/app/nba/courses');
  page(res, c.code, v.nbaCoursePage(c, nba.POS, nba.LEVELS, c.result ? JSON.parse(c.result) : null, req.query.saved ? 'Saved and calculated.' : ''), req.user);
});
app.post('/app/nba/courses/:id', auth, (req, res) => {
  const c = ownCourse(req);
  if (!c) return res.redirect('/app/nba/courses');
  const mapping = {};
  for (let i = 1; i <= c.co_count; i++) for (const po of nba.POS) {
    const w = Number(req.body[`m_CO${i}_${po}`]) || 0;
    if (w >= 1 && w <= 3) (mapping[`CO${i}`] ||= {})[po] = w;
  }
  const marks = String(req.body.marks || '').slice(0, 200000);
  const target = Math.min(100, Math.max(1, Number(req.body.target_pct) || 60));
  const updated = { ...c, mapping: JSON.stringify(mapping), marks, target_pct: target };
  const result = nba.compute(updated);
  db.prepare('UPDATE nba_courses SET mapping = ?, marks = ?, target_pct = ?, result = ? WHERE id = ?')
    .run(updated.mapping, marks, target, result.students ? JSON.stringify(result) : null, c.id);
  // The calculation itself is Criterion 3 evidence (mapping + attainment), recorded once per course
  if (result.students) {
    const title = `CO-PO attainment: ${c.code} ${c.name}${c.year ? ' (' + c.year + ')' : ''}`;
    if (!db.prepare("SELECT 1 FROM evidence WHERE college_id = ? AND title = ? AND source = 'calculator'").get(req.college.id, title))
      db.prepare("INSERT INTO evidence (college_id, item_key, framework, attribute_no, title, source, submitted_by, status) VALUES (?, 'nba_attainment', 'nba', 3, ?, 'calculator', ?, 'approved')")
        .run(req.college.id, title, req.user.name);
    if (Object.keys(mapping).length && !db.prepare("SELECT 1 FROM evidence WHERE college_id = ? AND title = ? AND source = 'calculator'").get(req.college.id, 'CO-PO mapping: ' + c.code))
      db.prepare("INSERT INTO evidence (college_id, item_key, framework, attribute_no, title, source, submitted_by, status) VALUES (?, 'nba_co_po', 'nba', 3, ?, 'calculator', ?, 'approved')")
        .run(req.college.id, 'CO-PO mapping: ' + c.code, req.user.name);
  }
  res.redirect(`/app/nba/courses/${c.id}?saved=1`);
});

// ---------- NIRF data sheet ----------
const currentYear = () => { const d = new Date(); const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}`; };
app.get('/app/nirf/data', auth, (req, res) => {
  const year = /^\d{4}-\d{2}$/.test(req.query.year || '') ? req.query.year : currentYear();
  const years = [...new Set([currentYear(), ...nirf.years(req.college.id)])];
  const data = nirf.get(req.college.id, year);
  page(res, 'NIRF data sheet', v.nirfPage(year, years, data, nirf.FIELDS, nirf.derive(data), req.query.saved ? 'Saved.' : ''), req.user);
});
app.post('/app/nirf/data', auth, (req, res) => {
  const year = /^\d{4}-\d{2}$/.test(req.query.year || '') ? req.query.year : currentYear();
  nirf.save(req.college.id, year, req.body);
  res.redirect(`/app/nirf/data?year=${year}&saved=1`);
});

// ---------- AI report writer ----------
app.get('/app/reports', auth, (req, res) => {
  const list = db.prepare('SELECT id, title, status, model, created_at FROM reports WHERE college_id = ? ORDER BY id DESC LIMIT 100').all(req.college.id);
  page(res, 'AI reports', v.reportsPage(list, reports.KINDS, reports.aiEnabled(), canEdit(req.user)), req.user);
});
app.post('/app/reports', auth, async (req, res, next) => {
  try {
    let kind = String(req.body.kind || '');
    let section = String(req.body.section || '');
    if (kind === 'attribute') { kind = 'section'; section = `naac:${Number(req.body.attribute) || 1}`; } // older form
    const id = await reports.generate(req.college, kind, section);
    res.redirect(`/app/reports/${id}`);
  } catch (e) { next(e); }
});
const ownReport = (req) => db.prepare('SELECT * FROM reports WHERE id = ? AND college_id = ?').get(Number(req.params.id), req.college.id);
app.get('/app/reports/:id', auth, (req, res) => {
  const r = ownReport(req);
  if (!r) return res.redirect('/app/reports');
  page(res, r.title, v.reportPage(r, canEdit(req.user)), req.user);
});
app.post('/app/reports/:id', auth, (req, res) => {
  const r = ownReport(req);
  if (!r) return res.redirect('/app/reports');
  const status = req.body.action === 'approve' ? 'approved' : 'ai_draft';
  db.prepare("UPDATE reports SET content = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(String(req.body.content || '').slice(0, 200000), status, r.id);
  res.redirect(`/app/reports/${r.id}`);
});
app.get('/app/reports/:id/download', auth, (req, res) => {
  const r = ownReport(req);
  if (!r) return res.sendStatus(404);
  res.type('text/plain').attachment(`${r.title.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.txt`).send(r.content);
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 500).send(v.layout('Error', `<h1>Something went wrong</h1><p>${err.code === 'LIMIT_FILE_SIZE' ? 'File is larger than 20 MB.' : 'Please try again.'}</p>`));
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`IQAC One on :${PORT} (AI tagging: ${process.env.ANTHROPIC_API_KEY ? 'Claude' : 'keywords'})`));
if (require.main === module) { try { require('./crm').start(); } catch (e) { console.error('CRM sync start failed:', e.message); } }
module.exports = app;
