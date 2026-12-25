import { useMemo, useState } from 'react';
import type { AnswerRecord, LinkAction, QuestionItem, StressMode } from '../types';
import { Stressed } from './Stressed';
import { fmt, hintPattern, normalize, stripStress } from '../lib/text';

interface Props {
  q: QuestionItem;
  index: number;
  total: number;
  langs: string[];
  stress: StressMode;
  previous?: AnswerRecord;
  canSkip: boolean;
  onResult: (correct: boolean) => void;
  onContinue: () => void;
  onSkip: () => void;
  onRewatch: () => void;
  onLink: (a: LinkAction) => void;
  onSpeak: (t: string) => void;
}

function shuffled(q: QuestionItem): string[] {
  const toks = (q.tokens ?? []).map((t) => t.trim()).filter(Boolean);
  const answers = (q.answers ?? []).filter((a) => a.trim()).map(normalize);
  for (let attempt = 0; attempt < 12; attempt++) {
    for (let i = toks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [toks[i], toks[j]] = [toks[j], toks[i]];
    }
    if (!answers.includes(normalize(toks.join(' ')))) break;
  }
  return toks;
}

const KB_ROWS = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'];

function RuKeyboard({ onKey }: { onKey: (k: string) => void }) {
  return (
    <div className="mt-3 select-none space-y-1.5 rounded-2xl bg-slate-100 p-2">
      {KB_ROWS.map((r, ri) => (
        <div key={ri} className="flex justify-center gap-1">
          {[...r].map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => onKey(ch)}
              className="h-9 min-w-0 max-w-[2.5rem] flex-1 rounded-lg bg-white text-base font-bold text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-indigo-50 active:translate-y-px"
            >
              {ch}
            </button>
          ))}
          {ri === 2 && (
            <button type="button" onClick={() => onKey('⌫')} className="h-9 rounded-lg bg-slate-300 px-3 font-bold text-slate-700 hover:bg-slate-400">
              ⌫
            </button>
          )}
        </div>
      ))}
      <div className="flex justify-center gap-1">
        <button type="button" onClick={() => onKey('ё')} className="h-9 w-10 rounded-lg bg-white font-bold text-slate-800 shadow-sm ring-1 ring-slate-200 hover:bg-indigo-50">
          ё
        </button>
        <button type="button" onClick={() => onKey(' ')} className="h-9 w-1/2 rounded-lg bg-white text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200 hover:bg-indigo-50">
          пробел
        </button>
      </div>
    </div>
  );
}

