# CatchUpCard — Build Notes (2026-11-30, ~09:45 UTC)

Built for #BuildHybridAI 2026. Deadline: Mon 2026-11-30 14:00 PT.
Source of truth: `~/workspace/research_notes/undiscovered-hybrid-ai-saas-gap-20261130-0709/report.md` — no stats invented; all numbers are the report's WHO/UNICEF figures.

## Stack

Vite 8 + React 19 + TypeScript, Firebase JS SDK 13.4.0 (`firebase/app`, `firebase/ai`, `firebase/app-check`, `firebase/firestore`). No Firebase CLI login was available, so no real Firebase project exists yet.

## What works (verified)

- `npm run build` — **passes** (`tsc -b && vite build`, dist/ produced, 706 kB JS / 217 kB gzip — Firebase SDK dominates; chunk-size warning is cosmetic).
- `npm test` — **passes, 19/19 assertions** (`node scripts/test-schedule.ts`, 4 synthetic cases):
  - Case 1, all done: 10/10 Done, 0 overdue, empty next visit.
  - Case 2, DEMO card (dob 2025-06-15, checked 2026-04-01): Done 6, Overdue 2 (DTP 3, Polio 3), Due now 1 (Measles 1), Not yet due 1 (Measles 2), next visit = 3 doses.
  - Case 3, unclear: low-confidence row (0.3) and an invalid date both → Unclear, 0 false Done.
  - Case 4, zero-dose newborn checked on birth day: BCG + HepB Due now, DTP 1 Not yet due, 0 overdue.
- Smoke test: `vite preview` served the production build — index 200, JS bundle 200, correct title.
- UI (all three core features, in `src/App.tsx`):
  1. Snap/upload photo **or** synthetic DEMO card **or** type dates; extracted rows editable inline before locking; traffic-light result with counts + plain-language verdict + disclaimer on every result.
  2. Catch-up plan in English + Kiswahili, grouped next-visit doses, copyable SMS reminder; cloud plan is consent-gated, offline fallback plan when cloud is off/unavailable; exact cloud payload viewable in the UI.
  3. Offline child list (localStorage) + anonymised CHW dashboard (counts per village, no names).
- Hybrid service (`src/ai.ts`): `getAI` + `GoogleAIBackend`, `PREFER_ON_DEVICE` extraction with JSON Schema + `initializeDeviceModel()` on Scan click with progress, badge from `response.inferenceSource`; `ONLY_IN_CLOUD` plan from redacted structured data only. Verified against the installed firebase 13.4.0 typings (including the v13 `Part` shape `{type: 'inlineData', inlineData: …}` — one build error found and fixed there).

## What falls back without a real Firebase project (by design, stated on screen)

- `src/firebase.ts` ships with clearly-marked `YOUR_…` placeholders. `isFirebaseConfigured` is false, so the app shows a "Demo mode" banner and AI calls throw `NotConfiguredError`, caught in the UI with an honest message.
- Photo scan cannot run without a project — the UI says so and offers the DEMO card / typed dates instead. The schedule engine, plan (offline), child list and dashboard all work with no backend.
- Firestore is initialised only when configured; until then the child list is localStorage-only (no sync). App Check debug token is wired for dev; production needs `VITE_APPCHECK_RECAPTCHA_KEY`.

## What is NOT verified / NOT done

- **Nano accuracy on handwritten/stained/low-light cards was NOT live-tested.** No real Firebase project was connected in this build. Test with 3–5 synthetic cards once connected; the "Unclear" state + editable rows are the mitigation.
- **No Firebase project created, no GitHub repo, no demo video, no Devpost text.** Those are the user's next steps (see README "Connect your real Firebase project" + 60-second demo script).
- Devpost collision check remains searched-no-collision, not a guarantee — re-check the gallery before submitting.
- The demo "today" is pinned to 2026-04-01 via a checkbox so the demo colours are stable; uncheck it to use the real today.

## Files

- `src/schedule.ts` — deterministic WHO-based engine (10 doses, 5 antigens + local slot)
- `src/ai.ts` — Firebase AI Logic hybrid service (extraction + cloud plan)
- `src/firebase.ts` — placeholder config + App Check debug token wiring
- `src/demoData.ts` — synthetic DEMO child + EN/SW strings + offline plan
- `src/storage.ts` — offline child list + anonymised dashboard aggregation
- `src/App.tsx`, `src/index.css` — UI (clean light, mobile-first, no gradients/neon)
- `scripts/test-schedule.ts` — engine tests (`npm test`)
- `README.md`, `LICENSE` (MIT), `.env.example`
