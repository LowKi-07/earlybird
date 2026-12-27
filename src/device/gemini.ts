// Ask Gemini whether the morning photo shows the same thing (TV, door, pet…) as the setup photo.
//
// The key comes from EXPO_PUBLIC_GEMINI_API_KEY in a local .env file (never committed; see .env.example).
// EXPO_PUBLIC_ values are bundled into the app, which is fine for testing on your own phone but not for a
// public release: then the call should move to a small server that holds the key.

import type { ScanKind } from '../data/wake';

import { load, save } from './storage';

// The key can also be pasted into the app (Progress → Gemini key), which keeps it on the phone only.
// Updates sent over the air are built without any key, so a key that came from .env is copied to the
// phone's storage on first launch and keeps working after an update.
const ENV_KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
const STORE_KEY = 'earlybird.geminiKey';
let KEY = ENV_KEY;

export async function initGeminiKey() {
  const stored = ((await load<string>(STORE_KEY)) ?? '').trim();
  if (stored) KEY = stored;
  else if (ENV_KEY) await save(STORE_KEY, ENV_KEY);
}

export async function setGeminiKey(key: string) {
  KEY = key.trim() || ENV_KEY;
  await save(STORE_KEY, key.trim());
}
export const geminiKeyEnding = () => (KEY ? KEY.slice(-4) : '');
// Google renames and retires models over time, so try a few: an explicit choice from .env first, then the
// always-current "latest" alias, then fixed versions. Only a "model not found" answer moves to the next one.
// Tried in order. When one is busy (503) or out of free quota (429), the next one usually isn't.
const MODELS = [
  process.env.EXPO_PUBLIC_GEMINI_MODEL,
  'gemini-flash-latest',
  'gemini-2.5-flash',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
].filter(
  (m, i, all): m is string => !!m && all.indexOf(m) === i,
);
const TIMEOUT_MS = 20000;

export const hasGeminiKey = () => KEY.length > 0;

export type TvCheck = { same: boolean; confidence: number; reason: string };

// Why a check failed, in words the user can act on.
export type GeminiErrorKind = 'no-key' | 'offline' | 'timeout' | 'bad-key' | 'quota' | 'busy' | 'model' | 'server' | 'bad-answer';
export class GeminiError extends Error {
  constructor(
    public kind: GeminiErrorKind,
    public detail = '',
  ) {
    super(`${kind}${detail ? `: ${detail}` : ''}`);
  }
}

export function describeGeminiError(e: unknown): { title: string; detail: string } {
  const kind = e instanceof GeminiError ? e.kind : 'server';
  const extra = e instanceof GeminiError && e.detail ? ` (${e.detail})` : e instanceof Error ? ` (${e.message})` : '';
  switch (kind) {
    case 'no-key':
      return { title: 'No Gemini key set', detail: 'Paste your key under K → Gemini key. Or scan your backup QR code.' };
    case 'offline':
      return {
        title: e instanceof GeminiError && e.detail.startsWith('internet ok') ? "Can't reach Gemini" : 'No internet connection',
        detail: `The phone could not reach Google's Gemini server. Tap the K button → Test Gemini to see why, or scan your backup QR code${extra}.`,
      };
    case 'timeout':
      return { title: 'Gemini took too long', detail: 'Try again, or scan your backup QR code.' };
    case 'bad-key':
      return { title: 'Gemini key not accepted', detail: `Check the key under K → Gemini key matches AI Studio${extra}.` };
    case 'quota':
      return { title: 'Gemini limit reached', detail: `Wait a minute and try again, or check usage in AI Studio${extra}.` };
    case 'busy':
      return { title: 'Gemini is busy right now', detail: `Google's servers are overloaded. Try again in a minute, or scan your backup QR code${extra}.` };
    case 'model':
      return { title: 'Gemini model not available', detail: `Set EXPO_PUBLIC_GEMINI_MODEL in .env to a model AI Studio lists${extra}.` };
    case 'bad-answer':
      return { title: "Couldn't read Gemini's answer", detail: 'Try again, or scan your backup QR code.' };
    default:
      return { title: "Couldn't check the photo", detail: `Try again, or scan your backup QR code${extra}.` };
  }
}

async function post(model: string, body: string): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body,
      signal: ctrl.signal,
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw new GeminiError('timeout');
    const why = e instanceof Error ? e.message : String(e);
    // Tell "no internet at all" apart from "internet works but Google's API is blocked".
    const internet = await reachable('https://www.google.com/generate_204');
    throw new GeminiError('offline', `${internet ? 'internet ok, Gemini blocked' : 'no internet'}: ${why}`);
  } finally {
    clearTimeout(timer);
  }
}

