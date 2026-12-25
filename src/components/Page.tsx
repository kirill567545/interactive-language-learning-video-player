import type { Track } from '../types';
import { fmt } from '../lib/text';
import { PlayIcon } from './Icons';

export function Header({ teacher, setTeacher }: { teacher: boolean; setTeacher: (v: boolean) => void }) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-[#f6f5f2]/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-3 py-3 sm:px-6">
        <a href="#" className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-rose-500 font-display text-lg font-bold text-white shadow-lg shadow-rose-500/30">С</span>
          <span className="leading-tight">
            <span className="block font-display text-[17px] font-semibold text-slate-900">Слово</span>
            <span className="block text-[11px] font-semibold text-slate-500">школа русского языка</span>
          </span>
        </a>
        <nav className="ml-6 hidden items-center gap-1 text-sm font-semibold text-slate-600 md:flex">
          {['Курсы', 'Видеоуроки', 'Преподаватели', 'Цены'].map((l, i) => (
            <a key={l} href="#" className={`rounded-xl px-3 py-2 transition ${i === 1 ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'hover:text-slate-900'}`}>
              {l}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-sm font-bold text-slate-700 shadow-sm ring-1 ring-slate-200">
          <span className="hidden sm:inline">👩‍🏫 Режим преподавателя</span>
          <span className="sm:hidden">👩‍🏫</span>
          <button
            role="switch"
            aria-checked={teacher}
            aria-label="Режим преподавателя"
            onClick={() => setTeacher(!teacher)}
            className={`relative h-6 w-11 rounded-full transition ${teacher ? 'bg-indigo-600' : 'bg-slate-300'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${teacher ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </div>
      </div>
    </header>
  );
}

interface LessonHeaderProps {
  watchedPct: number;
  answered: number;
  correct: number;
  total: number;
  duration: number;
  trackOptions: Track[];
  trIds: string[];
  toggleTr: (id: string) => void;
  onOpenSubs: () => void;
}

export function LessonHeader(p: LessonHeaderProps) {
  const pct = p.total ? Math.round((p.correct / p.total) * 100) : 0;
  return (
    <section className="pt-5">
      <div className="text-xs font-semibold text-slate-500">
        Видеоуроки <span className="mx-1 text-slate-300">›</span> Уровень A1 <span className="mx-1 text-slate-300">›</span> Урок 3
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            В кафе <span className="align-middle text-2xl sm:text-3xl">☕</span>
          </h1>
          <p className="mt-1.5 max-w-2xl text-[15px] text-slate-600">
            Интерактивный видеоурок: заказываем кофе, спрашиваем цену и платим картой. Вопросы прямо в видео, карточки слов с ударением и синхронный двуязычный транскрипт.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">A1 · начальный</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">⏱ {fmt(p.duration)}</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">❓ {p.total} вопроса</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-slate-200">🗣 диалог · 3 голоса</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
          <div className="grid h-14 w-14 place-items-center rounded-full" style={{ background: `conic-gradient(#10b981 ${pct * 3.6}deg, #e2e8f0 0)` }}>
            <div className="grid h-11 w-11 place-items-center rounded-full bg-white text-xs font-extrabold text-slate-800">
              {p.correct}/{p.total}
            </div>
          </div>
          <div className="text-xs">
            <div className="font-bold text-slate-800">Просмотрено {p.watchedPct}%</div>
            <div className="text-slate-500">
              Ответов: {p.answered} из {p.total}
            </div>
          </div>
          <div className="h-10 w-px bg-slate-200" />
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Перевод · Translation · 翻译</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {p.trackOptions.map((t) => (
                <button
                  key={t.id}
                  onClick={() => p.toggleTr(t.id)}
                  className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 transition ${
                    p.trIds.includes(t.id) ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <button onClick={p.onOpenSubs} className="rounded-full px-2.5 py-1 text-xs font-bold text-indigo-600 ring-1 ring-indigo-200 hover:bg-indigo-50" title="Загрузить .srt/.vtt">
                + файл
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StartOverlay({ onPlay, duration, questions }: { onPlay: () => void; duration: number; questions: number }) {
  return (
    <div
      className="absolute inset-0 z-10 flex cursor-pointer flex-col items-center justify-center bg-gradient-to-t from-black/75 via-black/35 to-black/20"
      onClick={(e) => {
        e.stopPropagation();
        onPlay();
      }}
    >
      <span className="grid h-[clamp(56px,11cqw,112px)] w-[clamp(56px,11cqw,112px)] place-items-center rounded-full bg-white/95 text-rose-500 shadow-2xl transition hover:scale-105">
        <PlayIcon className="ml-[8%] h-[46%] w-[46%]" />
      </span>
      <div className="mt-[2cqw] text-[clamp(14px,2.4cqw,28px)] font-extrabold text-white drop-shadow">Начать урок «В кафе»</div>
      <div className="mt-[0.8cqw] flex flex-wrap justify-center gap-[0.8cqw] px-4 text-[clamp(9px,1.25cqw,14px)] font-bold text-white/90">
        <span className="rounded-full bg-white/15 px-[1cqw] py-[0.3cqw] backdrop-blur">⏱ {fmt(duration)}</span>
        <span className="rounded-full bg-white/15 px-[1cqw] py-[0.3cqw] backdrop-blur">❓ {questions} вопроса с паузой</span>
        <span className="rounded-full bg-white/15 px-[1cqw] py-[0.3cqw] backdrop-blur">💡 карточки слов</span>
        <span className="rounded-full bg-white/15 px-[1cqw] py-[0.3cqw] backdrop-blur">📝 RU · EN · 中文</span>
      </div>
    </div>
  );
}

export function TeacherHint({ onEnable }: { onEnable: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 p-4 text-white shadow-lg shadow-indigo-600/20">
      <span className="text-2xl">👩‍🏫</span>
      <p className="min-w-0 flex-1 text-sm">
        <b>Вы преподаватель?</b> Включите редактор: размещайте вопросы, подсказки, указатели и кнопки прямо на таймлайне, загружайте своё видео и субтитры с переводом.
      </p>
      <button onClick={onEnable} className="rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-indigo-700 shadow transition hover:bg-indigo-50">
        Открыть редактор
      </button>
    </div>
  );
}

const FEATURES = [
  { icon: '❓', title: 'Всплывающие вопросы', text: 'Видео встаёт на паузу, пока ученик не ответит. Один или несколько ответов, ввод с русской клавиатурой, сборка фразы.', at: 40, color: 'bg-rose-50 ring-rose-200' },
  { icon: '💡', title: 'Подсказки и указатели', text: 'Карточки слов с ударением и транскрипцией, графические указатели на предметы в кадре, озвучка по клику.', at: 8.2, color: 'bg-amber-50 ring-amber-200' },
  { icon: '🔗', title: 'Кнопки и ссылки', text: 'Переход к таблице падежей, числам, словарю урока или к нужному моменту видео.', at: 35, color: 'bg-violet-50 ring-violet-200' },
  { icon: '📑', title: 'Интерактивное оглавление', text: 'Главы на таймлайне и в списке, прогресс по каждой главе, переход в один клик.', at: 56.6, color: 'bg-indigo-50 ring-indigo-200' },
  { icon: '📝', title: 'Автотранскрипт и субтитры', text: 'Синхронная подсветка слов, клик по слову — переход к секунде. Загрузка .srt/.vtt с переводом.', at: 11.2, color: 'bg-emerald-50 ring-emerald-200' },
];

export function FeaturesSection({ onShow }: { onShow: (t: number) => void }) {
  return (
    <section className="mt-12">
      <h2 className="font-display text-2xl font-semibold text-slate-900">Что умеет плеер</h2>
      <p className="mt-1 text-slate-600">Нажмите «Показать», чтобы перейти к примеру в уроке.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {FEATURES.map((f) => (
          <div key={f.title} className={`flex flex-col rounded-3xl p-4 ring-1 ${f.color}`}>
            <div className="text-2xl">{f.icon}</div>
            <h3 className="mt-2 font-bold text-slate-900">{f.title}</h3>
            <p className="mt-1 flex-1 text-sm text-slate-600">{f.text}</p>
            <button onClick={() => onShow(f.at)} className="mt-3 self-start rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-900 hover:text-white">
              Показать · {fmt(f.at)} ▶
            </button>
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 rounded-3xl bg-white p-4 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
        <b className="text-slate-900">⌨ Горячие клавиши:</b>
        {[
          ['Пробел', 'пауза'],
          ['← →', '±5 сек'],
          ['R', 'повторить фразу'],
          ['J / L', 'пред./след. фраза'],
          ['C', 'субтитры'],
          ['T', 'перевод'],
          ['F', 'полный экран'],
          ['M', 'звук'],
        ].map(([k, v]) => (
          <span key={k}>
            <kbd className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-700 ring-1 ring-slate-200">{k}</kbd> {v}
          </span>
        ))}
      </div>
    </section>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white/60">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-3 py-6 text-sm text-slate-500 sm:px-6">
        <span>© Школа русского языка «Слово» · Russian for foreigners · 对外俄语</span>
        <span>Демо-видео: иллюстрации + записанные голоса персонажей. Загрузите своё видео в режиме преподавателя.</span>
      </div>
    </footer>
  );
}
