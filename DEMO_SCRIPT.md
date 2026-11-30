# CatchUpCard — Demo Video Script (60 seconds)

For the #BuildHybridAI 2026 submission. Video must be ≤3 minutes, public on YouTube, in English (or with English subtitles). This script is 60 seconds; record it in one take over the live app in Chrome Desktop.

## Setup before recording
- Use Chrome Desktop (v139+), Prompt API / Gemini Nano model downloaded.
- Open the deployed app (or `npm run dev` / `vite preview` locally).
- Use the synthetic DEMO card ("Amina Demo", dob 2025-06-15). Demo "today" is pinned to 2026-04-01 in the app so the colours are stable. Never use a real child's card or photo.
- Have the browser offline toggle ready (DevTools → Network → Offline) for the offline shot.

## Script

**0–10s — the problem, one number (show the WHO number on screen)**
> "14.3 million children got zero vaccines in 2024. Their only record is a paper card that gets lost, torn, or written in a language the parent can't read."

**10–25s — snap it offline (turn offline ON, on camera)**
> "Watch — no internet. I photograph the card."
Show the badge appear: "On-device · Gemini Nano — photo never left this device."
> "The photo never leaves this phone. The app reads BCG, DTP 1, DTP 2… and Measles 1 is missing."

**25–40s — the verdict, no jargon (traffic light on screen)**
> "Measles dose 2 — OVERDUE. DTP 3 — overdue too. Measles 1 — due now."
Tap a row to show the exact date the app read, and edit it.
> "The maths is code, not the model — the model only reads. If it can't read a date, it says Unclear and asks a health worker. It never guesses."

**40–55s — go online, get the plan (turn offline OFF, tap "Explain & plan")**
Show the badge flip: "Cloud · Gemini — redacted dates only."
> "Now the plan, in Kiswahili and English: next visit, measles dose 2 and DTP 3 together. Bring the card."
Show the copyable SMS reminder text.

**55–60s — the system view + honesty (dashboard)**
> "And for the health worker: this village, 6 overdue — no names leave the phone."
Disclaimer on screen: "WHO-based schedule — verify against the local schedule with a health worker. Not medical advice."

## What the demo proves (expected results with the DEMO card)
- Done 6, Overdue 2 (DTP 3, Polio 3), Due now 1 (Measles 1), Not yet due 1 (Measles 2). Next visit: 3 doses.
- If Nano is unavailable in the recording Chrome, say so on camera and use the DEMO card / typed-dates path — do not fake a live AI result.
