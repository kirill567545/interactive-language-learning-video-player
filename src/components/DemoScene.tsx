import { memo } from 'react';
import type { CSSProperties, MouseEvent as RMouseEvent } from 'react';
import type { KB, Scene, StressMode } from '../types';
import { Stressed } from './Stressed';
import { clamp, stripStress } from '../lib/text';

const F = 0.6; // crossfade seconds
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export function kbAt(scene: Scene, t: number): KB {
  const p = clamp((t - (scene.start - F)) / (scene.end - scene.start + 2 * F), 0, 1);
  return { s: lerp(scene.from.s, scene.to.s, p), x: lerp(scene.from.x, scene.to.x, p), y: lerp(scene.from.y, scene.to.y, p) };
}

/** Ken-Burns transform of the dominant scene (used to keep pointers glued to objects). */
export function sceneTransformAt(scenes: Scene[], t: number): KB {
  let cur = scenes[0];
  for (const s of scenes) if (t >= s.start) cur = s;
  return cur ? kbAt(cur, t) : { s: 1, x: 0, y: 0 };
}

export const project = (kb: KB, x: number, y: number) => ({ x: 50 + kb.s * (x - 50) + kb.x, y: 50 + kb.s * (y - 50) + kb.y });
export const unproject = (kb: KB, X: number, Y: number) => ({ x: 50 + (X - 50 - kb.x) / kb.s, y: 50 + (Y - 50 - kb.y) / kb.s });

const appear = (t: number, from: number, dur = 0.45): CSSProperties => {
  const k = clamp((t - from) / dur, 0, 1);
  return { opacity: k, transform: `translateY(${(1 - k) * 14}px)` };
};

export interface BoardInteractive {
  asking: boolean;
  selectedTexts: string[];
  checked: boolean | null;
  canSkip?: boolean;
  onToggle: (word: string) => void;
  onCheck: () => void;
  onRetry: () => void;
  onContinue: () => void;
}

interface Props {
  scenes: Scene[];
  time: number;
  stress: StressMode;
  board?: BoardInteractive;
}

export const DemoScene = memo(function DemoScene({ scenes, time, stress, board }: Props) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#2a1d14]">
      {scenes.map((sc, i) => {
        if (time < sc.start - F || time > sc.end + F) return null;
        const opacity = i === 0 ? 1 : clamp((time - (sc.start - F)) / F, 0, 1);
        const kb = kbAt(sc, time);
        return (
          <div key={sc.id} className="absolute inset-0" style={{ opacity }}>
            {sc.image && (
              <div className="absolute inset-0 will-change-transform" style={{ transform: `translate(${kb.x}%, ${kb.y}%) scale(${kb.s})` }}>
                <img
                  src={sc.image}
                  alt=""
                  draggable={false}
                  className={`h-full w-full object-cover ${sc.kind !== 'image' ? 'blur-[3px] brightness-[.5]' : ''}`}
                />
              </div>
            )}
            {sc.kind === 'title' && <TitleCard t={time} stress={stress} />}
            {sc.kind === 'board' && <Board t={time} stress={stress} board={board} />}
            {sc.kind === 'review' && <Review t={time} stress={stress} />}
            {sc.kind === 'outro' && <Outro t={time} stress={stress} />}
          </div>
        );
      })}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,.38))]" />
      <div className="pointer-events-none absolute left-[2.2%] top-[3.5%] flex items-center gap-[0.6cqw] rounded-full bg-black/35 px-[1cqw] py-[0.4cqw] text-[clamp(8px,1.1cqw,13px)] font-bold tracking-wider text-white/90 backdrop-blur-sm">
        <span className="grid h-[1.9cqw] min-h-3 w-[1.9cqw] min-w-3 place-items-center rounded-full bg-rose-500 text-[0.85em] text-white">С</span>
        СЛОВО · A1
      </div>
    </div>
  );
});

