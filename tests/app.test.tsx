import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";
import { DEFAULT_CHAPTERS, DEFAULT_INTERACTIONS } from "../src/data/lesson";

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

describe("App — grammar-board question pauses the video on the board itself (0:44)", () => {
  const chip = (word: string) =>
    screen.getAllByRole("button").find((b) => plain(b.textContent) === `${word}?`)!;
  const openBoard = (container: HTMLElement) =>
    fireEvent.click(container.querySelector<HTMLButtonElement>('button[title="Вопрос · 0:44"]')!);

  it("waits on the board (no overlay): accepts кофе + чаю…", () => {
    const { container } = render(<App />);
    expect(container.querySelector('button[title="Вопрос · 0:44"]'), "timeline marker for the board question").toBeTruthy();
    openBoard(container);

    // answered inline on the grammar board, not in a pop-up dialog
    expect(screen.queryByRole("dialog", { name: "Вопрос" })).toBeNull();
    expect(plain(container.textContent)).toContain("Видео ждёт вашего ответа");
    expect(plain(container.textContent)).toContain("Я хочу");

    fireEvent.click(chip("кофе"));
    fireEvent.click(chip("чаю"));

    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));

    expect(plain(container.textContent)).toContain("Верно!");
    expect(plain(container.textContent)).toContain("не изменяется");

    fireEvent.click(screen.getByRole("button", { name: /Продолжить/ }));
    expect(screen.queryByRole("button", { name: "Проверить" })).toBeNull();
  });

  it("rejects the wrong set (кофея) on the board but lets the student retry", () => {
    const { container } = render(<App />);
    openBoard(container);

    fireEvent.click(chip("кофея"));
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(plain(container.textContent)).toContain("Не совсем");

    fireEvent.click(screen.getByRole("button", { name: /Ещё раз/ }));
    fireEvent.click(chip("кофе"));
    fireEvent.click(chip("чаю"));
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(plain(container.textContent)).toContain("Верно!");
  });
});

describe("App — natural playback itself pauses at the board question", () => {
  it("stops at 0:44 on the board when played through (no marker click)", async () => {
    const { container } = render(<App />);
    // jump to a word just before the question (cue 11, Диктор: «А как правильно…»)
    const row = container.querySelector<HTMLElement>('[data-cue="11"]');
    const word = [...row!.querySelectorAll("span")].find(
      (el) => el.className.includes("group/w") && plain(el.textContent).includes("хочу"),
    )!;
    fireEvent.click(word); // seek + play from ~43s, question stop is at 44.5
    // the player must pause on its own at the stop and wait on the board
    await vi.waitFor(
      () => {
        expect(screen.getByRole("button", { name: "Проверить" })).toBeTruthy();
      },
      { timeout: 6000 },
    );
    expect(screen.queryByRole("dialog", { name: "Вопрос" })).toBeNull();
    expect(screen.getByRole("button", { name: /Смотреть/ })).toBeTruthy(); // paused
  }, 12000);
});

describe("App — stale saved lesson from an older version does not break the pause", () => {
  it("ignores v1 storage (old 0:45 overlay question, already answered) and loads the board defaults", () => {
    const stale = {
      chapters: DEFAULT_CHAPTERS,
      interactions: DEFAULT_INTERACTIONS.map((i) =>
        i.id === "q-case" && i.type === "question" ? { ...i, time: 45, inlineBoard: undefined } : i,
      ),
    };
    localStorage.setItem("slovo-lesson-v1", JSON.stringify(stale));
    sessionStorage.setItem("slovo-answers-v1", JSON.stringify({ "q-case": { correct: true, attempts: 1 } }));

    const { container } = render(<App />);

    expect(localStorage.getItem("slovo-lesson-v1")).toBeNull();
    expect(container.querySelector('button[title="Вопрос · 0:45"]')).toBeNull();
    const marker = container.querySelector<HTMLButtonElement>('button[title="Вопрос · 0:44"]');
    expect(marker).toBeTruthy();
    fireEvent.click(marker!);
    expect(screen.getByRole("button", { name: "Проверить" })).toBeTruthy();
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
