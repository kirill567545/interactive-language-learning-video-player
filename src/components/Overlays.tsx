import { useRef } from 'react';
import type { PointerEvent as RPointerEvent, RefObject } from 'react';
import type { ButtonItem, HintItem, KB, LinkAction, PointerItem, SpeakerView, StressMode, TimedCue } from '../types';
import { Stressed } from './Stressed';
import { project, unproject } from './DemoScene';
import { clamp, r1 } from '../lib/text';

const pickTr = (tr: Record<string, string>, langs: string[]) => {
  const list = langs.map((l) => tr[l]).filter(Boolean);
  return list.length ? list : tr.en ? [tr.en] : [];
};

/* ---------------- word cards ---------------- */

interface HintLayerProps {
  hints: HintItem[];
  time: number;
  langs: string[];
  stress: StressMode;
  onSpeak: (t: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  editable: boolean;
}

const CORNER: Record<HintItem['corner'], string> = {
  tl: 'left-[2.2%] top-[11%] items-start',
  tr: 'right-[2.2%] top-[4%] items-end',
  bl: 'left-[2.2%] bottom-[22%] items-start',
  br: 'right-[2.2%] bottom-[22%] items-end',
};

export function HintLayer({ hints, time, langs, stress, onSpeak, selectedId, onSelect, editable }: HintLayerProps) {
  const corners: HintItem['corner'][] = ['tl', 'tr', 'bl', 'br'];
  const sm: StressMode = stress === 'off' ? 'mark' : stress;
  return (
    <>
      {corners.map((c) => {
        const list = hints.filter((h) => h.corner === c);
        if (!list.length) return null;
        return (
          <div key={c} className={`pointer-events-none absolute flex flex-col gap-[1cqw] ${CORNER[c]}`}>
            {list.map((h) => {
              const remain = clamp(1 - (time - h.time) / h.duration, 0, 1);
              return (
                <div
                  key={h.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (editable) onSelect(h.id);
                  }}
                  className={`anim-slide-r pointer-events-auto w-[clamp(148px,30cqw,330px)] overflow-hidden rounded-[clamp(10px,1.4cqw,18px)] bg-white/95 text-slate-800 shadow-2xl backdrop-blur ${
                    selectedId === h.id ? 'ring-4 ring-amber-400' : 'ring-1 ring-black/5'
                  }`}
                  style={{ fontSize: 'clamp(10px, 1.35cqw, 16px)' }}
                >
                  <div className="flex items-center gap-[0.5em] px-[1em] pt-[0.7em]">
                    <span className="text-[1.3em] leading-none">{h.emoji ?? '💡'}</span>
                    <span className="text-[0.72em] font-extrabold uppercase tracking-wider text-amber-600">Новое слово</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSpeak(h.word);
                      }}
                      className="ml-auto grid h-[2em] w-[2em] place-items-center rounded-full bg-amber-100 text-[0.95em] text-amber-700 transition hover:bg-amber-200"
                      title="Произнести"
                    >
                      🔊
                    </button>
                  </div>
                  <div className="px-[1em] pt-[0.1em] text-[1.7em] font-extrabold leading-tight text-slate-900">
                    <Stressed text={h.word} mode={sm} />
                  </div>
                  {(h.transcription || h.ipa) && (
                    <div className="px-[1em] font-mono text-[0.88em] font-semibold text-indigo-600">
                      {h.transcription} {h.ipa && <span className="font-normal text-slate-400 @max-md:hidden">{h.ipa}</span>}
                    </div>
                  )}
                  <div className="px-[1em] pb-[0.6em] pt-[0.15em] text-[1em] font-semibold text-slate-600">{pickTr(h.tr, langs).join(' · ')}</div>
                  {h.note && (
                    <div className="mx-[1em] mb-[0.8em] rounded-[0.6em] bg-amber-50 px-[0.7em] py-[0.4em] text-[0.82em] leading-snug text-amber-900 ring-1 ring-amber-200/70 @max-md:hidden">
                      ℹ️ <Stressed text={h.note} mode={sm} />
                    </div>
                  )}
                  <div className="h-[3px] bg-amber-100">
                    <div className="h-full bg-amber-400" style={{ width: `${remain * 100}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

/* ---------------- graphic pointers ---------------- */

interface PointerLayerProps {
  pointers: PointerItem[];
  kb: KB;
  langs: string[];
  stress: StressMode;
  onSpeak: (t: string) => void;
  editable: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  frameRef: RefObject<HTMLDivElement | null>;
}

const SIDE: Record<PointerItem['side'], string> = {
  right: 'left-[5px] top-0 -translate-y-1/2 flex-row',
  left: 'right-[5px] top-0 -translate-y-1/2 flex-row-reverse',
  top: 'bottom-[5px] left-0 -translate-x-1/2 flex-col-reverse',
  bottom: 'top-[5px] left-0 -translate-x-1/2 flex-col',
};

export function PointerLayer({ pointers, kb, langs, stress, onSpeak, editable, selectedId, onSelect, onMove, frameRef }: PointerLayerProps) {
  const startDrag = (e: RPointerEvent, p: PointerItem) => {
    if (!editable || !frameRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(p.id);
    const rect = frameRef.current.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const X = clamp(((ev.clientX - rect.left) / rect.width) * 100, 0, 100);
      const Y = clamp(((ev.clientY - rect.top) / rect.height) * 100, 0, 100);
      const u = unproject(kb, X, Y);
      onMove(p.id, r1(clamp(u.x, 0, 100)), r1(clamp(u.y, 0, 100)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const sm: StressMode = stress === 'off' ? 'mark' : stress;
  return (
    <>
      {pointers.map((p) => {
        const P = project(kb, p.x, p.y);
        const tr = pickTr(p.tr, langs)[0];
        const horizontal = p.side === 'left' || p.side === 'right';
        return (
          <div key={p.id} className="absolute h-0 w-0" style={{ left: `${P.x}%`, top: `${P.y}%` }}>
            <span
              onPointerDown={(e) => startDrag(e, p)}
              className={`ping-ring absolute block h-[clamp(10px,1.5cqw,18px)] w-[clamp(10px,1.5cqw,18px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400 shadow-[0_0_0_3px_rgba(255,255,255,.95)] ${
                editable ? 'cursor-move touch-none' : ''
              }`}
            />
            <div className={`absolute flex items-center ${SIDE[p.side]}`}>
              <span className={horizontal ? 'h-[2px] w-[clamp(14px,3cqw,40px)] bg-white/95 shadow' : 'h-[clamp(12px,2.6cqw,34px)] w-[2px] bg-white/95 shadow'} />
              <button
                onPointerDown={(e) => startDrag(e, p)}
                onClick={(e) => {
                  e.stopPropagation();
                  onSpeak(p.label);
                }}
                className={`on-dark anim-pop whitespace-nowrap rounded-full bg-slate-900/85 px-[0.9em] py-[0.35em] font-bold text-white shadow-xl backdrop-blur transition hover:bg-slate-900 ${
                  selectedId === p.id ? 'ring-4 ring-sky-400' : 'ring-1 ring-white/20'
                } ${editable ? 'cursor-move touch-none' : ''}`}
                style={{ fontSize: 'clamp(10px,1.35cqw,16px)' }}
                title="Нажмите, чтобы услышать"
              >
                <Stressed text={p.label} mode={sm} />
                {tr && <span className="font-medium text-sky-200"> · {tr}</span>}
                <span className="ml-[0.35em] opacity-70">🔊</span>
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
}

/* ---------------- buttons & links ---------------- */

interface ButtonLayerProps {
  buttons: ButtonItem[];
  stress: StressMode;
  onAction: (a: LinkAction) => void;
  editable: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  frameRef: RefObject<HTMLDivElement | null>;
}

export function ButtonLayer({ buttons, stress, onAction, editable, selectedId, onSelect, onMove, frameRef }: ButtonLayerProps) {
  const suppress = useRef(false);
  const down = (e: RPointerEvent, b: ButtonItem) => {
    if (!editable || !frameRef.current) return;
    e.stopPropagation();
    onSelect(b.id);
    const rect = frameRef.current.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 4) moved = true;
      if (!moved) return;
      const dx = ((ev.clientX - sx) / rect.width) * 100;
      const dy = ((ev.clientY - sy) / rect.height) * 100;
      onMove(b.id, r1(clamp(b.x + dx, 0, 92)), r1(clamp(b.y + dy, 0, 92)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) suppress.current = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <>
      {buttons.map((b) => (
        <button
          key={b.id}
          onPointerDown={(e) => down(e, b)}
          onClick={(e) => {
            e.stopPropagation();
            if (suppress.current) {
              suppress.current = false;
              return;
            }
            onAction(b.action);
          }}
          className={`anim-pop absolute flex items-center gap-[0.5em] whitespace-nowrap rounded-full bg-white/95 px-[1em] py-[0.5em] font-bold text-slate-900 shadow-xl transition hover:scale-105 hover:bg-white ${
            selectedId === b.id ? 'ring-4 ring-violet-400' : 'ring-2 ring-violet-400/60'
          } ${editable ? 'cursor-move touch-none' : ''}`}
          style={{ left: `${b.x}%`, top: `${b.y}%`, fontSize: 'clamp(10px,1.4cqw,16px)' }}
        >
          <span>{b.icon ?? '🔗'}</span>
          <Stressed text={b.label} mode={stress} />
          <span className="text-violet-500">→</span>
        </button>
      ))}
    </>
  );
}

/* ---------------- subtitles ---------------- */

interface SubProps {
  cue: TimedCue | null;
  wordIdx: number;
  trTexts: { lang: string; text: string }[];
  showRu: boolean;
  showTr: boolean;
  stress: StressMode;
  size: 'sm' | 'md' | 'lg';
  lifted: boolean;
  speaker?: SpeakerView;
  onWord: (t: number) => void;
}

const SUB_SIZE = { sm: 'clamp(11px,1.9cqw,24px)', md: 'clamp(12px,2.35cqw,30px)', lg: 'clamp(14px,3cqw,38px)' };

export function SubtitleOverlay(p: SubProps) {
  if (!p.cue) return null;
  const trs = p.showTr ? p.trTexts.filter((t) => t.text) : [];
  if (!p.showRu && !trs.length) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 flex flex-col items-center gap-[0.45cqw] px-[4%] transition-all duration-300"
      style={{ bottom: p.lifted ? 'max(19%, 92px)' : '5%', fontSize: SUB_SIZE[p.size] }}
    >
      {p.showRu && (
        <div className="on-dark sub-shadow pointer-events-auto max-w-full rounded-[0.35em] bg-black/70 px-[0.6em] py-[0.2em] text-center font-semibold leading-snug text-white">
          {p.speaker && (
            <span className="mr-[0.45em] align-middle text-[0.6em] font-extrabold uppercase tracking-wider" style={{ color: p.speaker.light }}>
              {p.speaker.name}
            </span>
          )}
          {p.cue.words.map((w, i) => (
            <span key={i}>
              {i > 0 && ' '}
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  p.onWord(w.start);
                }}
                className={`cursor-pointer rounded-[0.2em] px-[0.06em] transition-colors duration-150 hover:underline ${
                  i === p.wordIdx ? 'bg-amber-300 text-slate-900' : i < p.wordIdx ? 'text-white' : 'text-white/70'
                }`}
              >
                <Stressed text={w.text} mode={p.stress} />
              </span>
            </span>
          ))}
        </div>
      )}
      {trs.map((t) => (
        <div key={t.lang} className="sub-shadow max-w-full rounded-[0.35em] bg-black/60 px-[0.6em] py-[0.12em] text-center text-[0.78em] font-medium text-amber-100">
          {t.text}
        </div>
      ))}
    </div>
  );
}
