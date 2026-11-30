// CatchUpCard — schedule engine tests (run: node scripts/test-schedule.ts).
// Pure deterministic checks, no network, no model. Exits non-zero on failure.

import { evaluateCard, DOSES } from '../src/schedule.ts';

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} — got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
  if (!ok) failures += 1;
}

function statusOf(ev: ReturnType<typeof evaluateCard>, doseId: string): string {
  return ev.results.find((r) => r.dose.id === doseId)?.status ?? 'missing';
}

// Case 1 — all done: every dose recorded, nothing due.
{
  const given: Record<string, { date: string; confidence: number }> = {};
  for (const d of DOSES) given[d.id] = { date: '2025-03-01', confidence: 1 };
  const ev = evaluateCard('2025-01-01', given, '2026-04-01');
  check('case 1 (all done): Done count', ev.counts['Done'], 10);
  check('case 1 (all done): Overdue count', ev.counts['Overdue'], 0);
  check('case 1 (all done): next visit empty', ev.nextVisit.length, 0);
}

// Case 2 — the DEMO card (dob 2025-06-15, checked 2026-04-01):
// BCG/HepB/DTP1/DTP2/Polio1/Polio2 done; DTP3+Polio3 overdue;
// Measles 1 due now; Measles 2 not yet due.
{
  const given = {
    bcg: { date: '2025-06-15', confidence: 0.98 },
    'hepb-birth': { date: '2025-06-15', confidence: 0.97 },
    dtp1: { date: '2025-07-27', confidence: 0.96 },
    dtp2: { date: '2025-08-24', confidence: 0.95 },
    polio1: { date: '2025-07-27', confidence: 0.96 },
    polio2: { date: '2025-08-24', confidence: 0.94 },
  };
  const ev = evaluateCard('2025-06-15', given, '2026-04-01');
  check('case 2 (demo): Done', ev.counts['Done'], 6);
  check('case 2 (demo): Overdue', ev.counts['Overdue'], 2);
  check('case 2 (demo): Due now', ev.counts['Due now'], 1);
  check('case 2 (demo): Not yet due', ev.counts['Not yet due'], 1);
  check('case 2 (demo): dtp3 is Overdue', statusOf(ev, 'dtp3'), 'Overdue');
  check('case 2 (demo): measles1 is Due now', statusOf(ev, 'measles1'), 'Due now');
  check('case 2 (demo): measles2 is Not yet due', statusOf(ev, 'measles2'), 'Not yet due');
  check('case 2 (demo): next visit has 3 doses', ev.nextVisit.length, 3);
}

// Case 3 — unclear: low-confidence read and an invalid date are never guessed.
{
  const given = {
    dtp1: { date: '2025-07-27', confidence: 0.3 },
    dtp2: { date: 'not-a-date', confidence: 0.9 },
  };
  const ev = evaluateCard('2025-06-15', given, '2026-04-01');
  check('case 3 (unclear): Unclear count', ev.counts['Unclear'], 2);
  check('case 3 (unclear): dtp1 is Unclear', statusOf(ev, 'dtp1'), 'Unclear');
  check('case 3 (unclear): dtp2 is Unclear', statusOf(ev, 'dtp2'), 'Unclear');
  check('case 3 (unclear): no false Done', ev.counts['Done'], 0);
}

// Case 4 — zero-dose newborn checked on the day of birth.
{
  const ev = evaluateCard('2026-04-01', {}, '2026-04-01');
  check('case 4 (newborn): BCG Due now', statusOf(ev, 'bcg'), 'Due now');
  check('case 4 (newborn): HepB Due now', statusOf(ev, 'hepb-birth'), 'Due now');
  check('case 4 (newborn): DTP1 Not yet due', statusOf(ev, 'dtp1'), 'Not yet due');
  check('case 4 (newborn): Overdue is 0', ev.counts['Overdue'], 0);
}

console.log(failures === 0 ? '\nAll schedule tests passed.' : `\n${failures} test(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
