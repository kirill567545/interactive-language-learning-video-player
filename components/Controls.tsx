import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AnswerRecord, Chapter, Interaction, Settings, StressMode, Track } from '../types';
import { clamp, fmt, stripStress } from '../lib/text';
import { ExitFsIcon, FsIcon, MuteIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon, VolumeIcon } from './Icons';

interface ControlsProps {
  visible: boolean;
  time: number;
  duration: number;
  playing: boolean;
  chapters: Chapter[];
  markers: Interaction[];
  answers: Record<string, AnswerRecord>;
  chapterTitle: string;
  rate: number;
  volume: number;
  muted: boolean;
  settings: Settings;
  setSettings: (fn: (s: Settings) => Settings) => void;
  trackOptions: Track[];
  isDemo: boolean;
  ruVoice: boolean;
  ttsOk: boolean;
  fullscreen: boolean;
  menu: string | null;
  setMenu: (m: string | null) => void;
  cueTextAt: (t: number) => string | undefined;
  on: {
    toggle(): void;
    seek(t: number): void;
    repeat(): void;
    prev(): void;
    next(): void;
    rate(r: number): void;
    volume(v: number): void;
    mute(m: boolean): void;
    fullscreen(): void;
    marker(i: Interaction): void;
    openSubs(): void;
  };
}

