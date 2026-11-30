// CatchUpCard — hybrid AI service (Firebase AI Logic).
//
// ON-DEVICE (Gemini Nano 4, PREFER_ON_DEVICE): reads the card PHOTO into
// structured JSON { vaccine, date, dateOfBirth, confidence }. The photo is
// passed only to the on-device model and is never uploaded, never stored
// in the cloud. Badge comes from result.response.inferenceSource — never
// guessed: "on_device" -> on-device badge, "in_cloud" -> cloud badge.
//   - Requires Chrome Desktop v139+ with the Prompt API / Gemini Nano
//     model downloaded. initializeDeviceModel() is called on the Scan
//     click (after a user gesture), with download progress shown.
//   - On-device web inference is single-turn text generation only —
//     text or text+image (JPEG/PNG) in, structured JSON out.
//
// CLOUD (Gemini, ONLY_IN_CLOUD): writes the caregiver plan in the chosen
// language from REDACTED structured data only — dose ids + statuses +
// due dates. Never the photo, never a name. Only runs with the consent
// toggle on. The exact payload is returned so the UI can show it.
//
// If Firebase is not configured (placeholder config) both functions throw
// a typed NotConfiguredError — the UI catches it and falls back to the
// synthetic DEMO card / typed dates, and says so on screen. Nothing is
// ever presented as a live AI result when it was not.

import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  Schema,
} from 'firebase/ai';
import { ai, isFirebaseConfigured } from './firebase';
import type { GivenDose } from './schedule';

export class NotConfiguredError extends Error {
  constructor() {
    super('Firebase is not configured yet — paste your firebaseConfig in src/firebase.ts (see README).');
    this.name = 'NotConfiguredError';
  }
}

export type InferenceBadge = 'on-device' | 'cloud' | 'none';

export interface ExtractedRow {
  doseId: string;
  vaccine: string;
  /** ISO yyyy-mm-dd, or '' when unreadable. */
  date: string;
  /** 0..1. Below 0.5 the schedule engine marks the dose Unclear. */
  confidence: number;
}

export interface ExtractionResult {
  rows: ExtractedRow[];
  /** ISO yyyy-mm-dd when the card shows a date of birth, else ''. */
  dateOfBirth: string;
  badge: InferenceBadge;
  badgeText: string;
  /** 'demo' | 'typed' | 'on-device' | 'cloud' — what actually produced this. */
  source: string;
}

const EXTRACTION_SCHEMA = Schema.object({
  properties: {
    dateOfBirth: Schema.string({ description: "Child date of birth on the card, ISO yyyy-mm-dd, or empty string if not visible" }),
    rows: Schema.array({
      items: Schema.object({
        properties: {
          doseId: Schema.string({ description: 'One of: bcg, hepb-birth, dtp1, dtp2, dtp3, polio1, polio2, polio3, measles1, measles2' }),
          vaccine: Schema.string({ description: 'Vaccine name as written on the card' }),
          date: Schema.string({ description: 'Date the dose was given, ISO yyyy-mm-dd, or empty string if not written / unreadable' }),
          confidence: Schema.number({ description: '0 to 1 confidence in the vaccine name and date' }),
        },
      }),
    }),
  },
});

function badgeFrom(source: string | undefined): { badge: InferenceBadge; badgeText: string } {
  if (source === InferenceSource.ON_DEVICE) {
    return { badge: 'on-device', badgeText: 'On-device · Gemini Nano — photo never left this device' };
  }
  if (source === InferenceSource.IN_CLOUD) {
    return { badge: 'cloud', badgeText: 'Cloud · Gemini — redacted dates only, no photo sent' };
  }
  return { badge: 'none', badgeText: 'Inference source unknown' };
}

function fileToInlineData(base64: string, mimeType: string) {
  return { type: 'inlineData' as const, inlineData: { data: base64, mimeType } };
}

/**
 * Read a vaccination-card photo with on-device Gemini Nano.
 * `onProgress` receives the Nano model download % (0..1) while it downloads.
 */
