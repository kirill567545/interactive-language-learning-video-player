import { describe, expect, it } from "vitest";
import { fmt, hintPattern, normalize, stripStress, wordKey } from "../src/lib/text";

describe("stripStress / normalize (answer comparison)", () => {
  it("strips the combining acute accent", () => {
    expect(stripStress("пожа́луйста")).toBe("пожалуйста");
  });

  it("normalize ignores stress, ё/е, case and punctuation", () => {
    expect(normalize("Спаси́бо!")).toBe("спасибо");
    expect(normalize("Ёлка…")).toBe("елка");
    expect(normalize("  Мне,   пожа́луйста! ")).toBe("мне пожалуйста");
    expect(normalize("«Чай с лимо́ном!»")).toBe("чай с лимоном");
  });
});

describe("wordKey (glossary lookup in the transcript)", () => {
  it("keeps letters and inner hyphens only", () => {
    expect(wordKey("пожа́луйста,")).toBe("пожалуйста");
    expect(wordKey("«Что́-нибудь?»")).toBe("что-нибудь");
    expect(wordKey("по-ру́сски!")).toBe("по-русски");
    expect(wordKey("…")).toBe("");
  });
});

describe("hintPattern / fmt", () => {
  it("reveals only the first letter and spaces", () => {
    expect(hintPattern("спасибо")).toBe("с _ _ _ _ _ _");
    expect(hintPattern("большо́е спаси́бо").startsWith("б _ _ _ _ _ _")).toBe(true);
  });

  it("formats player timestamps as m:ss", () => {
    expect(fmt(0)).toBe("0:00");
    expect(fmt(45)).toBe("0:45");
    expect(fmt(75.9)).toBe("1:15");
    expect(fmt(-3)).toBe("0:00");
    expect(fmt(Number.NaN)).toBe("0:00");
  });
});