function TitleCard({ t, stress }: { t: number; stress: StressMode }) {
  const out = clamp((8.2 - t) / 0.8, 0, 1);
  const a = (d: number): CSSProperties => {
    const k = clamp((t - d + 0.5) / 0.5, 0, 1);
    return { opacity: k * out, transform: `translateY(${(1 - k) * 14}px)` };
  };
  return (
    <div className="on-dark absolute inset-0 flex flex-col items-center justify-center text-center text-white">
      <div style={a(0)} className="mb-[1.5cqw] rounded-full bg-white/15 px-[1.6cqw] py-[0.5cqw] text-[clamp(9px,1.4cqw,16px)] font-bold uppercase tracking-[0.25em] backdrop-blur">
        Уро́к 3 · Ру́сский язы́к A1
      </div>
      <div style={a(0.3)} className="relative text-[clamp(30px,9cqw,120px)] font-extrabold leading-none drop-shadow-[0_6px_30px_rgba(0,0,0,.55)]">
        <Stressed text="В кафе́" mode={stress} />
        <span className="absolute -right-[0.9em] -top-[0.1em] text-[0.55em]">
          ☕
          <span className="steam absolute left-[38%] top-[-45%] h-[0.9em] w-[0.1em] rounded-full bg-white/70 blur-[2px]" />
          <span className="steam absolute left-[55%] top-[-40%] h-[0.8em] w-[0.08em] rounded-full bg-white/60 blur-[2px] [animation-delay:1.2s]" />
        </span>
      </div>
      <div style={a(0.8)} className="mt-[2cqw] text-[clamp(11px,1.9cqw,24px)] font-semibold text-white/90">
        <Stressed text="Диало́г: зака́з, опла́та, ве́жливые фра́зы" mode={stress} />
      </div>
      <div style={a(1.2)} className="mt-[1cqw] text-[clamp(9px,1.35cqw,16px)] font-medium text-amber-200/90">
        At the café · 在咖啡馆
      </div>
    </div>
  );
}

