// CatchUpCard — synthetic DEMO data + caregiver language strings.
//
// The DEMO card is a SYNTHETIC child: "Amina Demo", born 2025-06-15.
// It is clearly labelled DEMO in the UI and is never a real child's card.
// Its dates are chosen so the demo shows every traffic-light colour:
//   BCG ✓, HepB birth ✓, DTP 1 ✓, DTP 2 ✓, Polio 1 ✓, Polio 2 ✓,
//   DTP 3 + Polio 3 — Overdue, Measles 1 — Due now,
//   Measles 2 — Not yet due.
// (Checked against the engine in scripts/test-schedule.ts, case 2.)

import type { ExtractedRow } from './ai';

export const DEMO_CHILD = {
  name: 'Amina Demo',
  village: 'Demo Village',
  dob: '2025-06-15',
};

export const DEMO_ROWS: ExtractedRow[] = [
  { doseId: 'bcg', vaccine: 'BCG', date: '2025-06-15', confidence: 0.98 },
  { doseId: 'hepb-birth', vaccine: 'Hepatitis B', date: '2025-06-15', confidence: 0.97 },
  { doseId: 'dtp1', vaccine: 'DTP / Pentavalent', date: '2025-07-27', confidence: 0.96 },
  { doseId: 'dtp2', vaccine: 'DTP / Pentavalent', date: '2025-08-24', confidence: 0.95 },
  { doseId: 'polio1', vaccine: 'Polio', date: '2025-07-27', confidence: 0.96 },
  { doseId: 'polio2', vaccine: 'Polio', date: '2025-08-24', confidence: 0.94 },
  // DTP 3 + Polio 3: no date — overdue at the demo "today" (2026-04-01).
  // Measles 1: no date — due now at the demo "today".
  // Measles 2: no date — not yet due.
];

/** Demo "today" used by the one-click demo so the colours are stable. */
export const DEMO_AS_OF = '2026-04-01';

export type Language = 'en' | 'sw';

export const STRINGS: Record<Language, Record<string, string>> = {
  en: {
    tagline: 'Snap a child’s paper vaccination card offline. See what’s due, what’s overdue, and the next visit — in the caregiver’s language.',
    disclaimer: 'WHO-based schedule — verify against the local schedule with a health worker. Not medical advice.',
    nextVisit: 'Next visit — these doses can be given together:',
    reminder: 'Reminder to copy:',
    offlinePlan: 'Some doses are due or overdue. Bring the card to the next clinic visit — they can be given then.',
    planFallbackNote: 'Offline plan (no cloud). Turn on “Explain in the cloud” when you are back online for a plan in your language.',
    dueNow: 'Due now',
    overdue: 'Overdue',
    done: 'Done',
    notYetDue: 'Not yet due',
    unclear: 'Unclear — ask a health worker',
  },
  sw: {
    tagline: 'Piga picha ya kadi ya chanjo ya mtoto bila intaneti. Ona kinachostahili, kilichochelewa, na ziara inayofuata — kwa lugha ya mlezi.',
    disclaimer: 'Ratiba ya WHO — thibitisha na ratiba ya eneo na mhudumu wa afya. Sio ushauri wa matibabu.',
    nextVisit: 'Ziara inayofuata — dozi hizi zinaweza kutolewa pamoja:',
    reminder: 'Kikumbusho cha kunakili:',
    offlinePlan: 'Baadhi ya dozi zinastahili au zimechelewa. Leta kadi kwenye ziara inayofuata ya kliniki — zinaweza kutolewa wakati huo.',
    planFallbackNote: 'Mpango wa nje ya mtandao (bila wingu). Washa “Eleza kwa wingu” ukirudi mtandaoni kwa mpango kwa lugha yako.',
    dueNow: 'Inastahili sasa',
    overdue: 'Imechelewa',
    done: 'Imekamilika',
    notYetDue: 'Haijastahili bado',
    unclear: 'Haijulikani — muulize mhudumu wa afya',
  },
};

/** Offline fallback plan lines (no cloud). Deterministic, from the engine. */
export function offlinePlanLines(ev: {
  nextVisit: Array<{ dose: { label: string }; status: string }>;
}, lang: Language): string[] {
  if (ev.nextVisit.length === 0) {
    return lang === 'sw'
      ? ['Chanjo zote zinazostahili zimekamilika. Dozi inayofuata haijastahili bado — tunza kadi salama.']
      : ['All due vaccines are done. The next dose is not due yet — keep the card safe.'];
  }
  return ev.nextVisit.map((r) =>
    lang === 'sw'
      ? `${r.dose.label} — ${r.status === 'Overdue' ? 'imechelewa' : 'inastahili sasa'}. Inaweza kutolewa kwenye ziara inayofuata.`
      : `${r.dose.label} — ${r.status === 'Overdue' ? 'overdue' : 'due now'}. It can be given at the next visit.`,
  );
}

/** Copyable SMS-style reminder, built from the engine (never by the LLM). */
export function smsReminder(childName: string, nextVisitLabels: string[], lang: Language): string {
  if (nextVisitLabels.length === 0) {
    return lang === 'sw'
      ? `${childName}: chanjo zote zimekamilika. Tunza kadi salama.`
      : `${childName}: all due vaccines are done. Keep the card safe.`;
  }
  return lang === 'sw'
    ? `${childName}: ziara inayofuata ya kliniki — ${nextVisitLabels.join(', ')}. Leta kadi.`
    : `${childName}: next clinic visit — ${nextVisitLabels.join(', ')}. Bring the card.`;
}
