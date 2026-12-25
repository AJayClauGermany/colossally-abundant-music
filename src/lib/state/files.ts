import { amProps } from '../core/abundant/settings';
import type { Settings } from '../core/types';

/** Reads a song saved by the original site: a bare settings object, or one wrapped as { genInfo } / { songSettings }. */
export function fromAbundantFile(x: unknown): { seed: string; name: string; settings: Settings } | null {
  const o = x as Record<string, any>;
  if (!o || typeof o !== 'object') return null;
  const s = o.genInfo ?? o.songSettings ?? (o._constructorName === 'GenInfo' || 'melodyMotifSeed' in o || 'seed' in o ? o : null);
  if (!s || typeof s !== 'object' || Array.isArray(o.nodes)) return null;
  const settings: Settings = {};
  for (const [k, v] of Object.entries(s)) if (amProps.has(k) && v !== '') settings[k] = v;
  const seed = s.seed ?? o.seed ?? 12345;
  return { seed: String(seed), name: String(o.name ?? s.name ?? ''), settings };
}

export function download(data: Uint8Array | string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|\n\r]+/g, ' ').trim().slice(0, 80) || 'song';
