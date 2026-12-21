// Ask Gemini whether the morning photo shows the same TV as the setup photo.
//
// The key comes from EXPO_PUBLIC_GEMINI_API_KEY in a local .env file (never committed; see .env.example).
// EXPO_PUBLIC_ values are bundled into the app, which is fine for testing on your own phone but not for a
// public release: then the call should move to a small server that holds the key.

const KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
// Google renames and retires models over time, so try a few: an explicit choice from .env first, then the
// always-current "latest" alias, then fixed versions. Only a "model not found" answer moves to the next one.
const MODELS = [process.env.EXPO_PUBLIC_GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(
  (m, i, all): m is string => !!m && all.indexOf(m) === i,
);
const TIMEOUT_MS = 20000;

export const hasGeminiKey = () => KEY.length > 0;

export type TvCheck = { same: boolean; confidence: number; reason: string };

// Why a check failed, in words the user can act on.
export type GeminiErrorKind = 'no-key' | 'offline' | 'timeout' | 'bad-key' | 'quota' | 'model' | 'server' | 'bad-answer';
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
      return { title: 'No Gemini key set', detail: 'Add the key to .env on your Mac and restart Expo with --clear. Or scan your backup QR code.' };
    case 'offline':
      return { title: 'No internet connection', detail: 'The phone could not reach Google. Check Wi-Fi or mobile data, or scan your backup QR code.' };
    case 'timeout':
      return { title: 'Gemini took too long', detail: 'Try again, or scan your backup QR code.' };
    case 'bad-key':
      return { title: 'Gemini key not accepted', detail: `Check the key in .env matches AI Studio, then restart Expo with --clear${extra}.` };
    case 'quota':
      return { title: 'Gemini limit reached', detail: `Wait a minute and try again, or check usage in AI Studio${extra}.` };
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
    throw new GeminiError(ctrl.signal.aborted ? 'timeout' : 'offline', e instanceof Error ? e.message : '');
  } finally {
    clearTimeout(timer);
  }
}

function errorFor(status: number, text: string): GeminiError {
  let message = text.slice(0, 140);
  try {
    message = JSON.parse(text)?.error?.message?.slice(0, 140) ?? message;
  } catch {}
  const detail = `${status}: ${message}`;
  if (status === 404) return new GeminiError('model', detail);
  if (status === 429) return new GeminiError('quota', detail);
  if (status === 401 || status === 403 || /API key/i.test(text)) return new GeminiError('bad-key', detail);
  return new GeminiError('server', detail);
}

const PROMPT = `You are the anti-cheat check for an alarm app. To stop the alarm, the user must walk to their TV and photograph it.
Image 1 is the reference photo of the user's TV, taken during setup. Image 2 was just taken.
Decide whether image 2 shows the SAME physical TV in the SAME room, seen from roughly the same place.
Allow for different lighting, the TV being on or off, and a different angle or distance.
Answer false if image 2 is a different TV or room, shows no TV, or looks like a photo of a screen or printout rather than the real room.`;

export async function checkSameTv(referenceB64: string, newB64: string): Promise<TvCheck> {
  if (!KEY) throw new GeminiError('no-key');
  const body = JSON.stringify({
    contents: [
      {
        parts: [
          { inline_data: { mime_type: 'image/jpeg', data: referenceB64 } },
          { inline_data: { mime_type: 'image/jpeg', data: newB64 } },
          { text: PROMPT },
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

  let last: GeminiError | null = null;
  for (const model of MODELS) {
    const res = await post(model, body);
    if (!res.ok) {
      last = errorFor(res.status, await res.text().catch(() => ''));
      if (last.kind === 'model') continue;
      throw last;
    }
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
  throw last ?? new GeminiError('model');
}