function Board({ t, stress, board }: { t: number; stress: StressMode; board?: BoardInteractive }) {
  const S = (s: string) => <Stressed text={s} mode={stress} />;
  const asking = !!board?.asking;
  const checked = board?.checked ?? null;
  const filled = checked === true || (!asking && t >= 45.4);
  const selTexts = board?.selectedTexts ?? [];
  const interactive = asking && checked === null && !!board;
  const btn =
    'pointer-events-auto relative z-30 rounded-full px-[0.7em] py-[0.25em] font-extrabold shadow-lg transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40';
  const stop = (fn: () => void) => (e: RMouseEvent) => {
    e.stopPropagation();
    fn();
  };
  return (
    <div className="board-bg on-dark absolute inset-0">
      <div className="absolute inset-[4.5%] rounded-[2cqw] border-[0.55cqw] border-[#7a5532] shadow-[inset_0_0_60px_rgba(0,0,0,.45)]" />
      <div className="absolute inset-x-[9%] inset-y-[10%] flex flex-col justify-center gap-[1.7cqw] text-white" style={{ fontSize: 'clamp(12px, 3cqw, 40px)' }}>
        <div style={appear(t, 35.3)} className="text-[0.42em] font-bold uppercase tracking-[0.3em] text-emerald-200/80">
          Грамма́тика · Grammar · 语法
        </div>
        <div style={appear(t, 35.6)} className="font-bold">
          <span className="rounded-[0.2em] bg-amber-300/20 px-[0.2em] text-amber-200">{S('Мне')}</span> {S('капучи́но, пожа́луйста.')}
          <span className="ml-[0.5em] text-[0.5em] font-semibold text-emerald-200/80">({S('кому́?')} → {S('мне')})</span>
        </div>
        <div style={appear(t, 37.4)} className="font-bold">
          = Я <span className="text-sky-300">{S('хочу́')}</span> {S('капучи́но.')}
        </div>
        <div style={appear(t, 40.2)} className="flex flex-wrap items-center gap-x-[0.35em] gap-y-[0.2em] font-bold">
          <span>Я {S('хочу́')}</span>
          <span
            className={`inline-block min-w-[2.6em] border-b-[0.1em] border-dashed text-center ${
              checked === false ? 'border-rose-400 text-rose-300' : filled || selTexts.length ? 'border-emerald-300 text-emerald-300' : 'border-amber-300 text-amber-300'
            }`}
          >
            {filled ? (
              S('ко́фе')
            ) : selTexts.length ? (
              selTexts.map((w, k) => (
                <span key={k}>
                  {k > 0 && ' / '}
                  {S(w)}
                </span>
              ))
            ) : (
              '?'
            )}
          </span>
          {!filled &&
            ['ко́фе', 'ко́фея', 'ча́ю'].map((w, idx) => {
              const plainWord = stripStress(w);
              const isSel = selTexts.some((x) => stripStress(x) === plainWord);
              const chipCls = `rounded-[0.3em] px-[0.4em] text-[0.68em] font-semibold ring-1 transition ${
                isSel ? 'bg-amber-300 text-slate-900 ring-amber-200' : 'bg-white/10 ring-white/25'
              }`;
              if (interactive && board)
                return (
                  <button
                    key={w}
                    style={appear(t, 41 + idx * 0.5)}
                    onClick={stop(() => board.onToggle(plainWord))}
                    className={`anim-pop pointer-events-auto relative z-30 cursor-pointer hover:scale-110 ${chipCls}`}
                    aria-pressed={isSel}
                  >
                    {S(w)}?
                  </button>
                );
              return (
                <span key={w} style={appear(t, 41 + idx * 0.5)} className={chipCls}>
                  {S(w)}?
                </span>
              );
            })}
        </div>
        {asking && board && (
          <div style={appear(t, 44)} className="flex flex-wrap items-center gap-x-[0.5em] gap-y-[0.3em] text-[0.58em] font-bold">
            {checked === true && <span className="text-emerald-300">✓ Верно! «Кофе» не изменяется, а «чаю» — «немного».</span>}
            {checked === false && <span className="text-rose-300">✗ Не совсем… Помните: «кофе» не изменяется — хочу кофе. А чаю — «немного чаю».</span>}
            {checked === null && <span className="text-amber-200/90">⏸ Видео ждёт вашего ответа — выберите вариант(ы)</span>}
            {checked === null && (
              <button onClick={stop(board.onCheck)} disabled={!selTexts.length} className={`${btn} bg-emerald-500 text-white hover:bg-emerald-400`}>
                Проверить
              </button>
            )}
            {checked === false && (
              <button onClick={stop(board.onRetry)} className={`${btn} bg-white/15 text-white ring-1 ring-white/40 hover:bg-white/25`}>
                ↺ Ещё раз
              </button>
            )}
            {checked !== null && (
              <button onClick={stop(board.onContinue)} className={`${btn} bg-emerald-500 text-white hover:bg-emerald-400`}>
                Продолжить ▶
              </button>
            )}
            {checked === null && board.canSkip && (
              <button onClick={stop(board.onContinue)} className="pointer-events-auto relative z-30 rounded-full px-[0.6em] py-[0.25em] text-white/60 transition hover:text-white">
                Пропустить ✕
              </button>
            )}
          </div>
        )}
        <div style={appear(t, 45.8)} className="font-bold text-emerald-300">
          ✓ {S('ко́фе')} → {S('ко́фе')}
          <span className="ml-[0.4em] text-[0.52em] font-semibold text-white/80">({S('не изменя́ется')} · indeclinable)</span>
          <span className="ml-[0.6em] text-[0.7em] text-rose-300 line-through decoration-[0.08em]">{S('ко́фея')}</span>
        </div>
        <div style={appear(t, 51)} className="font-bold text-emerald-300">
          ✓ чай / {S('ча́ю')}
          <span className="ml-[0.4em] text-[0.52em] font-semibold text-white/80">({S('немно́го ча́я')} · some tea)</span>
        </div>
      </div>
    </div>
  );
}

