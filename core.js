const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, UPLOAD_DIR } = require('./db');
const { ATTRIBUTES, ITEM_INDEX, QUESTIONS } = require('./framework');
const { tagEvidence } = require('./ai');

// ---------- passwords ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

// ---------- phone numbers (store as 10-digit Indian mobile when possible) ----------
function normPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}

// ---------- evidence ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'application/pdf': '.pdf' };

async function saveEvidence(collegeId, { buffer, mime, originalName, text, source, submittedBy, itemKey }) {
  let tag = { item_key: itemKey && ITEM_INDEX[itemKey] ? itemKey : null, title: null, note: null, ai: false };
  if (!tag.item_key) tag = await tagEvidence({ text, buffer, mime, filename: originalName });
  let storedName = null;
  if (buffer) {
    const ext = EXT[mime] || path.extname(originalName || '').slice(0, 8) || '.bin';
    storedName = crypto.randomUUID() + ext.replace(/[^.a-zA-Z0-9]/g, '');
    fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buffer);
  }
  const item = tag.item_key ? ITEM_INDEX[tag.item_key] : null;
  const title = (tag.title || text || originalName || 'Untitled evidence').toString().slice(0, 160);
  const r = db.prepare(`INSERT INTO evidence (college_id, item_key, attribute_no, title, original_name, stored_name, mime, source, submitted_by, ai_tagged, ai_note)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(collegeId, tag.item_key, item ? item.attribute : null, title,
    originalName || null, storedName, mime || null, source || 'upload', submittedBy || null, tag.ai ? 1 : 0, tag.note || null);
  return { id: Number(r.lastInsertRowid), item, title, ai: tag.ai };
}

// ---------- readiness (an item counts once it has at least one non-rejected file) ----------
function readiness(collegeId) {
  const rows = db.prepare(`SELECT item_key, status, COUNT(*) n FROM evidence WHERE college_id = ? AND item_key IS NOT NULL GROUP BY item_key, status`).all(collegeId);
  const covered = {}, approved = {};
  for (const r of rows) {
    if (r.status !== 'rejected') covered[r.item_key] = true;
    if (r.status === 'approved') approved[r.item_key] = true;
  }
  const attrs = ATTRIBUTES.map(a => {
    const done = a.items.filter(i => covered[i.key]).length;
    const ok = a.items.filter(i => approved[i.key]).length;
    const pct = Math.round((done / a.items.length) * 100);
    return { ...a, done, approved: ok, total: a.items.length, pct,
      items: a.items.map(i => ({ ...i, covered: !!covered[i.key], approved: !!approved[i.key] })) };
  });
  const overall = Math.round(attrs.reduce((s, a) => s + a.pct, 0) / attrs.length);
  const weak = attrs.filter(a => a.pct < 50);
  const missing = attrs.reduce((s, a) => s + (a.total - a.done), 0);
  const verdict = weak.length === 0 ? 'Likely ready to apply for NAAC Basic (Binary) Accreditation'
    : `Not ready yet: ${weak.length} attribute${weak.length > 1 ? 's' : ''} below 50%`;
  return { attrs, overall, weak, missing, verdict, ready: weak.length === 0 };
}

// ---------- free readiness check scoring ----------
function scoreCheck(answers) {
  const per = {};
  for (const q of QUESTIONS) {
    const v = answers[q.id] === 'yes' ? 2 : answers[q.id] === 'partly' ? 1 : 0;
    per[q.attribute] = (per[q.attribute] || 0) + v;
  }
  const attrs = ATTRIBUTES.map(a => ({ no: a.no, name: a.name, pct: Math.round(((per[a.no] || 0) / 4) * 100) }));
  const score = Math.round(attrs.reduce((s, a) => s + a.pct, 0) / attrs.length);
  const gaps = attrs.filter(a => a.pct < 75).sort((x, y) => x.pct - y.pct);
  return { attrs, score, gaps };
}

module.exports = { hashPassword, checkPassword, normPhone, saveEvidence, readiness, scoreCheck };
