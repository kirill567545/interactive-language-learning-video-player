import { describe, expect, it } from "vitest";
import {
  BUILTIN_TRACKS,
  DEFAULT_CHAPTERS,
  DEFAULT_INTERACTIONS,
  DEMO_DURATION,
  SCENES,
} from "../src/data/lesson";
import { normalize, stripStress } from "../src/lib/text";
import { timeWords } from "../src/lib/subtitles";
import type { QuestionItem } from "../src/types";

const questions = DEFAULT_INTERACTIONS.filter(
  (i): i is QuestionItem => i.type === "question",
).sort((a, b) => a.time - b.time);

describe("built-in lesson «В кафе» (A1) data integrity", () => {
  it("all three subtitle tracks share the same cue timings", () => {
    expect(BUILTIN_TRACKS.map((t) => t.lang)).toEqual(["ru", "en", "zh"]);
    const [ru, en, zh] = BUILTIN_TRACKS;
    expect(en.cues).toHaveLength(ru.cues.length);
    expect(zh.cues).toHaveLength(ru.cues.length);
    ru.cues.forEach((c, i) => {
      expect(en.cues[i]).toMatchObject({ start: c.start, end: c.end });
      expect(zh.cues[i]).toMatchObject({ start: c.start, end: c.end });
      expect(c.end).toBeLessThanOrEqual(DEMO_DURATION);
      expect(c.text.trim()).not.toBe("");
      // word timings stay inside the cue (click word -> seek to that second)
      const timed = timeWords(c);
      timed.words.forEach((w) => {
        expect(w.start).toBeGreaterThanOrEqual(c.start);
        expect(w.end).toBeLessThanOrEqual(c.end);
      });
    });
  });

  it("cues are sorted and do not overlap in the main track", () => {
    const cues = BUILTIN_TRACKS[0].cues;
    for (let i = 1; i < cues.length; i++) {
      expect(cues[i].start).toBeGreaterThanOrEqual(cues[i - 1].end);
    }
  });

  it("chapters are sorted, start at 0 and fit the duration", () => {
    expect(DEFAULT_CHAPTERS[0].time).toBe(0);
    DEFAULT_CHAPTERS.forEach((c, i) => {
      expect(c.time).toBeLessThan(DEMO_DURATION);
      expect(c.title.trim()).not.toBe("");
      if (i > 0) expect(c.time).toBeGreaterThan(DEFAULT_CHAPTERS[i - 1].time);
    });
  });

  it("every interaction fits the timeline and carries translations", () => {
    for (const i of DEFAULT_INTERACTIONS) {
      expect(i.time).toBeGreaterThanOrEqual(0);
      expect(i.time).toBeLessThan(DEMO_DURATION);
      if (i.type !== "question") {
        expect(i.duration).toBeGreaterThan(0);
        expect(i.time + i.duration).toBeLessThanOrEqual(DEMO_DURATION);
      }
      if (i.type === "hint") {
        expect(i.transcription).toBeTruthy();
        expect(i.tr.en).toBeTruthy();
        expect(i.tr.zh).toBeTruthy();
      }
      if (i.type === "pointer" || i.type === "button") {
        expect(i.x).toBeGreaterThanOrEqual(0);
        expect(i.y).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("every question has a reachable correct answer", () => {
    expect(questions.length).toBeGreaterThanOrEqual(3);
    for (const q of questions) {
      if (q.kind === "single" || q.kind === "multi") {
        expect(q.options?.some((o) => o.correct), q.id).toBe(true);
        expect(q.options?.length).toBeGreaterThanOrEqual(2);
      } else if (q.kind === "input") {
        expect(q.answers?.some((a) => a.trim()), q.id).toBe(true);
      } else {
        // order: some accepted answer must use exactly the offered tokens
        const tokens = normalize((q.tokens ?? []).join(" ")).split(" ").sort();
        const ok = (q.answers ?? []).some(
          (a) => JSON.stringify(normalize(a).split(" ").sort()) === JSON.stringify(tokens),
        );
        expect(ok, q.id).toBe(true);
      }
    }
  });

  it("demo scenes cover the whole timeline without gaps; no grammar board scene", () => {
    expect(SCENES.every((sc) => (sc.kind as string) !== "board")).toBe(true);
    expect(SCENES[0].start).toBe(0);
    for (let i = 1; i < SCENES.length; i++) {
      expect(SCENES[i].start, SCENES[i].id).toBeCloseTo(SCENES[i - 1].end);
    }
    expect(SCENES[SCENES.length - 1].end).toBe(DEMO_DURATION);
    const grammar = SCENES.find((sc) => sc.id === "s-grammar");
    expect(grammar?.kind).toBe("image");
    expect(grammar?.start).toBe(35.2);
    expect(grammar?.end).toBe(56.6);
  });

  it("spec example: word card «пожа́луйста [pa-ZHA-lu-sta] — please»", () => {
    const hint = DEFAULT_INTERACTIONS.find(
      (i) => i.type === "hint" && stripStress(i.word) === "пожалуйста",
    );
    expect(hint).toBeTruthy();
    if (hint?.type === "hint") {
      expect(hint.transcription).toBe("[pa-ZHA-lu-sta]");
      expect(hint.tr.en).toBe("please");
    }
  });

  it("program exercises: exactly three — input (q-thanks), single (q-price), order (q-order); no grammar question at 0:44", () => {
    expect(questions.map((q) => q.id)).toEqual(["q-thanks", "q-price", "q-order"]);
    expect(questions.map((q) => q.kind)).toEqual(["input", "single", "order"]);
    expect(questions.map((q) => q.time)).toEqual([76, 82, 105.6]);
  });
});

import { readFileSync } from "node:fs";
import { parseSubtitles } from "../src/lib/subtitles";

describe("sample subtitle files in samples/ (for upload testing)", () => {
  it.each(["ru", "en", "zh"])("samples/v-kafe.%s.srt parses to the lesson cues", (lang) => {
    const cues = parseSubtitles(readFileSync(`samples/v-kafe.${lang}.srt`, "utf8"));
    expect(cues.length).toBe(BUILTIN_TRACKS[0].cues.length);
    expect(cues[0].start).toBeCloseTo(BUILTIN_TRACKS[0].cues[0].start);
  });

  it("samples/v-kafe.ru.vtt keeps speakers via <v> tags", () => {
    const cues = parseSubtitles(readFileSync("samples/v-kafe.ru.vtt", "utf8"));
    expect(cues.some((c) => c.speaker === "Анна")).toBe(true);
    expect(cues.some((c) => c.speaker === "Том")).toBe(true);
  });
});
