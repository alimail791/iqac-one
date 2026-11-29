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

const build = (sections) => sections.map(([no, name, items]) => ({ no, name, items: items.map(([key, label]) => ({ key, label })) }));

// NBA programme accreditation: SAR criteria (UG engineering, Tier II structure). Verify against the current NBA SAR manual.
const NBA = build([
  [1, 'Vision, Mission & PEOs', [['nba_vision', 'Vision and mission published, with dissemination proof'], ['nba_peo', 'PEOs and stakeholder consultation records'], ['nba_peo_mission', 'PEO–mission consistency matrix']]],
  [2, 'Curriculum & Teaching-Learning', [['nba_curr_gap', 'Curriculum gap analysis and content beyond syllabus'], ['nba_tl_quality', 'Teaching-learning quality initiatives'], ['nba_projects', 'Project and internship quality evidence'], ['nba_industry', 'Industry interaction, visits, guest lectures']]],
  [3, 'Course Outcomes & Programme Outcomes', [['nba_co_defs', 'CO statements for all courses'], ['nba_co_po', 'CO–PO / PSO mapping matrices'], ['nba_attainment', 'CO and PO attainment calculations'], ['nba_indirect', 'Exit, alumni and employer surveys']]],
  [4, "Students' Performance", [['nba_enrolment', 'Enrolment ratio records'], ['nba_success', 'Success rate and academic performance'], ['nba_placement', 'Placement and higher-studies records'], ['nba_student_acts', 'Professional chapters, student publications, events']]],
  [5, 'Faculty Information & Contributions', [['nba_fsr', 'Student-faculty ratio and faculty cadre'], ['nba_qual', 'Faculty qualifications (PhD, M.Tech)'], ['nba_fdp', 'Faculty development and training'], ['nba_research', 'Faculty research, sponsored projects, consultancy']]],
  [6, 'Facilities & Technical Support', [['nba_labs', 'Lab adequacy and equipment list'], ['nba_safety', 'Lab safety measures'], ['nba_tech_staff', 'Technical staff details']]],
  [7, 'Continuous Improvement', [['nba_po_action', 'Actions taken on PO attainment gaps'], ['nba_academic_audit', 'Academic audit reports'], ['nba_improve', 'Improvement in placement and admission quality']]],
  [8, 'First Year Academics', [['nba_fy_ratio', 'First-year student-faculty ratio'], ['nba_fy_perf', 'First-year academic performance'], ['nba_fy_attain', 'First-year course CO attainment']]],
  [9, 'Student Support Systems', [['nba_mentoring', 'Mentoring system records'], ['nba_feedback', 'Feedback analysis and actions'], ['nba_career', 'Career guidance, training and entrepreneurship'], ['nba_cocurricular', 'Co-curricular and extra-curricular activities']]],
  [10, 'Governance, Institutional Support & Finance', [['nba_governance', 'Governing bodies, service rules, grievance policies'], ['nba_budget', 'Budget and utilisation'], ['nba_library_ict', 'Library, internet and ICT facilities']]]
]);

// NIRF ranking: the 5 parameters and the evidence behind each.
const NIRF = build([
  [1, 'TLR — Teaching, Learning & Resources', [['nirf_students', 'Student strength, including PhD students'], ['nirf_faculty', 'Faculty list with qualifications and experience'], ['nirf_finance', 'Capital and operational expenditure (audited)']]],
  [2, 'RP — Research & Professional Practice', [['nirf_pubs', 'Publications and citations'], ['nirf_ipr', 'Patents published and granted'], ['nirf_projects', 'Sponsored research and consultancy']]],
  [3, 'GO — Graduation Outcomes', [['nirf_results', 'University examination results'], ['nirf_phd_grad', 'PhD graduates'], ['nirf_placement', 'Placement, higher studies and median salary']]],
  [4, 'OI — Outreach & Inclusivity', [['nirf_region', 'Students from other states and countries'], ['nirf_women', 'Women students and faculty'], ['nirf_escs', 'Economically and socially challenged students'], ['nirf_pwd', 'Facilities for differently-abled persons']]],
  [5, 'PR — Perception', [['nirf_perception', 'Peer and employer contacts for the perception survey']]]
]);

