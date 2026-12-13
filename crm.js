// IQAC One → Raise CRM (product "iqac-one"). Read-only. See crmSync.js.
// Two kinds of registration: people who left a WhatsApp number in the free
// readiness check (leads), and college accounts (email only). When a lead's email
// matches a college account, the college's plan sets the status.
const { db } = require('./db');
const { createCrmSync } = require('./crmSync');

const cols = (t) => db.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);

function collegeStatus(plan, until, now) {
  if (!plan || plan === 'Free') return 'trial'; // signed up, using the free workspace
  if (until && new Date(until + 'T23:59:59Z') < now) return 'expired';
  return 'paid';
}

async function collect() {
  const now = new Date();
  const hasPlan = cols('colleges').includes('plan');
  const accounts = new Map();
  for (const u of db.prepare(`SELECT u.email, u.role, c.name AS college, c.city, c.kind ${hasPlan ? ', c.plan, c.plan_until' : ''}
                              FROM users u JOIN colleges c ON c.id = u.college_id`).all()) {
    accounts.set(String(u.email).toLowerCase(), u);
  }
  const out = [];
  for (const l of db.prepare('SELECT id, college, name, phone, email, score, created_at FROM leads ORDER BY id').all()) {
    const acc = l.email ? accounts.get(String(l.email).toLowerCase()) : null;
    out.push({
      phone: l.phone,
      name: l.name,
      email: l.email,
      city: acc?.city || null,
      role: 'college',
      product: 'iqac-one',
      status: acc ? collegeStatus(acc.plan, acc.plan_until, now) : 'lead',
      plan: acc?.plan || null,
      expires_at: acc?.plan_until ? acc.plan_until + 'T23:59:59Z' : null,
      segment: String(acc?.college || l.college || '').slice(0, 60) || null,
      external_id: `lead-${l.id}`
    });
  }
  // College accounts (no phone number in IQAC One; kept in the CRM by email).
  for (const u of db.prepare(`SELECT u.id, u.name, u.email, u.role, u.created_at, c.name AS college, c.city ${hasPlan ? ', c.plan, c.plan_until' : ''}
                              FROM users u JOIN colleges c ON c.id = u.college_id`).all()) {
    out.push({
      phone: null,
      name: u.name,
      email: u.email,
      city: u.city || null,
      role: u.role === 'iqac' ? 'college-iqac' : 'college-' + (u.role || 'staff'),
      product: 'iqac-one',
      status: collegeStatus(u.plan, u.plan_until, now),
      plan: u.plan || null,
      expires_at: u.plan_until ? u.plan_until + 'T23:59:59Z' : null,
      last_active_at: u.created_at,
      segment: String(u.college || '').slice(0, 60) || null,
      external_id: `user-${u.id}`
    });
  }
  return out;
}

module.exports = createCrmSync({ name: 'iqac-one', collect });
