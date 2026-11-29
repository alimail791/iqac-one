// NAAC Basic (Binary) Accreditation: 10 attributes with an evidence checklist each.
// Edit this file (not the code) when NAAC changes a metric.
const ATTRIBUTES = [
  { no: 1, name: 'Curriculum', type: 'Input', items: [
    ['syllabi', 'Approved syllabi of all programmes'],
    ['bos', 'BoS / Academic Council minutes'],
    ['internships', 'Programmes with projects or internships'],
    ['feedback_curr', 'Curriculum feedback and action taken'] ] },
  { no: 2, name: 'Faculty Resources', type: 'Input', items: [
    ['appointments', 'Appointment orders / sanctioned vs filled posts'],
    ['phd', 'PhD / NET / SET certificates'],
    ['fdp', 'FDP / refresher / orientation certificates'],
    ['awards_fac', 'Faculty awards and recognitions'] ] },
  { no: 3, name: 'Infrastructure', type: 'Input', items: [
    ['classrooms', 'Classrooms and ICT facilities (list + photos)'],
    ['labs', 'Lab equipment / stock register'],
    ['library', 'Library holdings and e-resources'],
    ['maintenance', 'Maintenance policy and records'] ] },
  { no: 4, name: 'Financial Resources & Management', type: 'Input', items: [
    ['budget', 'Annual budget'],
    ['audit', 'Audited statements (last 5 years)'],
    ['infra_spend', 'Infrastructure and library expenditure'],
    ['grants_fin', 'Grants received (govt / non-govt)'] ] },
  { no: 5, name: 'Learning & Teaching', type: 'Process', items: [
    ['timetable', 'Timetables and teaching plans'],
    ['mentoring', 'Mentor-mentee records'],
    ['ict_teaching', 'ICT / e-content use in teaching'],
    ['results', 'Result analysis and attendance'] ] },
  { no: 6, name: 'Extended Curricular Engagements', type: 'Process', items: [
    ['nss', 'NSS / NCC activity reports'],
    ['outreach', 'Extension and outreach event reports with photos'],
    ['value_added', 'Value-added / certificate courses'],
    ['mou', 'MoUs and collaborations'] ] },
  { no: 7, name: 'Governance & Administration', type: 'Process', items: [
    ['iqac_minutes', 'IQAC meeting minutes'],
    ['egov', 'E-governance proof (admin, finance, exams)'],
    ['policies', 'Policies: grievance, anti-ragging, ICC'],
    ['aqar', 'AQARs submitted'] ] },
  { no: 8, name: 'Student Outcomes', type: 'Outcome', items: [
    ['placements', 'Placement offer letters'],
    ['higher_studies', 'Higher-studies admission proof'],
    ['exams_cleared', 'Competitive exams cleared (NET, GATE, etc.)'],
    ['student_awards', 'Student awards (sports, cultural)'] ] },
  { no: 9, name: 'Research & Innovation', type: 'Outcome', items: [
    ['publications', 'Papers with DOI / ISBN'],
    ['research_grants', 'Research project sanction letters'],
    ['patents', 'Patents filed / granted'],
    ['seminars', 'Seminars, conferences, workshops conducted'] ] },
  { no: 10, name: 'Sustainability & Green Initiatives', type: 'Outcome', items: [
    ['green_audit', 'Green / energy / environment audit report'],
    ['energy', 'Solar, LED and energy-saving proof'],
    ['waste', 'Waste management and water conservation'],
    ['green_campus', 'Green campus photos / plantation records'] ] }
].map(a => ({ ...a, items: a.items.map(([key, label]) => ({ key, label })) }));

const ITEM_INDEX = {};
for (const a of ATTRIBUTES) for (const it of a.items) ITEM_INDEX[it.key] = { ...it, attribute: a.no, attributeName: a.name };

// Free readiness check: 2 questions per attribute. yes = 2, partly = 1, no = 0.
const QUESTIONS = [
  [1, 'Are syllabi of all programmes approved by BoS / Academic Council and filed?'],
  [1, 'Do at least half your programmes include projects or internships?'],
  [2, 'Are all sanctioned teaching posts filled with qualified faculty?'],
  [2, 'Do you keep FDP / training certificates of every teacher?'],
  [3, 'Do you have a list of classrooms, ICT facilities and labs with photos?'],
  [3, 'Is there a written maintenance policy with records?'],
  [4, 'Are audited statements for the last 5 years available?'],
  [4, 'Can you show yearly spending on infrastructure and library?'],
  [5, 'Are mentoring records kept for every student?'],
  [5, 'Do you analyse results and attendance every semester?'],
  [6, 'Do NSS / NCC / outreach events have reports with photos?'],
  [6, 'Do you run value-added or certificate courses?'],
  [7, 'Does IQAC meet regularly with signed minutes?'],
  [7, 'Are grievance, anti-ragging and ICC policies in place and published?'],
  [8, 'Do you track placements and higher studies of every graduating batch?'],
  [8, 'Do you keep proof of competitive exams cleared by students?'],
  [9, 'Do you have a list of faculty papers with DOI / ISBN?'],
  [9, 'Have you conducted seminars or workshops in the last 5 years?'],
  [10, 'Has a green / energy audit been done in the last 2 years?'],
  [10, 'Do you have solar, waste management or water conservation measures?']
].map(([attribute, text], i) => ({ id: 'q' + (i + 1), attribute, text }));

module.exports = { ATTRIBUTES, ITEM_INDEX, QUESTIONS };
