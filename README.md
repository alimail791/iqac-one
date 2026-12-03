# IQAC One

NAAC / NBA / NIRF / ISO accreditation workspace for colleges. A ClassCoach product, at **iqac.classcoach.in**.

## What this first version does

- **Free readiness check** (`/check`): 20 questions across the 10 NAAC Basic (Binary) attributes, an instant gap report, and the college saved as a lead
- **College workspace**: sign up, a live readiness dashboard for all 10 attributes (40 checklist items), a page per attribute, and file upload
- **AI tagging**: every file or message is filed under the right checklist item. This uses Claude Haiku when `ANTHROPIC_API_KEY` is set, and keyword matching when it isn't
- **WhatsApp intake**: registered faculty send certificates or event photos. Two ways to connect:
  - its own WhatsApp Cloud API number: `GET/POST /webhook/whatsapp`
  - forwarding from the existing WA-bot: `POST /api/intake`
- **Review queue**: IQAC approves or rejects each item. Rejected items stop counting toward readiness
- **Export**: an evidence index as CSV (`/app/export.csv`)
- **AI report writer** (`/app/reports`): Claude Sonnet drafts attribute narratives (SSR style), an AQAR summary, or a gap report with a 90-day plan. Facts come only from your evidence, every claim cites its file ([E12]), and gaps show as [MISSING]. Drafts can be edited, approved and downloaded. Without an API key it gives a structured outline instead. Model: `AI_WRITE_MODEL` (default `claude-sonnet-5-5`)
- **WA-bot faculty check**: `GET /api/is-faculty?phone=` (header `x-api-key`), so WA-bot forwards only registered faculty's photos and files

### NBA, NIRF, ISO (v0.2)

- **Four frameworks, 107 checklist items** in `framework.js`: NAAC Binary (10 attributes), NBA SAR (10 criteria), NIRF (5 parameters), ISO 21001 (clauses 4–10). Dashboards: `/app`, `/app/f/nba`, `/app/f/nirf`, `/app/f/iso`
- **Enter once, use everywhere**: `CROSSWALK` in `framework.js` links equivalent items. A NAAC FDP certificate also counts for NBA Criterion 5 and ISO Clause 7, and the WhatsApp reply says so
- **NBA CO-PO attainment** (`/app/nba/courses`): CO-PO/PSO mapping grid, pasted marks (with optional MAX row), CO levels 3/2/1 at ≥70/60/50% of students reaching the target marks, PO = Σ(mapping × level) ÷ Σ mapping, and a PO summary per programme. Each calculation is recorded as NBA Criterion 3 evidence. Change `LEVELS` in `nba.js` if your college uses other thresholds
- **NIRF data sheet** (`/app/nirf/data`): yearly key numbers and the ratios behind TLR, RP, GO and OI (student-faculty ratio, PhD %, placement + higher studies %, diversity). These are guides, not an official score
- **AI reports** for any section of any framework (NBA SAR criteria include PO attainment; NIRF drafts use the data sheet), plus a gap plan per framework

Checklists and crosswalk live in `framework.js`. Edit that file when NAAC, NBA, NIRF or ISO change a rule.

### Principal view (v0.4)

- **Overall dashboard** (`/app/overview`): readiness and verdict for NAAC, NBA, NIRF and ISO; evidence this month vs last; approved and pending items; AI reports approved; the weakest sections across all frameworks; department participation (faculty sending vs registered); most active faculty; faculty who have sent nothing yet; NBA PO attainment by programme; NIRF key ratios
- **Team logins** (`/app/team`, IQAC only): add a principal (view only) or another IQAC user (full access) with a temporary password
- **Principal = view only**: sees the overview, every framework, AI reports and the export; cannot upload, approve, change tags, register faculty or write reports (blocked on the server, 403)

### Owner admin dashboard (v0.3)

`/admin` — for the IQAC One owner, not colleges. Log in at `/admin/login` with `ADMIN_KEY` (Railway variable, 16+ characters; admin is off without it).

- **Overview**: colleges, paid plans, readiness-check leads (last 7 days, not yet contacted), faculty, evidence (WhatsApp vs upload), AI tagging and drafts, NBA courses, plans ending within 30 days, latest evidence across colleges
- **Leads**: everyone who took the free check, with WhatsApp click-to-chat, score, a "signed up" tag, and follow-up status (new, contacted, demo booked, won, lost) + note. CSV export
- **Colleges**: each workspace's faculty, evidence, AI drafts, last upload, readiness in all four frameworks, and plan (Free, Trial, Starter, Pro, Institution) with paid-until date and note

## Run locally

```
npm install
npm start          # http://localhost:3000
npm test           # end-to-end smoke test
```

Needs Node 22.13+ (uses built-in `node:sqlite`, no database server).

## Deploy on Railway

1. Create a service from this repo (branch `main`)
2. Add a **volume** mounted at `/data`, and set `DATA_DIR=/data`
3. Set variables (below), then generate a domain
4. Add the custom domain `iqac.classcoach.in`, and create the CNAME record Railway shows at your domain registrar

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATA_DIR` | yes | `/data` (the volume) |
| `SESSION_SECRET` | yes | long random string |
| `NODE_ENV` | yes | `production` |
| `ANTHROPIC_API_KEY` | recommended | AI tagging with Claude |
| `AI_TAG_MODEL` | no | default `claude-haiku-5-5` |
| `INTAKE_API_KEY` | for WA-bot | shared secret for `/api/intake` |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN` | for own number | Meta WhatsApp Cloud API |
| `WHATSAPP_DISPLAY_NUMBER` | no | number shown to colleges on the Faculty page |

## Forwarding from the existing WA-bot

When a message is meant for IQAC One (for example, the sender is a registered faculty number), WA-bot posts it:

```js
await fetch('https://iqac.classcoach.in/api/intake', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-api-key': process.env.IQAC_INTAKE_API_KEY },
  body: JSON.stringify({ phone: from, text: caption, media_base64, mime, filename })
}).then(r => r.json()); // -> { reply } : send this text back to the sender
```

## Next (roadmap)

AI report writer (SSR/AQAR) → NBA OBE engine with ClassCoach marks → NIRF data sheet → ISO pack → MBGL level ladder.
