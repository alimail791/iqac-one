// AI tagging: decide which NAAC checklist item a file or message belongs to.
// Uses Claude Haiku when ANTHROPIC_API_KEY is set, otherwise a keyword fallback.
const { FRAMEWORKS, ITEM_INDEX } = require('./framework');
const aiStatus = require('./aiStatus');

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
  awards_fac: ['best teacher', 'award', 'recognition'],
  nba_co_po: ['co-po', 'co po', 'co–po', 'mapping matrix', 'pso'],
  nba_attainment: ['attainment'],
  nba_peo: ['peo', 'programme educational objective'],
  nba_vision: ['vision', 'mission statement'],
  nba_indirect: ['exit survey', 'alumni survey', 'employer survey'],
  iso_internal_audit: ['internal audit'],
  iso_mrm: ['management review', 'mrm'],
  iso_capa: ['capa', 'corrective action', 'nonconformity', 'non-conformity'],
  iso_sops: ['sop', 'standard operating procedure'],
  iso_risks: ['risk register', 'risk and opportunity'],
  iso_policy: ['quality policy'],
  iso_scope: ['scope statement', 'eoms scope'],
  nirf_perception: ['perception', 'peer list', 'employer list'],
  nirf_pwd: ['ramp', 'differently abled', 'divyang', 'pwd'],
  nirf_women: ['women students', 'girl students', 'women faculty'],
  nirf_region: ['other state', 'outside state', 'foreign students']
};

function keywordTag(text) {
  const t = (text || '').toLowerCase();
  let best = null, bestHits = 0;
  for (const [key, words] of Object.entries(KEYWORDS)) {
    const hits = words.filter(w => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(t))
      .reduce((n, w) => n + w.length, 0); // longer, more specific phrases win
    if (hits > bestHits) { best = key; bestHits = hits; }
  }
  return best ? { item_key: best, title: null, note: 'keyword match' } : { item_key: null, title: null, note: 'no match' };
}

const CHECKLIST = Object.values(FRAMEWORKS).map(fw => `### ${fw.name}\n` + fw.sections.map(a => `${fw.unit} ${a.no} ${a.name}:\n` + a.items.map(i => `  ${i.key}: ${i.label}`).join('\n')).join('\n')).join('\n\n');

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
`You file accreditation evidence for an Indian college (NAAC, NBA, NIRF, ISO 21001).
Pick the ONE checklist key this evidence belongs to, or null if none fits.
When a NAAC key fits as well as another framework's key, choose the NAAC key (the system links it to NBA, NIRF and ISO automatically).
Use NBA, NIRF or ISO keys only for documents specific to them (e.g. CO-PO mapping, PEOs, internal audit, management review, CAPA, perception survey lists).

${CHECKLIST}

Message / caption / filename: ${hint || '(none)'}

Reply with JSON only: {"item_key": "<key or null>", "title": "<short title, max 80 chars, e.g. 'FDP on AI in Teaching - Dr. R. Kumar - Mar 2026'>", "note": "<one short reason>"}` });
  try {
    const res = await client.messages.create({ model: MODEL, max_tokens: 300, messages: [{ role: 'user', content }] });
    aiStatus.ok();
    const raw = res.content.map(c => c.text || '').join('');
    const json = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    const key = ITEM_INDEX[json.item_key] ? json.item_key : null;
    return { item_key: key, title: json.title ? String(json.title).slice(0, 120) : null, note: String(json.note || '').slice(0, 200), ai: true };
  } catch (err) {
    console.error('AI tagging failed, using keywords:', err.message);
    if (err.status) aiStatus.fail(err);
    return { ...keywordTag(hint), ai: false };
  }
}

module.exports = { tagEvidence, keywordTag };
