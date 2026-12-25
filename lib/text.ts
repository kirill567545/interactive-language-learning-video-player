export const stripStress = (s: string) => s.replace(/\u0301/g, '');

/** Normalisation for answer comparison: no stress marks, ё→е, no punctuation, single spaces. */
export function normalize(s: string): string {
  return stripStress(s)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.,!?;:«»"“”„'()…—–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Dictionary key of a token: lowercase letters (and inner hyphens) only. */
export function wordKey(token: string): string {
  return stripStress(token)
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}-]/gu, '')
    .replace(/^-+|-+$/g, '');
}

export function fmt(t: number): string {
  if (!isFinite(t) || t < 0) t = 0;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const r1 = (v: number) => Math.round(v * 10) / 10;

export const uid = (p = 'id') =>
  `${p}-${Math.random().toString(36).slice(2, 7)}${Date.now().toString(36).slice(-3)}`;

/** "с _ _ _ _ _ _" style hint for typed answers */
export function hintPattern(answer: string): string {
  const w = stripStress(answer).trim();
  return w
    .split('')
    .map((ch, i) => (i === 0 || ch === ' ' ? ch : '_'))
    .join(' ');
}
