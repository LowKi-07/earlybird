// Ask Gemini whether the morning photo shows the same TV as the setup photo.
//
// The key comes from EXPO_PUBLIC_GEMINI_API_KEY in a local .env file (never committed; see .env.example).
// EXPO_PUBLIC_ values are bundled into the app, which is fine for testing on your own phone but not for a
// public release: then the call should move to a small server that holds the key.

const KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '';
const MODEL = process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-2.5-flash';

export const hasGeminiKey = () => KEY.length > 0;

export type TvCheck = { same: boolean; confidence: number; reason: string };

const PROMPT = `You are the anti-cheat check for an alarm app. To stop the alarm, the user must walk to their TV and photograph it.
Image 1 is the reference photo of the user's TV, taken during setup. Image 2 was just taken.
Decide whether image 2 shows the SAME physical TV in the SAME room, seen from roughly the same place.
Allow for different lighting, the TV being on or off, and a different angle or distance.
Answer false if image 2 is a different TV or room, shows no TV, or looks like a photo of a screen or printout rather than the real room.`;

export async function checkSameTv(referenceB64: string, newB64: string): Promise<TvCheck> {
  if (!KEY) throw new Error('NO_KEY');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({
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
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Gemini ${res.status}: ${text.slice(0, 160)}`);
  }
  const json = await res.json();
  const text: string | undefined = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini gave no answer');
  const parsed = JSON.parse(text) as TvCheck;
  return { same: !!parsed.same && (parsed.confidence ?? 0) >= 0.6, confidence: parsed.confidence ?? 0, reason: parsed.reason ?? '' };
}
