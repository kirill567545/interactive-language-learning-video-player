import { useEffect, useRef, useState } from 'react';
import type { Track } from '../types';
import { LANG_LABELS, detectLang, parseSubtitles, toSRT, toVTT } from '../lib/subtitles';
import { download } from '../lib/storage';
import { fmt, uid } from '../lib/text';

interface Props {
  duration: number;
  tracks: Track[];
  mainTrackId: string;
  trIds: string[];
  onSetMain: (id: string) => void;
  onToggleTr: (id: string) => void;
  onAdd: (list: Track[], makeMain: boolean) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, patch: Partial<Track>) => void;
  speakerName: (id: string | undefined, lang: string) => string | undefined;
  toast: (m: string) => void;
  onClose: () => void;
}

export function SubtitleManager(p: Props) {
  const [makeMain, setMakeMain] = useState(false);
  const [drag, setDrag] = useState(false);
  const [script, setScript] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  /** "Auto-transcript" from a plain script: timings are spread over the video by phrase length. */
  const fromScript = () => {
    const lines = script
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) {
      p.toast('Вставьте текст: каждая фраза с новой строки');
      return;
    }
    const parsed = lines.map((l) => {
      const m = l.match(/^([\p{Lu}][\p{L}]{0,15})[:：]\s*(.+)$/u);
      return m ? { speaker: m[1], text: m[2] } : { speaker: undefined, text: l };
    });
    const weight = (s: string) => s.length + 10;
    const total = parsed.reduce((a, l) => a + weight(l.text), 0);
    const span = Math.max(4, p.duration - 0.6);
    let t = 0.3;
    const cues = parsed.map((l, i) => {
      const d = (weight(l.text) / total) * span;
      const c = { id: `g${i}`, start: t, end: t + d * 0.9, text: l.text, speaker: l.speaker };
      t += d;
      return c;
    });
    p.onAdd([{ id: uid('trk'), lang: 'ru', label: 'Русский (из сценария)', cues, source: 'upload', fileName: 'сценарий.txt' }], true);
    setScript('');
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') p.onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [p]);

  const handleFiles = async (files: FileList | File[]) => {
    const added: Track[] = [];
    for (const f of Array.from(files)) {
      if (!/\.(srt|vtt)$/i.test(f.name)) {
        p.toast(`«${f.name}»: нужен файл .srt или .vtt`);
        continue;
      }
      const cues = parseSubtitles(await f.text());
      if (!cues.length) {
        p.toast(`В файле «${f.name}» не найдено субтитров`);
        continue;
      }
      const lang = detectLang(f.name, cues);
      added.push({ id: uid('trk'), lang, label: LANG_LABELS[lang] ?? lang.toUpperCase(), cues, source: 'upload', fileName: f.name });
    }
    if (added.length) p.onAdd(added, makeMain);
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" onClick={p.onClose}>
      <div className="anim-pop flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-900 text-xs font-black text-white">CC</span>
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">Субтитры и транскрипт</h3>
            <p className="text-xs text-slate-500">Загрузите .srt / .vtt с переводом — English, 中文 и любые другие языки</p>
          </div>
          <button onClick={p.onClose} className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-slate-100 hover:bg-slate-200" aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="thin-scroll space-y-4 overflow-y-auto p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${drag ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40'}`}
          >
            <div className="text-3xl">⤒</div>
            <div className="mt-1 font-bold text-slate-800">Перетащите файлы сюда или нажмите, чтобы выбрать</div>
            <div className="text-xs text-slate-500">.srt, .vtt · язык определяется по имени файла (lesson.en.vtt, lesson_zh.srt) или по тексту</div>
            <input
              ref={fileRef}
              type="file"
              accept=".srt,.vtt,text/vtt,application/x-subrip"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={makeMain} onChange={(e) => setMakeMain(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            Русский файл сделать основным транскриптом (слова получат тайминг автоматически)
          </label>

          <ul className="space-y-2">
            {p.tracks.map((t) => {
              const isMain = t.id === p.mainTrackId;
              const shown = p.trIds.includes(t.id);
              const last = t.cues[t.cues.length - 1];
              return (
                <li key={t.id} className={`flex flex-wrap items-center gap-2 rounded-2xl p-3 ring-1 ${isMain ? 'bg-indigo-50/50 ring-indigo-200' : 'ring-slate-200'}`}>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-xs font-black uppercase text-slate-600 ring-1 ring-slate-200">{t.lang}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-800">
                      {t.label}
                      {isMain && <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-black text-white">основной</span>}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${t.source === 'builtin' ? 'bg-slate-100 text-slate-500' : 'bg-violet-100 text-violet-700'}`}>
                        {t.source === 'builtin' ? 'встроенные' : 'загружено'}
                      </span>
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {t.cues.length} фраз · до {fmt(last?.end ?? 0)} {t.fileName && `· ${t.fileName}`}
                    </div>
                  </div>
                  {t.source === 'upload' && (
                    <select
                      value={t.lang}
                      onChange={(e) => p.onUpdate(t.id, { lang: e.target.value, label: LANG_LABELS[e.target.value] ?? e.target.value })}
                      className="h-8 rounded-lg border border-slate-200 bg-white px-1.5 text-xs font-semibold"
                      title="Язык"
                    >
                      {Object.entries(LANG_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  )}
                  {!isMain && (
                    <button
                      onClick={() => p.onToggleTr(t.id)}
                      className={`h-8 rounded-lg px-2.5 text-xs font-bold transition ${shown ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                    >
                      {shown ? '✓ Перевод' : 'Показать'}
                    </button>
                  )}
                  {!isMain && t.lang === 'ru' && (
                    <button onClick={() => p.onSetMain(t.id)} className="h-8 rounded-lg bg-slate-100 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200">
                      ★ Основной
                    </button>
                  )}
                  <button
                    onClick={() => download(`v-kafe.${t.lang}.vtt`, toVTT(t.cues, (id) => p.speakerName(id, t.lang)), 'text/vtt')}
                    className="h-8 rounded-lg px-2 text-xs font-bold text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50"
                    title="Скачать .vtt"
                  >
                    ⤓ .vtt
                  </button>
                  <button onClick={() => download(`v-kafe.${t.lang}.srt`, toSRT(t.cues))} className="h-8 rounded-lg px-2 text-xs font-bold text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50" title="Скачать .srt">
                    ⤓ .srt
                  </button>
                  {t.source === 'upload' && (
                    <button onClick={() => p.onDelete(t.id)} className="grid h-8 w-8 place-items-center rounded-lg text-sm hover:bg-rose-50" title="Удалить">
                      🗑
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="rounded-2xl bg-indigo-50/60 p-4 ring-1 ring-indigo-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="text-sm text-indigo-900">✨ Автотранскрипт из текста сценария</b>
              <span className="text-[11px] text-indigo-700/80">без .srt — таймкоды расставятся автоматически</span>
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={4}
              placeholder={'Анна: Здра́вствуйте! Добро́ пожа́ловать!\nТом: Мне, пожа́луйста, оди́н капучи́но.\n…'}
              className="mt-2 w-full resize-y rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button onClick={fromScript} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700">
                Создать транскрипт ({fmt(p.duration)})
              </button>
              <span className="text-[11px] text-slate-500">Каждая фраза — с новой строки; «Имя: текст» задаёт говорящего. Потом можно скачать .vtt и уточнить тайминг.</span>
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <b>Как это работает</b>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px]">
              <li>Фразы из файла синхронизируются с видео по таймкодам и подсвечиваются во время просмотра.</li>
              <li>Переводы показываются под русским текстом в транскрипте и второй строкой в субтитрах (до двух языков).</li>
              <li>Для основного транскрипта тайминг каждого слова рассчитывается автоматически (по слогам и паузам) — по словам можно кликать.</li>
              <li>Скачайте встроенные дорожки (⤓ .vtt), чтобы увидеть формат и отредактировать перевод.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
