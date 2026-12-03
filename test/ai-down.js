// When Claude rejects the API key, pages must keep working: reports fall back to an outline, admin shows the problem.
const os = require('os'), path = require('path'), fs = require('fs'), http = require('http'), assert = require('assert');

const fake = http.createServer((req, res) => { // stands in for api.anthropic.com
  res.writeHead(401, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
});

fake.listen(0, async () => {
  process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'iqac1-ai-'));
  process.env.ANTHROPIC_API_KEY = 'bad-key';
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.ADMIN_KEY = 'test-admin-key-123456';
  const app = require('../server');
  const srv = app.listen(0);
  const base = `http://127.0.0.1:${srv.address().port}`;
  let cookie = '';
  const req = async (p, opts = {}) => {
    const r = await fetch(base + p, { redirect: 'manual', ...opts, headers: { ...(opts.headers || {}), cookie } });
    const sc = r.headers.getSetCookie?.() || [];
    if (sc.length) cookie = sc.map(c => c.split(';')[0]).join('; ');
    return r;
  };
  const form = (o) => ({ method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o).toString() });
  try {
    await req('/signup', form({ college: 'Key Test College', name: 'A', email: 'k@example.com', password: 'secret123' }));
    const fd = new FormData();
    fd.append('file', new Blob([Buffer.from('%PDF-1.4')], { type: 'application/pdf' }), 'fdp.pdf');
    fd.append('text', 'FDP certificate'); fd.append('item', '');
    assert.match(await (await req('/app/upload', { method: 'POST', body: fd })).text(), /Faculty Resources/);
    console.log('ok - upload still tagged by keywords when the key is rejected');
    const r = await req('/app/reports', form({ kind: 'aqar', section: 'naac:1' }));
    assert.equal(r.status, 302, 'report must not crash');
    const page = await (await req(r.headers.get('location'))).text();
    assert.match(page, /AI writing failed: the Anthropic API key was rejected/);
    console.log('ok - AQAR falls back to an outline with the reason');
    cookie = '';
    await req('/admin/login', form({ key: 'test-admin-key-123456' }));
    assert.match(await (await req('/admin')).text(), /AI is failing/);
    console.log('ok - admin overview shows AI is failing');
    console.log('ALL PASSED');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.close(); fake.close();
});
