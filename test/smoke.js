// End-to-end smoke test: node test/smoke.js (uses a temp data folder, no AI key needed)
const os = require('os');
const path = require('path');
const fs = require('fs');
const assert = require('assert');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iqac1-'));
process.env.INTAKE_API_KEY = 'test-key';
process.env.WHATSAPP_VERIFY_TOKEN = 'verify-me';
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

  srv.close();
  console.log('ALL PASSED');
})().catch(e => { console.error(e); process.exit(1); });
