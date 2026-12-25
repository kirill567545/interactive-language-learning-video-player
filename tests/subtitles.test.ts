import { describe, expect, it } from "vitest";
import {
  alignTrack,
  detectLang,
  findWord,
  parseSubtitles,
  timeWords,
  toSRT,
  toVTT,
} from "../src/lib/subtitles";
import type { Cue } from "../src/types";

const SRT = `1
00:00:01,000 --> 00:00:04,500
Анна: Здра́вствуйте! Добро́ пожа́ловать!

2
00:00:05,000 --> 00:00:07,250
Том: Мне, пожа́луйста, оди́н капучи́но.`;

const VTT = `WEBVTT

1
00:00:01.000 --> 00:00:04.500 align:start
<v Анна>Здра́вствуйте! Добро́ пожа́ловать!

2
00:00:05.000 --> 00:00:07.250
<v Том>Мне, пожа́луйста, оди́н капучи́но.`;

describe("parseSubtitles", () => {
  it("parses SRT cues, timestamps and speakers", () => {
    const cues = parseSubtitles(SRT);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ start: 1, end: 4.5, speaker: "Анна" });
    expect(cues[0].text).toContain("Здра́вствуйте!");
    expect(cues[1]).toMatchObject({ start: 5, end: 7.25, speaker: "Том" });
  });

  it("parses WebVTT voice tags and ignores settings after the end time", () => {
    const cues = parseSubtitles(VTT);
    expect(cues).toHaveLength(2);
    expect(cues[0].speaker).toBe("Анна");
    expect(cues[0].text).toBe("Здра́вствуйте! Добро́ пожа́ловать!");
    expect(cues[1].speaker).toBe("Том");
  });

  it("skips broken blocks and returns [] for junk", () => {
    expect(parseSubtitles("hello\n\nworld")).toEqual([]);
    expect(parseSubtitles("1\nnot-a-time --> nope\nText")).toEqual([]);
  });

  it("round-trips through toSRT / toVTT", () => {
    const cues = parseSubtitles(SRT);
    const again = parseSubtitles(toSRT(cues));
    expect(again.map((c) => [c.start, c.end])).toEqual(cues.map((c) => [c.start, c.end]));
    expect(again[0].text).toBe(cues[0].text.replace(/^Анна:\s*/, ""));

    const vtt = toVTT(cues, (id) => (id === "Анна" ? "Анна" : undefined));
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    expect(parseSubtitles(vtt)[0].speaker).toBe("Анна");
  });
});

describe("timeWords / findWord (word-level timing for click-to-seek)", () => {
  const cue: Cue = { id: "c1", start: 11.4, end: 16.0, speaker: "tom", text: "Мне, пожа́луйста, оди́н капучи́но." };

  it("splits a cue into words fully inside the cue, in order", () => {
    const timed = timeWords(cue);
    expect(timed.words.map((w) => w.text)).toEqual(["Мне,", "пожа́луйста,", "оди́н", "капучи́но."]);
    expect(timed.words[0].start).toBeGreaterThanOrEqual(cue.start);
    expect(timed.words[timed.words.length - 1].end).toBeLessThanOrEqual(cue.end);
    for (let i = 1; i < timed.words.length; i++) {
      expect(timed.words[i].start).toBeGreaterThanOrEqual(timed.words[i - 1].start);
      expect(timed.words[i].end).toBeGreaterThanOrEqual(timed.words[i].start);
    }
  });

  it("findWord returns the word being pronounced", () => {
    const timed = timeWords(cue);
    // first word starts a touch after the cue (small lead-in), so probe from its start
    expect(findWord(timed.words, timed.words[0].start)).toBe(0);
    expect(findWord(timed.words, cue.end - 0.01)).toBe(timed.words.length - 1);
    expect(findWord(timed.words, cue.start - 0.5)).toBe(-1);
    expect(findWord([], 3)).toBe(-1);
  });

  it("every word is clickable to a distinct, increasing timestamp", () => {
    const timed = timeWords(cue);
    const starts = timed.words.map((w) => w.start);
    expect([...new Set(starts)]).toEqual(starts);
  });
});

describe("alignTrack (translation track against the main track)", () => {
  const main: Cue[] = [
    { id: "m1", start: 1, end: 4, text: "Здра́вствуйте!" },
    { id: "m2", start: 5, end: 7, text: "Спаси́бо!" },
  ];
  const en: Cue[] = [
    { id: "e1", start: 1.1, end: 3.9, text: "Hello!" },
    { id: "e2", start: 5.1, end: 6.9, text: "Thank you!" },
  ];

  it("attaches overlapping translations per cue", () => {
    expect(alignTrack(main, en)).toEqual(["Hello!", "Thank you!"]);
  });

  it("leaves empty strings where nothing overlaps", () => {
    expect(alignTrack(main, [])).toEqual(["", ""]);
  });
});

describe("detectLang", () => {
  const cue = (text: string): Cue[] => [{ id: "1", start: 0, end: 1, text }];

  it("detects language from the file name first", () => {
    expect(detectLang("lesson.en.vtt", cue("Привет"))).toBe("en");
    expect(detectLang("lesson_zh.srt", cue("Hello"))).toBe("zh");
    expect(detectLang("lesson.cn.vtt", cue("Hello"))).toBe("zh");
  });

  it("falls back to script detection", () => {
    expect(detectLang("subs.srt", cue("Здра́вствуйте!"))).toBe("ru");
    expect(detectLang("subs.srt", cue("您好！"))).toBe("zh");
    expect(detectLang("subs.srt", cue("こんにちは"))).toBe("ja");
    expect(detectLang("subs.srt", cue("Hello"))).toBe("en");
  });
});
