// AI report writer: drafts NAAC narratives from the college's own evidence.
// Facts come only from the database; Claude writes the prose. Without an API key a structured outline is produced.
const { db } = require('./db');
const { ATTRIBUTES } = require('./framework');
const { readiness } = require('./core');

const MODEL = process.env.AI_WRITE_MODEL || 'claude-sonnet-5-5';
let client = null;
if (process.env.ANTHROPIC_API_KEY) {
  const Anthropic = require('@anthropic-ai/sdk');
  client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

db.exec(`CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, college_id INTEGER NOT NULL REFERENCES colleges(id),
  kind TEXT NOT NULL, attribute_no INTEGER, title TEXT NOT NULL, content TEXT NOT NULL,
  model TEXT, status TEXT NOT NULL DEFAULT 'ai_draft', created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT)`);

const KINDS = {
  attribute: 'Attribute narrative (SSR style)',
  aqar: 'AQAR summary (all attributes)',
  gap: 'Gap report and action plan'
};

// Evidence facts handed to the model, each with an id it must cite.
function facts(collegeId, attributeNo) {
  const rows = db.prepare(`SELECT id, item_key, attribute_no, title, status, source, created_at FROM evidence
    WHERE college_id = ? AND status != 'rejected' ${attributeNo ? 'AND attribute_no = ?' : ''} ORDER BY attribute_no, item_key, created_at`)
    .all(...(attributeNo ? [collegeId, attributeNo] : [collegeId]));
  const r = readiness(collegeId);
  const attrs = r.attrs.filter(a => !attributeNo || a.no === attributeNo).map(a => ({
    no: a.no, name: a.name, readiness_pct: a.pct,
    items: a.items.map(i => ({ item: i.label, status: i.approved ? 'approved' : i.covered ? 'submitted' : 'missing',
      evidence: rows.filter(e => e.item_key === i.key).map(e => ({ id: 'E' + e.id, title: e.title, status: e.status, date: e.created_at.slice(0, 10) })) }))
  }));
  return { attrs, overall: r.overall, untagged: rows.filter(e => !e.item_key).length };
}

function outline(kind, college, f) {
  const lines = [`${KINDS[kind]} — ${college.name}`, '', 'AI writing is off (no ANTHROPIC_API_KEY). Structured outline from your evidence:', ''];
  for (const a of f.attrs) {
    lines.push(`${a.no}. ${a.name} — ${a.readiness_pct}% ready`);
    for (const i of a.items) {
      lines.push(`  • ${i.item}: ${i.status}`);
      for (const e of i.evidence) lines.push(`      - ${e.title} [${e.id}]`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

const BRIEF = {
  attribute: 'Write the self-study narrative for this NAAC Basic (Binary) attribute: an overview paragraph, then one short paragraph per checklist item describing what the college does, citing evidence ids. End with "Gaps to close" listing every missing item.',
  aqar: 'Write an AQAR-style annual summary across all attributes: one short paragraph per attribute with the key activities, citing evidence ids. End with "Planned improvements" for attributes below 50%.',
  gap: 'Write a gap report and 90-day action plan: rank attributes from weakest to strongest; for each weak attribute list the missing items and a concrete action, owner role (IQAC coordinator, HOD, principal, office) and a suggested week.'
};

async function generate(college, kind, attributeNo) {
  if (!KINDS[kind]) throw new Error('unknown report kind');
  const a = attributeNo ? ATTRIBUTES.find(x => x.no === attributeNo) : null;
  if (kind === 'attribute' && !a) throw new Error('choose an attribute');
  const f = facts(college.id, kind === 'attribute' ? attributeNo : null);
  const title = kind === 'attribute' ? `${a.no}. ${a.name} — narrative` : KINDS[kind];
  let content, model = null;
  if (!client) content = outline(kind, college, f);
  else {
    const prompt = `You draft NAAC accreditation documents for "${college.name}"${college.city ? ', ' + college.city : ''} (${college.kind || 'college'}), India.
${BRIEF[kind]}

STRICT RULES
- Use ONLY the facts in the JSON below. Never invent numbers, names, dates, events or achievements.
- After each claim, cite its evidence id in square brackets, e.g. [E12].
- Where evidence is missing, write [MISSING: what is needed] instead of guessing.
- Formal, clear Indian English for NAAC peer reviewers. Plain text with simple headings, no markdown tables.

FACTS (JSON):
${JSON.stringify(f)}`;
    const res = await client.messages.create({ model: MODEL, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] });
    content = res.content.map(c => c.text || '').join('').trim();
    model = MODEL;
  }
  const r = db.prepare('INSERT INTO reports (college_id, kind, attribute_no, title, content, model) VALUES (?,?,?,?,?,?)')
    .run(college.id, kind, attributeNo || null, title, content, model);
  return Number(r.lastInsertRowid);
}

module.exports = { KINDS, generate, aiEnabled: () => !!client };
