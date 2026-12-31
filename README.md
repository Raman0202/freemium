# GNAi

React + Vite + TypeScript. Run from WSL:

```bash
nvm use        # Node 22
npm install
npm run dev    # http://localhost:5173
npm test
npm run build
python -m http.server 4173 --directory dist
```

- `src/components/`: shared UI kit. Pages only compose these (`Overview` for a section's single page, `PageBody` for an expanded view, `KpiStrip`, `TablePanel`, `Chart`, `BarList`, `Segmented`, `Dialog`, ...).
- `src/mobile/`: the phone app. `Shell.tsx` is the frame, `screens.tsx` has one screen per section, `kit.tsx` its components, `motion.ts` its transitions. `PageBody`, `DataTable` and `Chart` switch to their phone versions by themselves, so a full view is written once.
- `src/pages/Landing.tsx`: landing page at `/`, one step per section of `src/nav.ts`, in the same order.
- `src/nav.ts`: sections, and the panels a link such as `#/atlas/coal` opens in full.
- `src/lib/search.ts`: the site search (Ctrl K or `/`), by fixed rules and in the browser only. `src/data/search.ts` lists what it finds; Level 2 adds the long market lists. A result opens its record through `src/lib/target.ts`.
- `src/pages/Home.tsx`: Home (`#/home`), where a login leads. Without a login only Demand Supply Position and the enterprise pages open (`isPublic` in `src/nav.ts`); any other address goes to `#/login/…` and on to that page afterwards. The map page shows Power Flow before login only.
- `src/pages/Access.tsx`: login (`#/login`) and the step up to Level 2, shown to users as "Premium" (`#/unlock`). Level 1, shown to users as "Basic", is every section page; `LevelTwo` locks every full view, in a dialog, blurred under a card that leads to `#/unlock`: the six slides of `src/pages/Premium.tsx`, the terms (`TERMS`, a draft for legal review) and the payment, in a popup over the page; on Level 2 `FullView` opens it as a page at `#/section/id`, (phones keep the dialog). On Level 2 the row under the top bar is a `PageMenu`: the section's own page as Overview, then its full views, so the panels have no link of their own. On Demand Supply Position it has one entry for each card on the map (`PANELS` in `Atlas.tsx`). Sign-in and payment are **stand-ins kept in the browser** (`useAccount`): connect real services, and do not send Level 2 data to a Level 1 account.
- `src/data/index.ts`: **sample data only**. Replace each export with an API call.
- `src/data/market.ts`: Market Monitoring figures, a fixed copy of the GNAi Power Markets overview (December 2026). Replace each export with an API call.
- `src/data/market-full.ts` and `src/data/market-details.ts`, each with a `.json` of the same name: the lists of its full view (tabs Open Access, Markets and Deal Tracker), and what its side panels show. Loaded only when opened.
- `src/data/open-access.ts` and `src/pages/MarketAccess.tsx`: Open Access Summary, Sellers and Buyers, from the Dashboard, Seller_Analysis and Buyer_Analysis sheets of the monthly open access workbook. `python tools/open-access.py workbook.xlsx` turns a new workbook into `src/data/open-access.json` and one file per day in `public/open-access/`; a page fetches only the days picked.
- `src/components/SinglePage.tsx`: layout of VidyutSanchay (BESS), Billing Desk, IES and EPM. Each is one page with nothing to open. All four are enterprise products (`enterprise` in `src/nav.ts`): locked on every level, with Contact Sales.
- `src/data/india-map.ts`: state outlines from github.com/udit-001/india-maps-data. That repository states no licence and describes itself as for personal usage, so get a licensed or Survey of India source before public or commercial release.

## Security

In the front end: a Content Security Policy in the built page (`src/lib/security.ts`), no HTML from text, limits on every text field and attached file, no display in a frame of another site, and nothing kept in the browser after logout. `src/lib/security.test.ts` guards these.

GitHub Pages cannot send response headers. On a host that can, send these as well:

```
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

Only a server can do the rest: check passwords and payments, keep the session in an `HttpOnly`, `Secure`, `SameSite` cookie, limit attempts, and hold back Premium data from Basic accounts. Until then every figure in the app is public.
