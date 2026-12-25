import { stripStress } from './text';

let ruVoice: SpeechSynthesisVoice | null = null;
let seq = 0;
const subs = new Set<() => void>();

export const ttsSupported = () =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof window.SpeechSynthesisUtterance !== 'undefined';

function pick() {
  if (!ttsSupported()) return;
  const voices = window.speechSynthesis.getVoices();
  const ru = voices.filter((v) => (v.lang || '').toLowerCase().replace('_', '-').startsWith('ru'));
  ruVoice =
    ru.find((v) => /google/i.test(v.name)) ||
    ru.find((v) => /milena|irina|svetlana|dariya|katya|pavel|yuri/i.test(v.name)) ||
    ru[0] ||
    null;
  subs.forEach((f) => f());
}

if (ttsSupported()) {
  pick();
  try {
    window.speechSynthesis.addEventListener('voiceschanged', pick);
  } catch {
    window.speechSynthesis.onvoiceschanged = pick;
  }
}

export const hasRuVoice = () => !!ruVoice;

export function onVoices(f: () => void): () => void {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export function speak(text: string, opts: { rate?: number; volume?: number; pitch?: number } = {}) {
  if (!ttsSupported()) return;
  const synth = window.speechSynthesis;
  const id = ++seq;
  synth.cancel();
  const clean = stripStress(text).replace(/[«»"“”]/g, '').trim();
  if (!clean) return;
  // small delay: Chrome sometimes drops an utterance queued right after cancel()
  window.setTimeout(() => {
    if (id !== seq) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'ru-RU';
    if (ruVoice) u.voice = ruVoice;
    u.rate = Math.min(2, Math.max(0.4, opts.rate ?? 0.95));
    u.volume = Math.min(1, Math.max(0, opts.volume ?? 1));
    u.pitch = opts.pitch ?? 1;
    synth.speak(u);
  }, 60);
}

let unlocked = false;
/** iOS/Safari: the first utterance must be started inside a user gesture. */
export function unlockSpeech() {
  if (unlocked || !ttsSupported()) return;
  unlocked = true;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {
    /* ignore */
  }
}

export function stopSpeech() {
  if (!ttsSupported()) return;
  seq++;
  window.speechSynthesis.cancel();
}