async function reachable(url: string): Promise<boolean> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    await fetch(url, { method: 'GET', signal: ctrl.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// A quick check for the Progress screen: is there internet, can the phone reach Gemini, is the key accepted,
// and which model answers. Sends only a one-word text prompt, no photos.
// Sends the request to each model in turn until one answers. Busy or rate-limited models are skipped; if every
// model was busy, waits a moment and tries the whole list once more.
async function firstAnswer(body: string): Promise<{ model: string; res: Response }> {
  let last: GeminiError | null = null;
  for (let round = 0; round < 2; round++) {
    if (round > 0) {
      if (last?.kind !== 'busy') break;
      await new Promise(r => setTimeout(r, 2000));
    }
    let sawBusy = false;
    for (const model of MODELS) {
      const res = await post(model, body);
      if (res.ok) return { model, res };
      const err = errorFor(res.status, await res.text().catch(() => ''));
      if (err.kind === 'model') continue;
      if (err.kind === 'busy' || err.kind === 'quota') {
        if (err.kind === 'busy') sawBusy = true;
        last = err;
        continue;
      }
      throw err;
    }
    if (sawBusy) last = last?.kind === 'busy' ? last : new GeminiError('busy', last?.detail);
  }
  throw last ?? new GeminiError('model');
}

export async function testGemini(): Promise<{ ok: boolean; message: string }> {
  if (!KEY) return { ok: false, message: 'No key in the app. Paste it under K → Gemini key.' };
  if (!(await reachable('https://www.google.com/generate_204'))) return { ok: false, message: 'No internet on the phone.' };
  const body = JSON.stringify({ contents: [{ parts: [{ text: 'Reply with the word ok.' }] }] });
  try {
    const { model } = await firstAnswer(body);
    return { ok: true, message: `Working. ${model} answered (key ending …${KEY.slice(-4)}).` };
  } catch (e) {
    if (e instanceof GeminiError && (e.kind === 'offline' || e.kind === 'timeout')) {
      return { ok: false, message: `Internet works, but the phone can't reach Gemini (${e.detail || e.kind}). A VPN, ad blocker or work profile on the phone may be blocking generativelanguage.googleapis.com.` };
    }
    if (e instanceof GeminiError && e.kind === 'model') {
      return { ok: false, message: `None of these models are available to your key: ${MODELS.join(', ')}.` };
    }
    return { ok: false, message: `${describeGeminiError(e).title}: ${e instanceof GeminiError ? e.detail : String(e)}` };
  }
}

function errorFor(status: number, text: string): GeminiError {
  let message = text.slice(0, 140);
  try {
    message = JSON.parse(text)?.error?.message?.slice(0, 140) ?? message;
  } catch {}
  const detail = `${status}: ${message}`;
  if (status === 404) return new GeminiError('model', detail);
  if (status === 500 || status === 503 || status === 504) return new GeminiError('busy', detail);
  if (status === 429) return new GeminiError('quota', detail);
  if (status === 401 || status === 403 || /API key/i.test(text)) return new GeminiError('bad-key', detail);
  return new GeminiError('server', detail);
}

// What Gemini is told to compare. A pet moves, so for a pet it checks the animal, not the spot.
function promptFor(kind: ScanKind, name: string) {
  const intro = `You are the anti-cheat check for an alarm app. To stop the alarm, the user must walk to something at home and photograph it.`;
  const tail = `Answer false if image 2 looks like a photo of a screen or a printout rather than the real thing.`;
  if (kind === 'pet') {
    return `${intro}
Image 1 is the reference photo of the user's pet${name ? ` (${name})` : ''}, taken during setup. Image 2 was just taken.
Decide whether image 2 shows the SAME animal: same species, breed, colours and markings.
The pet may be in a different pose, place or light, partly hidden, or seen from another angle. Answer false if no animal is visible or it is clearly a different animal.
${tail}`;
  }
  const thing = kind === 'tv' ? 'TV' : name || kind;
  return `${intro}
Image 1 is the reference photo of the user's ${thing}, taken during setup. Image 2 was just taken.
Decide whether image 2 shows the SAME physical ${thing} in the SAME place, seen from roughly the same spot.
Allow for different lighting, things being on or off, open or closed, and a different angle or distance.
Answer false if image 2 shows a different object or room, or the ${thing} is not visible.
${tail}`;
}

export async function checkSameTv(referenceB64: string, newB64: string, target: { kind: ScanKind; name: string } = { kind: 'tv', name: 'TV' }): Promise<TvCheck> {
  if (!KEY) throw new GeminiError('no-key');
  const body = JSON.stringify({
    contents: [
      {
        parts: [
          { inline_data: { mime_type: 'image/jpeg', data: referenceB64 } },
          { inline_data: { mime_type: 'image/jpeg', data: newB64 } },
          { text: promptFor(target.kind, target.name) },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          same: { type: 'BOOLEAN' },
          confidence: { type: 'NUMBER', description: '0 to 1' },
          reason: { type: 'STRING', description: 'One short sentence for the user' },
        },
        required: ['same', 'confidence', 'reason'],
      },
    },
  });

  {
    const { res } = await firstAnswer(body);
    const json = await res.json().catch(() => null);
    const text: string | undefined = json?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
    if (!text) throw new GeminiError('bad-answer', json?.promptFeedback?.blockReason ?? 'empty');
    try {
      const parsed = JSON.parse(text) as TvCheck;
      return { same: !!parsed.same && (parsed.confidence ?? 0) >= 0.6, confidence: parsed.confidence ?? 0, reason: parsed.reason ?? '' };
    } catch {
      throw new GeminiError('bad-answer', text.slice(0, 80));
    }
  }
}
