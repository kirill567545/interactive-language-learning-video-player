import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Chapter, SpeakerView, StressMode, TimedCue, TrColumn } from '../types';
import { Stressed } from './Stressed';
import { GLOSSARY } from '../data/lesson';
import { fmt, wordKey } from '../lib/text';

interface Props {
  cues: TimedCue[];
  chapters: Chapter[];
  trCols: TrColumn[];
  activeCue: number;
  activeWord: number;
  stress: StressMode;
  showTr: boolean;
  setShowTr: (v: boolean) => void;
  autoScroll: boolean;
  setAutoScroll: (v: boolean) => void;
  speakerOf: (id?: string) => SpeakerView | undefined;
  langs: string[];
  onSeek: (t: number) => void;
  loopCueId: string | null;
  onLoop: (id: string | null) => void;
  onOpenSubs: () => void;
}

const gloss = (key: string, langs: string[]) => {
  const g = GLOSSARY[key];
  if (!g) return null;
  const parts = langs.map((l) => (l === 'en' ? g[0] : l === 'zh' ? g[1] : null)).filter(Boolean);
  return parts.length ? parts.join(' · ') : g[0];
};

interface RowProps {
  cue: TimedCue;
  index: number;
  active: boolean;
  activeWord: number;
  trTexts: { lang: string; text: string }[];
  showTr: boolean;
  stress: StressMode;
  speaker?: SpeakerView;
  langs: string[];
  query: string;
  looping: boolean;
  onSeek: (t: number) => void;
  onLoop: (id: string | null) => void;
}

const CueRow = memo(function CueRow({ cue, index, active, activeWord, trTexts, showTr, stress, speaker, langs, query, looping, onSeek, onLoop }: RowProps) {
  const hasTr = showTr && trTexts.some((t) => t.text);
  return (
    <div
      data-cue={index}
      className={`group relative grid gap-x-5 gap-y-1 rounded-2xl px-3 py-2.5 transition-colors ${hasTr ? 'md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]' : ''} ${
        active ? 'bg-amber-50 ring-1 ring-amber-200' : 'hover:bg-slate-50'
      }`}
    >
      <div className="flex gap-3">
        <button onClick={() => onSeek(cue.start)} className="mt-[3px] w-9 shrink-0 text-left font-mono text-[11px] font-semibold text-slate-400 hover:text-indigo-600" title="Перейти">
          {fmt(cue.start)}
        </button>
        <div className="min-w-0">
          {speaker && (
            <div className="mb-0.5 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: speaker.color }}>
              <span className="grid h-4 w-4 place-items-center rounded-full text-[9px] text-white" style={{ background: speaker.color }}>
                {speaker.initial}
              </span>
              {speaker.name}
              {active && (
                <span className="ml-1 flex h-3 items-end gap-[2px]">
                  <span className="eq-bar h-3 w-[3px] rounded-sm bg-amber-500" />
                  <span className="eq-bar h-3 w-[3px] rounded-sm bg-amber-500 [animation-delay:.2s]" />
                  <span className="eq-bar h-3 w-[3px] rounded-sm bg-amber-500 [animation-delay:.4s]" />
                </span>
              )}
            </div>
          )}
          <p className="text-[17px] leading-relaxed text-slate-800">
            {cue.words.map((w, wi) => {
              const isCur = active && wi === activeWord;
              const past = active && wi < activeWord;
              const key = wordKey(w.text);
              const g = key ? gloss(key, langs) : null;
              const match = query.length > 1 && key.includes(query);
              return (
                <Fragment key={wi}>
                  {wi > 0 && ' '}
                  <span
                    onClick={() => onSeek(w.start)}
                    className={`group/w relative cursor-pointer rounded-md px-[2px] transition-colors duration-150 ${
                      isCur ? 'bg-amber-300 text-slate-900 shadow-sm' : match ? 'bg-yellow-200' : past ? 'text-slate-900' : active ? 'text-slate-500' : ''
                    } hover:bg-indigo-100 hover:text-indigo-900`}
                  >
                    <Stressed text={w.text} mode={stress} />
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-xs font-semibold text-white shadow-lg group-hover/w:block">
                      {g ?? '▶'} <span className="text-white/50">· {fmt(w.start)}</span>
                    </span>
                  </span>
                </Fragment>
              );
            })}
          </p>
        </div>
      </div>
      {hasTr && (
        <div className="space-y-0.5 pl-12 md:pl-0 md:pt-[18px]">
          {trTexts.map((t) =>
            t.text ? (
              <p key={t.lang} className={`text-[15px] leading-relaxed ${active ? 'text-slate-700' : 'text-slate-500'}`}>
                {trTexts.length > 1 && <span className="mr-1.5 rounded bg-slate-100 px-1 text-[10px] font-black uppercase text-slate-400">{t.lang}</span>}
                {t.text}
              </p>
            ) : null,
          )}
        </div>
      )}
      <div className={`absolute right-2 top-2 gap-1 ${looping ? 'flex' : 'hidden group-hover:flex'}`}>
        <button onClick={() => onSeek(cue.start)} className="grid h-7 w-7 place-items-center rounded-full bg-white text-xs shadow ring-1 ring-slate-200 hover:bg-indigo-50" title="Воспроизвести фразу">
          ▶
        </button>
        <button
          onClick={() => onLoop(looping ? null : cue.id)}
          className={`grid h-7 w-7 place-items-center rounded-full text-xs shadow ring-1 ${looping ? 'bg-indigo-600 text-white ring-indigo-600' : 'bg-white ring-slate-200 hover:bg-indigo-50'}`}
          title={looping ? 'Выключить повтор' : 'Повторять фразу'}
        >
          🔁
        </button>
      </div>
    </div>
  );
});

