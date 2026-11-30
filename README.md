# CatchUpCard

**Snap a child's paper vaccination card offline; see what's due, what's overdue, and the next visit — in the caregiver's language.**

Built for **#BuildHybridAI 2026** (Firebase AI Logic hybrid inference). Web app, Chrome Desktop. Licence: MIT.

## The problem (sourced)

- **14.3 million** children got zero vaccines in 2024; **~20 million** missed at least one DTP dose; **>30 million** remained under-protected against measles (WHO/UNICEF, 15 Jul 2025).
- An estimated **11 million** measles infections and **~95,000 deaths** in 2024, mostly children under 5 (WHO, 28 Nov 2025).
- Their only record is often a paper card — home-based records are "too often underutilized either as a result of lacking availability, illegible or incomplete records, or loss/damage" (UNICEF/WHO, *Vaccine* 2014).

Audience: community health workers (CHWs) and parents/caregivers of children under 5 in rural / low-connectivity settings. Demo scope: WHO routine schedule, 6 antigens, English + Kiswahili.

## How the hybrid split works

| Path | What runs there | Why it must be there |
|---|---|---|
| **On-device** — Gemini Nano 4, `InferenceMode.PREFER_ON_DEVICE` | Reads the card **photo** into structured JSON `{vaccine, date, confidence}` only | The photo is a child's health record — it must never leave the device; outreach has no signal; instant and free. Badge is read from `response.inferenceSource`, never guessed. |
| **Deterministic code** — `src/schedule.ts` | Computes Done / Due now / Overdue / Not yet due / Unclear from the extracted dates against a seeded WHO-based table | The LLM never does date arithmetic — a hallucinated date could leave a child unprotected. Low confidence → "Unclear — ask a health worker", never a guess. |
| **Cloud** — Gemini, `InferenceMode.ONLY_IN_CLOUD`, consent only | Caregiver explanation + grouped catch-up visit plan in the chosen language | Needs long-form generation in low-resource languages; receives **redacted structured data only** (dose ids, statuses, due dates) — never the photo, never a name. The exact payload is shown in the UI. |

No diagnosis, no dosage, no booking, no payments, no chat.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # schedule engine tests (19 assertions, 4 synthetic cases)
npm run build      # production build into dist/
npm run preview    # serve the production build
```

**No Firebase project yet?** The app runs fully in demo mode: use the **DEMO card** (synthetic child "Amina Demo", clearly labelled) or **type the dates**. It says so on screen — nothing is faked as a live AI result.

## Connect your real Firebase project (do this in your own browser)

1. Create a project at https://console.firebase.google.com and add a **Web app**.
2. Copy the `firebaseConfig` object and paste it into `src/firebase.ts`, replacing the `YOUR_…` placeholders — **or** copy `.env.example` to `.env` and fill in the `VITE_FIREBASE_*` values (never commit `.env`).
3. **App Check** (required by the hackathon): Build → App Check → register the web app. For local testing the app sets the App Check **debug token** in dev mode — get the token from the browser console on first run and add it in the console (see https://firebase.google.com/docs/app-check/web/debug-provider). For production, set `VITE_APPCHECK_RECAPTCHA_KEY` to your reCAPTCHA v3 site key.
4. **Firestore** (optional): Build → Firestore Database. The offline child list syncs when configured; without it, children are stored in `localStorage` on the device only.
5. **On-device Nano**: Chrome **Desktop v139+** with the Prompt API / Gemini Nano model downloaded. The app calls `model.initializeDeviceModel()` on the Scan click (after a user gesture) and shows download progress. If Nano is unavailable, the app falls back to typed dates + the same deterministic engine, and says so.

## The 60-second demo (for the video)

1. **0–10s** — the number: "14.3 million children got zero vaccines in 2024. Their only record is a paper card."
2. **10–25s** — go offline, tap **Use DEMO card**. Badge: "DEMO card — synthetic child". Rows appear: BCG ✓, DTP 1 ✓, DTP 2 ✓…
3. **25–40s** — the verdict: DTP 3 + Polio 3 **Overdue** (red), Measles 1 **Due now** (amber), Measles 2 not yet due. Correct a date inline — the result updates instantly. "The maths is code, not the model."
4. **40–55s** — go online, tick "Explain in the cloud", **Get the plan**: Kiswahili/English catch-up plan, grouped next-visit doses, copyable SMS reminder. Open "Exact data sent to the cloud" — redacted dates only.
5. **55–60s** — CHW dashboard: anonymised counts per village. Disclaimer on screen.

## What is NOT verified

- **Nano accuracy on handwritten / stained / low-light cards was NOT live-tested** (no real Firebase project was connected in this build). The "Unclear" state and editable rows are the mitigation; test with 3–5 synthetic cards once connected.
- **Devpost collision check is searched-no-collision, not a guarantee** — re-check the #BuildHybridAI gallery before submitting.
- The schedule is **WHO-based**; national schedules differ. The app says so on every result.

## Sources

- WHO/UNICEF, 15 Jul 2025 — https://www.who.int/news/item/15-07-2025-global-childhood-vaccination-coverage-holds-steady-yet-over-14-million-infants-remain-unvaccinated-who-unicef
- WHO, 28 Nov 2025 — https://www.who.int/news/item/28-11-2025-measles-deaths-down-88--since-2000--but-cases-surge
- WHO Summary Table 2 (routine immunizations, updated Dec 2025)
- Firebase AI Logic hybrid web docs — https://firebase.google.com/docs/ai-logic/hybrid/web/get-started
- Full research: `~/workspace/research_notes/undiscovered-hybrid-ai-saas-gap-20261130-0709/report.md`
