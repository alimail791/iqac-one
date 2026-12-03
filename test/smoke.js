// End-to-end smoke test: node test/smoke.js (uses a temp data folder, no AI key needed)
const os = require('os');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iqac1-'));
process.env.INTAKE_API_KEY = 'test-key';
process.env.WHATSAPP_VERIFY_TOKEN = 'verify-me';
process.env.ADMIN_KEY = 'test-admin-key-123456';
delete process.env.ANTHROPIC_API_KEY;
const app = require('../server');

(async () => {
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  let cookie = '';
  const req = async (p, opts = {}) => {
    const res = await fetch(base + p, { redirect: 'manual', ...opts, headers: { ...(opts.headers || {}), cookie } });
    const sc = res.headers.getSetCookie?.() || [];
    if (sc.length) cookie = sc.map(c => c.split(';')[0]).join('; ');
    return res;
  };
  const form = (o) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });
  const ok = (name) => console.log('ok -', name);

  assert.match(await (await req('/')).text(), /IQAC One/); ok('home');
  const chk = await (await req('/check', form({ q1: 'yes', q2: 'yes', q3: 'partly', college: 'Test College', name: 'A', phone: '+91 98765 43210' }))).text();
  assert.match(chk, /Test College: \d+% ready/); ok('readiness check');

  let r = await req('/signup', form({ college: 'Raise College', city: 'Chennai', kind: 'Affiliated college', name: 'IQAC Head', email: 'iqac@example.com', password: 'secret123' }));
  assert.equal(r.status, 302); ok('signup');
  assert.match(await (await req('/app')).text(), /Not ready yet: 10 attributes/); ok('dashboard empty');

  const fd = new FormData();
  fd.append('file', new Blob([Buffer.from('%PDF-1.4 test')], { type: 'application/pdf' }), 'fdp-certificate.pdf');
  fd.append('text', 'FDP on AI in teaching, Dr Kumar');
  fd.append('item', '');
  const up = await (await req('/app/upload', { method: 'POST', body: fd })).text();
  assert.match(up, /Faculty Resources/); ok('upload + keyword tag');

  await req('/app/faculty', form({ name: 'Dr Priya', phone: '+91 90000 11111', dept: 'Physics' }));
  assert.match(await (await req('/app/faculty')).text(), /9000011111/); ok('faculty added');

  const bad = await fetch(base + '/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(bad.status, 401); ok('intake rejects missing key');
  const intake = await (await fetch(base + '/api/intake', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
    body: JSON.stringify({ phone: '919000011111', text: 'NSS blood donation camp, 84 donors', media_base64: Buffer.from('fakejpg').toString('base64'), mime: 'image/jpeg', filename: 'camp.jpg' }) })).json();
  assert.match(intake.reply, /Extended Curricular/); ok('WhatsApp intake via WA-bot API');
  const stranger = await (await fetch(base + '/api/intake', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' }, body: JSON.stringify({ phone: '911234567890', text: 'hello there' }) })).json();
  assert.match(stranger.reply, /not registered/); ok('unknown number refused');

  const review = await (await req('/app/review')).text();
  const id = review.match(/\/app\/evidence\/(\d+)\/approve/)[1];
  await req(`/app/evidence/${id}/approve`, { method: 'POST' });
  assert.match(await (await req('/app/attr/2')).text(), /Approved|Submitted/); ok('approve');

  const csv = await (await req('/app/export.csv')).text();
  assert.match(csv, /Faculty Resources/); ok('export csv');
  assert.equal(await (await fetch(base + '/webhook/whatsapp?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=42')).text(), '42'); ok('webhook verify');

  const isFac = await (await fetch(base + '/api/is-faculty?phone=919000011111', { headers: { 'x-api-key': 'test-key' } })).json();
  assert.equal(isFac.faculty, true);
  const notFac = await (await fetch(base + '/api/is-faculty?phone=918888800000', { headers: { 'x-api-key': 'test-key' } })).json();
  assert.equal(notFac.faculty, false); ok('is-faculty check');

  r = await req('/app/reports', form({ kind: 'attribute', attribute: '2' }));
  assert.equal(r.status, 302);
  const repUrl = r.headers.get('location');
  const rep = await (await req(repUrl)).text();
  assert.match(rep, /Faculty Resources/);
  assert.match(rep, /\[E\d+\]/); ok('report draft cites evidence');
  await req(repUrl, form({ content: 'Edited narrative [E1]', action: 'approve' }));
  { const t = await (await req(repUrl)).text(); assert.match(t, /Edited narrative/); assert.match(t, /tag good">Approved/); } ok('report edit + approve');
  assert.match(await (await req(repUrl + '/download')).text(), /Edited narrative/); ok('report download');

  // Change item: an untagged upload gets tagged by IQAC and starts counting
  const fd2 = new FormData();
  fd2.append('file', new Blob([Buffer.from('%PDF-1.4 x')], { type: 'application/pdf' }), 'scan001.pdf');
  fd2.append('text', 'misc scan'); fd2.append('item', '');
  assert.match(await (await req('/app/upload', { method: 'POST', body: fd2 })).text(), /not tagged yet/); ok('untagged upload');
  const rv = await (await req('/app/review')).text();
  const untaggedId = rv.match(/<b>misc scan<\/b>[\s\S]*?\/app\/evidence\/(\d+)\/retag/)[1];
  r = await req(`/app/evidence/${untaggedId}/retag`, form({ item: 'green_audit', back: '/app/attr/10' }));
  assert.equal(r.headers.get('location'), '/app/attr/10');
  assert.match(await (await req('/app/attr/10')).text(), /misc scan/); ok('change item');
  r = await req(`/app/evidence/${untaggedId}/retag`, form({ item: 'green_audit', back: 'https://evil.example' }));
  assert.equal(r.headers.get('location'), '/app/review'); ok('change item: safe redirect');

  // Faculty: duplicate across colleges is refused with a message; remove frees the number
  const myCookie = cookie;
  cookie = '';
  await req('/signup', form({ college: 'Other College', name: 'X', email: 'other@example.com', password: 'secret123' }));
  r = await req('/app/faculty', form({ name: 'Dr Priya', phone: '9000011111', dept: 'Physics' }));
  assert.equal(r.headers.get('location'), '/app/faculty?m=taken');
  assert.match(await (await req('/app/faculty?m=taken')).text(), /already registered/); ok('number taken by another college');
  const otherCookie = cookie;
  cookie = myCookie;
  const facId = (await (await req('/app/faculty')).text()).match(/\/app\/faculty\/(\d+)\/delete/)[1];
  cookie = otherCookie;
  await req(`/app/faculty/${facId}/delete`, { method: 'POST' });
  cookie = myCookie;
  assert.match(await (await req('/app/faculty')).text(), /9000011111/); ok('other college cannot remove my faculty');
  await req(`/app/faculty/${facId}/delete`, { method: 'POST' });
  assert.doesNotMatch(await (await req('/app/faculty')).text(), /9000011111/); ok('remove faculty');
  cookie = otherCookie;
  r = await req('/app/faculty', form({ name: 'Dr Priya', phone: '9000011111', dept: 'Physics' }));
  assert.equal(r.headers.get('location'), '/app/faculty?m=added'); ok('freed number can join another college');

  // ---------- NBA / NIRF / ISO ----------
  cookie = myCookie;
  // Cross-mapping: the FDP certificate filed for NAAC also counts for NBA Criterion 5 and ISO Clause 7
  const nba5 = await (await req('/app/f/nba/5')).text();
  assert.match(nba5, /Faculty development and training[\s\S]*?(Submitted|Approved)/); ok('NAAC FDP counts for NBA criterion 5');
  assert.match(await (await req('/app/f/iso/7')).text(), /Competence and training records[\s\S]*?(Submitted|Approved)/); ok('…and ISO clause 7');
  const nbaDash = await (await req('/app/f/nba')).text();
  assert.match(nbaDash, /NBA programme accreditation readiness/);
  assert.match(nbaDash, /class="on">NBA/); ok('NBA dashboard + tabs');
  assert.match(await (await req('/app/f/nirf')).text(), /NIRF data sheet/);
  assert.match(await (await req('/app/f/iso')).text(), /ISO 21001/); ok('NIRF and ISO dashboards');
  assert.equal((await req('/app/f/xyz')).headers.get('location'), '/app'); ok('unknown framework redirects');

  // WhatsApp reply names the framework and the linked ones
  const facReply = await (await fetch(base + '/api/intake', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
    body: JSON.stringify({ phone: '919000022222', text: 'x' }) })).json();
  assert.match(facReply.reply, /not registered/);
  await req('/app/faculty', form({ name: 'Dr Ravi', phone: '9000022222', dept: 'CSE' }));
  const fdpReply = await (await fetch(base + '/api/intake', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': 'test-key' },
    body: JSON.stringify({ phone: '919000022222', text: 'FDP certificate on cloud computing', media_base64: Buffer.from('x').toString('base64'), mime: 'application/pdf', filename: 'fdp.pdf' }) })).json();
  assert.match(fdpReply.reply, /NAAC Attribute 2[\s\S]*Also counts for NBA, ISO/); ok('WhatsApp reply shows cross-framework credit');

  // Retag straight to an ISO item and come back to the ISO page
  const isoRv = await (await req('/app/review')).text();
  const anyId = isoRv.match(/\/app\/evidence\/(\d+)\/retag/)[1];
  r = await req(`/app/evidence/${anyId}/retag`, form({ item: 'iso_internal_audit', back: '/app/f/iso/9' }));
  assert.equal(r.headers.get('location'), '/app/f/iso/9'); ok('retag to ISO item, back to ISO page');

  // NBA course: CO-PO mapping + marks -> attainment, recorded as Criterion 3 evidence
  r = await req('/app/nba/courses', form({ programme: 'B.E. CSE', code: 'CS301', name: 'Data Structures', year: '2025-26', co_count: '3' }));
  const courseUrl = r.headers.get('location');
  assert.match(courseUrl, /\/app\/nba\/courses\/\d+/);
  r = await req(courseUrl, form({ m_CO1_PO1: '3', m_CO1_PO2: '2', m_CO2_PO1: '1', m_CO2_PO3: '3', m_CO3_PSO1: '2', target_pct: '60',
    marks: 'Name,CO1,CO2,CO3\nMAX,10,20,10\nA,8,15,5\nB,6,10,7\nC,9,8,6\nD,5,18,9\nE,7,12,4' }));
  const course = await (await req(r.headers.get('location'))).text();
  assert.match(course, /4 \/ 5/);
  assert.match(course, /<td>2\.75<\/td>/); ok('CO-PO attainment (PO1 = 2.75)');
  assert.match(await (await req('/app/nba/courses')).text(), /B\.E\. CSE · PO attainment/); ok('programme PO summary');
  assert.match(await (await req('/app/f/nba/3')).text(), /CO-PO attainment: CS301/); ok('attainment counted as NBA criterion 3 evidence');
  await req(courseUrl, form({ m_CO1_PO1: '3', m_CO1_PO2: '2', m_CO2_PO1: '1', m_CO2_PO3: '3', m_CO3_PSO1: '2', target_pct: '60',
    marks: 'Name,CO1,CO2,CO3\nMAX,10,20,10\nA,8,15,5\nB,6,10,7\nC,9,8,6\nD,5,18,9\nE,7,12,4' }));
  assert.equal((await (await req('/app/export.csv')).text()).match(/CO-PO attainment: CS301/g).length, 1); ok('recalculating does not duplicate evidence');

  // NIRF data sheet
  r = await req('/app/nirf/data?year=2025-26', form({ students: '1500', faculty: '100', faculty_phd: '40', graduating: '400', placed: '200', higher_studies: '60', women_students: '900' }));
  const nirfPage = await (await req(r.headers.get('location'))).text();
  assert.match(nirfPage, /1 : 15/);
  assert.match(nirfPage, /<b>40%<\/b>/);
  assert.match(nirfPage, /<b>65%<\/b>/); ok('NIRF ratios');
  r = await req('/app/nirf/data?year=2025-26', form({ students: '-5' }));
  assert.doesNotMatch(await (await req('/app/nirf/data?year=2025-26')).text(), /value="-5"/); ok('NIRF rejects negative numbers');

  // Reports for other frameworks
  r = await req('/app/reports', form({ kind: 'section', section: 'nba:3' }));
  const nbaRep = await (await req(r.headers.get('location'))).text();
  assert.match(nbaRep, /NBA Criterion 3/); assert.match(nbaRep, /PO1 2\.75/); ok('NBA criterion 3 draft includes PO attainment');
  r = await req('/app/reports', form({ kind: 'gap', section: 'iso:4' }));
  assert.match(await (await req(r.headers.get('location'))).text(), /ISO gap report/); ok('ISO gap report');
  r = await req('/app/reports', form({ kind: 'section', section: 'nirf:1' }));
  assert.match(await (await req(r.headers.get('location'))).text(), /Student : faculty ratio: 1 : 15/); ok('NIRF draft uses data sheet');

  // ---------- Principal: view-only overall dashboard ----------
  cookie = myCookie;
  const ovIqac = await (await req('/app/overview')).text();
  assert.match(ovIqac, /Overall accreditation status/);
  assert.match(ovIqac, /NAAC<\/b><span class="tag/); assert.match(ovIqac, /NBA<\/b>/); assert.match(ovIqac, /ISO<\/b>/);
  assert.match(ovIqac, /CSE<\/td><td>1 \/ 1<\/td>/); ok('overview: frameworks + department participation');
  assert.match(ovIqac, /B\.E\. CSE<div[^>]*>1 course calculated/); ok('overview: NBA PO attainment');
  assert.match(ovIqac, /Student : faculty ratio/); ok('overview: NIRF ratios');
  r = await req('/app/team', form({ name: 'Dr Principal', email: 'principal@example.com', password: 'principal123', role: 'principal' }));
  assert.equal(r.headers.get('location'), '/app/team?m=added');
  assert.equal((await req('/app/team', form({ name: 'X', email: 'principal@example.com', password: 'principal123', role: 'principal' }))).headers.get('location'), '/app/team?m=taken'); ok('IQAC adds principal login');
  const myId = (await (await req('/app/team')).text()).match(/you<\/span>/) ? true : false;
  assert.ok(myId); ok('cannot remove own login (no button)');
  cookie = '';
  r = await req('/login', form({ email: 'principal@example.com', password: 'principal123' }));
  assert.equal(r.headers.get('location'), '/app/overview'); ok('principal lands on overview');
  const pv = await (await req('/app/overview')).text();
  assert.match(pv, /Overall accreditation status/); assert.doesNotMatch(pv, /href="\/app\/faculty"/); ok('principal menu has no edit pages');
  const pNba = await (await req('/app/f/nba')).text();
  assert.match(pNba, /NBA programme accreditation readiness/); assert.doesNotMatch(pNba, /Upload evidence/); ok('principal views NBA read-only');
  assert.doesNotMatch(await (await req('/app/attr/2')).text(), /Change item/); ok('no Change item for principal');
  assert.equal((await req('/app/review')).headers.get('location'), '/app/overview'); ok('principal kept out of review queue');
  const blocked = await req('/app/faculty', form({ name: 'Hack', phone: '9111111111' }));
  assert.equal(blocked.status, 403); ok('principal cannot change data (403)');
  const pRep = await (await req('/app/reports')).text();
  assert.doesNotMatch(pRep, /Write draft/); assert.match(pRep, /NAAC AQAR|narrative/); ok('principal reads reports, cannot write');
  const pRepId = pRep.match(/\/app\/reports\/(\d+)/)[1];
  assert.doesNotMatch(await (await req(`/app/reports/${pRepId}`)).text(), /<textarea/); ok('report shown read-only');
  assert.equal((await req('/app/export.csv')).status, 200); ok('principal can export');
  cookie = myCookie;
  const pid = (await (await req('/app/team')).text()).match(/\/app\/team\/(\d+)\/delete/)[1];
  await req(`/app/team/${pid}/delete`, { method: 'POST' });
  cookie = '';
  assert.equal((await req('/login', form({ email: 'principal@example.com', password: 'principal123' }))).status, 200); ok('removed principal cannot log in');
  cookie = myCookie;

  // ---------- Owner admin dashboard ----------
  const collegeCookie = cookie;
  assert.equal((await req('/admin')).headers.get('location'), '/admin/login'); ok('admin needs login (college session is not admin)');
  cookie = '';
  assert.equal((await req('/admin')).headers.get('location'), '/admin/login');
  assert.equal((await req('/admin/login', form({ key: 'wrong' }))).headers.get('location'), '/admin/login?e=1'); ok('wrong admin key refused');
  assert.equal((await req('/admin/login', form({ key: 'test-admin-key-123456' }))).headers.get('location'), '/admin'); ok('admin login');
  const ov = await (await req('/admin')).text();
  assert.match(ov, /Colleges<\/div><div[^>]*>2</);
  assert.match(ov, /Readiness-check leads/); ok('admin overview counts');
  const leads = await (await req('/admin/leads')).text();
  assert.match(leads, /Test College/);
  assert.match(leads, /wa\.me\/919876543210/); ok('leads list with WhatsApp link');
  const leadId = leads.match(/\/admin\/leads\/(\d+)/)[1];
  await req(`/admin/leads/${leadId}`, form({ status: 'demo booked', note: 'Demo Friday 11am' }));
  const booked = await (await req('/admin/leads?status=demo%20booked')).text();
  assert.match(booked, /Demo Friday 11am/); ok('lead follow-up saved and filtered');
  const cols = await (await req('/admin/colleges')).text();
  assert.match(cols, /Raise College/); assert.match(cols, /NBA \d+%/); ok('colleges list with readiness');
  const cid = cols.match(/\/admin\/colleges\/(\d+)/)[1];
  await req(`/admin/colleges/${cid}`, form({ plan: 'Pro', plan_until: '2026-12-20', note: 'Paid by NEFT' }));
  const cols2 = await (await req('/admin/colleges')).text();
  assert.match(cols2, /<option selected>Pro<\/option>/); assert.match(cols2, /Paid by NEFT/); ok('plan saved');
  assert.match(await (await req('/admin')).text(), /2026-12-20/); ok('plan ending soon shows on overview');
  assert.match(await (await req('/admin/leads.csv')).text(), /demo booked/); ok('leads CSV');
  await req('/admin/logout', { method: 'POST' });
  assert.equal((await req('/admin')).headers.get('location'), '/admin/login'); ok('admin logout');
  cookie = collegeCookie;

  srv.close();
  console.log('ALL PASSED');
})().catch(e => { console.error(e); process.exit(1); });
