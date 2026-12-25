import { useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent, ReactNode } from 'react';
import type {
  ButtonItem,
  Chapter,
  HintItem,
  Interaction,
  InteractionType,
  LessonData,
  PointerItem,
  QuestionItem,
  QuestionKind,
  QuestionOption,
  ResourceId,
  Source,
  TimedCue,
} from '../types';
import { clamp, fmt, r1, stripStress, uid } from '../lib/text';

interface Props {
  data: LessonData;
  duration: number;
  time: number;
  cues: TimedCue[];
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  updateItem: (id: string, patch: Record<string, unknown>) => void;
  updateChapter: (id: string, patch: Partial<Chapter>) => void;
  addItem: (type: InteractionType | 'chapter') => void;
  deleteItem: (id: string) => void;
  duplicateItem: (id: string) => void;
  onSeek: (t: number) => void;
  onExport: () => void;
  onImport: (f: File) => void;
  onReset: () => void;
  source: Source;
  onLoadVideo: (f: File) => void;
  onLoadUrl: (url: string) => void;
  onDemo: () => void;
}

const inp =
  'w-full rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-indigo-400 focus:bg-white/10';

const TYPE_META: Record<InteractionType | 'chapter', { label: string; cls: string; dot: string }> = {
  chapter: { label: 'Глава', cls: 'bg-white/15 text-white', dot: 'bg-white' },
  question: { label: 'Вопрос', cls: 'bg-rose-500 text-white', dot: 'bg-rose-500' },
  hint: { label: 'Подсказка', cls: 'bg-amber-400 text-slate-900', dot: 'bg-amber-400' },
  pointer: { label: 'Указатель', cls: 'bg-sky-400 text-slate-900', dot: 'bg-sky-400' },
  button: { label: 'Кнопка', cls: 'bg-violet-500 text-white', dot: 'bg-violet-500' },
};

const ROWS: (InteractionType | 'chapter' | 'subs')[] = ['chapter', 'question', 'hint', 'pointer', 'button', 'subs'];

const RES: [ResourceId, string][] = [
  ['cases', 'Таблица падежей'],
  ['numbers', 'Числа'],
  ['vocab', 'Словарь урока'],
];

function F({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</span>
      {children}
    </label>
  );
}
const Txt = ({ value, onChange, placeholder }: { value?: string; onChange: (v: string) => void; placeholder?: string }) => (
  <input className={inp} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
);
const Area = ({ value, onChange, rows = 2 }: { value?: string; onChange: (v: string) => void; rows?: number }) => (
  <textarea className={`${inp} resize-y`} rows={rows} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
);
const Num = ({ value, onChange, step = 0.1, min, max }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) => (
  <input type="number" className={inp} value={value} step={step} min={min} max={max} onChange={(e) => onChange(Number(e.target.value) || 0)} />
);
function Sel<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <select className={inp} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, l]) => (
        <option key={v} value={v} className="bg-slate-800">
          {l}
        </option>
      ))}
    </select>
  );
}
const Slider = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <div className="flex items-center gap-2">
    <input type="range" min={0} max={100} step={0.5} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1" />
    <span className="w-10 text-right font-mono text-xs text-slate-300">{value}%</span>
  </div>
);

