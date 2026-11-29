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

NAAC metrics live in `framework.js`. Edit that file when NAAC changes a rule.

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
