import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnswerRecord,
  ButtonItem,
  Chapter,
  HintItem,
  Interaction,
  InteractionType,
  LessonData,
  LinkAction,
  PointerItem,
  QuestionItem,
  ResourceId,
  Settings,
  Source,
  SpeakerView,
  Track,
  VocabEntry,
} from './types';
import { BUILTIN_TRACKS, DEFAULT_CHAPTERS, DEFAULT_INTERACTIONS, DEMO_DURATION, LESSON_META, SCENES, SPEAKERS, makeItem } from './data/lesson';
import { usePlayer } from './hooks/usePlayer';
import { alignTrack, findWord, timeWords } from './lib/subtitles';
import { cueAudioUrl, findCueAudioForText } from './lib/cueAudio';
import { download, loadJSON, saveJSON } from './lib/storage';
import { clamp, fmt, stripStress, uid } from './lib/text';
import { DemoScene, sceneTransformAt } from './components/DemoScene';
import { ButtonLayer, HintLayer, PointerLayer, SubtitleOverlay } from './components/Overlays';
import { Controls } from './components/Controls';
import { QuestionOverlay } from './components/QuestionOverlay';
import { ResultsOverlay } from './components/ResultsOverlay';
import { ResourceModal } from './components/Resources';
import { Transcript } from './components/Transcript';
import { ChaptersCard, ProgressCard, VocabCard } from './components/Sidebar';
import { SubtitleManager } from './components/SubtitleManager';
import { Editor } from './components/Editor';
import { FeaturesSection, Footer, Header, LessonHeader, StartOverlay, TeacherHint } from './components/Page';

/* Storage keys are versioned: bump `lesson` + `answers` whenever the built-in
   lesson structure changes (e.g. q-case became an inline board question at
   0:44). Otherwise a returning student's browser keeps the OLD saved lesson
   and OLD answers — and the player would not pause on the exercise. */
const LS = {
  lesson: 'slovo-lesson-v2',
  tracks: 'slovo-tracks-v1',
  settings: 'slovo-settings-v1',
  answers: 'slovo-answers-v2',
  stars: 'slovo-stars-v1',
};

const DEFAULT_SETTINGS: Settings = {
  showRu: true,
  showTr: true,
  trIds: ['en'],
  mainTrackId: 'ru',
  stress: 'mark',
  subSize: 'md',
  noSkip: false,
  autoScroll: true,
  showTrTranscript: true,
};

/** RU dialogue cues with word timings — searched by 🔊 buttons for recorded segments. */
const RU_TIMED_CUES = BUILTIN_TRACKS[0].cues.map(timeWords);

const PALETTE = ['#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#14b8a6'];
const IDENTITY = { s: 1, x: 0, y: 0 };
const TYPE_LABEL: Record<InteractionType | 'chapter', string> = { question: 'вопрос', hint: 'подсказка', pointer: 'указатель', button: 'кнопка', chapter: 'глава' };

