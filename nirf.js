// NIRF data sheet: the key numbers a college reports, with the ratios NIRF's parameters are built on.
// These ratios help the college see its position; they are NOT an official NIRF score or rank.
const { db } = require('./db');

const FIELDS = [
  ['TLR', 'students', 'Total students enrolled (all programmes)'],
  ['TLR', 'phd_students', 'Full-time PhD students'],
  ['TLR', 'faculty', 'Full-time regular faculty'],
  ['TLR', 'faculty_phd', 'Faculty with PhD'],
  ['TLR', 'capex_lakh', 'Capital expenditure, last year (₹ lakh)'],
  ['TLR', 'opex_lakh', 'Operational expenditure excl. salaries, last year (₹ lakh)'],
  ['RP', 'publications', 'Publications indexed (last 3 years)'],
  ['RP', 'citations', 'Citations of those publications'],
  ['RP', 'patents_granted', 'Patents granted (last 3 years)'],
  ['RP', 'research_lakh', 'Sponsored research + consultancy (₹ lakh, last 3 years)'],
  ['GO', 'graduating', 'Students in the graduating batch'],
  ['GO', 'passed_in_time', 'Graduated within the stipulated time'],
  ['GO', 'placed', 'Placed'],
  ['GO', 'higher_studies', 'Went for higher studies'],
  ['GO', 'median_salary_lpa', 'Median salary of placed students (₹ lakh per year)'],
  ['OI', 'other_state', 'Students from other states or countries'],
  ['OI', 'women_students', 'Women students'],
  ['OI', 'women_faculty', 'Women faculty'],
  ['OI', 'escs', 'Economically / socially challenged students with full fee reimbursement'],
  ['OI', 'pwd_facilities', 'PwD facilities in all main buildings (1 = yes, 0 = no)'],
  ['PR', 'perception_contacts', 'Peer and employer contacts submitted for the perception survey']
].map(([param, key, label]) => ({ param, key, label }));

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);
const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 10) / 10 : null);

function derive(d) {
  const n = (k) => Number(d[k]) || 0;
  return [
    { param: 'TLR', label: 'Student : faculty ratio', value: n('faculty') ? `1 : ${ratio(n('students'), n('faculty'))}` : null, note: 'NIRF benchmark is around 1 : 15; lower is better' },
    { param: 'TLR', label: 'Faculty with PhD', value: pct(n('faculty_phd'), n('faculty')), unit: '%' },
    { param: 'TLR', label: 'Spend per student, excl. salaries (₹)', value: n('students') ? Math.round(((n('capex_lakh') + n('opex_lakh')) * 100000) / n('students')) : null },
    { param: 'RP', label: 'Publications per faculty (3 yrs)', value: ratio(n('publications'), n('faculty')) },
    { param: 'RP', label: 'Citations per publication', value: ratio(n('citations'), n('publications')) },
    { param: 'GO', label: 'Graduated in time', value: pct(n('passed_in_time'), n('graduating')), unit: '%' },
    { param: 'GO', label: 'Placed + higher studies', value: pct(n('placed') + n('higher_studies'), n('graduating')), unit: '%' },
    { param: 'OI', label: 'Students from other states / countries', value: pct(n('other_state'), n('students')), unit: '%' },
    { param: 'OI', label: 'Women students', value: pct(n('women_students'), n('students')), unit: '%' },
    { param: 'OI', label: 'Women faculty', value: pct(n('women_faculty'), n('faculty')), unit: '%' },
    { param: 'OI', label: 'ESCS students with fee reimbursement', value: pct(n('escs'), n('students')), unit: '%' }
  ];
}

const get = (collegeId, year) => {
  const r = db.prepare('SELECT data FROM nirf_data WHERE college_id = ? AND year = ?').get(collegeId, year);
  return r ? JSON.parse(r.data) : {};
};
const years = (collegeId) => db.prepare('SELECT year FROM nirf_data WHERE college_id = ? ORDER BY year DESC').all(collegeId).map(r => r.year);
function save(collegeId, year, body) {
  // Start from what's saved: an empty box clears that number, an invalid one (negative, text) keeps the old value
  const data = get(collegeId, year);
  for (const f of FIELDS) {
    if (!(f.key in body)) continue;
    const v = String(body[f.key] ?? '').trim();
    if (v === '') delete data[f.key];
    else if (Number.isFinite(Number(v)) && Number(v) >= 0) data[f.key] = Number(v);
  }
  db.prepare(`INSERT INTO nirf_data (college_id, year, data) VALUES (?,?,?)
    ON CONFLICT(college_id, year) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`).run(collegeId, year, JSON.stringify(data));
  return data;
}

module.exports = { FIELDS, derive, get, save, years };
