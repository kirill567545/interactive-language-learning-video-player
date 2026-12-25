import { useState } from 'react';
import type { AnswerRecord, Chapter, Interaction, QuestionItem, StressMode, VocabEntry } from '../types';
import { Stressed } from './Stressed';
import { VocabList } from './Resources';
import { clamp, fmt, stripStress } from '../lib/text';

interface ChaptersProps {
  chapters: Chapter[];
  duration: number;
  time: number;
  playing: boolean;
  maxWatched: number;
  interactions: Interaction[];
  stress: StressMode;
  langs: string[];
  onSeek: (t: number) => void;
}

export function ChaptersCard({ chapters, duration, time, playing, maxWatched, interactions, stress, langs, onSeek }: ChaptersProps) {
  const d = duration || 1;
  const list = chapters.filter((c) => c.time < d);
  return (
    <section id="chapters" className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <h2 className="flex items-center gap-2 font-display text-base font-semibold text-slate-900">
        📑 Оглавление <span className="font-sans text-xs font-semibold text-slate-400">{list.length} глав</span>
      </h2>
      <ol className="mt-3 space-y-1">
        {list.map((c, i) => {
          const start = i === 0 ? 0 : c.time;
          const end = list[i + 1]?.time ?? d;
          const active = time >= start && time < end;
          const prog = clamp((maxWatched - start) / (end - start), 0, 1);
          const items = interactions.filter((x) => x.time >= start && x.time < end);
          const nq = items.filter((x) => x.type === 'question').length;
          const nh = items.filter((x) => x.type === 'hint' || x.type === 'pointer').length;
          const nb = items.filter((x) => x.type === 'button').length;
          const tr = langs.map((l) => c.tr?.[l]).filter(Boolean).join(' · ') || c.tr?.en;
          const done = prog >= 0.97;
          return (
            <li key={c.id}>
              <button onClick={() => onSeek(c.time)} className={`flex w-full items-start gap-3 rounded-2xl p-2.5 text-left transition ${active ? 'bg-indigo-50 ring-1 ring-indigo-200' : 'hover:bg-slate-50'}`}>
                <span
                  className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl text-sm font-extrabold ${
                    active ? 'bg-indigo-600 text-white' : done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {active && playing ? (
                    <span className="flex h-3.5 items-end gap-[2px]">
                      <span className="eq-bar h-3.5 w-[3px] rounded-sm bg-white" />
                      <span className="eq-bar h-3.5 w-[3px] rounded-sm bg-white [animation-delay:.2s]" />
                      <span className="eq-bar h-3.5 w-[3px] rounded-sm bg-white [animation-delay:.4s]" />
                    </span>
                  ) : done && !active ? (
                    '✓'
                  ) : (
                    i + 1
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`font-bold ${active ? 'text-indigo-900' : 'text-slate-800'}`}>
                      <Stressed text={c.title} mode={stress} />
                    </span>
                    <span className="shrink-0 font-mono text-xs text-slate-400">{fmt(c.time)}</span>
                  </span>
                  {tr && <span className="block text-xs text-slate-500">{tr}</span>}
                  <span className="mt-1.5 flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <span className={`block h-full rounded-full ${done ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${prog * 100}%` }} />
                    </span>
                    {nq > 0 && <span className="text-[10px] font-bold text-rose-500">❓{nq}</span>}
                    {nh > 0 && <span className="text-[10px] font-bold text-amber-600">💡{nh}</span>}
                    {nb > 0 && <span className="text-[10px] font-bold text-violet-600">🔗{nb}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

interface ProgressProps {
  questions: QuestionItem[];
  answers: Record<string, AnswerRecord>;
  watchedPct: number;
  onOpen: (q: QuestionItem) => void;
  onReset: () => void;
}

export function ProgressCard({ questions, answers, watchedPct, onOpen, onReset }: ProgressProps) {
  const answered = questions.filter((q) => answers[q.id]).length;
  const correct = questions.filter((q) => answers[q.id]?.correct).length;
  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-semibold text-slate-900">🎯 Прогресс</h2>
        {answered > 0 && (
          <button onClick={onReset} className="text-xs font-bold text-slate-400 hover:text-slate-700">
            сбросить
          </button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ['просмотрено', `${watchedPct}%`],
          ['ответов', `${answered}/${questions.length}`],
          ['верно', `${correct}`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-slate-50 py-2 ring-1 ring-slate-100">
            <div className="text-lg font-extrabold text-slate-900">{v}</div>
            <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{l}</div>
          </div>
        ))}
      </div>
      <ul className="mt-3 space-y-0.5">
        {questions.map((q, i) => {
          const a = answers[q.id];
          return (
            <li key={q.id}>
              <button onClick={() => onOpen(q)} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-sm transition hover:bg-slate-50">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-black text-white ${a ? (a.correct ? 'bg-emerald-500' : 'bg-orange-500') : 'bg-slate-300'}`}>
                  {a ? (a.correct ? '✓' : '!') : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-slate-700">{stripStress(q.prompt)}</span>
                <span className="font-mono text-xs text-slate-400">{fmt(q.time)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface VocabCardProps {
  items: VocabEntry[];
  langs: string[];
  stress: StressMode;
  onSpeak: (t: string) => void;
  onSeek: (t: number) => void;
  starred: string[];
  onStar: (id: string) => void;
}

export function VocabCard(p: VocabCardProps) {
  const [onlyStar, setOnlyStar] = useState(false);
  const items = onlyStar ? p.items.filter((v) => p.starred.includes(v.id)) : p.items;
  return (
    <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold text-slate-900">
          📚 Словарь урока <span className="font-sans text-xs font-semibold text-slate-400">{p.items.length}</span>
        </h2>
        <button
          onClick={() => setOnlyStar((v) => !v)}
          className={`rounded-lg px-2 py-1 text-xs font-bold ring-1 transition ${onlyStar ? 'bg-amber-50 text-amber-700 ring-amber-200' : 'text-slate-500 ring-slate-200 hover:bg-slate-50'}`}
        >
          ★ избранное {p.starred.length > 0 && `(${p.starred.length})`}
        </button>
      </div>
      <div className="thin-scroll mt-2 max-h-[360px] overflow-y-auto pr-1">
        <VocabList {...p} items={items} />
      </div>
    </section>
  );
}