function QuestionForm({ q, up }: { q: QuestionItem; up: (p: Partial<QuestionItem>) => void }) {
  const opts = q.options ?? [];
  const setOpt = (i: number, patch: Partial<QuestionOption>) =>
    up({
      options: opts.map((o, j) => (j === i ? { ...o, ...patch } : q.kind === 'single' && patch.correct ? { ...o, correct: false } : o)),
    });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <F label="Тип вопроса">
        <Sel<QuestionKind>
          value={q.kind}
          onChange={(v) =>
            up({
              kind: v,
              ...(v === 'order' && !q.tokens?.length ? { tokens: ['Мне', 'пожа́луйста', 'чай'], answers: ['Мне, пожа́луйста, чай.'] } : {}),
              ...(v === 'input' && !q.answers?.length ? { answers: ['спаси́бо'] } : {}),
            })
          }
          options={[
            ['single', 'Один ответ'],
            ['multi', 'Несколько ответов'],
            ['input', 'Ввод текста (+ клавиатура)'],
            ['order', 'Собрать фразу'],
          ]}
        />
      </F>
      <F label="Фраза с пропуском «…» (необязательно)">
        <Txt value={q.sentence} onChange={(v) => up({ sentence: v })} placeholder="Я хочу́ …" />
      </F>
      <F label="Вопрос (по-русски, ударение: а + U+0301)" wide>
        <Area value={q.prompt} onChange={(v) => up({ prompt: v })} />
      </F>
      <F label="Перевод вопроса · EN">
        <Txt value={q.promptTr?.en} onChange={(v) => up({ promptTr: { ...q.promptTr, en: v } })} />
      </F>
      <F label="Перевод вопроса · 中文">
        <Txt value={q.promptTr?.zh} onChange={(v) => up({ promptTr: { ...q.promptTr, zh: v } })} />
      </F>
      {(q.kind === 'single' || q.kind === 'multi') && (
        <div className="sm:col-span-2">
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Варианты ответа (✓ — правильный)</div>
          {opts.map((o, i) => (
            <div key={o.id} className="mb-1.5 flex gap-1.5">
              <button
                onClick={() => setOpt(i, { correct: !o.correct })}
                className={`w-9 shrink-0 rounded-lg font-black transition ${o.correct ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-500 hover:bg-white/20'}`}
                title="Правильный ответ"
              >
                ✓
              </button>
              <input className={inp} value={o.text} onChange={(e) => setOpt(i, { text: e.target.value })} />
              <input className={inp} value={o.feedback ?? ''} placeholder="Комментарий к варианту" onChange={(e) => setOpt(i, { feedback: e.target.value })} />
              <button onClick={() => up({ options: opts.filter((_, j) => j !== i) })} className="w-9 shrink-0 rounded-lg bg-white/10 hover:bg-rose-500/50" title="Удалить">
                ✕
              </button>
            </div>
          ))}
          <button onClick={() => up({ options: [...opts, { id: uid('o'), text: 'Новый вариант', correct: false }] })} className="text-xs font-bold text-indigo-300 hover:text-indigo-200">
            + добавить вариант
          </button>
        </div>
      )}
      {(q.kind === 'input' || q.kind === 'order') && (
        <F label="Правильные ответы (каждый с новой строки)" wide>
          <Area rows={3} value={(q.answers ?? []).join('\n')} onChange={(v) => up({ answers: v.split('\n') })} />
        </F>
      )}
      {q.kind === 'order' && (
        <F label="Слова для сборки (через |)" wide>
          <Txt value={(q.tokens ?? []).join('|')} onChange={(v) => up({ tokens: v.split('|') })} />
        </F>
      )}
      <F label="Объяснение после ответа" wide>
        <Area value={q.explanation} onChange={(v) => up({ explanation: v })} />
      </F>
      <F label="Ссылка в объяснении">
        <Sel<ResourceId | 'none'>
          value={q.link?.action.kind === 'resource' ? q.link.action.resource : 'none'}
          onChange={(v) =>
            up({
              link: v === 'none' ? undefined : { label: RES.find((r) => r[0] === v)?.[1] ?? 'Материал', action: { kind: 'resource', resource: v } },
            })
          }
          options={[['none', '— без ссылки —'], ...RES]}
        />
      </F>
    </div>
  );
}

