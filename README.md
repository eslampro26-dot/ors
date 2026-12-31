# ORLUXUS

Travel booking site for an Egyptian travel company: a multilingual catalogue of trips and packages, a booking flow with checkout, customer booking lookup, and an admin panel the owner runs day to day.

Live at **[orluxus.com](https://www.orluxus.com)**. Built and maintained by [Eslam Abo El-Yazed](https://github.com/eslampro26-dot) at [Dahab Software](https://www.dahabsoftware.com).

## What it does

- **Catalogue** - cities, packages, trips, boats and entertainment, each with translated descriptions managed from the admin.
- **Pricing** - per-person, group and hotel pricing, promo codes, and currency conversion from a scheduled exchange-rate refresh.
- **Booking and checkout** - server-side quote and price recomputation, deposits and pay-after-accept, card payment through the gateway, confirmation email and receipt upload.
- **Customers** - booking lookup by reference with a matching identifier, so a guest can find a trip without an account.
- **Admin panel** - trips, categories and pricing, promo codes, sales agents and commission tiers, reviews, and site content in several languages.
- **AI chat** - answers questions from the site's own content instead of a generic model.
- **SEO** - sitemap, RSS, structured data and per-page metadata.
- **Security** - Firestore is reached from the server only, rules deny by default, admin routes fail closed, requests are rate limited, and every secret lives in environment variables.

## Stack

Next.js (App Router) and React · Firebase (Firestore + Auth) · Vercel · Vercel Blob for images · Node's built-in test runner, with a unit test suite over pricing, availability, agent credentials and translations

## Running it

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests
npm run build
```

Configuration is environment-only, and no credential is stored in this repository. A local `.env.local` needs, at minimum:

| Variable | What it is for |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | Firebase web configuration (project, auth domain, app id) |
| `FIREBASE_SERVICE_ACCOUNT_B64` | Service account for server-side Firestore access |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin panel sign-in |
| `API_SECRET_TOKEN` | Token for the internal API routes |
| `GEMINI_API_KEY` | The site's AI chat |
| Payment gateway keys | Card payments (PayTabs, Geidea, Dafah, xPay) |
| `NEXT_PUBLIC_SITE_URL` | Canonical site URL |

## Licence

Proprietary. This is a client's production code, published for reference only; it is not open for reuse or redistribution.
