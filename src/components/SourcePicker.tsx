import { useEffect, useRef, useState } from 'react';
import type { Source, SourceKind, Track } from '../types';
import { detectLang, parseSubtitles } from '../lib/subtitles';

interface Props {
  source: Source;
  onChange: (s: Source) => void;
  /** subtitle track uploaded by the user (used in video mode) */
  subtitleTrack: Track | null;
  onSubtitleTrack: (t: Track | null) => void;
}

const TABS: { kind: SourceKind; label: string }[] = [
  { kind: 'demo', label: 'Демо «В кафе»' },
  { kind: 'video', label: 'Видеофайл' },
];

/**
 * Lets a teacher switch the player between the built-in demo lesson and a
 * video file (local file or a hosted MP4/WebM URL). In video mode the user can
 * also attach an .srt/.vtt subtitle file: the player then studies its timings,
 * splits every cue into words and highlights the word being spoken.
 */
export function SourcePicker({ source, onChange, subtitleTrack, onSubtitleTrack }: Props) {
  const [videoUrl, setVideoUrl] = useState(source.kind === 'video' && !source.url.startsWith('blob:') ? source.url : '');
  const [subError, setSubError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const subsInputRef = useRef<HTMLInputElement>(null);
  const localVideoUrlRef = useRef<string | null>(null);
  const sel = source.kind;
  const isLocalVideo = source.kind === 'video' && source.url.startsWith('blob:');

  // keep the URL field in sync when the source is applied elsewhere
  useEffect(() => {
    if (source.kind === 'video' && !source.url.startsWith('blob:')) setVideoUrl(source.url);
    else if (source.kind === 'video') setVideoUrl('');
  }, [source.kind, source.kind === 'video' ? source.url : '']);

  // revoke the previous local-file object URL when replaced / unmounted
  useEffect(
    () => () => {
      if (localVideoUrlRef.current) URL.revokeObjectURL(localVideoUrlRef.current);
    },
    [],
  );

  const apply = (kind: SourceKind) => {
    if (kind === 'demo') onChange({ kind: 'demo' });
    else if (source.kind !== 'video') onChange({ kind: 'video', name: 'Видеофайл', url: videoUrl.trim() });
    else onChange(source);
  };

  const pickVideoFile = (file: File | undefined) => {
    if (!file) return;
    if (localVideoUrlRef.current) URL.revokeObjectURL(localVideoUrlRef.current);
    const url = URL.createObjectURL(file);
    localVideoUrlRef.current = url;
    setVideoUrl('');
    onChange({ kind: 'video', name: file.name, url });
  };

  const pickSubtitles = async (file: File | undefined) => {
    if (!file) return;
    setSubError(null);
    setBusy(true);
    try {
      const cues = parseSubtitles(await file.text());
      if (!cues.length) {
        setSubError('Не удалось прочитать субтитры: нужен файл .srt или .vtt с таймкодами (00:00:01,000 --> …).');
        return;
      }
      const lang = detectLang(file.name, cues);
      onSubtitleTrack({
        id: 'upload-main',
        lang,
        label: file.name,
        cues,
        source: 'upload',
        fileName: file.name,
      });
    } catch {
      setSubError('Не удалось прочитать файл субтитров.');
    } finally {
      setBusy(false);
    }
  };

  const tabCls = (kind: SourceKind) =>
    `h-8 rounded-full px-3 text-xs font-bold transition ${
      sel === kind
        ? 'bg-rose-500 text-white shadow-sm shadow-rose-500/30'
        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-900'
    }`;

  const btnCls =
    'inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-700 disabled:opacity-50';

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
      <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">Источник</span>
      {TABS.map((t) => (
        <button
          key={t.kind}
          type="button"
          aria-pressed={sel === t.kind}
          className={tabCls(t.kind)}
          onClick={() => apply(t.kind)}
        >
          {t.label}
        </button>
      ))}

      {sel === 'video' && (
        <>
          <button type="button" className={btnCls} onClick={() => videoInputRef.current?.click()}>
            🎬 Выбрать видеофайл
          </button>
          <input
            ref={videoInputRef}
            type="file"
            aria-label="Видеофайл с компьютера"
            accept="video/*,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(e) => {
              pickVideoFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            onBlur={() => {
              if (localVideoUrlRef.current) {
                URL.revokeObjectURL(localVideoUrlRef.current);
                localVideoUrlRef.current = null;
              }
              onChange({ kind: 'video', name: 'Видеофайл', url: videoUrl.trim() });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            placeholder="…или вставьте URL видеофайла: https://…/video.mp4"
            className="h-8 min-w-[220px] flex-1 rounded-full bg-slate-50 px-3 text-xs text-slate-800 outline-none ring-1 ring-slate-200 placeholder:text-slate-400 focus:bg-white focus:ring-rose-400"
          />

          <button
            type="button"
            className={btnCls}
            disabled={busy}
            onClick={() => subsInputRef.current?.click()}
          >
            💬 {subtitleTrack ? 'Заменить субтитры' : 'Подключить субтитры'}
          </button>
          <input
            ref={subsInputRef}
            type="file"
            aria-label="Файл субтитров"
            accept=".srt,.vtt,text/vtt"
            className="hidden"
            onChange={(e) => {
              void pickSubtitles(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {subtitleTrack && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
              💬 {subtitleTrack.fileName ?? subtitleTrack.label} · {subtitleTrack.cues.length} реплик
              <button
                type="button"
                aria-label="Убрать субтитры"
                title="Убрать субтитры"
                className="grid h-4 w-4 place-items-center rounded-full bg-emerald-200/70 text-[10px] leading-none text-emerald-800 transition hover:bg-emerald-300"
                onClick={() => onSubtitleTrack(null)}
              >
                ✕
              </button>
            </span>
          )}
          {subError && <span className="w-full text-[11px] font-semibold leading-snug text-rose-600">{subError}</span>}
          <span className="w-full text-[11px] leading-snug text-slate-500">
            Подключите файл субтитров <b>.srt / .vtt</b> к этому видео: программа разберёт реплики на слова,
            рассчитает тайминг каждого слова и будет подсвечивать произносимое слово в субтитрах поверх видео и в транскрипте.
            {isLocalVideo
              ? ' Локальный видеофайл действует до перезагрузки страницы; субтитры сохраняются в браузере.'
              : ' Можно также выбрать видеофайл с компьютера кнопкой выше.'}
          </span>
        </>
      )}
    </div>
  );
}