function HintForm({ h, up }: { h: HintItem; up: (p: Partial<HintItem>) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <F label="Слово / фраза (с ударением)">
        <Txt value={h.word} onChange={(v) => up({ word: v })} />
      </F>
      <F label="Транскрипция">
        <Txt value={h.transcription} onChange={(v) => up({ transcription: v })} placeholder="[pa-ZHA-lu-sta]" />
      </F>
      <F label="Перевод · EN">
        <Txt value={h.tr.en} onChange={(v) => up({ tr: { ...h.tr, en: v } })} />
      </F>
      <F label="Перевод · 中文">
        <Txt value={h.tr.zh} onChange={(v) => up({ tr: { ...h.tr, zh: v } })} />
      </F>
      <F label="МФА (IPA)">
        <Txt value={h.ipa} onChange={(v) => up({ ipa: v })} placeholder="/pɐˈʐaləstə/" />
      </F>
      <F label="Эмодзи / картинка">
        <Txt value={h.emoji} onChange={(v) => up({ emoji: v })} />
      </F>
      <F label="Заметка (грамматика, произношение)" wide>
        <Txt value={h.note} onChange={(v) => up({ note: v })} />
      </F>
      <F label="Угол экрана">
        <Sel<HintItem['corner']>
          value={h.corner}
          onChange={(v) => up({ corner: v })}
          options={[
            ['tr', 'Справа сверху'],
            ['tl', 'Слева сверху'],
            ['br', 'Справа снизу'],
            ['bl', 'Слева снизу'],
          ]}
        />
      </F>
    </div>
  );
}

function PointerForm({ p, up }: { p: PointerItem; up: (x: Partial<PointerItem>) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <F label="Подпись (по-русски)">
        <Txt value={p.label} onChange={(v) => up({ label: v })} />
      </F>
      <F label="Сторона подписи">
        <Sel<PointerItem['side']>
          value={p.side}
          onChange={(v) => up({ side: v })}
          options={[
            ['right', 'Справа'],
            ['left', 'Слева'],
            ['top', 'Сверху'],
            ['bottom', 'Снизу'],
          ]}
        />
      </F>
      <F label="Перевод · EN">
        <Txt value={p.tr.en} onChange={(v) => up({ tr: { ...p.tr, en: v } })} />
      </F>
      <F label="Перевод · 中文">
        <Txt value={p.tr.zh} onChange={(v) => up({ tr: { ...p.tr, zh: v } })} />
      </F>
      <F label="Позиция X">
        <Slider value={p.x} onChange={(v) => up({ x: v })} />
      </F>
      <F label="Позиция Y">
        <Slider value={p.y} onChange={(v) => up({ y: v })} />
      </F>
      <p className="text-xs text-sky-300 sm:col-span-2">💡 Точку можно перетащить мышью прямо на видео — она «приклеится» к предмету даже при движении камеры.</p>
    </div>
  );
}

function ButtonForm({ b, up }: { b: ButtonItem; up: (x: Partial<ButtonItem>) => void }) {
  const a = b.action;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <F label="Текст кнопки">
        <Txt value={b.label} onChange={(v) => up({ label: v })} />
      </F>
      <F label="Иконка">
        <Txt value={b.icon} onChange={(v) => up({ icon: v })} />
      </F>
      <F label="Действие">
        <Sel<'resource' | 'seek' | 'url'>
          value={a.kind}
          onChange={(k) => up({ action: k === 'resource' ? { kind: 'resource', resource: 'cases' } : k === 'seek' ? { kind: 'seek', time: 0 } : { kind: 'url', url: 'https://' } })}
          options={[
            ['resource', 'Открыть материал'],
            ['seek', 'Перейти к моменту видео'],
            ['url', 'Внешняя ссылка'],
          ]}
        />
      </F>
      {a.kind === 'resource' && (
        <F label="Материал">
          <Sel<ResourceId> value={a.resource} onChange={(v) => up({ action: { kind: 'resource', resource: v } })} options={RES} />
        </F>
      )}
      {a.kind === 'seek' && (
        <F label="Время перехода, сек">
          <Num value={a.time} onChange={(v) => up({ action: { kind: 'seek', time: v } })} />
        </F>
      )}
      {a.kind === 'url' && (
        <F label="URL">
          <Txt value={a.url} onChange={(v) => up({ action: { kind: 'url', url: v } })} />
        </F>
      )}
      <F label="Позиция X">
        <Slider value={b.x} onChange={(v) => up({ x: v })} />
      </F>
      <F label="Позиция Y">
        <Slider value={b.y} onChange={(v) => up({ y: v })} />
      </F>
    </div>
  );
}

