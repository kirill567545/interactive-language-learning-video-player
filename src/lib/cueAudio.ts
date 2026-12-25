/**
 * Pre-recorded character voices for the demo lesson.
 *
 * One mp3 per dialogue cue, named after the cue id (`l0.mp3`, `l1.mp3`, … —
 * ids come from `mk()` in data/lesson.ts), recorded with the selected
 * narrator / Anna / Tom voices. Files added to src/assets/audio/ are picked
 * up automatically by the glob below — no registry edits needed, and cues
 * without a file return `undefined` (the player falls back to TTS until the
 * line is recorded).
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
