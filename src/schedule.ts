// CatchUpCard — deterministic schedule engine.
//
// THE RULE: the LLM never does date arithmetic. It only READS a card photo
// into { vaccine, date, confidence }. Everything below is plain code against
// a seeded WHO-based schedule table.
//
// Source: WHO Summary Table 2 (routine immunizations for children, updated
// Dec 2025) — BCG as soon as possible after birth; Hepatitis B birth dose
// (<24h); DTP-containing vaccine 1st dose 6 weeks, 3 doses; measles 9 or
// 12 months, 2 doses. The WHO table itself says these ages/intervals are
// "for the development of country specific schedules" — so this app labels
// itself "WHO-based" and defers to the local schedule / health worker.
// Demo scope in this build: measles dose 1 at 9 months, dose 2 at 12 months.
//
// Status windows (deliberate, visible, changeable in one place):
//   asOf < dueDate                  -> Not yet due
//   dueDate <= asOf < dueDate + 28d -> Due now
//   asOf >= dueDate + 28d           -> Overdue
// A dose is only "Done" when a date was actually recorded for it. A row
// extracted with low confidence is "Unclear — ask a health worker", never
// a guess. There is no "probably done".

export type DoseStatus =
  | 'Done'
  | 'Due now'
  | 'Overdue'
  | 'Not yet due'
  | 'Unclear';

export interface DoseDef {
  /** Stable key, e.g. "dtp1". Used as the key in the given-dates map. */
  id: string;
  antigen: string;
  /** e.g. "DTP / Pentavalent — dose 1" */
  label: string;
  /** Days after birth when the dose is due (WHO-based). */
  dueDays: number;
  note: string;
}

export const DUE_WINDOW_DAYS = 28;
export const LOW_CONFIDENCE = 0.5;

export const DOSES: DoseDef[] = [
  { id: 'bcg', antigen: 'BCG', label: 'BCG — 1 dose', dueDays: 0, note: 'As soon as possible after birth' },
  { id: 'hepb-birth', antigen: 'Hepatitis B', label: 'Hepatitis B — birth dose', dueDays: 0, note: 'Within 24 hours of birth' },
  { id: 'dtp1', antigen: 'DTP / Pentavalent', label: 'DTP / Pentavalent — dose 1', dueDays: 42, note: '6 weeks' },
  { id: 'dtp2', antigen: 'DTP / Pentavalent', label: 'DTP / Pentavalent — dose 2', dueDays: 70, note: '10 weeks' },
  { id: 'dtp3', antigen: 'DTP / Pentavalent', label: 'DTP / Pentavalent — dose 3', dueDays: 98, note: '14 weeks' },
  { id: 'polio1', antigen: 'Polio', label: 'Polio — dose 1', dueDays: 42, note: '6 weeks' },
  { id: 'polio2', antigen: 'Polio', label: 'Polio — dose 2', dueDays: 70, note: '10 weeks' },
  { id: 'polio3', antigen: 'Polio', label: 'Polio — dose 3', dueDays: 98, note: '14 weeks' },
  { id: 'measles1', antigen: 'Measles', label: 'Measles — dose 1', dueDays: 273, note: '9 months' },
  { id: 'measles2', antigen: 'Measles', label: 'Measles — dose 2', dueDays: 365, note: '12 months' },
];

/** One extracted / typed record for a dose. `date` is ISO yyyy-mm-dd. */
export interface GivenDose {
  date: string;
  /** 0..1 extraction confidence. Below LOW_CONFIDENCE the row is Unclear. */
  confidence: number;
}

export interface DoseResult {
  dose: DoseDef;
  status: DoseStatus;
  /** ISO date the dose is due. */
  dueDate: string;
  /** ISO date recorded on the card, if any. */
  givenDate: string | null;
  confidence: number | null;
  /** Human-readable reason, shown in the UI. */
  reason: string;
}

export interface Evaluation {
  dob: string;
  asOf: string;
  ageDays: number;
  results: DoseResult[];
  counts: Record<DoseStatus, number>;
  /** Doses to give at the next visit: Due now + Overdue. */
  nextVisit: DoseResult[];
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + 'T00:00:00Z').getTime();
  const b = new Date(toISO + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400000);
}

export function isValidISODate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Evaluate one child's card against the WHO-based schedule.
 * `given` maps dose id -> recorded dose. `asOf` defaults to today.
 * Pure function — no network, no model, no guessing.
 */
export function evaluateCard(
  dobISO: string,
  given: Record<string, GivenDose>,
  asOfISO: string = todayISO(),
  doses: DoseDef[] = DOSES,
): Evaluation {
  const ageDays = daysBetween(dobISO, asOfISO);
  const results: DoseResult[] = doses.map((dose) => {
    const dueDate = addDays(dobISO, dose.dueDays);
    const record = given[dose.id] ?? null;

    if (record) {
      if (!isValidISODate(record.date)) {
        return { dose, status: 'Unclear', dueDate, givenDate: null, confidence: record.confidence, reason: 'The date on the card could not be read. Ask a health worker.' };
      }
      if (record.confidence < LOW_CONFIDENCE) {
        return { dose, status: 'Unclear', dueDate, givenDate: record.date, confidence: record.confidence, reason: 'Read with low confidence — check the card and correct the date.' };
      }
      return { dose, status: 'Done', dueDate, givenDate: record.date, confidence: record.confidence, reason: `Given on ${record.date}.` };
    }

    if (asOfISO < dueDate) {
      return { dose, status: 'Not yet due', dueDate, givenDate: null, confidence: null, reason: `Due ${dueDate} (${dose.note}).` };
    }
    if (daysBetween(dueDate, asOfISO) < DUE_WINDOW_DAYS) {
      return { dose, status: 'Due now', dueDate, givenDate: null, confidence: null, reason: `Due ${dueDate} — give at the next visit.` };
    }
    return { dose, status: 'Overdue', dueDate, givenDate: null, confidence: null, reason: `Was due ${dueDate} — overdue by ${daysBetween(dueDate, asOfISO)} days.` };
  });

  const counts: Record<DoseStatus, number> = {
    Done: 0,
    'Due now': 0,
    Overdue: 0,
    'Not yet due': 0,
    Unclear: 0,
  };
  for (const r of results) counts[r.status] += 1;

  const nextVisit = results.filter((r) => r.status === 'Due now' || r.status === 'Overdue');

  return { dob: dobISO, asOf: asOfISO, ageDays, results, counts, nextVisit };
}

/** One-line plain-language verdict for a caregiver, in English. */
export function plainVerdict(ev: Evaluation): string {
  if (ev.counts['Overdue'] > 0) {
    return `${ev.counts['Overdue']} vaccine dose${ev.counts['Overdue'] > 1 ? 's are' : ' is'} overdue. Bring the card to the next clinic visit — the overdue doses can be given then.`;
  }
  if (ev.counts['Due now'] > 0) {
    return `${ev.counts['Due now']} dose${ev.counts['Due now'] > 1 ? 's are' : ' is'} due now. Give ${ev.counts['Due now'] > 1 ? 'them' : 'it'} at the next visit.`;
  }
  if (ev.counts['Unclear'] > 0) {
    return `${ev.counts['Unclear']} dose${ev.counts['Unclear'] > 1 ? 's' : ''} could not be read clearly. Ask a health worker to check the card.`;
  }
  return 'All due vaccines are done. The next dose is not due yet — keep the card safe.';
}
