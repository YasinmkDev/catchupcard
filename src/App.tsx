import { useMemo, useRef, useState } from 'react';
import { DOSES, evaluateCard, plainVerdict, todayISO, type Evaluation } from './schedule';
import {
  extractCardFromPhoto,
  generateCaregiverPlan,
  NotConfiguredError,
  rowsToGiven,
  type ExtractedRow,
  type PlanInput,
} from './ai';
import { isFirebaseConfigured, appCheckError } from './firebase';
import { DEMO_AS_OF, DEMO_CHILD, DEMO_ROWS, STRINGS, offlinePlanLines, smsReminder, type Language } from './demoData';
import { loadChildren, saveChild, deleteChild, villageDashboard, type SavedChild } from './storage';

const DISCLAIMER =
  'WHO-based schedule — verify against the local schedule with a health worker. Not medical advice.';

const STATUS_COLOR: Record<string, string> = {
  Done: '#1e7a46',
  'Due now': '#b7791f',
  Overdue: '#c0392b',
  'Not yet due': '#6b7280',
  Unclear: '#7c3aed',
};

const STATUS_BG: Record<string, string> = {
  Done: '#e6f4ec',
  'Due now': '#fdf3e0',
  Overdue: '#fdecea',
  'Not yet due': '#f1f1f1',
  Unclear: '#f1eafe',
};

