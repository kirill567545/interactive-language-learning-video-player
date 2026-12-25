import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "../src/data/lesson";
import { CUE_AUDIO, cueAudioUrl, recordedCueCount } from "../src/lib/cueAudio";

describe("recorded character voices (src/assets/audio/<cueId>.mp3)", () => {
  const cueIds = BUILTIN_TRACKS[0].cues.map((c) => c.id);

  it("every registered file maps to a real RU cue id and looks like an audio asset", () => {
    for (const [id, url] of Object.entries(CUE_AUDIO)) {
      expect(cueIds, `audio for unknown cue ${id}`).toContain(id);
      expect(url.length).toBeGreaterThan(0);
      expect(url).toMatch(/mp3|audio/);
    }
  });

  it("intro, ordering dialogue, grammar and payment (cues l0–l19) are recorded", () => {
    for (let i = 0; i < 20; i++) {
      expect(cueAudioUrl(`l${i}`), `l${i}.mp3`).toBeTruthy();
    }
    expect(recordedCueCount()).toBeGreaterThanOrEqual(20);
  });

  it("lookup misses return undefined instead of throwing (fallback path)", () => {
    expect(cueAudioUrl("no-such-cue")).toBeUndefined();
    expect(cueAudioUrl("u0")).toBeUndefined();
  });
});
