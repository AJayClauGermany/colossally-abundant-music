/** Where the notes of imported MIDI files are kept: in this browser, under their fingerprint. Documents only name them. */
import { everyFile, packedFile, provide } from '../core/songs';
import { EngineClient } from './worker-client';

const KEY = 'cam.file.';
try {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith(KEY)) provide(k.slice(KEY.length), localStorage.getItem(k)!);
  }
} catch {
  /* nothing kept, then */
}
/** Hands one file to every engine and remembers it. False when the browser has no room left. */
export function keep(id: string): boolean {
  EngineClient.share({ [id]: packedFile(id)! });
  try {
    localStorage.setItem(KEY + id, packedFile(id)!);
    return true;
  } catch {
    return false;
  }
}
/** Takes in the files that came inside a project. */
export function takeIn(list: unknown): boolean {
  let room = true;
  for (const [id, packed] of Object.entries((list && typeof list === 'object' ? list : {}) as Record<string, unknown>)) if (typeof packed === 'string' && provide(id, packed)) room = keep(id) && room;
  return room;
}
export { everyFile };
