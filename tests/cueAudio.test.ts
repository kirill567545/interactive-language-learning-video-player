import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "../src/data/lesson";
import { timeWords } from "../src/lib/subtitles";
import { CUE_AUDIO, cueAudioUrl, findCueAudioForText, recordedCueCount } from "../src/lib/cueAudio";

const RU_TIMED = BUILTIN_TRACKS[0].cues.map(timeWords);

describe("recorded character voices (src/assets/audio/<cueId>.mp3)", () => {
  const cueIds = BUILTIN_TRACKS[0].cues.map((c) => c.id);

  it("every registered file maps to a real RU cue id and looks like an audio asset", () => {
    for (const [id, url] of Object.entries(CUE_AUDIO)) {
      expect(cueIds, `audio for unknown cue ${id}`).toContain(id);
      expect(url.length).toBeGreaterThan(0);
      expect(url).toMatch(/mp3|audio/);
    }
  });

  it("all 26 dialogue lines are recorded (narrator, Анна, Том) — no TTS needed", () => {
    expect(cueIds).toHaveLength(26);
    for (const id of cueIds) {
      expect(cueAudioUrl(id), `${id}.mp3`).toBeTruthy();
    }
    expect(recordedCueCount()).toBe(cueIds.length);
  });

  it("lookup misses return undefined instead of throwing", () => {
    expect(cueAudioUrl("no-such-cue")).toBeUndefined();
    expect(cueAudioUrl("u0")).toBeUndefined();
  });
});

describe("findCueAudioForText (🔊 buttons use recorded voices, not browser TTS)", () => {
  it("finds a single word in the dialogue with its offset inside the cue audio", () => {
    const hit = findCueAudioForText("пожа́луйста", RU_TIMED);
    expect(hit?.cueId).toBe("l3"); // Том: «Мне, пожалуйста, один капучино.»
    expect(hit?.url).toBeTruthy();
    expect(hit!.offset).toBeGreaterThan(0);
  });

  it("finds a whole phrase from a hint card", () => {
    const hit = findCueAudioForText("Что́-нибудь ещё?", RU_TIMED);
    expect(hit?.cueId).toBe("l8"); // Анна: «Что-нибудь ещё?»
  });

  it("falls back to the longest dialogue token for «большой / маленький»", () => {
    const hit = findCueAudioForText("большо́й / ма́ленький", RU_TIMED);
    expect(hit?.cueId).toBe("l4"); // Анна: «Большой или маленький?»
  });

  it("returns undefined for phrases that are not in the dialogue", () => {
    expect(findCueAudioForText("две́сти", RU_TIMED)).toBeUndefined();
    expect(findCueAudioForText("", RU_TIMED)).toBeUndefined();
    expect(findCueAudioForText("  ", RU_TIMED)).toBeUndefined();
  });
});
