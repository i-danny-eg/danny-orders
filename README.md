# Danny Orders

Danny Orders is a small-shop order manager for WhatsApp sellers: every order in one place, with a clear
status, an automatic total, a ready confirmation message, a daily summary and an Excel export. Arabic RTL
first, installable as a PWA, light and dark.

A DannyHub product. Live at <https://orders.dannyhub.cc.cd>.

## Stack

| Layer | Choice |
| --- | --- |
| UI | Astro 5 (static pages) + React 19 islands + Tailwind CSS 4, TypeScript |
| API | Hono on Cloudflare Workers |
| Data | Cloudflare Durable Objects with SQLite storage, one isolated database per shop |
| Hosting | Cloudflare Workers with static assets, custom domain |

Every shop gets its own Durable Object, so a shop's orders live in a database that no other shop can reach.
The shop registry, users and sessions live in a single separate object.

## Local development

```bash
npm install
npm run dev        # Astro dev server (pages + islands)
npm run build      # static build into dist/
npm run deploy     # build + wrangler deploy
```

`wrangler.jsonc` holds the Worker configuration: assets directory, Durable Object bindings and the custom
domain route.

## Layout

```
src/
  pages/          Astro pages: landing, privacy, terms, login, signup, app shell, 404
  components/     Static Astro components (header, footer)
  app/            React application: router, pages, UI kit, API client, Excel export
  worker/         Hono API: auth, orders, customers, stats, shop, Durable Objects
  styles/         Design tokens and component styles
  lib/            Shared formatting helpers (money, dates, statuses, WhatsApp message)
public/           Icons, manifest, service worker, robots, sitemap
```

## Notes

- Money is stored as integer piastres; totals are computed on the server.
- Dates are stored as ISO instants plus a Cairo-local calendar date for day/month filtering.
- Passwords use PBKDF2-SHA256 (100k iterations, per-user salt); sessions are HttpOnly cookies.
- No WhatsApp Business API: the WhatsApp button opens the customer's chat with a prefilled message.
