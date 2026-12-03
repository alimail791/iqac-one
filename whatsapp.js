// WhatsApp intake.
// 1) Meta WhatsApp Cloud API webhook (own number): GET/POST /webhook/whatsapp
// 2) Forwarding API for the existing WA-bot: POST /api/intake (header x-api-key)
const { db } = require('./db');
const { saveEvidence, normPhone } = require('./core');
const { LINKED, ITEM_INDEX, where } = require('./framework');

const GRAPH = 'https://graph.facebook.com/v21.0';
const TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;

async function sendText(to, body) {
  if (!TOKEN || !PHONE_ID) return;
  try {
    await fetch(`${GRAPH}/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } })
    });
  } catch (e) { console.error('WhatsApp send failed:', e.message); }
}

async function downloadMedia(mediaId) {
  const meta = await (await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
  if (!meta.url) throw new Error('media url missing');
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${TOKEN}` } });
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: meta.mime_type };
}

function findFaculty(phone) {
  return db.prepare('SELECT * FROM faculty WHERE phone = ?').get(normPhone(phone));
}

function replyFor(result) {
  if (result.item) {
    const links = [...LINKED[result.item.key]].filter(k => k !== result.item.key).map(k => ITEM_INDEX[k].fwShort);
    const also = [...new Set(links)].filter(f => f !== result.item.fwShort);
    return `Saved: "${result.title}"\nFiled under ${where(result.item.key)}.${also.length ? ` Also counts for ${also.join(', ')}.` : ''} IQAC will review it.`;
  }
  return `Saved: "${result.title}". IQAC will file it under the right NAAC metric.`;
}

/** Core intake used by both routes. Returns the reply text. */
async function intake({ phone, text, buffer, mime, filename }) {
  const fac = findFaculty(phone);
  if (!fac) return 'This number is not registered with IQAC One. Ask your IQAC coordinator to add you.';
  if (!buffer && !(text && text.trim().length > 3)) return 'Send a photo or PDF of your certificate, report or event, with a one-line caption.';
  const r = await saveEvidence(fac.college_id, { buffer, mime, originalName: filename, text, source: 'whatsapp', submittedBy: `${fac.name} (${fac.dept || 'faculty'})`, itemKey: null, dept: fac.dept || null });
  return replyFor(r);
}

function mount(app, express) {
  app.get('/webhook/whatsapp', (req, res) => {
    if (req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === process.env.WHATSAPP_VERIFY_TOKEN) return res.send(req.query['hub.challenge']);
    res.sendStatus(403);
  });

  app.post('/webhook/whatsapp', express.json({ limit: '2mb' }), async (req, res) => {
    res.sendStatus(200); // acknowledge fast; Meta retries on slow replies
    try {
      const msg = req.body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      if (!msg) return;
      let buffer, mime, filename, text = '';
      if (msg.type === 'text') text = msg.text?.body || '';
      if (msg.type === 'image' || msg.type === 'document') {
        const m = msg[msg.type];
        text = m.caption || '';
        filename = m.filename || `${msg.type}-${msg.id}`;
        ({ buffer, mime } = await downloadMedia(m.id));
      }
      const reply = await intake({ phone: msg.from, text, buffer, mime, filename });
      await sendText(msg.from, reply);
    } catch (e) { console.error('Webhook error:', e.message); }
  });

  // For the existing WA-bot: is this sender a registered faculty member? (decides whether to forward photos)
  app.get('/api/is-faculty', (req, res) => {
    if (!process.env.INTAKE_API_KEY || req.get('x-api-key') !== process.env.INTAKE_API_KEY) return res.status(401).json({ error: 'bad api key' });
    res.json({ faculty: !!findFaculty(req.query.phone) });
  });

  // For the existing WA-bot: forward { phone, text, media_base64, mime, filename } here.
  app.post('/api/intake', express.json({ limit: '25mb' }), async (req, res) => {
    if (!process.env.INTAKE_API_KEY || req.get('x-api-key') !== process.env.INTAKE_API_KEY) return res.status(401).json({ error: 'bad api key' });
    try {
      const { phone, text, media_base64, mime, filename } = req.body || {};
      const buffer = media_base64 ? Buffer.from(media_base64, 'base64') : undefined;
      const reply = await intake({ phone, text, buffer, mime, filename });
      res.json({ reply });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
}

module.exports = { mount, intake };
