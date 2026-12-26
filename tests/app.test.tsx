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
    // student-facing page: no site header/nav, no teacher mode, no demo footer note
    expect(screen.queryByText(/Режим преподавателя/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Курсы" })).toBeNull();
    expect(screen.queryByText(/Вы преподаватель/)).toBeNull();
    expect(screen.queryByText(/Демо-видео: иллюстрации/)).toBeNull();
    expect(screen.queryByText(/\.srt \/ \.vtt/)).toBeNull();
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

describe("App — natural playback pauses at the price question (q-price, 1:00)", () => {
  it("stops at 1:00 with the pop-up when played through from just before it", async () => {
    const { container } = render(<App />);
    // cue 16 «Пожалуйста! Приятного аппетита!» (57.0–60.2), word «аппетита» right before the 1:00 stop
    const row = container.querySelector<HTMLElement>('[data-cue="16"]')!;
    const word = [...row.querySelectorAll("span")].find(
      (el) => el.className.includes("group/w") && plain(el.textContent).includes("аппетита"),
    )!;
    fireEvent.click(word); // seek + play just before 1:00 — the exercise must stop the player
    await vi.waitFor(
      () => {
        expect(screen.getByRole("dialog", { name: "Вопрос" })).toBeTruthy();
      },
      { timeout: 8000 },
    );
    expect(screen.getByRole("button", { name: /Смотреть/ })).toBeTruthy(); // paused
  }, 12000);
});

describe("App — saved lesson from an older layout is reconciled on load", () => {
  const OLD_TIMES: Record<string, number> = { "q-thanks": 76, "q-price": 82, "q-order": 105.6 };
  const poisoned = () => ({
    chapters: DEFAULT_CHAPTERS.map((c) => (c.id === "ch4" ? { ...c, time: 56.6 } : c)),
    interactions: [
      ...DEFAULT_INTERACTIONS.map((i) => (i.id in OLD_TIMES ? { ...i, time: OLD_TIMES[i.id] } : i)),
      { id: "q-case", type: "question", time: 44.5, kind: "multi", inlineBoard: true, prompt: "Старое упражнение" },
    ],
  });

  it("strips q-case under any key version and restores current question times (v2–v6)", () => {
    for (const v of [2, 3, 4, 5, 6]) localStorage.setItem(`slovo-lesson-v${v}`, JSON.stringify(poisoned()));
    sessionStorage.setItem("slovo-answers-v6", JSON.stringify({ "q-price": { correct: true, attempts: 1 } }));

    const { container } = render(<App />);

    for (const v of [2, 3, 4, 5]) expect(localStorage.getItem(`slovo-lesson-v${v}`)).toBeNull();
    expect(container.querySelector('button[title="Вопрос · 0:44"]')).toBeNull();
    expect(container.querySelector('button[title="Вопрос · 1:22"]')).toBeNull(); // old q-price time
    expect(container.querySelector('button[title="Вопрос · 1:00"]')).toBeTruthy(); // reconciled to current layout
    const markers = container.querySelectorAll<HTMLButtonElement>('button[title^="Вопрос ·"]');
    expect(markers.length).toBe(3);
    fireEvent.click(markers[0]);
    expect(screen.getByRole("dialog", { name: "Вопрос" })).toBeTruthy();
  });

  it("poisoned storage cannot suppress the 1:00 stop: old layout + legacy answer are discarded", async () => {
    localStorage.setItem("slovo-lesson-v6", JSON.stringify(poisoned()));
    sessionStorage.setItem("slovo-answers-v6", JSON.stringify({ "q-price": { correct: true, attempts: 1 } }));

    const { container } = render(<App />);
    expect(container.querySelector('button[title="Вопрос · 1:00"]')).toBeTruthy();

    // cue 16 «Пожа́луйста! Прия́тного аппети́та!» — «аппетита» ~0:59, just before the 1:00 stop
    // (starting earlier would first hit the unanswered q-thanks stop at 0:54)
    const row = container.querySelector<HTMLElement>('[data-cue="16"]')!;
    const word = [...row.querySelectorAll("span")].find(
      (el) => el.className.includes("group/w") && plain(el.textContent).includes("аппетита"),
    )!;
    fireEvent.click(word);
    await vi.waitFor(
      () => {
        expect(screen.getByRole("dialog", { name: "Вопрос" })).toBeTruthy();
      },
      { timeout: 10000 },
    );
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

describe("App — video file source and uploaded subtitles", () => {
  it("has no Okko button and falls back to the demo lesson for a saved okko source", () => {
    localStorage.setItem(
      "slovo-source-v1",
      JSON.stringify({ kind: "okko", name: "Okko", url: "https://okko.example/embed/123" }),
    );
    const { container } = render(<App />);
    expect(screen.queryByRole("button", { name: "Okko" })).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByRole("button", { name: /Демо «В кафе»/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Видеофайл" })).toBeTruthy();
  });

  it("switches to a video file by URL and offers subtitle connection", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Видеофайл" }));
    expect(screen.getByRole("button", { name: /Выбрать видеофайл/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Подключить субтитры/ })).toBeTruthy();
    const input = screen.getByPlaceholderText(/вставьте URL видеофайла/);
    fireEvent.change(input, { target: { value: "https://example.com/lesson.mp4" } });
    fireEvent.blur(input);
    const video = container.querySelector<HTMLVideoElement>("video");
    expect(video?.getAttribute("src")).toBe("https://example.com/lesson.mp4");
  });

  it("studies uploaded .srt subtitles and highlights the spoken word in video mode", async () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Видеофайл" }));
    const srt =
      "1\n00:00:01,000 --> 00:00:05,000\nПривет мир это тест\n\n2\n00:00:06,000 --> 00:00:09,000\nВторой cue текст\n";
    const file = new File([srt], "lesson.ru.srt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("Файл субтитров"), { target: { files: [file] } });
    expect((await screen.findAllByText(/2 реплик/)).length).toBeGreaterThan(0);

    // transcript now shows the uploaded cues instead of the demo dialogue
    const row = container.querySelector<HTMLElement>('[data-cue="0"]')!;
    expect(row, "uploaded cue row").toBeTruthy();
    expect(plain(row.textContent)).toContain("Привет");
    const word = [...row.querySelectorAll("span")].find(
      (s) => s.className.includes("group/w") && plain(s.textContent).startsWith("мир"),
    )!;
    expect(word, "word «мир»").toBeTruthy();
    fireEvent.click(word); // seek to the word — it becomes the highlighted spoken word
    expect(container.querySelectorAll(".bg-amber-300").length).toBeGreaterThan(0);
  });
});
