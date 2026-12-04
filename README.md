# Whisprtree order automation

Closes the gap between "customer pays on Shopify" and "Merchize ships a
personalized ornament" for products where every order needs unique artwork
(a family name + a QR code that is different for every single order).

## Why this exists

Merchize's own Shopify sync can only push **one fixed design per SKU** — it
cannot generate a different QR code and name for every order on its own.
This service sits in between:

```
Shopify order placed
      │  (webhook)
      ▼
this server: generates a one-time link, emails it to the customer
      │
      ▼
customer opens the link, types their family name, records a voice message
      │
      ▼
this server: builds the print file (name + QR code), uploads it,
             calls the Merchize API to create the production order
      │
      ▼
Merchize prints + ships. The QR code on the ornament opens a page on
this server that plays back the recording — forever.
```

## Local setup (for testing before deploying)

```bash
cd automation
npm install
cp .env.example .env
```

Fill in `.env`:
- `MERCHIZE_API_TOKEN` — from https://seller.merchize.com/a/api-documents
  (Authentication section). **This token has an expiry — if order submission
  starts failing with a 401, get a fresh one from that page.**
- `GMAIL_USER` / `GMAIL_APP_PASSWORD` — see "Email setup" below.
- Leave `SHOPIFY_WEBHOOK_SECRET` blank for local testing; it's required once
  deployed and connected to the real Shopify webhook.

Run it:
```bash
npm start
```

Test the design generator directly (no Shopify/email needed) with:
```bash
node -e "
require('dotenv').config();
const { buildDesignPng } = require('./lib/design');
buildDesignPng({ familyName: 'The Urošević Family', listenUrl: 'https://example.com/l/test' })
  .then(buf => require('fs').writeFileSync('test-design.png', buf))
  .then(() => console.log('wrote test-design.png'));
"
```
Open `test-design.png` to see exactly what gets sent to Merchize as the
print file.

## Email setup (Gmail App Password — not a new account)

1. Go to https://myaccount.google.com/apppasswords (sign in with the Gmail
   address the store uses).
2. Create an app password named e.g. "Whisprtree automation".
3. Put that 16-character password (no spaces) in `GMAIL_APP_PASSWORD`, and
   the Gmail address in `GMAIL_USER`.

This requires 2-Step Verification to be turned on for that Google account.

## Deploying to Render

1. Push this `automation/` folder to a GitHub repo (can be a private repo).
2. On Render: **New > Web Service**, connect the repo.
   - Root directory: `automation` (if it's a subfolder of a bigger repo)
   - Build command: `npm install`
   - Start command: `npm start`
   - Instance type: pick at least **Starter** ($7/mo) — the **Free** plan
     has no persistent disk, so every recording and generated design would
     be wiped on every restart/deploy.
3. Add a **Disk** (Render dashboard > this service > Disks): mount path
   `/data`, 1GB is plenty to start.
4. Environment variables (Render dashboard > Environment): copy every key
   from `.env.example`, with real values, plus:
   - `DATA_DIR=/data`
   - `PUBLIC_BASE_URL=https://<your-service-name>.onrender.com` (Render
     shows you the exact URL after first deploy — update this env var with
     the real one and redeploy once you know it, or set up a custom
     subdomain like `app.whisprtree.com` first and use that instead).
5. Deploy. Check `https://<your-url>/health` returns `ok`.

### Optional: custom subdomain
Point `app.whisprtree.com` (or similar) at the Render service via a CNAME,
following Render's "Custom Domains" instructions for this service, then use
that domain as `PUBLIC_BASE_URL` instead of the onrender.com one — looks
more trustworthy in the email customers receive.

## Connecting the Shopify webhook

Shopify Admin → Settings → Notifications → scroll to **Webhooks** → Create
webhook:
- Event: **Order creation**
- Format: JSON
- URL: `https://<your deployed URL>/webhooks/shopify/order-created`

Shopify shows a **signing secret** when you save it — put that in
`SHOPIFY_WEBHOOK_SECRET` on Render and redeploy.

## Choosing the Merchize variant (size / charms)

`MERCHIZE_DEFAULT_SKU` picks which physical version every order becomes.
Current default: `HCORVN1SP000EA47` — 6 inch, 1-side printed, no hanging
charms (simplest; the "optional hanging charms" feature from the product
description isn't wired up yet — see "Not done yet" below).

Other HCORVN variant SKUs (from Merchize's catalog API), in case you want a
different default size:

| Size | 1-side printed | 2-side printed |
|---|---|---|
| 4in | HCORVN1SP000EA44 | HCORVN2SP000EA44 |
| 5in | HCORVN1SP000EA45 | HCORVN2SP000EA45 |
| 6in | HCORVN1SP000EA47 | HCORVN2SP000EA47 |
| 7in | HCORVN1SP000EA95 | HCORVN2SP000EA95 |
| 8in | HCORVN1SP000EA00 | HCORVN2SP000EA00 |

Add `_jumpring` variants exist too (e.g. `HCORVN1SP000EF26` = 6in with jump
ring, for hanging charms) — needed if the "optional charms" feature gets
built out.

## The print file layout

The canvas size (2640×1532px) was read directly out of Merchize's own
design tool for this exact product (open the mockup generator for HCORVN,
inspect the editor's `<canvas>` element) — there's no API endpoint that
returns it, and the downloadable PSD template link in their UI didn't
resolve reliably during setup, so this was the most certain source. If the
first real test order looks off-center or oddly cropped when it arrives,
adjust `CANVAS_W`/`CANVAS_H` and the layout numbers in `lib/design.js`.

## Not done yet / possible next steps

- **Charms / multiple names**: the Shopify listing mentions "optional
  hanging charms for each family member's name" — not implemented. Would
  need an extra field on the recording page + switching to a `_jumpring`
  SKU + adding charm text/graphics to `lib/design.js`.
- **Retry/alerting**: if the Merchize API call fails (e.g. expired token),
  the order is stuck at `submitted_to_fulfillment` in `data/orders.json`
  with no automatic retry or notification. Worth adding a simple alert
  email to the store owner on failure.
- **Reminder email**: no follow-up is sent if a customer never opens the
  recording link.
- **Multiple Shopify variants/sizes**: the current Shopify product is a
  single variant; if you add Shopify size options later, the webhook
  handler needs to map each one to the matching Merchize SKU above instead
  of always using `MERCHIZE_DEFAULT_SKU`.
