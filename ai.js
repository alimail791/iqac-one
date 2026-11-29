// AI tagging: decide which NAAC checklist item a file or message belongs to.
// Uses Claude Haiku when ANTHROPIC_API_KEY is set, otherwise a keyword fallback.
const { ATTRIBUTES, ITEM_INDEX } = require('./framework');

const MODEL = process.env.AI_TAG_MODEL || 'claude-haiku-5-5';
let client = null;
if (process.env.ANTHROPIC_API_KEY) {
  const Anthropic = require('@anthropic-ai/sdk');
  client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

const KEYWORDS = {
  fdp: ['fdp', 'faculty development', 'refresher', 'orientation programme', 'workshop attended'],
  phd: ['phd', 'ph.d', 'doctorate', 'net certificate', 'set certificate', 'slet'],
  publications: ['doi', 'isbn', 'journal', 'paper published', 'scopus', 'ugc care', 'publication'],
  seminars: ['seminar', 'conference', 'webinar', 'symposium'],
  nss: ['nss', 'ncc', 'blood donation', 'camp'],
  outreach: ['outreach', 'extension', 'village', 'awareness', 'swachh', 'community'],
  placements: ['placement', 'offer letter', 'appointment letter', 'recruit', 'campus drive'],
  higher_studies: ['higher studies', 'admission letter', 'pg admission', 'm.sc', 'mba admission'],
  exams_cleared: ['gate', 'net qualified', 'upsc', 'tnpsc', 'cat score', 'scorecard'],
  student_awards: ['prize', 'winner', 'medal', 'trophy', 'sports'],
  iqac_minutes: ['iqac', 'minutes'],
  bos: ['board of studies', 'bos', 'academic council'],
  syllabi: ['syllabus', 'syllabi', 'curriculum'],
  green_audit: ['green audit', 'energy audit', 'environment audit'],
  energy: ['solar', 'led', 'energy'],
  waste: ['waste', 'compost', 'rain water', 'rainwater', 'recycling'],
  green_campus: ['plantation', 'tree', 'garden', 'green campus'],
  mou: ['mou', 'memorandum', 'collaboration'],
  value_added: ['value added', 'certificate course', 'add-on course'],
  audit: ['audited', 'audit report', 'balance sheet'],
  budget: ['budget'],
  research_grants: ['sanction', 'grant', 'research project', 'ugc minor', 'dst', 'serb'],
  patents: ['patent'],
  mentoring: ['mentor'],
  timetable: ['timetable', 'time table', 'lesson plan', 'teaching plan'],
  results: ['result analysis', 'pass percentage', 'attendance'],
  library: ['library', 'inflibnet', 'e-resources', 'n-list'],
  labs: ['lab', 'laboratory', 'equipment', 'stock register'],
  classrooms: ['classroom', 'smart board', 'projector', 'ict'],
  policies: ['anti-ragging', 'grievance', 'icc', 'policy', 'posh'],
  awards_fac: ['best teacher', 'award', 'recognition']
};

function keywordTag(text) {
  const t = (text || '').toLowerCase();
  let best = null, bestHits = 0;
  for (const [key, words] of Object.entries(KEYWORDS)) {
    const hits = words.filter(w => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(t)).length;
    if (hits > bestHits) { best = key; bestHits = hits; }
  }
  return best ? { item_key: best, title: null, note: 'keyword match' } : { item_key: null, title: null, note: 'no match' };
}

const CHECKLIST = ATTRIBUTES.map(a => `Attribute ${a.no} ${a.name}:\n` + a.items.map(i => `  ${i.key}: ${i.label}`).join('\n')).join('\n');

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

/**
 * Tag one piece of evidence.
 * @param {{text?: string, buffer?: Buffer, mime?: string, filename?: string}} input
 * @returns {Promise<{item_key: string|null, title: string|null, note: string, ai: boolean}>}
 */
async function tagEvidence({ text = '', buffer, mime, filename = '' }) {
  const hint = [text, filename].filter(Boolean).join(' | ');
  if (!client) return { ...keywordTag(hint), ai: false };
  const content = [];
  if (buffer && IMAGE_TYPES.includes(mime) && buffer.length < 4.5 * 1024 * 1024) {
    content.push({ type: 'image', source: { type: 'base64', media_type: mime, data: buffer.toString('base64') } });
  } else if (buffer && mime === 'application/pdf' && buffer.length < 20 * 1024 * 1024) {
    content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buffer.toString('base64') } });
  }
  content.push({ type: 'text', text:
`You file evidence for an Indian college's NAAC Basic (Binary) Accreditation.
Pick the ONE checklist key this evidence belongs to, or null if none fits.

${CHECKLIST}

Message / caption / filename: ${hint || '(none)'}

Reply with JSON only: {"item_key": "<key or null>", "title": "<short title, max 80 chars, e.g. 'FDP on AI in Teaching - Dr. R. Kumar - Mar 2026'>", "note": "<one short reason>"}` });
  try {
    const res = await client.messages.create({ model: MODEL, max_tokens: 300, messages: [{ role: 'user', content }] });
    const raw = res.content.map(c => c.text || '').join('');
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    const key = ITEM_INDEX[json.item_key] ? json.item_key : null;
    return { item_key: key, title: json.title ? String(json.title).slice(0, 120) : null, note: String(json.note || '').slice(0, 200), ai: true };
  } catch (err) {
    console.error('AI tagging failed, using keywords:', err.message);
    return { ...keywordTag(hint), ai: false };
  }
}

module.exports = { tagEvidence, keywordTag };
