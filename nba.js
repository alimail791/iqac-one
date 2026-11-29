// NBA outcome-based education: CO and PO attainment for each course.
// Direct attainment method commonly used in NBA SARs:
//   a student "attains" a CO when their marks on that CO >= target % (default 60%)
//   CO level 3 if >= 70% of students attain, 2 if >= 60%, 1 if >= 50%, else 0
//   PO attainment = sum(mapping strength x CO level) / sum(mapping strength), over mapped COs
// Thresholds are common practice, not fixed by NBA: colleges set their own; change LEVELS if yours differ.
const { db } = require('./db');

const POS = ['PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PO6', 'PO7', 'PO8', 'PO9', 'PO10', 'PO11', 'PO12', 'PSO1', 'PSO2'];
const LEVELS = [[70, 3], [60, 2], [50, 1]];

/**
 * Parse pasted marks. One row per student: name, then marks for CO1..COn.
 * An optional row starting with MAX gives the maximum marks per CO (default 100). Header rows are ignored.
 */
function parseMarks(text, coCount) {
  const max = Array(coCount).fill(100);
  const students = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const cells = raw.split(/[,\t;]/).map(c => c.trim());
    if (cells.length < 2 || !cells.some(Boolean)) continue;
    const nums = cells.slice(1, coCount + 1).map(c => (c === '' ? NaN : Number(c)));
    if (/^max/i.test(cells[0])) { nums.forEach((n, i) => { if (n > 0) max[i] = n; }); continue; }
    if (nums.every(n => Number.isNaN(n))) continue; // header row
    students.push({ name: cells[0], marks: nums });
  }
  return { max, students };
}

function compute(course) {
  const mapping = JSON.parse(course.mapping || '{}');
  const { max, students } = parseMarks(course.marks, course.co_count);
  const target = Number(course.target_pct) || 60;
  const cos = [];
  for (let c = 0; c < course.co_count; c++) {
    const scored = students.filter(s => !Number.isNaN(s.marks[c]));
    const attained = scored.filter(s => (s.marks[c] / max[c]) * 100 >= target).length;
    const pct = scored.length ? Math.round((attained / scored.length) * 1000) / 10 : 0;
    const level = scored.length ? (LEVELS.find(([p]) => pct >= p) || [0, 0])[1] : 0;
    cos.push({ co: `CO${c + 1}`, students: scored.length, attained, pct, level });
  }
  const pos = POS.map(po => {
    let num = 0, den = 0;
    cos.forEach((c, i) => { const w = Number(mapping[`CO${i + 1}`]?.[po]) || 0; if (w > 0) { num += w * c.level; den += w; } });
    return { po, value: den ? Math.round((num / den) * 100) / 100 : null };
  });
  return { students: students.length, target, cos, pos };
}

/** Average PO attainment per programme across its computed courses */
function programmeSummary(collegeId) {
  const rows = db.prepare('SELECT programme, result FROM nba_courses WHERE college_id = ? AND result IS NOT NULL').all(collegeId);
  const by = {};
  for (const r of rows) {
    const res = JSON.parse(r.result);
    const p = (by[r.programme] ||= { programme: r.programme, courses: 0, sums: {}, counts: {} });
    p.courses++;
    for (const x of res.pos) if (x.value !== null) { p.sums[x.po] = (p.sums[x.po] || 0) + x.value; p.counts[x.po] = (p.counts[x.po] || 0) + 1; }
  }
  return Object.values(by).map(p => ({ programme: p.programme, courses: p.courses,
    pos: POS.map(po => ({ po, value: p.counts[po] ? Math.round((p.sums[po] / p.counts[po]) * 100) / 100 : null })) }));
}

module.exports = { POS, LEVELS, parseMarks, compute, programmeSummary };
