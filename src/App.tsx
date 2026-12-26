import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnswerRecord,
  ButtonItem,
  HintItem,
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
import { BUILTIN_TRACKS, DEFAULT_CHAPTERS, DEFAULT_INTERACTIONS, DEMO_DURATION, SCENES, SPEAKERS } from './data/lesson';
import { usePlayer } from './hooks/usePlayer';
import { alignTrack, findWord, timeWords } from './lib/subtitles';
import { cueAudioUrl, findCueAudioForText } from './lib/cueAudio';
import { loadJSON, saveJSON } from './lib/storage';
import { clamp, stripStress } from './lib/text';
import { DemoScene, sceneTransformAt } from './components/DemoScene';
import { SourcePicker } from './components/SourcePicker';
import { ButtonLayer, HintLayer, PointerLayer, SubtitleOverlay } from './components/Overlays';
import { Controls } from './components/Controls';
import { QuestionOverlay } from './components/QuestionOverlay';
import { ResultsOverlay } from './components/ResultsOverlay';
import { ResourceModal } from './components/Resources';
import { Transcript } from './components/Transcript';
import { ChaptersCard, ProgressCard, VocabCard } from './components/Sidebar';
import { FeaturesSection, Footer, LessonHeader, StartOverlay } from './components/Page';

/* Storage keys are versioned: bump `lesson` + `answers` whenever the built-in
   lesson structure changes (v2: board exercise added at 0:44; v3: removed;
   v4: defensive — see sanitizeLesson below; v5: grammar segment 0:35–0:57 cut,
   timeline retimed −21.4s; v6: saved lesson/answers reconciled against the
   current layout on load). A key bump alone is not bulletproof:
   an HMR-updated open page can preserve old state and re-save it under the new
   key, resurrecting a removed exercise. So saved lessons are ALSO sanitized. */
const LS = {
  lesson: 'slovo-lesson-v6',
  settings: 'slovo-settings-v1',
  answers: 'slovo-answers-v6',
  stars: 'slovo-stars-v1',
};

/** Drop exercises that no longer exist in the program (q-case, the 0:44 grammar
    board question) from any saved lesson, whatever key/poisoning path stored it. */
const sanitizeLesson = (l: LessonData): LessonData => ({
  ...l,
  interactions: l.interactions.filter(
    (i) => i.id !== 'q-case' && !(i.type === 'question' && (i as { inlineBoard?: boolean }).inlineBoard),
  ),
});

/** Reconcile a saved lesson with the CURRENT built-in layout: for every built-in
    chapter/interaction whose time differs from the default (e.g. after a retime),
    the default entry wins — a stale copy can never resurrect old timings, however
    it was stored. Custom items (unknown ids) are kept as-is. */
