import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

describe("App — pop-up question pauses the video until answered (0:45)", () => {
  it("opens the «Я хочу́ …» question from the timeline marker and accepts кофе + ча́ю", () => {
    const { container } = render(<App />);

    const marker = container.querySelector<HTMLButtonElement>('button[title="Вопрос · 0:45"]');
    expect(marker, "timeline marker for the 0:45 question").toBeTruthy();
    fireEvent.click(marker!);

    const dialog = screen.getByRole("dialog", { name: "Вопрос" });
    expect(plain(dialog.textContent)).toContain("Какой падеж нужен?");
    expect(plain(dialog.textContent)).toContain("Я хочу");

    const option = (word: string) =>
      within(dialog)
        .getAllByRole("button")
        .find((b) => plain(b.textContent).replace(/^[A-Z✓●]/, "").trim() === word)!;
    // multi-select: «кофе» (indeclinable) and «чаю» (some tea) are both correct
    fireEvent.click(option("кофе"));
    fireEvent.click(option("чаю"));

    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));

    expect(plain(dialog.textContent)).toContain("Правильно!");
    expect(plain(dialog.textContent)).toContain("не склоняется");

    fireEvent.click(screen.getByRole("button", { name: /Продолжить/ }));
    expect(screen.queryByRole("dialog", { name: "Вопрос" })).toBeNull();
  });

  it("rejects the wrong set (кофея) but lets the student retry", () => {
    const { container } = render(<App />);
    fireEvent.click(container.querySelector<HTMLButtonElement>('button[title="Вопрос · 0:45"]')!);

    const dialog = screen.getByRole("dialog", { name: "Вопрос" });
    const option = (word: string) =>
      within(dialog)
        .getAllByRole("button")
        .find((b) => plain(b.textContent).replace(/^[A-Z✓●]/, "").trim() === word)!;

    fireEvent.click(option("кофея"));
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(plain(dialog.textContent)).toContain("Не совсем");
    expect(plain(dialog.textContent)).toContain("формы нет");

    fireEvent.click(screen.getByRole("button", { name: "Ещё раз" }));
    fireEvent.click(option("кофе"));
    fireEvent.click(option("чаю"));
    fireEvent.click(screen.getByRole("button", { name: "Проверить" }));
    expect(plain(dialog.textContent)).toContain("Правильно!");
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
