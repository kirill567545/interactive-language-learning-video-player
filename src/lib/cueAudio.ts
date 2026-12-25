import type { TimedCue } from "../types";
import { normalize } from "./text";

/**
 * Pre-recorded character voices for the demo lesson.
 *
 * One mp3 per dialogue cue, named after the cue id (`l0.mp3`, `l1.mp3`, … —
 * ids come from `mk()` in data/lesson.ts), recorded with the selected
 * narrator / Anna / Tom voices. Files added to src/assets/audio/ are picked
 * up automatically by the glob below — no registry edits needed, and cues
 * without a file return `undefined`.
 */
const files = import.meta.glob<string>("../assets/audio/*.mp3", {
  eager: true,
  query: "?url",
  import: "default",
});

export const CUE_AUDIO: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.split("/").pop()?.replace(/\.mp3$/, "") ?? path, url]),
);

export const cueAudioUrl = (cueId: string): string | undefined => CUE_AUDIO[cueId];

export const recordedCueCount = () => Object.keys(CUE_AUDIO).length;

export interface CueAudioHit {
  cueId: string;
  url: string;
  /** seconds from the start of the cue's audio file */
  offset: number;
}

/**
 * Finds the recorded dialogue segment that pronounces `text` — used by the
 * 🔊 buttons (vocab, hints, pointers, resource examples) instead of browser
 * TTS. Matching order: exact word → phrase contained in a cue → longest
 * matching token. Returns undefined when the phrase is not in the dialogue.
 */
export function findCueAudioForText(text: string, cues: TimedCue[]): CueAudioHit | undefined {
  const target = normalize(text);
  if (!target) return undefined;
  const recorded = cues.filter((c) => cueAudioUrl(c.id));

  for (const cue of recorded) {
    const w = cue.words.find((x) => normalize(x.text) === target);
    if (w) return { cueId: cue.id, url: cueAudioUrl(cue.id)!, offset: Math.max(0, w.start - cue.start) };
  }
  for (const cue of recorded) {
    if (normalize(cue.text).includes(target) && cue.words.length) {
      return { cueId: cue.id, url: cueAudioUrl(cue.id)!, offset: Math.max(0, cue.words[0].start - cue.start) };
    }
  }
  const tokens = target
    .split(" ")
    .filter((t) => t.length > 1)
    .sort((a, b) => b.length - a.length);
  for (const token of tokens) {
    for (const cue of recorded) {
      const w = cue.words.find((x) => normalize(x.text) === token);
      if (w) return { cueId: cue.id, url: cueAudioUrl(cue.id)!, offset: Math.max(0, w.start - cue.start) };
    }
  }
  return undefined;
}
