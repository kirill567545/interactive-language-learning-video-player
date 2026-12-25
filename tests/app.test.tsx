import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "../src/App";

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
