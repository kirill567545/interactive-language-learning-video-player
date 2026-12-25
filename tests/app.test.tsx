import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";
import { DEFAULT_CHAPTERS, DEFAULT_INTERACTIONS, SCENES } from "../src/data/lesson";
import { DemoScene } from "../src/components/DemoScene";

/** Text content with stress marks removed (options/cues are printed with а́). */
const plain = (s: string | null | undefined) => (s ?? "").replace(/́/g, "").trim();

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
});

describe("App — lesson page smoke test", () => {
  it("renders the lesson header, player start overlay, chapters and transcript", () => {
    const { container } = render(<App />);
    expect(screen.getByRole("heading", { name: /В кафе/ })).toBeTruthy();
    expect(screen.getByText(/Начать урок «В кафе»/)).toBeTruthy();
    expect(screen.getByText(/Оглавление/)).toBeTruthy();
    expect(screen.getByText(/Что умеет плеер/)).toBeTruthy();
    // dialogue line from the transcript (cue 3, Том) — words are separate spans
    const row = container.querySelector('[data-cue="3"]');
    expect(plain(row?.textContent)).toContain("Мне,");
    expect(plain(row?.textContent)).toContain("пожалуйста");
    expect(plain(row?.textContent)).toContain("капучино");
  });
});

describe("App — natural playback pauses at the first remaining exercise (q-thanks, 0:54)", () => {
  it("stops at 0:54 with the pop-up question when played through", async () => {
    const { container } = render(<App />);
    // word in the cue right before the exercise (Анна: «Ваш капучино и круассан», 72.0–75.4;
    // «круассан» also occurs earlier at 0:32, so take the LAST matching row)
    const rows = [...container.querySelectorAll<HTMLElement>("[data-cue]")].filter((el) =>
      plain(el.textContent).includes("круассан"),
    );
    const row = rows[rows.length - 1];
    const word = [...row.querySelectorAll("span")].find(
      (el) => el.className.includes("group/w") && plain(el.textContent).includes("круассан"),
    )!;
    fireEvent.click(word); // seek + play just before 0:54 — the exercise must stop the player
    await vi.waitFor(
      () => {
        expect(screen.getByRole("dialog", { name: "Вопрос" })).toBeTruthy();
      },
      { timeout: 10000 },
    );
    expect(screen.getByRole("button", { name: /Смотреть/ })).toBeTruthy(); // paused
  }, 15000);
});

describe("App — saved lesson still containing the removed 0:44 exercise is cleaned on load", () => {
  it("strips q-case from storage under ANY key version (v2–v5)", () => {
    const poisoned = {
      chapters: DEFAULT_CHAPTERS,
      interactions: [
        ...DEFAULT_INTERACTIONS,
        { id: "q-case", type: "question", time: 44.5, kind: "multi", inlineBoard: true, prompt: "Старое упражнение" },
      ],
    };
    localStorage.setItem("slovo-lesson-v2", JSON.stringify(poisoned));
    localStorage.setItem("slovo-lesson-v3", JSON.stringify(poisoned));
    localStorage.setItem("slovo-lesson-v4", JSON.stringify(poisoned));
    localStorage.setItem("slovo-lesson-v5", JSON.stringify(poisoned));
    localStorage.setItem("slovo-lesson-v4", JSON.stringify(poisoned));
    sessionStorage.setItem("slovo-answers-v5", JSON.stringify({ "q-case": { correct: true, attempts: 1 } }));

    const { container } = render(<App />);

    expect(localStorage.getItem("slovo-lesson-v2")).toBeNull();
    expect(localStorage.getItem("slovo-lesson-v3")).toBeNull();
    expect(localStorage.getItem("slovo-lesson-v4")).toBeNull();
    expect(container.querySelector('button[title="Вопрос · 0:44"]')).toBeNull();
    const markers = container.querySelectorAll<HTMLButtonElement>('button[title^="Вопрос ·"]');
    expect(markers.length).toBe(3);
    fireEvent.click(markers[0]);
    expect(screen.getByRole("dialog", { name: "Вопрос" })).toBeTruthy();
  });
});

describe("App — poisoned storage: playback passes straight through the old 0:44 stop", () => {
  it("does not pause and shows no question between 0:38 and 0:47 even if q-case is in saved storage", async () => {
    const poisoned = {
      chapters: DEFAULT_CHAPTERS,
      interactions: [
        ...DEFAULT_INTERACTIONS,
        { id: "q-case", type: "question", time: 44.5, kind: "multi", inlineBoard: true, prompt: "Старое упражнение" },
      ],
    };
    localStorage.setItem("slovo-lesson-v5", JSON.stringify(poisoned));
    sessionStorage.setItem("slovo-answers-v5", JSON.stringify({ "q-case": { correct: true, attempts: 1 } }));

    const { container } = render(<App />);
    expect(container.querySelector('button[title="Вопрос · 0:44"]')).toBeNull();

    // play from Анна's «Четы́реста рубле́й» (cue 11, «рублей» ~0:41) — straight through the old 0:44 stop
    const row = container.querySelector<HTMLElement>('[data-cue="11"]')!;
    const word = [...row.querySelectorAll("span")].find(
      (el) => el.className.includes("group/w") && plain(el.textContent).includes("рублей"),
    )!;
    fireEvent.click(word);

    // clock must run past 0:45 — if the player paused at 0:44 this times out
    await vi.waitFor(
      () => {
        expect(container.textContent).toMatch(/0:4[7-9]\s*\/\s*1:36/);
      },
      { timeout: 10000 },
    );
    expect(screen.queryByRole("dialog", { name: "Вопрос" })).toBeNull();
  }, 15000);
});

describe("DemoScene at 0:45 — the grammar board scene is gone", () => {
  it("renders a plain image scene: no board texts, no «Я хочу» slot", () => {
    const { container } = render(<DemoScene scenes={SCENES} time={45} stress="mark" />);
    const text = plain(container.textContent);
    expect(container.querySelector("img"), "photo scene image").toBeTruthy();
    expect(text).not.toContain("Грамматика");
    expect(text).not.toContain("Я хочу");
    expect(text).not.toContain("кофе");
  });
});

describe("App — clicking a word in the transcript seeks the video to it", () => {
  it("highlights the spoken word in the subtitle overlay after seek", () => {
    const { container } = render(<App />);
    const row = container.querySelector<HTMLElement>('[data-cue="3"]');
    expect(row, "transcript cue 3 (Том: Мне, пожалуйста, один капучино)").toBeTruthy();
    const word = [...row!.querySelectorAll("span")].find(
      (s) => s.className.includes("group/w") && plain(s.textContent).startsWith("пожалуйста"),
    )!;
    expect(word, "word «пожалуйста» in the transcript").toBeTruthy();
    fireEvent.click(word);
    // after seek+play the active word is highlighted in subtitles / transcript
    expect(container.querySelectorAll(".bg-amber-300").length).toBeGreaterThan(0);
  });
});