type Tab = 'check' | 'children' | 'dashboard';
type InputMode = 'demo' | 'photo' | 'typed';

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const [header, base64] = dataUrl.split(',');
      const mimeType = header.match(/data:(.*);base64/)?.[1] ?? file.type ?? 'image/jpeg';
      resolve({ base64, mimeType });
    };
    reader.onerror = () => reject(new Error('Could not read the photo.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [tab, setTab] = useState<Tab>('check');
  const [lang, setLang] = useState<Language>('en');
  const [childName, setChildName] = useState('');
  const [village, setVillage] = useState('');
  const [dob, setDob] = useState('');
  const [mode, setMode] = useState<InputMode>('demo');
  const [rows, setRows] = useState<ExtractedRow[]>([]);
  const [rowsLoaded, setRowsLoaded] = useState(false);
  const [badge, setBadge] = useState('');
  const [badgeKind, setBadgeKind] = useState<'on-device' | 'cloud' | 'demo' | 'typed' | ''>('');
  const [status, setStatus] = useState('');
  const [scanProgress, setScanProgress] = useState<number | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoData, setPhotoData] = useState<{ base64: string; mimeType: string } | null>(null);
  const [typed, setTyped] = useState<Record<string, { date: string; unclear: boolean }>>({});
  const [cloudConsent, setCloudConsent] = useState(false);
  const [planLines, setPlanLines] = useState<string[]>([]);
  const [planSource, setPlanSource] = useState('');
  const [payloadSent, setPayloadSent] = useState<PlanInput | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState<SavedChild[]>(() => loadChildren());
  const [useDemoDate, setUseDemoDate] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const t = STRINGS[lang];
  const effectiveDob = dob || DEMO_CHILD.dob;
  const asOf = useDemoDate ? DEMO_AS_OF : todayISO();

  const evaluation: Evaluation | null = useMemo(() => {
    if (!rowsLoaded || !effectiveDob) return null;
    return evaluateCard(effectiveDob, rowsToGiven(rows), asOf);
  }, [rowsLoaded, rows, effectiveDob, asOf]);

  function resetResults() {
    setRows([]);
    setRowsLoaded(false);
    setBadge('');
    setBadgeKind('');
    setPlanLines([]);
    setPlanSource('');
    setPayloadSent(null);
    setStatus('');
  }

  function loadDemoCard() {
    resetResults();
    setMode('demo');
    setDob(DEMO_CHILD.dob);
    setChildName(DEMO_CHILD.name);
    setVillage(DEMO_CHILD.village);
    setUseDemoDate(true);
    setRows(DEMO_ROWS.map((r) => ({ ...r })));
    setRowsLoaded(true);
    setBadgeKind('demo');
    setBadge('DEMO card — synthetic child, never a real card. No AI ran: these are the demo rows.');
    setStatus('Demo rows loaded. Check them, correct any date, then see the result below.');
  }

  function loadTypedDates() {
    resetResults();
    setMode('typed');
    const next: ExtractedRow[] = [];
    for (const dose of DOSES) {
      const entry = typed[dose.id];
      if (entry?.date) {
        next.push({
          doseId: dose.id,
          vaccine: dose.label,
          date: entry.date,
          confidence: entry.unclear ? 0.3 : 1,
        });
      }
    }
    setRows(next);
    setRowsLoaded(true);
    setBadgeKind('typed');
    setBadge('Typed dates — no photo, no AI. The schedule below is plain code from the dates you entered.');
    setStatus(next.length === 0 ? 'No dates entered yet — add at least one date above.' : `${next.length} date(s) entered. Correct them below if needed.`);
  }

  async function onPhotoPicked(file: File) {
    resetResults();
    setMode('photo');
    setPhotoPreview(URL.createObjectURL(file));
    try {
      setPhotoData(await fileToBase64(file));
      setStatus('Photo ready. Tap “Scan card on-device” to read it with Gemini Nano.');
    } catch {
      setStatus('Could not read that photo. Try another image, or type the dates instead.');
    }
  }

  async function scanPhoto() {
    if (!photoData) return;
    setScanProgress(0);
    setStatus('Starting on-device model…');
    try {
      const result = await extractCardFromPhoto(photoData.base64, photoData.mimeType, (p) => {
        setScanProgress(p);
        setStatus(`Downloading on-device model… ${Math.round(p * 100)}%`);
      });
      setScanProgress(null);
      setRows(result.rows);
      if (result.dateOfBirth) setDob(result.dateOfBirth);
      setRowsLoaded(true);
      setBadgeKind(result.badge === 'on-device' ? 'on-device' : 'cloud');
      setBadge(result.badgeText);
      setStatus(
        result.rows.length === 0
          ? 'Nothing could be read from this photo. Type the dates instead — the schedule still works.'
          : `${result.rows.length} row(s) read. Check every date below and correct it before trusting the result.`,
      );
    } catch (err) {
      setScanProgress(null);
      if (err instanceof NotConfiguredError) {
        setStatus(
          'Firebase is not connected yet, so the on-device model cannot run. ' +
            'Use the DEMO card or type the dates — the schedule engine works without AI. ' +
            'To connect: paste your firebaseConfig in src/firebase.ts (see README).',
        );
      } else {
        setStatus(
          `On-device scan failed (${err instanceof Error ? err.message : 'unknown error'}). ` +
            'Type the dates instead — the schedule engine works without AI.',
        );
      }
    }
  }

  async function getPlan() {
    if (!evaluation) return;
    const input: PlanInput = {
      doses: evaluation.nextVisit.map((r) => ({
        doseId: r.dose.id,
        label: r.dose.label,
        status: r.status,
        dueDate: r.dueDate,
      })),
      language: lang,
      childAgeMonths: Math.max(0, Math.round(evaluation.ageDays / 30.44)),
    };
    if (cloudConsent && isFirebaseConfigured) {
      setPlanSource('Asking the cloud…');
      try {
        const plan = await generateCaregiverPlan(input);
        setPlanLines(plan.lines.length > 0 ? plan.lines : offlinePlanLines(evaluation, lang));
        setPlanSource(plan.badgeText);
        setPayloadSent(plan.payloadSent);
        return;
      } catch (err) {
        setPlanSource(
          `Cloud plan failed (${err instanceof Error ? err.message : 'unknown error'}). Showing the offline plan instead — same doses, same dates, no cloud involved.`,
        );
      }
    } else {
      setPlanSource(
        cloudConsent
          ? 'Offline plan — Firebase is not connected, so no cloud call was made.'
          : 'Offline plan — cloud is off. Turn on “Explain in the cloud” above for a plan in your language.',
      );
    }
    setPlanLines(offlinePlanLines(evaluation, lang));
    setPayloadSent(null);
  }

  function saveCurrentChild() {
    if (!evaluation) return;
    const child: SavedChild = {
      id: `${effectiveDob}-${childName || 'child'}-${Date.now()}`,
      name: childName || 'Child',
      village: village || '—',
      dob: effectiveDob,
      checkedOn: asOf,
      overdue: evaluation.counts['Overdue'],
      dueNow: evaluation.counts['Due now'],
      done: evaluation.counts['Done'],
      unclear: evaluation.counts['Unclear'],
    };
    setSaved(saveChild(child));
    setStatus(`Saved ${child.name} to the offline list on this device.`);
  }

  const dashboard = useMemo(() => villageDashboard(saved), [saved]);
  const reminder = evaluation
    ? smsReminder(childName || 'Child', evaluation.nextVisit.map((r) => r.dose.label), lang)
    : '';

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>CatchUpCard</h1>
          <p className="tagline">{t.tagline}</p>
        </div>
        <div className="lang-toggle" role="group" aria-label="Language">
          <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
          <button className={lang === 'sw' ? 'active' : ''} onClick={() => setLang('sw')}>Kiswahili</button>
        </div>
      </header>

      <section className="stats" aria-label="Why this matters">
        <div><strong>14.3M</strong><span>children got zero vaccines in 2024 (WHO/UNICEF)</span></div>
        <div><strong>~20M</strong><span>missed at least one DTP dose in 2024</span></div>
        <div><strong>&gt;30M</strong><span>under-protected against measles</span></div>
        <div><strong>~95,000</strong><span>measles deaths in 2024, mostly under-5s (WHO)</span></div>
      </section>

      {!isFirebaseConfigured && (
        <div className="notice">
          <strong>Demo mode — no Firebase project connected.</strong> The app runs fully from the
          DEMO card or typed dates. To enable real on-device Nano + cloud Gemini, paste your
          firebaseConfig in <code>src/firebase.ts</code> (see README).
          {appCheckError ? ` App Check error: ${appCheckError}` : ''}
        </div>
      )}

      <nav className="tabs" aria-label="Sections">
        <button className={tab === 'check' ? 'active' : ''} onClick={() => setTab('check')}>1 · Check a card</button>
        <button className={tab === 'children' ? 'active' : ''} onClick={() => setTab('children')}>2 · My children ({saved.length})</button>
        <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')}>3 · CHW dashboard</button>
      </nav>

      {tab === 'check' && (
        <main>
          <section className="card">
            <h2>Child</h2>
            <div className="grid">
              <label>Name (optional)<input value={childName} onChange={(e) => setChildName(e.target.value)} placeholder="e.g. Amina" /></label>
              <label>Village<input value={village} onChange={(e) => setVillage(e.target.value)} placeholder="e.g. Kijiji" /></label>
              <label>Date of birth<input type="date" value={dob} onChange={(e) => { setDob(e.target.value); setUseDemoDate(false); }} /></label>
            </div>
            <label className="checkline">
              <input type="checkbox" checked={useDemoDate} onChange={(e) => setUseDemoDate(e.target.checked)} />
              Use the demo date (2026-04-01) so the demo colours are stable — uncheck to use today
            </label>
          </section>

          <section className="card">
            <h2>Card — pick one way in</h2>
            <div className="actions">
              <button className="primary" onClick={loadDemoCard}>Use DEMO card</button>
              <button onClick={() => fileRef.current?.click()}>Snap / upload a photo</button>
              <button onClick={() => { setMode('typed'); resetResults(); }}>Type the dates</button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png"
              capture="environment"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void onPhotoPicked(f); }}
            />
            {photoPreview && mode === 'photo' && (
              <div className="photo">
                <img src={photoPreview} alt="Vaccination card preview" />
                <p>The photo stays on this device. It is only sent to the on-device model — never to the cloud.</p>
                <button className="primary" onClick={() => void scanPhoto()} disabled={!photoData || scanProgress !== null}>
                  {scanProgress !== null ? `Downloading model… ${Math.round(scanProgress * 100)}%` : 'Scan card on-device'}
                </button>
              </div>
            )}
            {mode === 'typed' && (
              <div className="typed">
                <p>Enter the date written on the card for each dose given. Tick “hard to read” when a date is unclear — it will show as Unclear, never as a guess.</p>
                {DOSES.map((dose) => (
                  <div className="typed-row" key={dose.id}>
                    <span>{dose.label} <small>· due {dose.note}</small></span>
                    <input
                      type="date"
                      value={typed[dose.id]?.date ?? ''}
                      onChange={(e) => setTyped((prev) => ({ ...prev, [dose.id]: { date: e.target.value, unclear: prev[dose.id]?.unclear ?? false } }))}
                    />
                    <label><input type="checkbox" checked={typed[dose.id]?.unclear ?? false} onChange={(e) => setTyped((prev) => ({ ...prev, [dose.id]: { date: prev[dose.id]?.date ?? '', unclear: e.target.checked } }))} /> hard to read</label>
                  </div>
                ))}
                <button className="primary" onClick={loadTypedDates}>Check these dates</button>
              </div>
            )}
          </section>

          {status && <div className="notice" role="status">{status}</div>}
          {badge && (
            <div className={`badge badge-${badgeKind}`} role="status">● {badge}</div>
          )}

          {evaluation && rowsLoaded && (
            <>
              <section className="card">
                <h2>Result — {childName || 'Child'} · born {effectiveDob} · checked {asOf}</h2>
                <div className="counts">
                  <span style={{ background: STATUS_BG['Done'] }}>✓ Done: {evaluation.counts['Done']}</span>
                  <span style={{ background: STATUS_BG['Due now'] }}>● Due now: {evaluation.counts['Due now']}</span>
                  <span style={{ background: STATUS_BG['Overdue'] }}>● Overdue: {evaluation.counts['Overdue']}</span>
                  <span style={{ background: STATUS_BG['Not yet due'] }}>○ Not yet due: {evaluation.counts['Not yet due']}</span>
                  <span style={{ background: STATUS_BG['Unclear'] }}>? Unclear: {evaluation.counts['Unclear']}</span>
                </div>
                <p className="verdict">{plainVerdict(evaluation)}</p>
                <table className="results">
                  <thead><tr><th>Vaccine</th><th>Due</th><th>Given</th><th>Status</th><th></th></tr></thead>
                  <tbody>
                    {evaluation.results.map((r) => {
                      const row = rows.find((x) => x.doseId === r.dose.id);
                      return (
                        <tr key={r.dose.id} style={{ background: STATUS_BG[r.status] }}>
                          <td>{r.dose.label}</td>
                          <td>{r.dueDate}</td>
                          <td>
                            <input
                              type="date"
                              value={row?.date ?? ''}
                              aria-label={`Date given for ${r.dose.label}`}
                              onChange={(e) => {
                                const date = e.target.value;
                                setRows((prev) => {
                                  const next = prev.filter((x) => x.doseId !== r.dose.id);
                                  if (date) next.push({ doseId: r.dose.id, vaccine: r.dose.label, date, confidence: 1 });
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td><strong style={{ color: STATUS_COLOR[r.status] }}>{r.status}</strong></td>
                          <td><small>{r.reason}</small></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="hint">Correct any date above — the result updates instantly. The maths is code, not the model: the model only reads.</p>
                <p className="disclaimer">{DISCLAIMER}</p>
              </section>

              <section className="card">
                <h2>Catch-up plan — {lang === 'sw' ? 'Kiswahili' : 'English'}</h2>
                <label className="checkline">
                  <input type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
                  Explain in the cloud (sends only dose ids, statuses and due dates — never the photo, never a name)
                </label>
                <div className="actions">
                  <button className="primary" onClick={() => void getPlan()}>Get the plan</button>
                  <button onClick={saveCurrentChild}>Save child to offline list</button>
                </div>
                {planSource && <p className="notice">{planSource}</p>}
                {planLines.length > 0 && (
                  <>
                    <p><strong>{t.nextVisit}</strong> {evaluation.nextVisit.map((r) => r.dose.label).join(', ') || '—'}</p>
                    <ul>{planLines.map((line, i) => <li key={i}>{line}</li>)}</ul>
                  </>
                )}
                {payloadSent && (
                  <details>
                    <summary>Exact data sent to the cloud (tap to see)</summary>
                    <pre>{JSON.stringify(payloadSent, null, 2)}</pre>
                  </details>
                )}
                <div className="reminder">
                  <strong>{t.reminder}</strong>
                  <p>{reminder}</p>
                  <button onClick={() => { void navigator.clipboard.writeText(reminder); setCopied(true); }}>
                    {copied ? 'Copied ✓' : 'Copy reminder'}
                  </button>
                </div>
                <p className="disclaimer">{t.disclaimer}</p>
              </section>
            </>
          )}
        </main>
      )}

      {tab === 'children' && (
        <main>
          <section className="card">
            <h2>Offline child list — stored on this device only</h2>
            {saved.length === 0 ? (
              <p>No children saved yet. Check a card, then tap “Save child to offline list”.</p>
            ) : (
              <table className="results">
                <thead><tr><th>Child</th><th>Village</th><th>Born</th><th>Checked</th><th>Done</th><th>Due now</th><th>Overdue</th><th>Unclear</th><th></th></tr></thead>
                <tbody>
                  {saved.map((c) => (
                    <tr key={c.id}>
                      <td>{c.name}</td><td>{c.village}</td><td>{c.dob}</td><td>{c.checkedOn}</td>
                      <td>{c.done}</td><td>{c.dueNow}</td><td>{c.overdue}</td><td>{c.unclear}</td>
                      <td><button onClick={() => setSaved(deleteChild(c.id))}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hint">Syncs to Firestore when a real Firebase project is connected. Until then, this list lives in this browser only.</p>
          </section>
        </main>
      )}

      {tab === 'dashboard' && (
        <main>
          <section className="card">
            <h2>CHW dashboard — anonymised counts only</h2>
            <p>No names leave this device. The dashboard shows counts per village so outreach can be planned.</p>
            {dashboard.length === 0 ? (
              <p>No saved children yet — the dashboard fills up as cards are checked and saved.</p>
            ) : (
              <table className="results">
                <thead><tr><th>Village</th><th>Children</th><th>Due now</th><th>Overdue</th></tr></thead>
                <tbody>
                  {dashboard.map((v) => (
                    <tr key={v.village}><td>{v.village}</td><td>{v.children}</td><td>{v.dueNow}</td><td><strong>{v.overdue}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hint">Totals: {saved.length} children · {saved.reduce((a, c) => a + c.overdue, 0)} overdue doses · {saved.reduce((a, c) => a + c.dueNow, 0)} due now.</p>
          </section>
        </main>
      )}

      <footer>
        <p>{DISCLAIMER}</p>
        <p>Built for #BuildHybridAI 2026 · Firebase AI Logic hybrid inference · Sources: WHO/UNICEF 15 Jul 2025 (14.3M zero-dose) and WHO 28 Nov 2025 (11M measles infections, ~95,000 deaths in 2024). Nano accuracy on handwritten/stained cards was NOT live-tested.</p>
      </footer>
    </div>
  );
}
