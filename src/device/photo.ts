import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

// Shrink a camera photo to a small JPEG (base64) so it's cheap to store and to send to Gemini.
export async function shrink(uri: string, width = 512): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const out = await ref.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
  if (!out.base64) throw new Error('Could not read the photo');
  return out.base64;
}

export const dataUri = (b64: string) => `data:image/jpeg;base64,${b64}`;