export const Transcript = memo(function Transcript(p: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const userAt = useRef(0);
  const [query, setQuery] = useState('');
  const q = wordKey(query);

  useEffect(() => {
    if (!p.autoScroll || p.activeCue < 0) return;
    if (Date.now() - userAt.current < 4000) return;
    const box = listRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-cue="${p.activeCue}"]`);
    if (!box || !el) return;
    box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.3, behavior: 'smooth' });
  }, [p.activeCue, p.autoScroll]);

  const matches = useMemo(() => (q.length > 1 ? p.cues.reduce((n, c) => n + c.words.filter((w) => wordKey(w.text).includes(q)).length, 0) : 0), [q, p.cues]);

  const markUser = () => {
    userAt.current = Date.now();
  };

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <h2 className="font-display text-base font-semibold text-slate-900">📝 Транскрипт</h2>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">● синхронно</span>
        <span className="hidden text-xs text-slate-400 lg:inline">Нажмите на слово — видео перейдёт к нему</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="relative">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск слова…"
              className="h-8 w-36 rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 text-sm outline-none transition focus:w-44 focus:border-indigo-400 focus:bg-white"
            />
            <span className="pointer-events-none absolute left-2 top-1.5 text-sm text-slate-400">⌕</span>
            {q.length > 1 && <span className="absolute -bottom-4 left-1 text-[10px] font-semibold text-slate-400">найдено: {matches}</span>}
          </div>
          <button
            onClick={() => p.setShowTr(!p.showTr)}
            className={`h-8 rounded-lg px-2.5 text-xs font-bold ring-1 transition ${p.showTr ? 'bg-indigo-50 text-indigo-700 ring-indigo-200' : 'bg-white text-slate-500 ring-slate-200'}`}
            title="Показать/скрыть перевод"
          >
            {p.showTr ? '🌐 Перевод' : '🙈 Без перевода'}
          </button>
          <button
            onClick={() => p.setAutoScroll(!p.autoScroll)}
            className={`h-8 rounded-lg px-2.5 text-xs font-bold ring-1 transition ${p.autoScroll ? 'bg-indigo-50 text-indigo-700 ring-indigo-200' : 'bg-white text-slate-500 ring-slate-200'}`}
            title="Автопрокрутка"
          >
            ⇣ Авто
          </button>
          <button onClick={p.onOpenSubs} className="h-8 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white transition hover:bg-slate-700">
            ⤒ .srt / .vtt
          </button>
        </div>
      </header>
      {p.showTr && p.trCols.length > 0 && (
        <div className="hidden grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-x-5 border-b border-slate-100 bg-slate-50/60 px-7 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 md:grid">
          <span className="pl-12">Русский</span>
          <span>{p.trCols.map((c) => c.label).join(' + ')}</span>
        </div>
      )}
      <div ref={listRef} className="thin-scroll relative flex-1 overflow-y-auto px-2 py-2" onWheel={markUser} onTouchMove={markUser}>
        {p.cues.length === 0 && <p className="p-8 text-center text-sm text-slate-400">Транскрипт пуст. Загрузите файл .srt или .vtt.</p>}
        {p.cues.map((c, i) => {
          const chHere = p.chapters.filter((ch) => (i === 0 ? ch.time <= c.start : ch.time <= c.start && p.cues[i - 1].start < ch.time));
          const isActive = i === p.activeCue;
          return (
            <Fragment key={c.id}>
              {chHere.map((ch) => (
                <div key={ch.id} className="sticky top-0 z-10 mx-1 mb-1 mt-2 flex items-center gap-2 rounded-xl bg-white/95 px-2 py-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-600 backdrop-blur">
                  <span className="h-px flex-1 bg-indigo-100" />
                  📑 <Stressed text={ch.title} mode="off" />
                  <span className="font-mono font-semibold text-indigo-300">{fmt(ch.time)}</span>
                  <span className="h-px flex-1 bg-indigo-100" />
                </div>
              ))}
              <CueRow
                cue={c}
                index={i}
                active={isActive}
                activeWord={isActive ? p.activeWord : -1}
                trTexts={p.trCols.map((col) => ({ lang: col.lang, text: col.texts[i] ?? '' }))}
                showTr={p.showTr}
                stress={p.stress}
                speaker={p.speakerOf(c.speaker)}
                langs={p.langs}
                query={q}
                looping={p.loopCueId === c.id}
                onSeek={p.onSeek}
                onLoop={p.onLoop}
              />
            </Fragment>
          );
        })}
      </div>
    </section>
  );
});