export function QuestionOverlay(p: Props) {
  const { q, stress } = p;
  const [selected, setSelected] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [order, setOrder] = useState<number[]>([]);
  const [checked, setChecked] = useState<boolean | null>(null);
  const [showKb, setShowKb] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [shaking, setShaking] = useState(false);
  const pool = useMemo(() => shuffled(q), [q]);
  const answers = (q.answers ?? []).filter((a) => a.trim());
  const opts = q.options ?? [];
  const trPrompt = p.langs.map((l) => q.promptTr?.[l]).filter(Boolean).join(' · ') || q.promptTr?.en;

  const canCheck = q.kind === 'input' ? input.trim().length > 0 : q.kind === 'order' ? order.length === pool.length && pool.length > 0 : selected.length > 0;

  const check = () => {
    let ok = false;
    if (q.kind === 'single' || q.kind === 'multi') {
      const correct = opts.filter((o) => o.correct).map((o) => o.id).sort();
      const sel = [...selected].sort();
      ok = correct.length === sel.length && sel.every((id, i) => id === correct[i]);
    } else if (q.kind === 'input') {
      ok = answers.some((a) => normalize(a) === normalize(input));
    } else {
      const built = normalize(order.map((i) => pool[i]).join(' '));
      ok = answers.some((a) => normalize(a) === built);
    }
    setChecked(ok);
    if (!ok) setShaking(true);
    p.onResult(ok);
  };

  const retry = () => {
    setChecked(null);
    setSelected([]);
    setInput('');
    setOrder([]);
  };

  const choose = (id: string) => {
    if (checked !== null) return;
    if (q.kind === 'single') setSelected([id]);
    else setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const fill = opts.filter((o) => selected.includes(o.id)).map((o) => o.text).join(' / ');
  const short = opts.every((o) => stripStress(o.text).length <= 12);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/65 backdrop-blur-[3px] sm:absolute sm:items-center sm:p-4"
      onClick={(e) => e.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Вопрос"
    >
      <div className="anim-pop flex max-h-[92vh] w-full max-w-xl sm:max-h-full">
        <div
          className={`flex w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${shaking ? 'anim-shake' : ''}`}
          onAnimationEnd={() => setShaking(false)}
        >
          <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-rose-500 text-sm font-black text-white shadow-md shadow-rose-500/30">?</span>
            <div className="text-xs font-extrabold uppercase tracking-wider text-rose-500">
              Вопрос {p.index}/{p.total}
            </div>
            <div className="text-xs font-semibold text-slate-400">· {fmt(q.time)} · видео на паузе ⏸</div>
            {p.canSkip && checked === null && (
              <button onClick={p.onSkip} className="ml-auto rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                Закрыть ✕
              </button>
            )}
          </div>

          <div className="thin-scroll flex-1 overflow-y-auto px-5 py-4">
            <h3 className="text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl">
              <Stressed text={q.prompt} mode={stress} />
            </h3>
            {trPrompt && <p className="mt-1 text-sm text-slate-500">{trPrompt}</p>}
            {q.kind === 'multi' && <p className="mt-1.5 text-xs font-bold text-indigo-600">Можно выбрать несколько вариантов · Multiple answers possible</p>}

            {q.sentence && (q.kind === 'single' || q.kind === 'multi') && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-indigo-50/70 px-4 py-3 text-2xl font-extrabold text-slate-900 ring-1 ring-indigo-100">
                <Stressed text={q.sentence.split('…')[0] ?? ''} mode={stress} />
                <span
                  className={`inline-block min-w-[3.5em] rounded-lg border-b-4 px-2 text-center ${
                    checked === null ? 'border-indigo-400 text-indigo-700' : checked ? 'border-emerald-500 text-emerald-700' : 'border-rose-500 text-rose-700'
                  }`}
                >
                  {fill ? <Stressed text={fill} mode={stress} /> : '?'}
                </span>
                <Stressed text={q.sentence.split('…')[1] ?? ''} mode={stress} />
                <button
                  onClick={() => p.onSpeak(q.sentence!.replace('…', fill || ''))}
                  className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-white text-base shadow-sm ring-1 ring-indigo-100 hover:bg-indigo-100"
                  title="Произнести"
                >
                  🔊
                </button>
              </div>
            )}

            <div className="mt-4">
              {(q.kind === 'single' || q.kind === 'multi') && (
                <div className={`grid gap-2.5 ${short ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1'}`}>
                  {opts.map((o, i) => {
                    const isSel = selected.includes(o.id);
                    let st: 'idle' | 'sel' | 'right' | 'wrong' | 'missed' = isSel ? 'sel' : 'idle';
                    if (checked !== null) st = o.correct ? (isSel ? 'right' : 'missed') : isSel ? 'wrong' : 'idle';
                    const cls = {
                      idle: 'bg-white ring-1 ring-slate-200 hover:bg-indigo-50/60 hover:ring-indigo-300',
                      sel: 'bg-indigo-50 ring-2 ring-indigo-500',
                      right: 'bg-emerald-50 ring-2 ring-emerald-500',
                      wrong: 'bg-rose-50 ring-2 ring-rose-500',
                      missed: 'bg-white ring-2 ring-emerald-400',
                    }[st];
                    const mark = st === 'right' || st === 'missed' ? '✓' : st === 'wrong' ? '✗' : isSel ? (q.kind === 'multi' ? '✓' : '●') : String.fromCharCode(65 + i);
                    const markCls =
                      st === 'right' || st === 'missed'
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : st === 'wrong'
                          ? 'border-rose-500 bg-rose-500 text-white'
                          : isSel
                            ? 'border-indigo-500 bg-indigo-500 text-white'
                            : 'border-slate-300 text-slate-400';
                    return (
                      <button key={o.id} disabled={checked !== null} onClick={() => choose(o.id)} className={`rounded-2xl px-4 py-3 text-left transition ${cls}`}>
                        <div className="flex items-center gap-2.5">
                          <span className={`grid h-6 w-6 shrink-0 place-items-center border-2 text-[11px] font-black ${q.kind === 'multi' ? 'rounded-md' : 'rounded-full'} ${markCls}`}>
                            {mark}
                          </span>
                          <span className="text-lg font-bold text-slate-900">
                            <Stressed text={o.text} mode={stress} />
                          </span>
                        </div>
                        {checked !== null && o.feedback && (isSel || o.correct) && (
                          <div className="mt-1.5 text-xs leading-snug text-slate-600">
                            {st === 'missed' && <b className="text-emerald-700">Тоже правильно! </b>}
                            <Stressed text={o.feedback} mode={stress} />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {q.kind === 'input' && (
                <div>
                  <div className="flex gap-2">
                    <input
                      value={input}
                      autoFocus
                      lang="ru"
                      disabled={checked !== null}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && canCheck && checked === null) check();
                      }}
                      placeholder="Напишите ответ кириллицей…"
                      className={`min-w-0 flex-1 rounded-xl border-2 px-4 py-3 text-xl font-bold text-slate-900 outline-none transition ${
                        checked === null ? 'border-slate-200 focus:border-indigo-500' : checked ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50'
                      }`}
                    />
                    <button
                      onClick={() => setShowKb((v) => !v)}
                      title="Русская клавиатура"
                      className={`rounded-xl border-2 px-3 text-xl transition ${showKb ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 hover:bg-slate-50'}`}
                    >
                      ⌨️
                    </button>
                  </div>
                  {checked === null && answers[0] && (
                    <div className="mt-2 flex items-center gap-3 text-sm">
                      <button onClick={() => setHintShown(true)} className="font-bold text-indigo-600 hover:underline">
                        💡 Подсказка
                      </button>
                      {hintShown && <span className="font-mono font-bold tracking-wider text-slate-500">{hintPattern(answers[0])}</span>}
                    </div>
                  )}
                  {showKb && checked === null && <RuKeyboard onKey={(k) => setInput((v) => (k === '⌫' ? v.slice(0, -1) : v + k))} />}
                  {checked !== null && answers[0] && (
                    <div className="mt-2 text-sm text-slate-600">
                      Правильный ответ:{' '}
                      <b className="text-slate-900">
                        <Stressed text={answers[0]} mode={stress} />
                      </b>
                    </div>
                  )}
                </div>
              )}

              {q.kind === 'order' && (
                <div>
                  <div
                    className={`flex min-h-[64px] flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-3 ${
                      checked === null ? 'border-indigo-300 bg-indigo-50/40' : checked ? 'border-emerald-400 bg-emerald-50' : 'border-rose-400 bg-rose-50'
                    }`}
                  >
                    {order.length === 0 && <span className="text-sm text-slate-400">Нажимайте на слова по порядку…</span>}
                    {order.map((idx, k) => (
                      <button
                        key={k}
                        disabled={checked !== null}
                        onClick={() => setOrder((o) => o.filter((_, j) => j !== k))}
                        className="anim-pop rounded-xl bg-white px-3 py-1.5 text-lg font-bold text-slate-900 shadow ring-1 ring-indigo-200"
                      >
                        <Stressed text={pool[idx]} mode={stress} />
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pool.map((tok, idx) => {
                      const used = order.includes(idx);
                      return (
                        <button
                          key={idx}
                          disabled={used || checked !== null}
                          onClick={() => setOrder((o) => [...o, idx])}
                          className={`rounded-xl px-3 py-1.5 text-lg font-bold ring-1 transition ${
                            used ? 'bg-slate-100 text-slate-300 ring-slate-200' : 'bg-white text-slate-800 shadow-sm ring-slate-300 hover:-translate-y-0.5 hover:ring-indigo-400'
                          }`}
                        >
                          <Stressed text={tok} mode={stress} />
                        </button>
                      );
                    })}
                  </div>
                  {checked !== null && answers.length > 0 && (
                    <div className="mt-3 text-sm text-slate-600">
                      Возможные варианты:
                      <ul className="mt-1 space-y-0.5">
                        {answers.map((a) => (
                          <li key={a} className="font-semibold text-slate-800">
                            • <Stressed text={a} mode={stress} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>

            {checked !== null && (
              <div className={`anim-fade-up mt-4 rounded-2xl p-4 ring-1 ${checked ? 'bg-emerald-50 text-emerald-900 ring-emerald-200' : 'bg-rose-50 text-rose-900 ring-rose-200'}`}>
                <div className="text-lg font-extrabold">{checked ? 'Правильно! 🎉' : 'Не совсем… 🤔'}</div>
                {q.explanation && (
                  <p className="mt-1 text-sm leading-relaxed">
                    <Stressed text={q.explanation} mode={stress} />
                  </p>
                )}
                {q.link && (
                  <button onClick={() => p.onLink(q.link!.action)} className="mt-2 inline-flex items-center gap-1 text-sm font-extrabold text-indigo-700 hover:underline">
                    📋 <Stressed text={q.link.label} mode={stress} /> →
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3">
            {checked === null ? (
              <>
                <button onClick={p.onRewatch} className="rounded-lg px-2 py-1.5 text-sm font-bold text-slate-500 hover:bg-white hover:text-slate-800">
                  ↺ Пересмотреть фрагмент
                </button>
                <button
                  disabled={!canCheck}
                  onClick={check}
                  className="ml-auto rounded-xl bg-indigo-600 px-6 py-2.5 font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Проверить
                </button>
              </>
            ) : (
              <>
                {!checked && (
                  <button onClick={retry} className="rounded-xl px-4 py-2.5 font-bold text-slate-600 ring-1 ring-slate-300 transition hover:bg-white">
                    Ещё раз
                  </button>
                )}
                <button
                  onClick={p.onContinue}
                  className="ml-auto rounded-xl bg-emerald-600 px-6 py-2.5 font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-emerald-700"
                >
                  Продолжить ▶
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