const REVIEW = [
  { at: 95, ru: 'Мне, пожа́луйста, капучи́но.', en: 'A cappuccino for me, please.', icon: '☕' },
  { at: 99, ru: 'Ско́лько сто́ит?', en: 'How much is it?', icon: '💬' },
  { at: 102.2, ru: 'Мо́жно ка́ртой?', en: 'Can I pay by card?', icon: '💳' },
];

function Review({ t, stress }: { t: number; stress: StressMode }) {
  return (
    <div className="on-dark absolute inset-0 flex items-center">
      <div className="ml-auto mr-[6%] w-[58%] space-y-[1.2cqw]">
        <div style={appear(t, 91.1)} className="text-[clamp(10px,1.5cqw,19px)] font-bold uppercase tracking-[0.3em] text-amber-200">
          Повторе́ние · Review · 复习
        </div>
        {REVIEW.map((r) => {
          const active = t >= r.at && t < r.at + 3.6;
          return (
            <div
              key={r.at}
              style={appear(t, r.at - 0.25)}
              className={`flex items-center gap-[1.4cqw] rounded-[1.4cqw] px-[2cqw] py-[1.1cqw] transition-colors duration-300 ${active ? 'bg-white text-slate-900 shadow-2xl' : 'bg-white/15 text-white'}`}
            >
              <span className="text-[clamp(16px,3cqw,38px)]">{r.icon}</span>
              <div>
                <div className={`text-[clamp(13px,2.6cqw,34px)] font-extrabold ${active ? '' : 'on-dark'}`}>
                  <Stressed text={r.ru} mode={stress} />
                </div>
                <div className={`text-[clamp(9px,1.35cqw,17px)] ${active ? 'text-slate-500' : 'text-white/70'}`}>{r.en}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const CONFETTI = ['#f43f5e', '#f59e0b', '#10b981', '#6366f1', '#0ea5e9'];

function Outro({ t, stress }: { t: number; stress: StressMode }) {
  const e = t - 106.6;
  return (
    <div className="on-dark absolute inset-0 flex flex-col items-center justify-center overflow-hidden text-center text-white">
      {Array.from({ length: 24 }).map((_, i) => {
        const y = ((e * (16 + (i % 5) * 6) + i * 23) % 120) - 10;
        const x = ((i * 41) % 100) + Math.sin(e * 2 + i) * 2;
        return (
          <span
            key={i}
            className="absolute h-[1.2cqw] w-[0.6cqw] rounded-sm"
            style={{ left: `${x}%`, top: `${y}%`, background: CONFETTI[i % 5], transform: `rotate(${e * 160 + i * 40}deg)`, opacity: clamp(e / 0.6, 0, 1) }}
          />
        );
      })}
      <div style={appear(t, 106.8)} className="text-[clamp(24px,5.5cqw,72px)]">🎉</div>
      <div style={appear(t, 107.1)} className="text-[clamp(24px,6.5cqw,90px)] font-extrabold drop-shadow-lg">
        <Stressed text="Отли́чно!" mode={stress} />
      </div>
      <div style={appear(t, 108.2)} className="mt-[0.5cqw] text-[clamp(14px,3cqw,40px)] font-bold text-amber-200">
        <Stressed text="Вы молоде́ц!" mode={stress} />
      </div>
      <div style={appear(t, 111.2)} className="mt-[2.5cqw] max-w-[72%] rounded-[1.2cqw] bg-white/15 px-[2cqw] py-[1cqw] text-[clamp(11px,2cqw,26px)] font-semibold backdrop-blur">
        <Stressed text="Тепе́рь вы мо́жете заказа́ть ко́фе по-ру́сски!" mode={stress} />
      </div>
    </div>
  );
}