export default function App() {
  /* ---------------- state ---------------- */
  const [data, setData] = useState<LessonData>(() => {
    const saved = loadJSON<LessonData>(LS.lesson);
    return saved && Array.isArray(saved.chapters) && Array.isArray(saved.interactions) && saved.chapters.length
      ? saved
      : { chapters: DEFAULT_CHAPTERS, interactions: DEFAULT_INTERACTIONS };
  });
  const [uploaded, setUploaded] = useState<Track[]>(() => loadJSON<Track[]>(LS.tracks) ?? []);
  const [settings, setSettingsState] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...(loadJSON<Partial<Settings>>(LS.settings) ?? {}) }));
  const setSettings = useCallback((fn: (s: Settings) => Settings) => setSettingsState(fn), []);
  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>(() => loadJSON<Record<string, AnswerRecord>>(LS.answers, true) ?? {});
  const [stars, setStars] = useState<string[]>(() => loadJSON<string[]>(LS.stars) ?? []);
  const [source, setSource] = useState<Source>({ kind: 'demo' });
  const [teacher, setTeacher] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeQId, setActiveQId] = useState<string | null>(null);
  /* inline grammar-board question (q-case): player waits on the board itself */
  const [boardAsking, setBoardAsking] = useState(false);
  const [boardSel, setBoardSel] = useState<string[]>([]);
  const [boardChecked, setBoardChecked] = useState<boolean | null>(null);
  const [modal, setModal] = useState<{ resource: ResourceId; highlight?: string } | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [subsOpen, setSubsOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [loopCueId, setLoopCueId] = useState<string | null>(null);
  const [seekGen, setSeekGen] = useState(0);
  const [isFs, setIsFs] = useState(false);
  const [maxWatched, setMaxWatched] = useState(0);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    localStorage.removeItem('slovo-lesson-v1');
    sessionStorage.removeItem('slovo-answers-v1');
  }, []);
  useEffect(() => saveJSON(LS.lesson, data), [data]);
  useEffect(() => saveJSON(LS.tracks, uploaded), [uploaded]);
  useEffect(() => saveJSON(LS.settings, settings), [settings]);
  useEffect(() => saveJSON(LS.answers, answers, true), [answers]);
  useEffect(() => saveJSON(LS.stars, stars), [stars]);

  const toastTimer = useRef<number | undefined>(undefined);
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 3400);
  }, []);

  /* ---------------- tracks ---------------- */
  const tracks = useMemo(() => [...BUILTIN_TRACKS, ...uploaded], [uploaded]);
  const mainTrack = tracks.find((t) => t.id === settings.mainTrackId) ?? tracks[0];
  const cues = useMemo(() => mainTrack.cues.map(timeWords), [mainTrack]);
  const trackOptions = useMemo(() => tracks.filter((t) => t.id !== mainTrack.id), [tracks, mainTrack]);
  const trTracks = useMemo(
    () => settings.trIds.map((id) => trackOptions.find((t) => t.id === id)).filter((t): t is Track => !!t),
    [settings.trIds, trackOptions],
  );
  const trCols = useMemo(() => trTracks.map((t) => ({ id: t.id, lang: t.lang, label: t.label, texts: alignTrack(mainTrack.cues, t.cues) })), [trTracks, mainTrack]);
  const langs = useMemo(() => {
    const l = Array.from(new Set(trTracks.map((t) => t.lang)));
    return l.length ? l : ['en'];
  }, [trTracks]);

  /* ---------------- interactions ---------------- */
  const questions = useMemo(
    () => data.interactions.filter((i): i is QuestionItem => i.type === 'question').sort((a, b) => a.time - b.time),
    [data.interactions],
  );
  const hints = useMemo(() => data.interactions.filter((i): i is HintItem => i.type === 'hint'), [data.interactions]);
  const pointers = useMemo(() => data.interactions.filter((i): i is PointerItem => i.type === 'pointer'), [data.interactions]);
  const buttons = useMemo(() => data.interactions.filter((i): i is ButtonItem => i.type === 'button'), [data.interactions]);
  const vocab = useMemo<VocabEntry[]>(
    () =>
      data.interactions
        .flatMap((i): VocabEntry[] =>
          i.type === 'hint'
            ? [{ id: i.id, word: i.word, transcription: i.transcription, tr: i.tr, time: i.time, emoji: i.emoji }]
            : i.type === 'pointer'
              ? [{ id: i.id, word: i.label, tr: i.tr, time: i.time, emoji: '📍' }]
              : [],
        )
        .sort((a, b) => a.time - b.time),
    [data.interactions],
  );

  /* ---------------- player engine ---------------- */
  const videoRef = useRef<HTMLVideoElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const questionsRef = useRef(questions);
  questionsRef.current = questions;
  const activeQRef = useRef<string | null>(activeQId);
  activeQRef.current = activeQId;

  const getStops = useCallback(() => questionsRef.current.filter((q) => !answersRef.current[q.id]).map((q) => q.time), []);
  const onStop = useCallback((t: number) => {
    const q = questionsRef.current.find((x) => Math.abs(x.time - t) < 0.05 && !answersRef.current[x.id]);
    if (!q) return;
    setActiveQId(q.id);
    if (q.inlineBoard) {
      setBoardSel([]);
      setBoardChecked(null);
      setBoardAsking(true);
    }
  }, []);
  const onEnded = useCallback(() => setShowResults(true), []);

  const player = usePlayer({
    kind: source.kind,
    sourceKey: source.kind === 'video' ? source.url : 'demo',
    demoDuration: DEMO_DURATION,
    videoRef,
    getStops,
    onStop,
    onEnded,
  });
  const { time, duration, playing, play, pause, seek: rawSeek, timeRef, playingRef } = player;

  const activeCue = useMemo(() => cues.findIndex((c) => time >= c.start && time < c.end), [cues, time]);
  const activeWord = activeCue >= 0 ? findWord(cues[activeCue].words, time) : -1;

  useEffect(() => {
    if (time > maxWatched + 0.75 || (duration > 0 && time >= duration - 0.1 && time > maxWatched)) setMaxWatched(time);
  }, [time, maxWatched, duration]);

  /* ---------------- navigation ---------------- */
  const seek = useCallback(
    (t: number, opts: { play?: boolean } = {}) => {
      if (activeQRef.current) {
        if (!teacher) {
          toast('Сначала ответьте на вопрос ✋');
          return;
        }
        setActiveQId(null);
        activeQRef.current = null;
        setBoardAsking(false);
      }
      const cur = timeRef.current;
      if (settings.noSkip && !teacher) {
        const block = questionsRef.current.find((q) => !answersRef.current[q.id] && q.time > cur + 1e-3 && q.time < t - 1e-3);
        if (block) {
          pause();
          rawSeek(block.time);
          setSeekGen((g) => g + 1);
          setActiveQId(block.id);
          if (block.inlineBoard) {
            setBoardSel([]);
            setBoardChecked(null);
            setBoardAsking(true);
          }
          toast('Перемотка через вопросы запрещена — сначала ответьте');
          return;
        }
      }
      rawSeek(t);
      setSeekGen((g) => g + 1);
      setShowResults(false);
      if (loopCueId) {
        const c = cues.find((x) => x.id === loopCueId);
        if (c && (t < c.start - 0.1 || t > c.end)) setLoopCueId(null);
      }
      if (opts.play) play();
    },
    [teacher, toast, timeRef, settings.noSkip, pause, rawSeek, loopCueId, cues, play],
  );
  const seekPlay = useCallback((t: number) => seek(t, { play: true }), [seek]);

  const togglePlay = useCallback(() => {
    if (activeQRef.current) {
      if (!teacher) {
        toast('Ответьте на вопрос, чтобы продолжить ✋');
        return;
      }
      setActiveQId(null);
      activeQRef.current = null;
      setBoardAsking(false);
    }
    setShowResults(false);
    setMenu(null);
    if (playingRef.current) pause();
    else {
      play();
    }
  }, [teacher, toast, playingRef, pause, play]);

  const cueIndexAt = useCallback(
    (t: number) => {
      let idx = -1;
      for (let i = 0; i < cues.length; i++) if (cues[i].start <= t + 1e-3) idx = i;
      return idx;
    },
    [cues],
  );
  const repeatPhrase = useCallback(() => {
    const t = timeRef.current;
    let idx = cueIndexAt(t);
    if (idx > 0 && t - cues[idx].start < 0.5) idx -= 1;
    if (idx >= 0) seek(cues[idx].start, { play: true });
  }, [timeRef, cueIndexAt, cues, seek]);
  const prevCue = () => {
    const t = timeRef.current;
    let idx = cueIndexAt(t);
    if (idx >= 0 && t - cues[idx].start < 1) idx -= 1;
    if (idx >= 0) seek(cues[idx].start, { play: true });
  };
  const nextCue = () => {
    const idx = cueIndexAt(timeRef.current);
    if (idx + 1 < cues.length) seek(cues[idx + 1].start, { play: true });
  };
  const chapterIdx = (t: number) => {
    let i = 0;
    data.chapters.forEach((c, j) => {
      if (t >= c.time) i = j;
    });
    return i;
  };
  const prevChapter = () => {
    const t = timeRef.current;
    const i = chapterIdx(t);
    const ch = data.chapters[i];
    if (!ch) return;
    seek(t - ch.time > 2 || i === 0 ? ch.time : data.chapters[i - 1].time);
  };
  const nextChapter = () => {
    const i = chapterIdx(timeRef.current);
    if (i < data.chapters.length - 1) seek(data.chapters[i + 1].time);
  };
  const chapterTitle = data.chapters[chapterIdx(time)]?.title ?? '';

  /* loop one phrase */
  useEffect(() => {
    if (!loopCueId || !playing) return;
    const c = cues.find((x) => x.id === loopCueId);
    if (c && time >= c.end - 0.03) {
      rawSeek(c.start);
      setSeekGen((g) => g + 1);
    }
  }, [time, loopCueId, playing, cues, rawSeek]);
  const toggleLoop = useCallback(
    (id: string | null) => {
      if (id && activeQRef.current && !teacher) {
        toast('Сначала ответьте на вопрос ✋');
        return;
      }
      const c = id ? cues.find((x) => x.id === id) : undefined;
      if (c) seek(c.start, { play: true });
      setLoopCueId(id);
      if (id) toast('🔁 Фраза повторяется. Нажмите 🔁 ещё раз, чтобы выключить');
    },
    [cues, seek, teacher, toast],
  );

  /* ------------- recorded character voices for the demo lesson -------------
     Every dialogue line has a pre-recorded mp3 (src/assets/audio/<cueId>.mp3,
     narrator/Anna/Tom) played in sync with the player clock. */
  const cueAudioRef = useRef<HTMLAudioElement | null>(null);
  const cueAudioKeyRef = useRef('');
  const wordAudioRef = useRef<HTMLAudioElement | null>(null);
  const getCueAudio = useCallback(() => {
    if (!cueAudioRef.current) cueAudioRef.current = new Audio();
    return cueAudioRef.current;
  }, []);
  const stopCueAudio = useCallback(() => {
    const a = cueAudioRef.current;
    if (a) {
      try {
        a.pause();
      } catch {
        /* noop */
      }
    }
    cueAudioKeyRef.current = '';
  }, []);
  useEffect(() => {
    const a = cueAudioRef.current;
    if (a) {
      a.volume = player.muted ? 0 : player.volume;
      a.playbackRate = player.rate;
    }
  }, [player.muted, player.volume, player.rate]);

  useEffect(() => {
    const a = getCueAudio();
    if (source.kind !== 'demo' || !playing || activeCue < 0) {
      stopCueAudio();
      return;
    }
    const c = cues[activeCue];
    const url = mainTrack.id === 'ru' ? cueAudioUrl(c.id) : undefined;
    if (!url) {
      stopCueAudio();
      return;
    }
    const key = `${c.id}#${seekGen}`;
    const offset = clamp(timeRef.current - c.start, 0, Math.max(0, c.end - c.start - 0.05));
    const seekTo = (v: number) => {
      try {
        a.currentTime = v;
      } catch {
        /* noop */
      }
    };
    if (cueAudioKeyRef.current !== key) {
      cueAudioKeyRef.current = key;
      a.src = url;
      if (a.readyState >= 1) seekTo(offset);
      else {
        const onMeta = () => {
          seekTo(offset);
          a.removeEventListener('loadedmetadata', onMeta);
        };
        a.addEventListener('loadedmetadata', onMeta);
      }
    } else if (a.paused) {
      seekTo(offset);
    }
    a.volume = player.muted ? 0 : player.volume;
    a.playbackRate = player.rate;
    try {
      const pr = a.play();
      if (pr && typeof pr.catch === 'function') pr.catch(() => {});
    } catch {
      /* autoplay restrictions / jsdom — subtitles carry on silently */
    }
  }, [source.kind, playing, activeCue, seekGen, cues, mainTrack.id, player.muted, player.rate, player.volume, timeRef, getCueAudio, stopCueAudio]);

  /* 🔊 buttons: pronounce a word with the character's recorded voice
     (the dialogue segment containing it) instead of browser TTS. */
  const speakWord = useCallback(
    (text: string) => {
      const hit = findCueAudioForText(text, RU_TIMED_CUES);
      if (!hit) {
        toast('🔊 Эта фраза не входит в диалог урока — записи нет');
        return;
      }
      if (playingRef.current) pause();
      if (!wordAudioRef.current) wordAudioRef.current = new Audio();
      const a = wordAudioRef.current;
      a.src = hit.url;
      a.volume = player.muted ? 0 : player.volume;
      a.playbackRate = Math.min(1.25, Math.max(0.6, player.rate * 0.9));
      const startAt = Math.max(0, hit.offset - 0.05);
      const seekTo = () => {
        try {
          a.currentTime = startAt;
        } catch {
          /* noop */
        }
      };
      if (a.readyState >= 1) seekTo();
      else {
        const onMeta = () => {
          seekTo();
          a.removeEventListener('loadedmetadata', onMeta);
        };
        a.addEventListener('loadedmetadata', onMeta);
      }
      try {
        const pr = a.play();
        if (pr && typeof pr.catch === 'function') pr.catch(() => {});
      } catch {
        /* noop */
      }
    },
    [toast, pause, playingRef, player.muted, player.volume, player.rate],
  );

  /* ---------------- buttons, links & resources ---------------- */
  const wasPlayingRef = useRef(false);
  const runAction = useCallback(
    (a: LinkAction) => {
      if (a.kind === 'seek') {
        seek(a.time, { play: true });
        return;
      }
      if (a.kind === 'url') {
        if (!a.url || a.url.startsWith('#')) {
          toast('Демо: здесь откроется следующий урок «В магазине» 🛒');
          return;
        }
        window.open(a.url, '_blank', 'noopener,noreferrer');
        return;
      }
      wasPlayingRef.current = playingRef.current;
      pause();
      setModal({ resource: a.resource, highlight: a.highlight });
    },
    [seek, toast, playingRef, pause],
  );
  const closeModal = useCallback(() => {
    setModal(null);
    if (wasPlayingRef.current && !activeQRef.current) play();
    wasPlayingRef.current = false;
  }, [play]);

  /* ---------------- questions ---------------- */
  const activeQ = activeQId && !boardAsking ? (questions.find((q) => q.id === activeQId) ?? null) : null;
  const boardQ = questions.find((q) => q.inlineBoard) ?? null;
  const toggleBoardOption = useCallback(
    (word: string) => {
      if (boardChecked !== null || !boardQ) return;
      const opt = boardQ.options?.find((o) => stripStress(o.text).trim() === word);
      if (!opt) return;
      setBoardSel((sel) => (sel.includes(opt.id) ? sel.filter((x) => x !== opt.id) : [...sel, opt.id]));
    },
    [boardChecked, boardQ],
  );
  const checkBoard = useCallback(() => {
    if (!boardQ || !boardSel.length) return;
    const correct = (boardQ.options ?? []).filter((o) => o.correct).map((o) => o.id).sort();
    const sel = [...boardSel].sort();
    const ok = correct.length === sel.length && sel.every((id, i) => id === correct[i]);
    setBoardChecked(ok);
    setAnswers((a) => ({ ...a, [boardQ.id]: { correct: ok, attempts: (a[boardQ.id]?.attempts ?? 0) + 1 } }));
  }, [boardQ, boardSel]);
  const retryBoard = useCallback(() => {
    setBoardChecked(null);
    setBoardSel([]);
  }, []);
  const continueBoard = useCallback(() => {
    setBoardAsking(false);
    setActiveQId(null);
    activeQRef.current = null;
    play();
  }, [play]);
  const boardSelectedTexts = boardQ
    ? boardSel.map((id) => boardQ.options?.find((o) => o.id === id)?.text).filter((t): t is string => !!t)
    : [];
  const onAnswer = useCallback((ok: boolean) => {
    const id = activeQRef.current;
    if (!id) return;
    setAnswers((a) => ({ ...a, [id]: { correct: ok, attempts: (a[id]?.attempts ?? 0) + 1 } }));
  }, []);
  const closeQuestionAndPlay = useCallback(() => {
    setActiveQId(null);
    activeQRef.current = null;
    setBoardAsking(false);
    play();
  }, [play]);
  const onRewatch = useCallback(() => {
    const q = questionsRef.current.find((x) => x.id === activeQRef.current);
    setActiveQId(null);
    activeQRef.current = null;
    setBoardAsking(false);
    if (q) {
      rawSeek(Math.max(0, q.time - 10));
      setSeekGen((g) => g + 1);
    }
    play();
  }, [rawSeek, play]);
  const openQuestion = useCallback(
    (q: QuestionItem, scroll = false) => {
      if (duration > 0 && q.time > duration) {
        toast('Этот вопрос находится за пределами видео');
        return;
      }
      pause();
      setShowResults(false);
      rawSeek(q.time);
      setSeekGen((g) => g + 1);
      setActiveQId(q.id);
      if (q.inlineBoard) {
        setBoardSel([]);
        setBoardChecked(null);
        setBoardAsking(true);
      }
      if (scroll) rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    [duration, toast, pause, rawSeek],
  );
  const replay = useCallback(() => {
    setShowResults(false);
    setActiveQId(null);
    rawSeek(0);
    setSeekGen((g) => g + 1);
    play();
  }, [rawSeek, play]);

  /* ---------------- fullscreen, idle controls, keyboard ---------------- */
  useEffect(() => {
    const h = () => setIsFs(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    const el = rootRef.current;
    if (!el || typeof el.requestFullscreen !== 'function') {
      toast('Полноэкранный режим недоступен');
      return;
    }
    el.requestFullscreen().catch(() => toast('Полноэкранный режим недоступен'));
  }, [toast]);

  const idleTimer = useRef<number | undefined>(undefined);
  const poke = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2800);
  }, []);
  const controlsVisible = !playing || !idle || menu !== null;

  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
    if (modal || subsOpen || activeQId || e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.code) {
      case 'Space':
      case 'KeyK':
        e.preventDefault();
        togglePlay();
        poke();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        seek(timeRef.current - 5);
        break;
      case 'ArrowRight':
        e.preventDefault();
        seek(timeRef.current + 5);
        break;
      case 'KeyR':
        repeatPhrase();
        break;
      case 'KeyJ':
        prevCue();
        break;
      case 'KeyL':
        nextCue();
        break;
      case 'KeyC':
        setSettings((s) => ({ ...s, showRu: !s.showRu }));
        break;
      case 'KeyT':
        setSettings((s) => ({ ...s, showTr: !s.showTr }));
        break;
      case 'KeyF':
        toggleFs();
        break;
      case 'KeyM':
        player.setMuted(!player.muted);
        break;
      default:
        break;
    }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  /* ---------------- editor mutations ---------------- */
  const updateItem = useCallback(
    (id: string, patch: Record<string, unknown>) =>
      setData((d) => ({ ...d, interactions: d.interactions.map((i) => (i.id === id ? ({ ...i, ...patch } as Interaction) : i)) })),
    [],
  );
  const updateChapter = useCallback(
    (id: string, patch: Partial<Chapter>) =>
      setData((d) => ({ ...d, chapters: d.chapters.map((c) => (c.id === id ? { ...c, ...patch } : c)).sort((a, b) => a.time - b.time) })),
    [],
  );
  const moveItem = useCallback((id: string, x: number, y: number) => updateItem(id, { x, y }), [updateItem]);
  const addItem = useCallback(
    (type: InteractionType | 'chapter') => {
      const t = Math.round(timeRef.current * 10) / 10;
      pause();
      if (type === 'chapter') {
        const c: Chapter = { id: uid('ch'), time: t, title: 'Но́вая глава́', tr: { en: 'New chapter', zh: '新章节' } };
        setData((d) => ({ ...d, chapters: [...d.chapters, c].sort((a, b) => a.time - b.time) }));
        setSelectedId(c.id);
      } else {
        const item = makeItem(type, t);
        setData((d) => ({ ...d, interactions: [...d.interactions, item] }));
        setSelectedId(item.id);
      }
      toast(`Добавлено: ${TYPE_LABEL[type]} на ${fmt(t)}`);
    },
    [timeRef, pause, toast],
  );
  const deleteItem = useCallback((id: string) => {
    setData((d) => ({
      chapters: d.chapters.length > 1 ? d.chapters.filter((c) => c.id !== id) : d.chapters,
      interactions: d.interactions.filter((i) => i.id !== id),
    }));
    setSelectedId(null);
  }, []);
  const duplicateItem = useCallback(
    (id: string) => {
      const it = data.interactions.find((i) => i.id === id);
      if (!it) return;
      const copy = { ...(JSON.parse(JSON.stringify(it)) as Interaction), id: uid(it.type), time: Math.min((duration || DEMO_DURATION) - 1, it.time + 1) } as Interaction;
      setData((d) => ({ ...d, interactions: [...d.interactions, copy] }));
      setSelectedId(copy.id);
    },
    [data.interactions, duration],
  );
  const exportJSON = () =>
    download(
      'urok-v-kafe.json',
      JSON.stringify({ format: 'slovo-interactive-video', version: 1, meta: LESSON_META, chapters: data.chapters, interactions: data.interactions, tracks: uploaded }, null, 2),
      'application/json',
    );
  const importJSON = async (f: File) => {
    try {
      const obj = JSON.parse(await f.text());
      if (!Array.isArray(obj.chapters) || !Array.isArray(obj.interactions) || !obj.chapters.length) throw new Error('bad');
      setData({ chapters: [...(obj.chapters as Chapter[])].sort((a, b) => a.time - b.time), interactions: obj.interactions as Interaction[] });
      if (Array.isArray(obj.tracks)) setUploaded(obj.tracks as Track[]);
      setSelectedId(null);
      toast('Урок импортирован ✓');
    } catch {
      toast('Не удалось прочитать JSON урока');
    }
  };
  const resetDemo = () => {
    setData({ chapters: DEFAULT_CHAPTERS, interactions: DEFAULT_INTERACTIONS });
    setSelectedId(null);
    toast('Демо-урок восстановлен');
  };

  /* ---------------- video source ---------------- */
  const blobRef = useRef<string | null>(null);
  const releaseBlob = () => {
    if (blobRef.current) {
      URL.revokeObjectURL(blobRef.current);
      blobRef.current = null;
    }
  };
  const setVideo = (url: string, name: string) => {
    releaseBlob();
    if (url.startsWith('blob:')) blobRef.current = url;
    stopCueAudio();
    setActiveQId(null);
    setShowResults(false);
    setMaxWatched(0);
    setLoopCueId(null);
    setSource({ kind: 'video', url, name });
    toast(`Видео загружено: ${name}. Переставьте интерактивные элементы на таймлайне.`);
  };
  const backToDemo = () => {
    stopCueAudio();
    releaseBlob();
    setActiveQId(null);
    setShowResults(false);
    setMaxWatched(0);
    setLoopCueId(null);
    setSource({ kind: 'demo' });
  };

  /* ---------------- subtitle tracks ---------------- */
  const toggleTr = useCallback(
    (id: string) =>
      setSettings((s) => ({ ...s, showTr: true, trIds: s.trIds.includes(id) ? s.trIds.filter((x) => x !== id) : [...s.trIds, id].slice(-2) })),
    [setSettings],
  );
  const addTracks = (list: Track[], makeMain: boolean) => {
    setUploaded((u) => [...u, ...list]);
    const ru = makeMain ? list.find((t) => t.lang === 'ru') : undefined;
    const others = list.filter((t) => t !== ru);
    setSettings((s) => ({
      ...s,
      mainTrackId: ru ? ru.id : s.mainTrackId,
      showTr: others.length ? true : s.showTr,
      trIds: others.length ? Array.from(new Set([...others.map((t) => t.id), ...s.trIds])).slice(0, 2) : s.trIds,
    }));
    toast(`Загружено: ${list.map((t) => `${t.label} — ${t.cues.length} фраз`).join(', ')}`);
  };
  const deleteTrack = (id: string) => {
    setUploaded((u) => u.filter((t) => t.id !== id));
    setSettings((s) => ({ ...s, mainTrackId: s.mainTrackId === id ? 'ru' : s.mainTrackId, trIds: s.trIds.filter((x) => x !== id) }));
  };
  const updateTrack = (id: string, patch: Partial<Track>) => setUploaded((u) => u.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  const setMainTrack = (id: string) => setSettings((s) => ({ ...s, mainTrackId: id, trIds: s.trIds.filter((x) => x !== id) }));
  const openSubs = useCallback(() => {
    setSubsOpen(true);
    setMenu(null);
  }, []);

  const speakerOf = useCallback((id?: string): SpeakerView | undefined => {
    if (!id) return undefined;
    const lower = id.toLowerCase();
    const sp = SPEAKERS[id] ?? Object.values(SPEAKERS).find((s) => Object.values(s.names).some((n) => stripStress(n).toLowerCase() === lower));
    if (sp) {
      const name = stripStress(sp.names.ru);
      return { name, color: sp.color, light: sp.light, initial: name[0] };
    }
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const c = PALETTE[h % PALETTE.length];
    return { name: id, color: c, light: c, initial: id[0]?.toUpperCase() ?? '?' };
  }, []);
  const speakerName = useCallback((id: string | undefined, lang: string) => {
    if (!id) return undefined;
    const sp = SPEAKERS[id];
    return sp ? stripStress(sp.names[lang] ?? sp.names.en) : id;
  }, []);

  const toggleStar = useCallback((id: string) => setStars((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])), []);
  const setShowTrTranscript = useCallback((v: boolean) => setSettings((s) => ({ ...s, showTrTranscript: v })), [setSettings]);
  const setAutoScroll = useCallback((v: boolean) => setSettings((s) => ({ ...s, autoScroll: v })), [setSettings]);
  const cueTextAt = useCallback((t: number) => cues.find((c) => t >= c.start && t < c.end)?.text, [cues]);
  const showAt = (t: number) => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    seek(t, { play: true });
  };
  const seekFromSide = (t: number) => {
    seek(t, { play: true });
  };

  /* ---------------- derived view data ---------------- */
  const inWin = (i: { id: string; time: number; duration: number }) => (time >= i.time && time < i.time + i.duration) || (teacher && selectedId === i.id);
  const kb = source.kind === 'demo' ? sceneTransformAt(SCENES, time) : IDENTITY;
  const subTr = activeCue >= 0 ? trCols.map((c) => ({ lang: c.lang, text: c.texts[activeCue] ?? '' })) : [];
  const watchedPct = Math.round(clamp(maxWatched / (duration || 1), 0, 1) * 100);
  const answeredCount = questions.filter((q) => answers[q.id]).length;
  const correctCount = questions.filter((q) => answers[q.id]?.correct).length;
  const qIndex = activeQ ? questions.findIndex((q) => q.id === activeQ.id) + 1 : 0;

  return (
    <div className="min-h-screen">
      <Header
        teacher={teacher}
        setTeacher={(v) => {
          setTeacher(v);
          if (!v) setSelectedId(null);
        }}
      />
      <main className="mx-auto max-w-[1400px] px-3 pb-10 sm:px-6">
        <LessonHeader
          watchedPct={watchedPct}
          answered={answeredCount}
          correct={correctCount}
          total={questions.length}
          duration={duration}
          trackOptions={trackOptions}
          trIds={settings.trIds}
          toggleTr={toggleTr}
          onOpenSubs={openSubs}
        />

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            {/* ---------- PLAYER ---------- */}
            <div
              ref={rootRef}
              className={`relative ${isFs ? 'flex items-center justify-center bg-black' : ''}`}
              onMouseMove={poke}
              onTouchStart={poke}
              onMouseLeave={() => {
                if (playingRef.current) setIdle(true);
              }}
            >
              <div
                ref={frameRef}
                className={`frame-cq relative aspect-video w-full select-none overflow-hidden bg-black ${
                  isFs ? 'max-h-screen max-w-[calc(100vh*16/9)]' : 'rounded-3xl shadow-2xl shadow-slate-900/25 ring-1 ring-black/10'
                } ${controlsVisible ? '' : 'cursor-none'}`}
              >
                {source.kind === 'demo' ? (
                  <DemoScene
                    scenes={SCENES}
                    time={time}
                    stress={settings.stress}
                    board={{
                      asking: boardAsking,
                      selectedTexts: boardSelectedTexts,
                      checked: boardChecked,
                      canSkip: teacher,
                      onToggle: toggleBoardOption,
                      onCheck: checkBoard,
                      onRetry: retryBoard,
                      onContinue: continueBoard,
                    }}
                  />
                ) : (
                  <video
                    ref={videoRef}
                    src={source.url}
                    playsInline
                    preload="metadata"
                    className="absolute inset-0 h-full w-full bg-black object-contain"
                    onError={() => toast('Не удалось загрузить видео. Нужен файл или прямая ссылка на MP4/WebM.')}
                  />
                )}
                <div
                  className="absolute inset-0"
                  onClick={() => {
                    if (menu) {
                      setMenu(null);
                      return;
                    }
                    togglePlay();
                  }}
                  onDoubleClick={toggleFs}
                />
                <PointerLayer
                  pointers={pointers.filter(inWin)}
                  kb={kb}
                  langs={langs}
                  stress={settings.stress}
                  onSpeak={speakWord}
                  editable={teacher}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onMove={moveItem}
                  frameRef={frameRef}
                />
                <ButtonLayer
                  buttons={buttons.filter(inWin)}
                  stress={settings.stress}
                  onAction={runAction}
                  editable={teacher}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onMove={moveItem}
                  frameRef={frameRef}
                />
                <HintLayer
                  hints={hints.filter(inWin)}
                  time={time}
                  langs={langs}
                  stress={settings.stress}
                  onSpeak={speakWord}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  editable={teacher}
                />
                <SubtitleOverlay
                  cue={activeCue >= 0 ? cues[activeCue] : null}
                  wordIdx={activeWord}
                  trTexts={subTr}
                  showRu={settings.showRu}
                  showTr={settings.showTr}
                  stress={settings.stress}
                  size={settings.subSize}
                  lifted={controlsVisible}
                  speaker={activeCue >= 0 ? speakerOf(cues[activeCue].speaker) : undefined}
                  onWord={seekPlay}
                />
                {teacher && (
                  <div className="pointer-events-none absolute left-1/2 top-[3.5%] -translate-x-1/2 rounded-full bg-indigo-600/90 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-white shadow-lg">
                    ✎ Режим редактора
                  </div>
                )}
                {time < 0.05 && !playing && !activeQ && <StartOverlay onPlay={togglePlay} duration={duration} questions={questions.length} />}
                {source.kind === 'video' && player.buffering && playing && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <span className="h-12 w-12 animate-spin rounded-full border-4 border-white/30 border-t-white" />
                  </div>
                )}
                <Controls
                  visible={controlsVisible}
                  time={time}
                  duration={duration}
                  playing={playing}
                  chapters={data.chapters}
                  markers={data.interactions}
                  answers={answers}
                  chapterTitle={chapterTitle}
                  rate={player.rate}
                  volume={player.volume}
                  muted={player.muted}
                  settings={settings}
                  setSettings={setSettings}
                  trackOptions={trackOptions}
                  fullscreen={isFs}
                  menu={menu}
                  setMenu={setMenu}
                  cueTextAt={cueTextAt}
                  on={{
                    toggle: togglePlay,
                    seek: (t) => seek(t),
                    repeat: repeatPhrase,
                    prev: prevChapter,
                    next: nextChapter,
                    rate: player.setRate,
                    volume: player.setVolume,
                    mute: player.setMuted,
                    fullscreen: toggleFs,
                    marker: (m) => {
                      if (m.type === 'question') openQuestion(m);
                      else seek(Math.max(0, m.time - 0.3), { play: true });
                    },
                    openSubs,
                  }}
                />
              </div>

              {activeQ && (
                <QuestionOverlay
                  key={activeQ.id}
                  q={activeQ}
                  index={qIndex}
                  total={questions.length}
                  langs={langs}
                  stress={settings.stress}
                  previous={answers[activeQ.id]}
                  canSkip={teacher}
                  onResult={onAnswer}
                  onContinue={closeQuestionAndPlay}
                  onSkip={closeQuestionAndPlay}
                  onRewatch={onRewatch}
                  onLink={runAction}
                  onSpeak={speakWord}
                />
              )}
              {showResults && !activeQ && (
                <ResultsOverlay
                  questions={questions}
                  answers={answers}
                  onReplay={replay}
                  onResetAnswers={() => {
                    setAnswers({});
                    replay();
                  }}
                  onClose={() => setShowResults(false)}
                  onJump={(q) => openQuestion(q)}
                />
              )}
              {modal && (
                <ResourceModal
                  resource={modal.resource}
                  highlight={modal.highlight}
                  stress={settings.stress}
                  onClose={closeModal}
                  onSpeak={speakWord}
                  vocab={{
                    items: vocab,
                    langs,
                    onSeek: (t) => {
                      setModal(null);
                      wasPlayingRef.current = false;
                      seekPlay(t);
                    },
                    starred: stars,
                    onStar: toggleStar,
                  }}
                />
              )}
              {subsOpen && (
                <SubtitleManager
                  duration={duration}
                  tracks={tracks}
                  mainTrackId={mainTrack.id}
                  trIds={settings.trIds}
                  onSetMain={setMainTrack}
                  onToggleTr={toggleTr}
                  onAdd={addTracks}
                  onDelete={deleteTrack}
                  onUpdate={updateTrack}
                  speakerName={speakerName}
                  toast={toast}
                  onClose={() => setSubsOpen(false)}
                />
              )}
              {toastMsg && (
                <div className="anim-fade-up pointer-events-none fixed left-1/2 top-20 z-[120] max-w-[92vw] -translate-x-1/2 rounded-2xl bg-slate-900/95 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-2xl ring-1 ring-white/10">
                  {toastMsg}
                </div>
              )}
            </div>

            {teacher ? (
              <Editor
                data={data}
                duration={duration}
                time={time}
                cues={cues}
                selectedId={selectedId}
                setSelectedId={setSelectedId}
                updateItem={updateItem}
                updateChapter={updateChapter}
                addItem={addItem}
                deleteItem={deleteItem}
                duplicateItem={duplicateItem}
                onSeek={(t) => seek(t)}
                onExport={exportJSON}
                onImport={importJSON}
                onReset={resetDemo}
                source={source}
                onLoadVideo={(f) => setVideo(URL.createObjectURL(f), f.name)}
                onLoadUrl={(u) => setVideo(u, u.split('/').pop()?.split('?')[0] || u)}
                onDemo={backToDemo}
              />
            ) : (
              <TeacherHint onEnable={() => setTeacher(true)} />
            )}

            <div className="h-[560px] sm:h-[520px]">
              <Transcript
                cues={cues}
                chapters={data.chapters}
                trCols={trCols}
                activeCue={activeCue}
                activeWord={activeWord}
                stress={settings.stress}
                showTr={settings.showTrTranscript}
                setShowTr={setShowTrTranscript}
                autoScroll={settings.autoScroll}
                setAutoScroll={setAutoScroll}
                speakerOf={speakerOf}
                langs={langs}
                onSeek={seekPlay}
                loopCueId={loopCueId}
                onLoop={toggleLoop}
                onOpenSubs={openSubs}
              />
            </div>
          </div>

          <aside className="space-y-5 lg:self-start">
            <ChaptersCard
              chapters={data.chapters}
              duration={duration}
              time={time}
              playing={playing}
              maxWatched={maxWatched}
              interactions={data.interactions}
              stress={settings.stress}
              langs={langs}
              onSeek={seekFromSide}
            />
            <ProgressCard
              questions={questions}
              answers={answers}
              watchedPct={watchedPct}
              onOpen={(q) => openQuestion(q, true)}
              onReset={() => {
                setAnswers({});
                toast('Ответы сброшены');
              }}
            />
            <VocabCard items={vocab} langs={langs} stress={settings.stress} onSpeak={speakWord} onSeek={seekFromSide} starred={stars} onStar={toggleStar} />
          </aside>
        </div>

        <FeaturesSection onShow={showAt} />
      </main>
      <Footer />
    </div>
  );
}