function IconBtn({ onClick, label, children, className = '' }: { onClick: () => void; label: string; children: ReactNode; className?: string }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={label}
      aria-label={label}
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/90 transition hover:bg-white/15 hover:text-white ${className}`}
    >
      {children}
    </button>
  );
}

export function Controls(p: ControlsProps) {
  const { settings: s, setSettings } = p;
  const toggleTr = (id: string) =>
    setSettings((st) => ({
      ...st,
      showTr: true,
      trIds: st.trIds.includes(id) ? st.trIds.filter((x) => x !== id) : [...st.trIds, id].slice(-2),
    }));
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-12 transition-opacity duration-300 ${
        p.visible ? 'opacity-100 [&>*]:pointer-events-auto' : 'opacity-0'
      }`}
    >
      <Timeline {...p} />
      <div className="flex items-center gap-0.5 px-[1.5%] pb-2 text-white sm:gap-1">
        <IconBtn onClick={p.on.toggle} label={p.playing ? 'Пауза (пробел)' : 'Смотреть (пробел)'} className="h-10 w-10">
          {p.playing ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6" />}
        </IconBtn>
        <IconBtn onClick={p.on.repeat} label="Повторить фразу (R)">
          <RepeatIcon />
        </IconBtn>
        <IconBtn onClick={p.on.prev} label="Предыдущая глава" className="hidden sm:grid">
          <PrevIcon />
        </IconBtn>
        <IconBtn onClick={p.on.next} label="Следующая глава" className="hidden sm:grid">
          <NextIcon />
        </IconBtn>
        <div className="group/vol flex items-center">
          <IconBtn onClick={() => p.on.mute(!p.muted)} label="Звук (M)">
            {p.muted || p.volume === 0 ? <MuteIcon /> : <VolumeIcon />}
          </IconBtn>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={p.muted ? 0 : p.volume}
            onChange={(e) => {
              p.on.volume(Number(e.target.value));
              if (p.muted) p.on.mute(false);
            }}
            aria-label="Громкость"
            className="w-0 opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100 focus:w-20 focus:opacity-100"
          />
        </div>
        <div className="ml-1 whitespace-nowrap font-mono text-xs tabular-nums text-white/90 sm:text-sm">
          {fmt(p.time)} <span className="text-white/50">/ {fmt(p.duration)}</span>
        </div>
        {p.chapterTitle && <div className="ml-2 hidden min-w-0 truncate text-sm font-semibold text-white/80 md:block">· {stripStress(p.chapterTitle)}</div>}
        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          <button
            onClick={() => p.setMenu(p.menu === 'speed' ? null : 'speed')}
            className={`h-8 rounded-full px-2.5 text-xs font-extrabold transition hover:bg-white/15 sm:text-sm ${p.menu === 'speed' ? 'bg-white/20' : ''}`}
            title="Скорость"
          >
            {p.rate}×
          </button>
          <button
            onClick={() => p.setMenu(p.menu === 'cc' ? null : 'cc')}
            className={`h-8 rounded-md border-2 px-1.5 text-[11px] font-black leading-none transition hover:bg-white/15 ${
              s.showRu || s.showTr ? 'border-white bg-white text-slate-900 hover:bg-white/80' : 'border-white/70 text-white'
            }`}
            title="Субтитры и перевод (C)"
          >
            CC
          </button>
          <IconBtn onClick={p.on.fullscreen} label="Полный экран (F)">
            {p.fullscreen ? <ExitFsIcon /> : <FsIcon />}
          </IconBtn>
        </div>
      </div>

      {p.menu === 'speed' && (
        <Menu>
          <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-white/50">Скорость</div>
          {[0.5, 0.75, 1, 1.25, 1.5].map((r) => (
            <button
              key={r}
              onClick={() => {
                p.on.rate(r);
                p.setMenu(null);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10 ${p.rate === r ? 'font-bold text-rose-300' : ''}`}
            >
              {r === 1 ? 'Обычная' : `${r}×`} {p.rate === r && '✓'}
            </button>
          ))}
          <p className="mt-1 px-1 text-[11px] text-white/50">Медленно — удобно для аудирования</p>
        </Menu>
      )}

      {p.menu === 'cc' && (
        <Menu wide>
          <Row label="Русские субтитры">
            <Toggle on={s.showRu} set={(v) => setSettings((st) => ({ ...st, showRu: v }))} />
          </Row>
          <Row label="Перевод в субтитрах">
            <Toggle on={s.showTr} set={(v) => setSettings((st) => ({ ...st, showTr: v }))} />
          </Row>
          <div className="mt-2 text-[11px] font-bold uppercase tracking-wider text-white/50">Язык перевода (до 2)</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {p.trackOptions.map((t) => (
              <button
                key={t.id}
                onClick={() => toggleTr(t.id)}
                className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 transition ${
                  s.trIds.includes(t.id) ? 'bg-rose-500 text-white ring-rose-400' : 'bg-white/5 text-white/80 ring-white/20 hover:bg-white/15'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="mt-3 text-[11px] font-bold uppercase tracking-wider text-white/50">Ударения</div>
          <Seg<StressMode>
            value={s.stress}
            set={(v) => setSettings((st) => ({ ...st, stress: v }))}
            options={[
              ['mark', 'а́ знак'],
              ['color', 'цвет'],
              ['off', 'выкл.'],
            ]}
          />
          <div className="mt-3 text-[11px] font-bold uppercase tracking-wider text-white/50">Размер субтитров</div>
          <Seg<'sm' | 'md' | 'lg'>
            value={s.subSize}
            set={(v) => setSettings((st) => ({ ...st, subSize: v }))}
            options={[
              ['sm', 'S'],
              ['md', 'M'],
              ['lg', 'L'],
            ]}
          />
          <div className="mt-3 space-y-1 border-t border-white/10 pt-2">
            {p.isDemo && (
              <Row label="Озвучка диалога (синтез речи)">
                <Toggle on={s.tts} set={(v) => setSettings((st) => ({ ...st, tts: v }))} />
              </Row>
            )}
            {p.isDemo && (!p.ttsOk || !p.ruVoice) && (
              <p className="text-[11px] leading-snug text-amber-300/90">
                {p.ttsOk ? 'Русский голос в браузере не найден — озвучка может звучать с акцентом.' : 'Браузер не поддерживает синтез речи.'}
              </p>
            )}
            <Row label="Запретить перемотку через вопросы">
              <Toggle on={s.noSkip} set={(v) => setSettings((st) => ({ ...st, noSkip: v }))} />
            </Row>
          </div>
          <button
            onClick={() => {
              p.setMenu(null);
              p.on.openSubs();
            }}
            className="mt-3 w-full rounded-lg bg-white/10 py-2 text-sm font-bold transition hover:bg-white/20"
          >
            ⤒ Загрузить .srt / .vtt
          </button>
        </Menu>
      )}
    </div>
  );
}

function Menu({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`dark-scroll anim-fade-up absolute bottom-full right-2 mb-1 max-h-[44cqw] overflow-y-auto rounded-xl bg-slate-900/95 p-3 text-sm text-white shadow-2xl ring-1 ring-white/10 backdrop-blur ${
        wide ? 'w-[min(300px,92cqw)]' : 'w-44'
      }`}
    >
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-[13px] text-white/90">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, set }: { on: boolean; set: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => set(!on)} className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-rose-500' : 'bg-white/25'}`}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  );
}

function Seg<T extends string>({ value, set, options }: { value: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="mt-1.5 flex rounded-lg bg-white/10 p-0.5">
      {options.map(([v, l]) => (
        <button key={v} onClick={() => set(v)} className={`flex-1 rounded-md py-1 text-xs font-bold transition ${value === v ? 'bg-white text-slate-900' : 'text-white/80 hover:text-white'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/* ---------------- timeline with chapters & interaction markers ---------------- */

function Timeline(p: ControlsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const dragging = useRef(false);
  const d = p.duration > 0 ? p.duration : 1;
  const tAt = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return 0;
    return clamp((clientX - r.left) / r.width, 0, 1) * d;
  };
  const chs = p.chapters.filter((c) => c.time < d);
  const segs = chs.map((c, i) => ({ id: c.id, title: c.title, start: i === 0 ? 0 : c.time, end: i < chs.length - 1 ? chs[i + 1].time : d }));
  if (!segs.length) segs.push({ id: '_all', title: '', start: 0, end: d });
  const hoverSeg = hover !== null ? segs.filter((sg) => hover >= sg.start).pop() : undefined;
  const hoverText = hover !== null ? p.cueTextAt(hover) : undefined;

  return (
    <div className="group/tl relative px-[2%]">
      <div className="relative h-5">
        {p.markers
          .filter((m) => m.time <= d)
          .map((m) => {
            const left = `${(m.time / d) * 100}%`;
            if (m.type === 'question') {
              const a = p.answers[m.id];
              const cls = a ? (a.correct ? 'bg-emerald-500' : 'bg-orange-500') : 'bg-rose-500';
              return (
                <button
                  key={m.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    p.on.marker(m);
                  }}
                  title={`Вопрос · ${fmt(m.time)}`}
                  className={`absolute bottom-0.5 z-10 grid h-4 w-4 -translate-x-1/2 place-items-center rounded-full text-[10px] font-black text-white shadow ring-2 ring-white/90 transition hover:scale-125 ${cls}`}
                  style={{ left }}
                >
                  {a ? (a.correct ? '✓' : '!') : '?'}
                </button>
              );
            }
            const color = m.type === 'hint' ? 'bg-amber-400' : m.type === 'pointer' ? 'bg-sky-400' : 'bg-violet-400';
            return (
              <button
                key={m.id}
                onClick={(e) => {
                  e.stopPropagation();
                  p.on.marker(m);
                }}
                title={`${fmt(m.time)} · ${m.type === 'hint' ? `Подсказка: ${stripStress(m.word)}` : m.type === 'pointer' ? `Указатель: ${stripStress(m.label)}` : `Кнопка: ${stripStress(m.label)}`}`}
                className="group/m absolute bottom-0 grid h-4 w-3 -translate-x-1/2 place-items-center"
                style={{ left }}
              >
                <span className={`h-1.5 w-1.5 rounded-full ring-1 ring-black/40 transition group-hover/m:scale-150 ${color}`} />
              </button>
            );
          })}
      </div>
      <div
        ref={ref}
        role="slider"
        aria-label="Таймлайн видео"
        aria-valuemin={0}
        aria-valuemax={Math.round(d)}
        aria-valuenow={Math.round(p.time)}
        tabIndex={0}
        className="relative flex h-4 cursor-pointer touch-none items-center"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          p.on.seek(tAt(e.clientX));
        }}
        onPointerMove={(e) => {
          const t = tAt(e.clientX);
          setHover(t);
          if (dragging.current) p.on.seek(t);
        }}
        onPointerUp={(e) => {
          dragging.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onPointerLeave={() => setHover(null)}
      >
        <div className="relative h-1.5 w-full transition-all duration-150 group-hover/tl:h-2.5">
          {segs.map((sg, i) => {
            const fill = clamp((p.time - sg.start) / (sg.end - sg.start), 0, 1) * 100;
            const hov = hover !== null ? clamp((hover - sg.start) / (sg.end - sg.start), 0, 1) * 100 : 0;
            const last = i === segs.length - 1;
            return (
              <div
                key={sg.id}
                className="absolute inset-y-0 overflow-hidden rounded-full bg-white/25"
                style={{ left: `${(sg.start / d) * 100}%`, width: last ? `${((sg.end - sg.start) / d) * 100}%` : `calc(${((sg.end - sg.start) / d) * 100}% - 3px)` }}
              >
                <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${hov}%` }} />
                <div className="absolute inset-y-0 left-0 bg-rose-500" style={{ width: `${fill}%` }} />
              </div>
            );
          })}
        </div>
        <div
          className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-75 rounded-full bg-rose-500 shadow ring-2 ring-white transition group-hover/tl:scale-110"
          style={{ left: `${(p.time / d) * 100}%` }}
        />
        {hover !== null && (
          <div
            className="pointer-events-none absolute bottom-6 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900/95 px-2.5 py-1.5 text-center text-xs text-white shadow-xl ring-1 ring-white/10"
            style={{ left: `${clamp((hover / d) * 100, 10, 90)}%` }}
          >
            <div className="font-bold">
              {fmt(hover)}
              {hoverSeg?.title && <span className="font-semibold text-white/70"> · {stripStress(hoverSeg.title)}</span>}
            </div>
            {hoverText && <div className="max-w-[260px] truncate text-[11px] text-amber-200">«{stripStress(hoverText)}»</div>}
          </div>
        )}
      </div>
    </div>
  );
}
