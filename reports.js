// AI report writer: drafts NAAC, NBA, NIRF and ISO documents from the college's own evidence.
// Facts come only from the database; Claude writes the prose. Without an API key a structured outline is produced.
const { db } = require('./db');
const { FRAMEWORKS } = require('./framework');
const { readiness, evidenceForSection } = require('./core');
const nba = require('./nba');
const nirf = require('./nirf');
const aiStatus = require('./aiStatus');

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
  section: 'Narrative for one section (NAAC SSR, NBA SAR, NIRF, ISO)',
  aqar: 'AQAR summary (NAAC, all attributes)',
  gap: 'Gap report and 90-day plan (for the chosen section\'s framework)'
};

const DOC = { naac: 'NAAC self-study (SSR)', nba: 'NBA Self Assessment Report (SAR)', nirf: 'NIRF data submission notes', iso: 'ISO 21001 management-system documentation' };

// Evidence facts handed to the model, each with an id it must cite. Includes files linked from other frameworks.
function facts(collegeId, fwId, sectionNo) {
  const r = readiness(collegeId, fwId);
  const sections = r.attrs.filter(a => !sectionNo || a.no === sectionNo).map(a => {
    const byItem = evidenceForSection(collegeId, fwId, a.no);
    return { unit: r.fw.unit, no: a.no, name: a.name, readiness_pct: a.pct,
      items: a.items.map(i => ({ item: i.label, status: i.approved ? 'approved' : i.covered ? 'submitted' : 'missing',
        evidence: (byItem[i.key] || []).filter(e => e.status !== 'rejected').slice(0, 40)
          .map(e => ({ id: 'E' + e.id, title: e.title, status: e.status, date: e.created_at.slice(0, 10) })) })) };
  });
  const out = { framework: r.fw.name, overall_pct: r.overall, sections };
  if (fwId === 'nba' && (!sectionNo || sectionNo === 3)) out.po_attainment_by_programme = nba.programmeSummary(collegeId);
  if (fwId === 'nirf') {
    const year = nirf.years(collegeId)[0];
    if (year) { const d = nirf.get(collegeId, year); out.nirf_data_sheet = { year, numbers: d, ratios: nirf.derive(d).filter(x => x.value !== null) }; }
  }
  return out;
}

function outline(title, college, f) {
  const lines = [`${title} — ${college.name}`, '', 'AI writing is off (no ANTHROPIC_API_KEY). Structured outline from your evidence:', ''];
  for (const a of f.sections) {
    lines.push(`${a.unit} ${a.no}. ${a.name} — ${a.readiness_pct}% ready`);
    for (const i of a.items) {
      lines.push(`  • ${i.item}: ${i.status}`);
      for (const e of i.evidence) lines.push(`      - ${e.title} [${e.id}]`);
    }
    lines.push('');
  }
  if (f.po_attainment_by_programme?.length) lines.push('PO attainment by programme:', ...f.po_attainment_by_programme.map(p => `  ${p.programme}: ` + p.pos.filter(x => x.value !== null).map(x => `${x.po} ${x.value}`).join(', ')), '');
  if (f.nirf_data_sheet) lines.push(`NIRF data sheet ${f.nirf_data_sheet.year}:`, ...f.nirf_data_sheet.ratios.map(x => `  ${x.label}: ${x.value}${x.unit || ''}`));
  return lines.join('\n');
}

const brief = (kind, fwId) => ({
  section: `Write the ${DOC[fwId]} narrative for this section: an overview paragraph, then one short paragraph per checklist item describing what the institution does, citing evidence ids.${fwId === 'nba' ? ' Where PO attainment figures are given, report them per programme and comment on gaps against a target of 2.0.' : ''}${fwId === 'nirf' ? ' Where data-sheet ratios are given, state them plainly; never claim a NIRF score or rank.' : ''} End with "Gaps to close" listing every missing item.`,
  aqar: 'Write an AQAR-style annual summary across all NAAC attributes: one short paragraph per attribute with the key activities, citing evidence ids. End with "Planned improvements" for attributes below 50%.',
  gap: `Write a gap report and 90-day action plan for ${FRAMEWORKS[fwId].name}: rank sections from weakest to strongest; for each weak section list the missing items and a concrete action, owner role (IQAC coordinator, HOD, principal, office, NBA coordinator) and a suggested week.`
}[kind]);

/** sectionRef like "nba:3" (framework:section). aqar is always NAAC. */
async function generate(college, kind, sectionRef) {
  if (!KINDS[kind]) throw new Error('unknown report kind');
  let [fwId, no] = String(sectionRef || 'naac:1').split(':');
  if (kind === 'aqar') fwId = 'naac';
  const fw = FRAMEWORKS[fwId];
  if (!fw) throw new Error('unknown framework');
  const sectionNo = kind === 'section' ? Number(no) : null;
  const sec = sectionNo ? fw.sections.find(s => s.no === sectionNo) : null;
  if (kind === 'section' && !sec) throw new Error('choose a section');
  const f = facts(college.id, fwId, sectionNo);
  const title = kind === 'section' ? `${fw.short} ${fw.unit} ${sec.no}. ${sec.name} — narrative` : kind === 'aqar' ? 'NAAC AQAR summary' : `${fw.short} gap report and 90-day plan`;
  let content, model = null;
  const tryAi = async (prompt) => {
    try {
      const res = await client.messages.create({ model: MODEL, max_tokens: 4000, messages: [{ role: 'user', content: prompt }] });
      aiStatus.ok();
      return { text: res.content.map(c => c.text || '').join('').trim() };
    } catch (err) {
      // Never crash the page: give the outline and say why AI was skipped
      console.error('AI report failed:', err.status || '', err.message);
      aiStatus.fail(err);
      const why = err.status === 401 ? 'the Anthropic API key was rejected; update ANTHROPIC_API_KEY in Railway'
        : err.status === 429 || err.status === 529 ? 'Claude is busy or the usage limit was reached; try again in a few minutes'
        : err.status === 400 && /credit/i.test(err.message) ? 'the Anthropic account is out of credit'
        : 'Claude could not be reached; try again shortly';
      return { failed: why };
    }
  };
  if (!client) content = outline(title, college, f);
  else {
    const prompt = `You draft accreditation documents for "${college.name}"${college.city ? ', ' + college.city : ''} (${college.kind || 'college'}), India.
${brief(kind, fwId)}

STRICT RULES
- Use ONLY the facts in the JSON below. Never invent numbers, names, dates, events or achievements.
- After each claim, cite its evidence id in square brackets, e.g. [E12].
- Where evidence is missing, write [MISSING: what is needed] instead of guessing.
- Formal, clear Indian English for expert reviewers. Plain text with simple headings, no markdown tables.

FACTS (JSON):
${JSON.stringify(f)}`;
    const out = await tryAi(prompt);
    if (out.text) { content = out.text; model = MODEL; }
    else content = outline(title, college, f).replace('AI writing is off (no ANTHROPIC_API_KEY).', `AI writing failed: ${out.failed}.`);
  }
  const r = db.prepare('INSERT INTO reports (college_id, kind, attribute_no, title, content, model) VALUES (?,?,?,?,?,?)')
    .run(college.id, `${kind}:${fwId}`, sectionNo, title, content, model);
  return Number(r.lastInsertRowid);
}

module.exports = { KINDS, generate, aiEnabled: () => !!client };
