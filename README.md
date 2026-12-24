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
- `src/mobile/`: the phone app. `Shell.tsx` is the frame, `screens.tsx` has one screen per section, `kit.tsx` its components, `motion.ts` its transitions. `PageBody` and `DataTable` switch to their phone versions by themselves, so a full view is written once.
- `src/pages/Landing.tsx`: landing page at `/`, one step per section of `src/nav.ts`, in the same order.
- `src/nav.ts`: sections, and the panels a link such as `#/all-india/coal` opens in full.
- `src/pages/Access.tsx`: login (`#/login`) and the step up to Level 2 (`#/unlock`). Level 1 is every section page; `LevelTwo` locks every full view. Sign-in and payment are **stand-ins kept in the browser** (`useAccount`): connect real services, and do not send Level 2 data to a Level 1 account.
- `src/data/index.ts`: **sample data only**. Replace each export with an API call.
- `src/components/SinglePage.tsx`: layout of VidyutSanchay (BESS), Billing Desk, IES and EPM. Each is one page with nothing to open.
- `src/data/india-map.ts`: state outlines from github.com/udit-001/india-maps-data. That repository states no licence and describes itself as for personal usage, so get a licensed or Survey of India source before public or commercial release.