export function Editor(p: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [url, setUrl] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const d = p.duration > 0 ? p.duration : 1;
  const pct = (t: number) => `${(t / d) * 100}%`;

  const selItem = p.data.interactions.find((i) => i.id === p.selectedId);
  const selChapter = p.data.chapters.find((c) => c.id === p.selectedId);

  const startDrag = (e: RPointerEvent, id: string, mode: 'move' | 'resize', t0: number, dur0: number, chapter = false) => {
    e.preventDefault();
    e.stopPropagation();
    p.setSelectedId(id);
    const el = trackRef.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    const x0 = e.clientX;
    const move = (ev: PointerEvent) => {
      const dt = ((ev.clientX - x0) / w) * d;
      if (mode === 'move') {
        const nt = r1(clamp(t0 + dt, 0, Math.max(0, d - dur0)));
        if (chapter) p.updateChapter(id, { time: nt });
        else p.updateItem(id, { time: nt });
      } else p.updateItem(id, { duration: r1(clamp(dur0 + dt, 0.5, d - t0)) });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const label = (i: Interaction) =>
    i.type === 'question' ? stripStress(i.prompt) : i.type === 'hint' ? stripStress(i.word) : stripStress(i.label);

  const renderRow = (row: (typeof ROWS)[number]) => {
    if (row === 'subs')
      return p.cues.map((c) => (
        <div
          key={c.id}
          onClick={() => p.onSeek(c.start)}
          title={stripStress(c.text)}
          className="absolute bottom-1.5 top-1.5 cursor-pointer truncate rounded bg-slate-600/70 px-1 text-[10px] leading-6 text-slate-200 hover:bg-slate-500"
          style={{ left: pct(c.start), width: pct(c.end - c.start) }}
        >
          {stripStress(c.text)}
        </div>
      ));
    if (row === 'chapter')
      return p.data.chapters.map((c, i, arr) => {
        const next = arr[i + 1]?.time ?? d;
        return (
          <div
            key={c.id}
            onPointerDown={(e) => startDrag(e, c.id, 'move', c.time, 0, true)}
            className={`absolute bottom-1 top-1 flex cursor-grab items-center overflow-hidden rounded-md border-l-[3px] border-white bg-white/10 pl-1.5 pr-1 text-[11px] font-bold text-white active:cursor-grabbing ${
              p.selectedId === c.id ? 'ring-2 ring-white' : ''
            }`}
            style={{ left: pct(c.time), width: `calc(${pct(next - c.time)} - 2px)` }}
          >
            <span className="truncate">📑 {stripStress(c.title)}</span>
          </div>
        );
      });
    return p.data.interactions
      .filter((i) => i.type === row)
      .map((i) => {
        const sel = p.selectedId === i.id;
        if (i.type === 'question')
          return (
            <button
              key={i.id}
              onPointerDown={(e) => startDrag(e, i.id, 'move', i.time, 0)}
              title={label(i)}
              className={`absolute top-1/2 grid h-6 w-6 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-grab place-items-center rounded-md bg-rose-500 shadow-lg ${sel ? 'ring-2 ring-white' : ''}`}
              style={{ left: pct(i.time) }}
            >
              <span className="-rotate-45 text-xs font-black text-white">?</span>
            </button>
          );
        const meta = TYPE_META[i.type];
        return (
          <div
            key={i.id}
            onPointerDown={(e) => startDrag(e, i.id, 'move', i.time, i.duration)}
            title={label(i)}
            className={`absolute bottom-1 top-1 cursor-grab overflow-hidden rounded-md px-1.5 text-[11px] font-bold leading-7 shadow active:cursor-grabbing ${meta.cls} ${sel ? 'ring-2 ring-white' : 'opacity-90'}`}
            style={{ left: pct(i.time), width: pct(i.duration) }}
          >
            <span className="block truncate pr-2">{label(i)}</span>
            <span onPointerDown={(e) => startDrag(e, i.id, 'resize', i.time, i.duration)} className="absolute bottom-0 right-0 top-0 w-2 cursor-ew-resize bg-black/25" />
          </div>
        );
      });
  };

  const ticks: number[] = [];
  const step = d / zoom > 240 ? 30 : d / zoom > 90 ? 10 : 5;
  for (let t = 0; t <= d; t += step) ticks.push(t);

  return (
    <section className="overflow-hidden rounded-3xl bg-slate-900 text-slate-100 shadow-xl ring-1 ring-slate-800">
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-3">
        <h2 className="font-display text-base font-semibold">🛠 Редактор таймлайна</h2>
        <span className="text-xs text-slate-400">Элементы добавляются в текущую позицию ({fmt(p.time)}) · перетаскивайте их по таймлайну и по видео</span>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {(['question', 'hint', 'pointer', 'button', 'chapter'] as const).map((t) => (
            <button key={t} onClick={() => p.addItem(t)} className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold shadow transition hover:brightness-110 ${TYPE_META[t].cls}`}>
              + {TYPE_META[t].label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2 text-xs">
        <span className="text-slate-400">Видео:</span>
        <span className="max-w-[200px] truncate font-bold">{p.source.kind === 'demo' ? 'Демо-урок «В кафе»' : p.source.name}</span>
        <label className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1.5 font-bold transition hover:bg-white/20">
          ⤒ Своё видео (MP4/WebM)
          <input
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) p.onLoadVideo(f);
              e.target.value = '';
            }}
          />
        </label>
        <form
          className="flex gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) p.onLoadUrl(url.trim());
          }}
        >
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/lesson.mp4" className={`${inp} h-8 w-48 py-1 text-xs`} />
          <button className="rounded-lg bg-white/10 px-2.5 font-bold hover:bg-white/20">OK</button>
        </form>
        {p.source.kind === 'video' && (
          <button onClick={p.onDemo} className="rounded-lg bg-white/10 px-2.5 py-1.5 font-bold hover:bg-white/20">
            ↺ Демо-урок
          </button>
        )}
        <div className="ml-auto flex flex-wrap gap-1.5">
          <button onClick={p.onExport} className="rounded-lg bg-white/10 px-2.5 py-1.5 font-bold hover:bg-white/20">
            ⤓ Экспорт JSON
          </button>
          <label className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1.5 font-bold hover:bg-white/20">
            ⤒ Импорт
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) p.onImport(f);
                e.target.value = '';
              }}
            />
          </label>
          <button
            onClick={() => {
              if (confirmReset) {
                p.onReset();
                setConfirmReset(false);
              } else {
                setConfirmReset(true);
                window.setTimeout(() => setConfirmReset(false), 3000);
              }
            }}
            className={`rounded-lg px-2.5 py-1.5 font-bold transition ${confirmReset ? 'bg-rose-600 text-white' : 'bg-white/10 hover:bg-white/20'}`}
          >
            {confirmReset ? 'Точно сбросить?' : 'Сбросить к демо'}
          </button>
        </div>
      </div>

      <div className="px-4 py-3">
        <div className="flex items-center gap-3 text-xs text-slate-400">
          Масштаб
          <input type="range" min={1} max={6} step={0.5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-32" />
          <span className="font-mono">{zoom}×</span>
        </div>
        <div className="mt-2 flex">
          <div className="w-24 shrink-0 space-y-1 pt-6 text-[11px] font-bold uppercase tracking-wide text-slate-400">
            {ROWS.map((r) => (
              <div key={r} className="flex h-9 items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${r === 'subs' ? 'bg-slate-500' : TYPE_META[r].dot}`} />
                {r === 'subs' ? 'Субтитры' : r === 'chapter' ? 'Главы' : TYPE_META[r].label}
              </div>
            ))}
          </div>
          <div className="dark-scroll min-w-0 flex-1 overflow-x-auto pb-1">
            <div ref={trackRef} className="relative" style={{ width: `${zoom * 100}%` }}>
              <div
                className="relative h-6 cursor-pointer border-b border-white/10"
                onPointerDown={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  p.onSeek(clamp((e.clientX - r.left) / r.width, 0, 1) * d);
                }}
              >
                {ticks.map((t) => (
                  <span key={t} className="absolute top-0 h-full border-l border-white/15 pl-1 font-mono text-[10px] text-slate-500" style={{ left: pct(t) }}>
                    {fmt(t)}
                  </span>
                ))}
              </div>
              <div className="mt-1 space-y-1">
                {ROWS.map((r) => (
                  <div key={r} className="relative h-9 rounded-lg bg-white/[0.04]">
                    {renderRow(r)}
                  </div>
                ))}
              </div>
              <div className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-rose-500" style={{ left: pct(p.time) }}>
                <div className="absolute -left-[5px] top-0 h-3 w-3 rotate-45 rounded-sm bg-rose-500" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {(selItem || selChapter) && (
        <div className="anim-fade-up border-t border-white/10 bg-slate-950/40">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <span className={`rounded-md px-2 py-1 text-xs font-black uppercase ${TYPE_META[selItem ? selItem.type : 'chapter'].cls}`}>{TYPE_META[selItem ? selItem.type : 'chapter'].label}</span>
            <label className="flex items-center gap-1.5 text-xs text-slate-400">
              Время
              <input
                type="number"
                step={0.1}
                min={0}
                value={selItem ? selItem.time : selChapter!.time}
                onChange={(e) => {
                  const v = Math.max(0, Number(e.target.value) || 0);
                  if (selItem) p.updateItem(selItem.id, { time: v });
                  else p.updateChapter(selChapter!.id, { time: v });
                }}
                className={`${inp} h-8 w-20 py-1`}
              />
              с
            </label>
            <button
              onClick={() => {
                const v = r1(p.time);
                if (selItem) p.updateItem(selItem.id, { time: v });
                else p.updateChapter(selChapter!.id, { time: v });
              }}
              className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              ⌖ = {fmt(p.time)}
            </button>
            {selItem && selItem.type !== 'question' && (
              <label className="flex items-center gap-1.5 text-xs text-slate-400">
                Длительность
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  value={selItem.duration}
                  onChange={(e) => p.updateItem(selItem.id, { duration: Math.max(0.5, Number(e.target.value) || 0.5) })}
                  className={`${inp} h-8 w-20 py-1`}
                />
                с
              </label>
            )}
            <button onClick={() => p.onSeek(selItem ? selItem.time : selChapter!.time)} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20">
              ▶ Перейти
            </button>
            {selItem && (
              <button onClick={() => p.duplicateItem(selItem.id)} className="rounded-lg bg-white/10 px-2 py-1.5 text-xs font-bold hover:bg-white/20">
                ⧉ Дублировать
              </button>
            )}
            <button onClick={() => p.deleteItem(p.selectedId!)} className="rounded-lg bg-rose-500/20 px-2 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/40">
              🗑 Удалить
            </button>
            <button onClick={() => p.setSelectedId(null)} className="ml-auto grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10" aria-label="Закрыть">
              ✕
            </button>
          </div>
          <div className="px-4 pb-4">
            {selChapter && (
              <div className="grid gap-3 sm:grid-cols-3">
                <F label="Название главы">
                  <Txt value={selChapter.title} onChange={(v) => p.updateChapter(selChapter.id, { title: v })} />
                </F>
                <F label="EN">
                  <Txt value={selChapter.tr?.en} onChange={(v) => p.updateChapter(selChapter.id, { tr: { ...selChapter.tr, en: v } })} />
                </F>
                <F label="中文">
                  <Txt value={selChapter.tr?.zh} onChange={(v) => p.updateChapter(selChapter.id, { tr: { ...selChapter.tr, zh: v } })} />
                </F>
              </div>
            )}
            {selItem?.type === 'question' && <QuestionForm q={selItem} up={(x) => p.updateItem(selItem.id, x)} />}
            {selItem?.type === 'hint' && <HintForm h={selItem} up={(x) => p.updateItem(selItem.id, x)} />}
            {selItem?.type === 'pointer' && <PointerForm p={selItem} up={(x) => p.updateItem(selItem.id, x)} />}
            {selItem?.type === 'button' && <ButtonForm b={selItem} up={(x) => p.updateItem(selItem.id, x)} />}
          </div>
        </div>
      )}
      {!selItem && !selChapter && (
        <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">
          Выберите элемент на таймлайне или прямо на видео, чтобы изменить текст, варианты ответа, перевод и позицию. Все изменения сохраняются в браузере автоматически.
        </p>
      )}
    </section>
  );
}