export async function extractCardFromPhoto(
  base64: string,
  mimeType: string,
  onProgress?: (p: number) => void,
): Promise<ExtractionResult> {
  if (!isFirebaseConfigured || !ai) throw new NotConfiguredError();

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: 'gemini-2.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_SCHEMA,
      },
    },
  });

  // Download the on-device model first (needs a user gesture — Scan click).
  await model.initializeDeviceModel((progress) => onProgress?.(progress));

  const result = await model.generateContent([
    'Read this child vaccination card photo. Return ONLY the structured JSON: the child date of birth if visible, and one row per dose written on the card with the dose id, vaccine name, date given (ISO yyyy-mm-dd), and confidence 0-1. Use an empty date and low confidence when a row is unreadable. Never guess a date.',
    fileToInlineData(base64, mimeType),
  ]);

  const { badge, badgeText } = badgeFrom(result.response.inferenceSource);
  const parsed = JSON.parse(result.response.text()) as {
    dateOfBirth?: string;
    rows?: Array<{ doseId: string; vaccine: string; date: string; confidence: number }>;
  };

  return {
    rows: (parsed.rows ?? []).map((r) => ({
      doseId: r.doseId,
      vaccine: r.vaccine,
      date: r.date ?? '',
      confidence: typeof r.confidence === 'number' ? r.confidence : 0.5,
    })),
    dateOfBirth: parsed.dateOfBirth ?? '',
    badge,
    badgeText,
    source: badge === 'on-device' ? 'on-device' : 'cloud',
  };
}

export interface PlanInput {
  /** Redacted: dose ids + status + due date only. No names, no photo. */
  doses: Array<{ doseId: string; label: string; status: string; dueDate: string }>;
  language: 'en' | 'sw';
  childAgeMonths: number;
}

export interface PlanResult {
  /** One plain sentence per overdue/due dose, in the chosen language. */
  lines: string[];
  /** Grouped next-visit plan, in the chosen language. */
  nextVisit: string;
  badgeText: string;
  /** The exact payload that was sent to the cloud — shown in the UI. */
  payloadSent: PlanInput;
}

/**
 * Cloud plan: caregiver explanation + grouped catch-up visit plan.
 * Sends ONLY the redacted PlanInput. Never the photo. Consent-gated
 * by the caller (the UI toggle). Falls back to a local template in
 * the UI when the cloud is unavailable — this function is cloud-only.
 */
export async function generateCaregiverPlan(input: PlanInput): Promise<PlanResult> {
  if (!isFirebaseConfigured || !ai) throw new NotConfiguredError();

  const model = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: { model: 'gemini-2.5-flash' },
  });

  const prompt =
    `You are writing for a caregiver of a young child. Language: ${input.language === 'sw' ? 'Kiswahili' : 'English'}. ` +
    `Child age: about ${input.childAgeMonths} months. ` +
    `The following vaccine doses are due or overdue (dose id, label, status, due date). ` +
    `Write: (1) one short plain sentence per dose explaining what it protects against and that it can be given at the next clinic visit, ` +
    `(2) one short "next visit" line listing which doses can be given together. ` +
    `No dosage advice, no diagnosis, no medical claims beyond protection. ` +
    `Keep it simple, warm, and short. Reply as JSON: {"lines": ["..."], "nextVisit": "..."}. ` +
    `Doses: ${JSON.stringify(input.doses)}`;

  const result = await model.generateContent(prompt);
  const parsed = JSON.parse(result.response.text()) as { lines?: string[]; nextVisit?: string };

  return {
    lines: parsed.lines ?? [],
    nextVisit: parsed.nextVisit ?? '',
    badgeText: 'Cloud · Gemini — redacted dates only, no photo sent',
    payloadSent: input,
  };
}

/** Convert extracted rows into the schedule engine's input map. */
export function rowsToGiven(rows: ExtractedRow[]): Record<string, GivenDose> {
  const out: Record<string, GivenDose> = {};
  for (const r of rows) {
    if (!r.doseId || !r.date) continue;
    out[r.doseId] = { date: r.date, confidence: r.confidence };
  }
  return out;
}
