import type { Cue, TimedCue, Word } from '../types';
import { stripStress } from './text';

/* ---------------- parsing .srt / .vtt ---------------- */

function parseTs(raw: string): number {
  const m = raw
    .trim()
    .replace(',', '.')
    .match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) return NaN;
  const h = m[1] ? Number(m[1]) : 0;
  return h * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number('0.' + m[4]) : 0);
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

export function parseSubtitles(raw: string): Cue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = text.split(/\n[ \t]*\n/);
  const cues: Cue[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim().length > 0);
    const ti = lines.findIndex((l) => l.includes('-->'));
    if (ti === -1) continue;
    const [a, b = ''] = lines[ti].split('-->');
    const start = parseTs(a);
    const end = parseTs(b.trim().split(/\s+/)[0] ?? '');
    if (isNaN(start) || isNaN(end) || end <= start) continue;
    let body = lines.slice(ti + 1).join(' ');
    let speaker: string | undefined;
    const v = body.match(/<v(?:\.[^\s>]*)?\s+([^>]+)>/i);
    if (v) speaker = v[1].trim();
    body = decode(body.replace(/<[^>]*>/g, '').replace(/\{\\[^}]*\}/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (!speaker) {
      const sm = body.match(/^([\p{Lu}\p{Lo}][\p{L}]{0,15})[:：]\s*(.+)$/u);
      if (sm) {
        speaker = sm[1];
        body = sm[2];
      }
    }
    if (!body) continue;
    cues.push({ id: `u${cues.length}`, start, end, text: body, speaker });
  }
  return cues.sort((x, y) => x.start - y.start);
}

/* ---------------- export ---------------- */

function ts(t: number, sep: '.' | ','): string {
  const total = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(total / 3600000);
  const m = Math.floor((total % 3600000) / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const ms = total % 1000;
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${p(h)}:${p(m)}:${p(s)}${sep}${p(ms, 3)}`;
}

export function toVTT(cues: Cue[], speakerName?: (id?: string) => string | undefined): string {
  const body = cues
    .map((c, i) => {
      const n = speakerName?.(c.speaker);
      return `${i + 1}\n${ts(c.start, '.')} --> ${ts(c.end, '.')}\n${n ? `<v ${n}>` : ''}${c.text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}\n`;
}

export function toSRT(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${ts(c.start, ',')} --> ${ts(c.end, ',')}\n${c.text}`).join('\n\n') + '\n';
}

/* ---------------- automatic word timing ("auto-alignment") ---------------- */

const VOWELS = /[аеёиоуыэюяaeiouy]/gi;

export function timeWords(cue: Cue): TimedCue {
  const tokens = cue.text.split(/\s+/).filter(Boolean);
  if (!tokens.length) return { ...cue, words: [] };
  const weights = tokens.map((tok) => {
    const clean = stripStress(tok);
    if (!/[\p{L}\d]/u.test(clean)) return 0.3;
    const v = (clean.match(VOWELS) || []).length;
    const cjk = (clean.match(/[\u4e00-\u9fff]/g) || []).length;
    return Math.max(1, v + cjk) + 0.4;
  });
  const pauses: number[] = tokens.map((tok): number =>
    /[.!?…]["»”)]*$/.test(tok) ? 0.9 : /[,;:—–]["»”)]*$/.test(tok) ? 0.45 : 0,
  );
  const total =
    weights.reduce((a, b) => a + b, 0) + pauses.slice(0, -1).reduce((a, b) => a + b, 0);
  const dur = Math.max(0.2, cue.end - cue.start);
  const lead = Math.min(0.15, dur * 0.05);
  const span = dur - lead - Math.min(0.3, dur * 0.08);
  let t = cue.start + lead;
  const words: Word[] = tokens.map((text, i) => {
    const start = t;
    t += (weights[i] / total) * span;
    const w = { text, start, end: t };
    if (i < tokens.length - 1) t += (pauses[i] / total) * span;
    return w;
  });
  for (let i = 0; i < words.length - 1; i++) words[i].end = words[i + 1].start;
  words[words.length - 1].end = cue.end;
  return { ...cue, words };
}

export function findWord(words: Word[], t: number): number {
  for (let i = words.length - 1; i >= 0; i--) if (t >= words[i].start) return i;
  return -1;
}

/** For every main cue, collect overlapping text from another (translation) track. */
export function alignTrack(main: Cue[], other: Cue[]): string[] {
  return main.map((m) => {
    const md = m.end - m.start;
    return other
      .filter((o) => {
        const ov = Math.min(m.end, o.end) - Math.max(m.start, o.start);
        return ov > 0 && (ov >= 0.5 * (o.end - o.start) || ov >= 0.5 * md);
      })
      .map((o) => o.text)
      .join(' ');
  });
}

/* ---------------- languages ---------------- */

export const LANG_LABELS: Record<string, string> = {
  ru: 'Русский',
  en: 'English',
  zh: '中文',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  it: 'Italiano',
  pt: 'Português',
  tr: 'Türkçe',
  ar: 'العربية',
  ja: '日本語',
  ko: '한국어',
  vi: 'Tiếng Việt',
  fa: 'فارسی',
  hi: 'हिन्दी',
};

export function detectLang(fileName: string, cues: Cue[]): string {
  const n = fileName.toLowerCase();
  const m =
    n.match(/(?:^|[._\-\s])(ru|en|zh|cn|chs|de|fr|es|it|pt|tr|ar|ja|ko|vi|fa|hi)(?:[-_][a-z]{2,4})?\.(?:srt|vtt)$/) ||
    n.match(/[._\-\s](ru|en|zh|cn|de|fr|es|it|pt|tr|ar|ja|ko|vi|fa|hi)[._\-\s]/);
  if (m) return m[1] === 'cn' || m[1] === 'chs' ? 'zh' : m[1];
  const sample = cues
    .slice(0, 30)
    .map((c) => c.text)
    .join(' ');
  if (/[\u3040-\u30ff]/.test(sample)) return 'ja';
  if (/[\uac00-\ud7af]/.test(sample)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(sample)) return 'zh';
  if (/[\u0600-\u06ff]/.test(sample)) return 'ar';
  if (/[а-яё]/i.test(sample)) return 'ru';
  return 'en';
}