const reconcileLesson = (saved: LessonData): LessonData => {
  const pick = <T extends { id: string; time: number }>(savedItems: T[], defItems: T[]): T[] => {
    const byId = new Map(savedItems.map((i) => [i.id, i]));
    const defIds = new Set(defItems.map((i) => i.id));
    const merged = defItems.map((def) => {
      const st = byId.get(def.id);
      return st && st.time === def.time ? st : def;
    });
    return [...merged, ...savedItems.filter((i) => !defIds.has(i.id))];
  };
  return {
    chapters: pick(saved.chapters, DEFAULT_CHAPTERS),
    interactions: pick(saved.interactions, DEFAULT_INTERACTIONS),
  };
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

export default function App() {
  /* ---------------- state ---------------- */
  const [data] = useState<LessonData>(() => {
    const saved = loadJSON<LessonData>(LS.lesson);
    return saved && Array.isArray(saved.chapters) && Array.isArray(saved.interactions) && saved.chapters.length
      ? reconcileLesson(sanitizeLesson(saved))
      : { chapters: DEFAULT_CHAPTERS, interactions: DEFAULT_INTERACTIONS };
  });

  /* ---------------- source (demo lesson / video file) ---------------- */
  const [source, setSource] = useState<Source>(() => {
    const saved = loadJSON<Source>('slovo-source-v1');
    if (saved?.kind === 'video') {
      // blob: object URLs of locally picked files do not survive a reload
      return saved.url.startsWith('blob:') ? { ...saved, url: '' } : saved;
    }
    return { kind: 'demo' };
  });
  const isDemo = source.kind === 'demo';
  const isVideo = source.kind === 'video';
  useEffect(() => {
    // never persist blob: URLs — they are only valid for the current page session
    const toSave =
      source.kind === 'video' && source.url.startsWith('blob:') ? { ...source, url: '' } : source;
    saveJSON('slovo-source-v1', toSave);
  }, [source]);

  /* Subtitle track uploaded by the user (.srt/.vtt). In video mode it becomes
     the main track: the player studies its cue timings, splits cues into words
     and highlights the word being spoken. Persisted in localStorage. */
  const [uploadedTrack, setUploadedTrack] = useState<Track | null>(() => {
    const saved = loadJSON<Track>('slovo-uploaded-subs-v1');
    if (!saved || !Array.isArray(saved.cues)) return null;
    const cues = saved.cues.filter(
      (c) => c && Number.isFinite(c.start) && Number.isFinite(c.end) && typeof c.text === 'string',
    );
    return cues.length
      ? { ...saved, id: 'upload-main', source: 'upload' as const, cues }
      : null;
  });
  useEffect(() => {
    if (uploadedTrack) saveJSON('slovo-uploaded-subs-v1', uploadedTrack);
    else localStorage.removeItem('slovo-uploaded-subs-v1');
  }, [uploadedTrack]);
  const useUploadedSubs = isVideo && !!uploadedTrack;
  const [settings, setSettingsState] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...(loadJSON<Partial<Settings>>(LS.settings) ?? {}) }));
  const setSettings = useCallback((fn: (s: Settings) => Settings) => setSettingsState(fn), []);
  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>(() => {
    const a = loadJSON<Record<string, AnswerRecord>>(LS.answers, true) ?? {};
    const qTimes = new Map(
      data.interactions.filter((i): i is QuestionItem => i.type === 'question').map((q) => [q.id, q.time]),
    );
    // Drop answers recorded at a question time that no longer exists (older
    // timeline layout) or without a time stamp — they must not suppress the stop.
    return Object.fromEntries(Object.entries(a).filter(([id, r]) => r && qTimes.get(id) === r.at));
  });
  const [stars, setStars] = useState<string[]>(() => loadJSON<string[]>(LS.stars) ?? []);
  const [activeQId, setActiveQId] = useState<string | null>(null);
  const [modal, setModal] = useState<{ resource: ResourceId; highlight?: string } | null>(null);
  const [showResults, setShowResults] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [loopCueId, setLoopCueId] = useState<string | null>(null);
  const [seekGen, setSeekGen] = useState(0);
  const [isFs, setIsFs] = useState(false);
  const [maxWatched, setMaxWatched] = useState(0);
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    localStorage.removeItem('slovo-lesson-v1');
    localStorage.removeItem('slovo-lesson-v2');
    localStorage.removeItem('slovo-lesson-v3');
    localStorage.removeItem('slovo-lesson-v4');
    localStorage.removeItem('slovo-lesson-v5');
    sessionStorage.removeItem('slovo-answers-v1');
    sessionStorage.removeItem('slovo-answers-v2');
    sessionStorage.removeItem('slovo-answers-v3');
    sessionStorage.removeItem('slovo-answers-v4');
    sessionStorage.removeItem('slovo-answers-v5');
  }, []);
  useEffect(() => saveJSON(LS.lesson, data), [data]);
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
  const tracks = BUILTIN_TRACKS;
  const builtinMainTrack = tracks.find((t) => t.id === settings.mainTrackId) ?? tracks[0];
  // In video mode with an uploaded subtitle file, the uploaded track is the
  // main one — its cues (with per-word timings) drive the overlay + transcript.
  const mainTrack = useUploadedSubs && uploadedTrack ? uploadedTrack : builtinMainTrack;
  const cues = useMemo(() => mainTrack.cues.map(timeWords), [mainTrack]);
  const trackOptions = useMemo(
    () => (useUploadedSubs ? [] : tracks.filter((t) => t.id !== mainTrack.id)),
    [tracks, mainTrack, useUploadedSubs],
  );
  const onUploadedTrack = useCallback(
    (t: Track | null) => {
      setUploadedTrack(t);
      if (t) toast(`💬 Субтитры подключены: ${t.cues.length} реплик — произносимое слово будет подсвечиваться`);
    },
    [toast],
  );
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

  const getStops = useCallback(
    () => (source.kind === 'demo' ? questionsRef.current.filter((q) => !answersRef.current[q.id]).map((q) => q.time) : []),
    [source.kind],
  );
  const onStop = useCallback(
    (t: number) => {
      if (source.kind !== 'demo') return;
      const q = questionsRef.current.find((x) => Math.abs(x.time - t) < 0.05 && !answersRef.current[x.id]);
      if (!q) return;
      setActiveQId(q.id);
    },
    [source.kind],
  );
  const onEnded = useCallback(() => {
    if (source.kind === 'demo') setShowResults(true);
  }, [source.kind]);

  const playerKind: 'demo' | 'video' = source.kind;
  const sourceKey = source.kind === 'demo' ? 'demo' : `${source.kind}:${source.url}`;
  const demoDuration = source.kind === 'demo' ? DEMO_DURATION : 0;

  const player = usePlayer({
    kind: playerKind,
    sourceKey,
    demoDuration,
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
        toast('Сначала ответьте на вопрос ✋');
        return;
      }
      const cur = timeRef.current;
      if (settings.noSkip) {
        const block = questionsRef.current.find((q) => !answersRef.current[q.id] && q.time > cur + 1e-3 && q.time < t - 1e-3);
        if (block) {
          pause();
          rawSeek(block.time);
          setSeekGen((g) => g + 1);
          setActiveQId(block.id);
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
    [toast, timeRef, settings.noSkip, pause, rawSeek, loopCueId, cues, play],
  );
  const seekPlay = useCallback((t: number) => seek(t, { play: true }), [seek]);

  const togglePlay = useCallback(() => {
    if (activeQRef.current) {
      toast('Ответьте на вопрос, чтобы продолжить ✋');
      return;
    }
    setShowResults(false);
    setMenu(null);
    if (playingRef.current) pause();
    else {
      play();
    }
  }, [toast, playingRef, pause, play]);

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
    if (isVideo) return; // demo chapters do not apply to an uploaded video file
    const t = timeRef.current;
    const i = chapterIdx(t);
    const ch = data.chapters[i];
    if (!ch) return;
    seek(t - ch.time > 2 || i === 0 ? ch.time : data.chapters[i - 1].time);
  };
  const nextChapter = () => {
    if (isVideo) return;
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
      if (id && activeQRef.current) {
        toast('Сначала ответьте на вопрос ✋');
        return;
      }
      const c = id ? cues.find((x) => x.id === id) : undefined;
      if (c) seek(c.start, { play: true });
      setLoopCueId(id);
      if (id) toast('🔁 Фраза повторяется. Нажмите 🔁 ещё раз, чтобы выключить');
    },
    [cues, seek, toast],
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
    if (!playing || activeCue < 0) {
      stopCueAudio();
      return;
    }
    const c = cues[activeCue];
    const url = isDemo && mainTrack.id === 'ru' ? cueAudioUrl(c.id) : undefined;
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
  }, [playing, activeCue, seekGen, cues, mainTrack.id, isDemo, player.muted, player.rate, player.volume, timeRef, getCueAudio, stopCueAudio]);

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
  const activeQ = activeQId ? (questions.find((q) => q.id === activeQId) ?? null) : null;
  const onAnswer = useCallback((ok: boolean) => {
    const id = activeQRef.current;
    if (!id) return;
    setAnswers((a) => ({
      ...a,
      [id]: { correct: ok, attempts: (a[id]?.attempts ?? 0) + 1, at: questionsRef.current.find((q) => q.id === id)?.time },
    }));
  }, []);
  const closeQuestionAndPlay = useCallback(() => {
    setActiveQId(null);
    activeQRef.current = null;
    play();
  }, [play]);
  const onRewatch = useCallback(() => {
    const q = questionsRef.current.find((x) => x.id === activeQRef.current);
    setActiveQId(null);
    activeQRef.current = null;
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
    if (modal || activeQId || e.ctrlKey || e.metaKey || e.altKey) return;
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

  /* ---------------- subtitle tracks ---------------- */
  const toggleTr = useCallback(
    (id: string) =>
      setSettings((s) => ({ ...s, showTr: true, trIds: s.trIds.includes(id) ? s.trIds.filter((x) => x !== id) : [...s.trIds, id].slice(-2) })),
    [setSettings],
  );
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
  const inWin = (i: { id: string; time: number; duration: number }) => time >= i.time && time < i.time + i.duration;
  const kb = sceneTransformAt(SCENES, time);
  const subTr = activeCue >= 0 ? trCols.map((c) => ({ lang: c.lang, text: c.texts[activeCue] ?? '' })) : [];
  const watchedPct = Math.round(clamp(maxWatched / (duration || 1), 0, 1) * 100);
  const answeredCount = questions.filter((q) => answers[q.id]).length;
  const correctCount = questions.filter((q) => answers[q.id]?.correct).length;
  const qIndex = activeQ ? questions.findIndex((q) => q.id === activeQ.id) + 1 : 0;

  return (
    <div className="min-h-screen">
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
        />

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 space-y-5">
            <SourcePicker
              source={source}
              onChange={setSource}
              subtitleTrack={uploadedTrack}
              onSubtitleTrack={onUploadedTrack}
            />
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
                {source.kind === 'video' ? (
                  source.url ? (
                    <video
                      ref={videoRef}
                      src={source.url}
                      className="absolute inset-0 h-full w-full bg-black object-contain"
                      playsInline
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-black px-6 text-center text-sm text-white/60">
                      Выберите видеофайл кнопкой «🎬 Выбрать видеофайл» или вставьте его URL в поле «Источник» выше,
                      затем подключите к нему субтитры.
                    </div>
                  )
                ) : (
                  <DemoScene scenes={SCENES} time={time} stress={settings.stress} />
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
                {isDemo && (
                  <>
                    <PointerLayer
                      pointers={pointers.filter(inWin)}
                      kb={kb}
                      langs={langs}
                      stress={settings.stress}
                    />
                    <ButtonLayer
                      buttons={buttons.filter(inWin)}
                      stress={settings.stress}
                      onAction={runAction}
                    />
                    <HintLayer
                      hints={hints.filter(inWin)}
                      time={time}
                      langs={langs}
                      stress={settings.stress}
                      onSpeak={speakWord}
                    />
                  </>
                )}
                {/* Subtitles over the frame: demo lesson, or video file with an
                    uploaded subtitle track (pronounced word is highlighted). */}
                {(isDemo || useUploadedSubs) && (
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
                )}
                {isDemo && time < 0.05 && !playing && !activeQ && (
                  <StartOverlay onPlay={togglePlay} duration={duration} questions={questions.length} />
                )}
                <Controls
                  visible={controlsVisible}
                  time={time}
                  duration={duration}
                  playing={playing}
                  chapters={isVideo ? [] : data.chapters}
                  markers={isVideo ? [] : data.interactions}
                  answers={answers}
                  chapterTitle={isVideo ? '' : chapterTitle}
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
                      if (isDemo && m.type === 'question') openQuestion(m);
                      else seek(Math.max(0, m.time - 0.3), { play: true });
                    },
                  }}
                />
              </div>

              {isDemo && activeQ && (
                <QuestionOverlay
                  key={activeQ.id}
                  q={activeQ}
                  index={qIndex}
                  total={questions.length}
                  langs={langs}
                  stress={settings.stress}
                  previous={answers[activeQ.id]}
                  onResult={onAnswer}
                  onContinue={closeQuestionAndPlay}
                  onRewatch={onRewatch}
                  onLink={runAction}
                  onSpeak={speakWord}
                />
              )}
              {isDemo && showResults && !activeQ && (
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
              {toastMsg && (
                <div className="anim-fade-up pointer-events-none fixed left-1/2 top-20 z-[120] max-w-[92vw] -translate-x-1/2 rounded-2xl bg-slate-900/95 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-2xl ring-1 ring-white/10">
                  {toastMsg}
                </div>
              )}
            </div>

            <div className="h-[560px] sm:h-[520px]">
              {isVideo && !uploadedTrack ? (
                <section className="flex h-full flex-col items-center justify-center gap-3 rounded-3xl bg-white px-8 text-center shadow-sm ring-1 ring-slate-200">
                  <div className="text-4xl">💬</div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">Подключите субтитры к видео</h2>
                  <p className="max-w-md text-sm leading-relaxed text-slate-500">
                    Нажмите кнопку <b>«Подключить субтитры»</b> в блоке «Источник» выше и выберите файл{' '}
                    <b>.srt</b> или <b>.vtt</b>. Программа разберёт реплики на слова, рассчитает тайминг каждого слова
                    и будет подсвечивать произносимое слово в субтитрах поверх видео и здесь, в транскрипте.
                  </p>
                </section>
              ) : (
                <Transcript
                  cues={cues}
                  chapters={useUploadedSubs ? [] : data.chapters}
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
                />
              )}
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
