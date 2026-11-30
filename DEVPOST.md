# CatchUpCard — Devpost Submission Text

## Inspiration
14.3 million children got zero vaccines in 2024 (WHO/UNICEF). Their only record is a paper vaccination card — and those cards are too often lost, torn, illegible, or written in a language the parent can't read (UNICEF/WHO, *Vaccine* 2014). Measles infected about 11 million people in 2024 and caused ~95,000 deaths, mostly children under 5. The gap isn't a lack of vaccines — it's a lack of a readable, followable record at the doorstep, where there is often no signal.

## What it does
CatchUpCard is a web app for community health workers and parents of children under 5. Snap a child's paper vaccination card offline and see what's done, what's due now, and what's overdue — in the caregiver's language.

1. **Snap card → traffic-light check.** On-device AI reads the card photo into structured dates. Deterministic code (never the model) checks them against a WHO-based routine schedule: Done / Due now / Overdue / Not yet due / Unclear. Every extracted row is editable before it locks in. If a date can't be read, it says "Unclear — ask a health worker" instead of guessing.
2. **Catch-up plan in the caregiver's language.** With consent and when online, the cloud writes a short plan in English or Kiswahili — which doses can be given together at the next visit — plus a copyable SMS reminder. Offline, a short on-device fallback plan is shown.
3. **Offline child list + CHW dashboard.** Children are saved locally and sync when online. The dashboard shows only anonymised counts per village (e.g. "14 due, 6 overdue") — no names leave the device.

No diagnosis, no dosage advice, no booking, no payments. The demo uses a synthetic card only — never a real child's record.

## How we built it
Vite + React + TypeScript + Firebase AI Logic (Firebase JS SDK 13.4.0).

- **On-device:** `InferenceMode.PREFER_ON_DEVICE` (Gemini Nano 4 in Chrome Desktop), structured JSON extraction, `initializeDeviceModel()` on the Scan button. The photo is a child's health record, so it must never leave the device — and outreach happens where there is no signal. The badge on every result is read from `response.inferenceSource`, never guessed.
- **Deterministic code:** the schedule engine is plain code over a seeded WHO-based table (BCG, HepB, DTP/Pentavalent, Polio, Measles). The model only reads dates; it never does date arithmetic.
- **Cloud:** `InferenceMode.ONLY_IN_CLOUD`, consent-gated, redacted structured data only (dates + dose IDs — never the photo, never a name). The exact payload is viewable in the UI.
- **Firebase:** App Check (debug token for local dev, reCAPTCHA v3 in production), Firestore with offline persistence for the child list.

## Challenges we ran into
- **A wrong date is dangerous.** A false "done" leaves a child unprotected; a false "overdue" wastes a family's trip. That's why status is deterministic code, rows are editable, and low confidence becomes "Unclear" instead of a guess.
- **On-device Nano on the web is single-turn, text+image only, Chrome Desktop v139+.** Long-form planning and low-resource-language generation don't fit there — that's exactly what the cloud step is for.
- **Firebase JS SDK v13 changed the `Part` shape** for inline image data; one build error, fixed against the installed typings.

## Accomplishments that we're proud of
- A real hybrid split where each side does what only it can do: privacy + offline on-device, language + coordination in the cloud — with a visible badge proving which side ran.
- A schedule engine with 19/19 passing tests, including the hard cases: all-done, overdue, zero-dose newborn, and unreadable dates that must never become a false "done".
- A demo that works offline, in airplane mode, on camera.

## What we learned
Hybrid inference isn't "AI twice" — it's a privacy and infrastructure decision. The question that shaped the whole app was: what must never leave this phone, and what can't fit on it?

## What's next for CatchUpCard
- Test Nano accuracy on 3–5 synthetic handwritten/stained/low-light cards (not yet live-tested).
- Add a local-schedule slot per country (the WHO table is a reference for national schedules, not the schedule itself) and more languages beyond the English/Kiswahili demo pair.
- Pilot with a district immunisation programme: the parent/CHW tier stays free; the anonymised dashboard is the paid tier for programmes.

## Built with
Firebase AI Logic, Gemini Nano, Gemini, Firebase App Check, Cloud Firestore, Vite, React, TypeScript.

## Testing instructions (for judges)
1. Open the deployed app in **Chrome Desktop v139+** with the Gemini Nano model downloaded (Prompt API enabled).
2. Click **Use DEMO card** — no real child's data is involved. Expected result: Done 6, Overdue 2 (DTP 3, Polio 3), Due now 1 (Measles 1), Not yet due 1 (Measles 2).
3. Toggle your browser offline (DevTools → Network → Offline) and repeat — the on-device badge must still appear and the photo must never upload.
4. Tap a row to edit a date and watch the traffic light recompute. Enter an unreadable date and confirm it shows "Unclear", never a guess.
5. Go back online, consent to the cloud plan, and switch English ↔ Kiswahili. Open the payload view to confirm only redacted dates were sent — no photo, no name.
6. Without a Firebase config the app runs in Demo mode (schedule engine, offline plan, child list, dashboard all work; photo scan needs a configured project — see README).

## Sources
WHO/UNICEF, 15 Jul 2025 (14.3M zero-dose); WHO, 28 Nov 2025 (11M measles infections, ~95,000 deaths); Brown et al., UNICEF/WHO, *Vaccine* 2014 (paper-card bottleneck); WHO Summary Table 2 (routine schedule, Dec 2025).