// ISO 21001:2018 (educational organisations) — clauses 4–10, shared structure with ISO 9001.
const ISO = build([
  [4, 'Context of the organisation', [['iso_context', 'Context and interested-parties analysis'], ['iso_scope', 'Management-system scope statement']]],
  [5, 'Leadership', [['iso_policy', 'Quality / EOMS policy'], ['iso_roles', 'Roles, responsibilities and authorities']]],
  [6, 'Planning', [['iso_risks', 'Risk and opportunity register'], ['iso_objectives', 'Quality objectives and plans']]],
  [7, 'Support', [['iso_resources', 'Resources and infrastructure records'], ['iso_training', 'Competence and training records'], ['iso_doc_control', 'Document control and master list'], ['iso_comm', 'Communication plan']]],
  [8, 'Operation', [['iso_sops', 'SOPs: admission, teaching, assessment'], ['iso_learner_support', 'Learner support and special needs'], ['iso_external', 'Control of external providers']]],
  [9, 'Performance evaluation', [['iso_satisfaction', 'Learner and stakeholder satisfaction'], ['iso_internal_audit', 'Internal audit reports'], ['iso_mrm', 'Management review minutes']]],
  [10, 'Improvement', [['iso_capa', 'Nonconformity and corrective action records'], ['iso_ci', 'Continual improvement records']]]
]);

const FRAMEWORKS = {
  naac: { id: 'naac', short: 'NAAC', name: 'NAAC Basic (Binary)', unit: 'Attribute', sections: ATTRIBUTES },
  nba: { id: 'nba', short: 'NBA', name: 'NBA programme accreditation', unit: 'Criterion', sections: NBA },
  nirf: { id: 'nirf', short: 'NIRF', name: 'NIRF ranking', unit: 'Parameter', sections: NIRF },
  iso: { id: 'iso', short: 'ISO', name: 'ISO 21001 / 9001', unit: 'Clause', sections: ISO }
};

// Enter once, use everywhere: a file tagged to any key in a group counts for every key in that group.
const CROSSWALK = [
  ['fdp', 'nba_fdp', 'iso_training'],
  ['phd', 'appointments', 'nba_qual', 'nba_fsr', 'nirf_faculty'],
  ['placements', 'higher_studies', 'nba_placement', 'nirf_placement'],
  ['results', 'nba_success', 'nirf_results'],
  ['publications', 'nba_research', 'nirf_pubs'],
  ['research_grants', 'nirf_projects'],
  ['patents', 'nirf_ipr'],
  ['labs', 'nba_labs', 'iso_resources'],
  ['classrooms', 'maintenance', 'iso_resources'],
  ['library', 'nba_library_ict'],
  ['mentoring', 'nba_mentoring', 'iso_learner_support'],
  ['feedback_curr', 'nba_feedback', 'iso_satisfaction'],
  ['budget', 'infra_spend', 'audit', 'nba_budget', 'nirf_finance'],
  ['policies', 'nba_governance', 'iso_policy'],
  ['iqac_minutes', 'iso_mrm'],
  ['internships', 'nba_projects'],
  ['mou', 'nba_industry'],
  ['student_awards', 'nba_cocurricular'],
  ['nss', 'outreach', 'nba_cocurricular'],
  ['syllabi', 'nba_curr_gap']
];

const ITEM_INDEX = {};
for (const fw of Object.values(FRAMEWORKS)) for (const s of fw.sections) for (const it of s.items)
  ITEM_INDEX[it.key] = { ...it, framework: fw.id, fwShort: fw.short, unit: fw.unit, attribute: s.no, attributeName: s.name };

// key -> every key it counts for (itself included)
const LINKED = {};
for (const k of Object.keys(ITEM_INDEX)) LINKED[k] = new Set([k]);
for (const group of CROSSWALK) for (const a of group) for (const b of group) if (ITEM_INDEX[a] && ITEM_INDEX[b]) LINKED[a].add(b);
for (const group of CROSSWALK) for (const k of group) if (!ITEM_INDEX[k]) throw new Error('crosswalk key not in any framework: ' + k);

// Short label used in replies: "NBA Criterion 5 (Faculty…) › Faculty development and training"
const where = (key) => { const i = ITEM_INDEX[key]; return i ? `${i.fwShort} ${i.unit} ${i.attribute} (${i.attributeName}) › ${i.label}` : null; };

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

module.exports = { ATTRIBUTES, FRAMEWORKS, CROSSWALK, LINKED, ITEM_INDEX, QUESTIONS, where };
