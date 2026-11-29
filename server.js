const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieSession = require('cookie-session');
const multer = require('multer');
const { db, UPLOAD_DIR } = require('./db');
const { ATTRIBUTES, ITEM_INDEX } = require('./framework');
const core = require('./core');
const v = require('./views');
const whatsapp = require('./whatsapp');
const reports = require('./reports');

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
const currentUser = (req) => req.session?.uid ? db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.uid) : null;
function auth(req, res, next) {
  const u = currentUser(req);
  if (!u) return res.redirect('/login');
  req.user = u;
  req.college = db.prepare('SELECT * FROM colleges WHERE id = ?').get(u.college_id);
  next();
}
const withLabel = (e) => ({ ...e, itemLabel: e.item_key ? `${ITEM_INDEX[e.item_key].attribute}. ${ITEM_INDEX[e.item_key].label}` : null });

// ---------- public ----------
app.get('/health', (req, res) => res.json({ ok: true }));
app.get('/', (req, res) => currentUser(req) ? res.redirect('/app') : page(res, 'NAAC readiness, automated', v.home()));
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
  res.redirect('/app');
});
app.post('/logout', (req, res) => { req.session = null; res.redirect('/'); });

// ---------- college workspace ----------
app.get('/app', auth, (req, res) => {
  const r = core.readiness(req.college.id);
  const pending = db.prepare("SELECT COUNT(*) n FROM evidence WHERE college_id = ? AND status = 'pending'").get(req.college.id).n;
  page(res, 'Dashboard', v.dashboard(req.college, r, pending), req.user);
});
app.get('/app/attr/:no', auth, (req, res) => {
  const r = core.readiness(req.college.id);
  const a = r.attrs.find(x => x.no === Number(req.params.no));
  if (!a) return res.redirect('/app');
  const rows = db.prepare('SELECT * FROM evidence WHERE college_id = ? AND attribute_no = ? ORDER BY created_at DESC').all(req.college.id, a.no).map(withLabel);
  const byItem = {};
  for (const e of rows) (byItem[e.item_key] ||= []).push(e);
  page(res, a.name, v.attrPage(a, byItem), req.user);
});
app.get('/app/upload', auth, (req, res) => page(res, 'Upload', v.uploadPage(req.query.item), req.user));
app.post('/app/upload', auth, upload.single('file'), async (req, res) => {
  if (!req.file) return page(res, 'Upload', v.uploadPage(null), req.user);
  const r = await core.saveEvidence(req.college.id, { buffer: req.file.buffer, mime: req.file.mimetype, originalName: req.file.originalname,
    text: req.body.text, source: 'upload', submittedBy: req.user.name, itemKey: req.body.item || null });
  const where = r.item ? `${v.esc(r.item.attributeName)} › ${v.esc(r.item.label)}${r.ai ? ' (AI-tagged)' : ''}` : 'the review queue (not tagged yet)';
  page(res, 'Upload', v.uploadPage(null, `Saved "${v.esc(r.title)}" under ${where}.`), req.user);
});
app.get('/app/review', auth, (req, res) => {
  const items = db.prepare("SELECT * FROM evidence WHERE college_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 200").all(req.college.id).map(withLabel);
  page(res, 'Review', v.reviewPage(items), req.user);
});
// IQAC changes an item's checklist tag (fixes the AI, or tags an untagged file)
app.post('/app/evidence/:id/retag', auth, (req, res) => {
  const item = ITEM_INDEX[req.body.item];
  if (item) db.prepare("UPDATE evidence SET item_key = ?, attribute_no = ?, ai_tagged = 0, ai_note = 'changed by IQAC' WHERE id = ? AND college_id = ?")
    .run(req.body.item, item.attribute, Number(req.params.id), req.college.id);
  const back = String(req.body.back || '');
  res.redirect(/^\/app\/(review|attr\/\d{1,2})$/.test(back) ? back : '/app/review');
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
  const rows = db.prepare('SELECT * FROM evidence WHERE college_id = ? ORDER BY attribute_no, item_key, created_at').all(req.college.id);
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const lines = [['Attribute', 'Checklist item', 'Title', 'Status', 'Source', 'Submitted by', 'Date'].map(q).join(',')];
  for (const e of rows) {
    const it = e.item_key ? ITEM_INDEX[e.item_key] : null;
    lines.push([it ? `${it.attribute}. ${it.attributeName}` : 'Untagged', it ? it.label : '', e.title, e.status, e.source, e.submitted_by, e.created_at].map(q).join(','));
  }
  res.type('text/csv').attachment('iqac-one-evidence-index.csv').send(lines.join('\n'));
});

// ---------- AI report writer ----------
app.get('/app/reports', auth, (req, res) => {
  const list = db.prepare('SELECT id, title, status, model, created_at FROM reports WHERE college_id = ? ORDER BY id DESC LIMIT 100').all(req.college.id);
  page(res, 'AI reports', v.reportsPage(list, reports.KINDS, reports.aiEnabled()), req.user);
});
app.post('/app/reports', auth, async (req, res, next) => {
  try {
    const kind = String(req.body.kind || '');
    const id = await reports.generate(req.college, kind, kind === 'attribute' ? Number(req.body.attribute) : null);
    res.redirect(`/app/reports/${id}`);
  } catch (e) { next(e); }
});
const ownReport = (req) => db.prepare('SELECT * FROM reports WHERE id = ? AND college_id = ?').get(Number(req.params.id), req.college.id);
app.get('/app/reports/:id', auth, (req, res) => {
  const r = ownReport(req);
  if (!r) return res.redirect('/app/reports');
  page(res, r.title, v.reportPage(r), req.user);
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
module.exports = app;
