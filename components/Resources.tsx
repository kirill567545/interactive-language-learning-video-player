import { useEffect } from 'react';
import type { ResourceId, StressMode, VocabEntry } from '../types';
import { Stressed } from './Stressed';
import { fmt } from '../lib/text';

const CASES = [
  { id: 'nom', name: 'Имени́тельный', en: 'Nominative', zh: '第一格', q: 'кто? что?', ex: 'Э́то ко́фе. Вот чай.', exTr: 'This is coffee. Here is tea.' },
  { id: 'gen', name: 'Роди́тельный', en: 'Genitive', zh: '第二格', q: 'кого́? чего́?', ex: 'Ча́шка ча́я. Хочу́ ча́ю (немно́го).', exTr: 'A cup of tea. I want some tea.' },
  { id: 'dat', name: 'Да́тельный', en: 'Dative', zh: '第三格', q: 'кому́? чему́?', ex: 'Мне капучи́но, пожа́луйста.', exTr: 'A cappuccino for me, please.' },
  { id: 'acc', name: 'Вини́тельный', en: 'Accusative', zh: '第四格', q: 'кого́? что?', ex: 'Я хочу́ ко́фе. Я бу́ду круасса́н.', exTr: 'I want coffee. I’ll have a croissant.' },
  { id: 'ins', name: 'Твори́тельный', en: 'Instrumental', zh: '第五格', q: 'кем? чем?', ex: 'Плачу́ ка́ртой. Чай с лимо́ном.', exTr: 'I pay by card. Tea with lemon.' },
  { id: 'pre', name: 'Предло́жный', en: 'Prepositional', zh: '第六格', q: 'о ком? о чём? где?', ex: 'Мы в кафе́. Я ду́маю о десе́рте.', exTr: 'We are in a café. I’m thinking about dessert.' },
];

const DECL: Record<string, [string, string, string]> = {
  nom: ['чай', 'ка́рта', 'ко́фе'],
  gen: ['ча́я / ча́ю', 'ка́рты', 'ко́фе'],
  dat: ['ча́ю', 'ка́рте', 'ко́фе'],
  acc: ['чай', 'ка́рту', 'ко́фе'],
  ins: ['ча́ем', 'ка́ртой', 'ко́фе'],
  pre: ['о ча́е', 'о ка́рте', 'о ко́фе'],
};

const HUNDREDS: [number, string][] = [
  [100, 'сто'], [200, 'две́сти'], [300, 'три́ста'], [400, 'четы́реста'], [500, 'пятьсо́т'],
  [600, 'шестьсо́т'], [700, 'семьсо́т'], [800, 'восемьсо́т'], [900, 'девятьсо́т'], [1000, 'ты́сяча'],
];
const TENS: [number, string][] = [
  [1, 'оди́н'], [2, 'два'], [3, 'три'], [4, 'четы́ре'], [5, 'пять'],
  [10, 'де́сять'], [20, 'два́дцать'], [30, 'три́дцать'], [40, 'со́рок'], [50, 'пятьдеся́т'],
];

interface VocabListProps {
  items: VocabEntry[];
  langs: string[];
  stress: StressMode;
  onSpeak: (t: string) => void;
  onSeek: (t: number) => void;
  starred: string[];
  onStar: (id: string) => void;
}

export function VocabList({ items, langs, stress, onSpeak, onSeek, starred, onStar }: VocabListProps) {
  const sm: StressMode = stress === 'off' ? 'mark' : stress;
  if (!items.length) return <p className="py-6 text-center text-sm text-slate-400">Пока пусто</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((v) => (
        <li key={v.id} className="flex items-center gap-2.5 py-2">
          <span className="w-6 text-center text-lg">{v.emoji ?? '📍'}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-slate-900">
              <Stressed text={v.word} mode={sm} />
              {v.transcription && <span className="ml-1.5 font-mono text-[11px] font-semibold text-indigo-500">{v.transcription}</span>}
            </div>
            <div className="truncate text-[13px] text-slate-500">{langs.map((l) => v.tr[l]).filter(Boolean).join(' · ') || v.tr.en}</div>
          </div>
          <button onClick={() => onSpeak(v.word)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-100 text-sm hover:bg-amber-100" title="Произнести">
            🔊
          </button>
          <button onClick={() => onSeek(v.time)} className="shrink-0 rounded-md bg-slate-100 px-1.5 py-1 font-mono text-[11px] font-semibold text-slate-600 hover:bg-indigo-100 hover:text-indigo-700" title="Перейти к моменту в видео">
            {fmt(v.time)}
          </button>
          <button onClick={() => onStar(v.id)} className={`shrink-0 text-lg transition ${starred.includes(v.id) ? 'text-amber-400' : 'text-slate-200 hover:text-amber-300'}`} title="В избранное">
            ★
          </button>
        </li>
      ))}
    </ul>
  );
}

interface ModalProps {
  resource: ResourceId;
  highlight?: string;
  stress: StressMode;
  onClose: () => void;
  onSpeak: (t: string) => void;
  vocab: Omit<VocabListProps, 'stress' | 'onSpeak'>;
}

export function ResourceModal({ resource, highlight, stress, onClose, onSpeak, vocab }: ModalProps) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  const meta = {
    cases: { icon: '📋', title: 'Таблица падежей', sub: 'Six cases · 六个格' },
    numbers: { icon: '🔢', title: 'Числа и «рубль»', sub: 'Numbers & prices · 数字与价格' },
    vocab: { icon: '📚', title: 'Словарь урока', sub: 'Lesson vocabulary · 本课词汇' },
  }[resource];
  const S = (t: string) => <Stressed text={t} mode={stress === 'off' ? 'mark' : stress} />;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="anim-pop flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="text-2xl">{meta.icon}</span>
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900">{meta.title}</h3>
            <p className="text-xs text-slate-500">{meta.sub}</p>
          </div>
          <button onClick={onClose} className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200" aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="thin-scroll overflow-y-auto p-5">
          {resource === 'cases' && (
            <div className="space-y-5">
              <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-200">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Падеж</th>
                      <th className="px-3 py-2.5">Вопросы</th>
                      <th className="px-3 py-2.5">Пример из урока</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {CASES.map((c) => (
                      <tr key={c.id} className={highlight === c.id ? 'bg-amber-50' : ''}>
                        <td className="px-3 py-2.5 align-top">
                          <div className="font-bold text-slate-900">
                            {S(c.name)} {highlight === c.id && <span className="ml-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-white">ЗДЕСЬ</span>}
                          </div>
                          <div className="text-xs text-slate-500">
                            {c.en} · {c.zh}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-top font-semibold text-indigo-700">{S(c.q)}</td>
                        <td className="px-3 py-2.5 align-top">
                          <button onClick={() => onSpeak(c.ex)} className="text-left font-semibold text-slate-800 hover:text-indigo-700">
                            {S(c.ex)} <span className="text-xs">🔊</span>
                          </button>
                          <div className="text-xs text-slate-500">{c.exTr}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <h4 className="font-bold text-slate-900">Склонение: чай · ка́рта · ко́фе</h4>
                <p className="text-xs text-slate-500">«Ко́фе» не склоня́ется (indeclinable · 不变格) — во всех падежах одна форма.</p>
                <div className="mt-2 overflow-x-auto rounded-2xl ring-1 ring-slate-200">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2 text-left">Падеж</th>
                        <th className="px-3 py-2 text-left">чай (м. р.)</th>
                        <th className="px-3 py-2 text-left">ка́рта (ж. р.)</th>
                        <th className="px-3 py-2 text-left">ко́фе (м. р.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {CASES.map((c) => (
                        <tr key={c.id} className={highlight === c.id ? 'bg-amber-50' : ''}>
                          <td className="px-3 py-2 font-semibold text-slate-600">{S(c.name)}</td>
                          {DECL[c.id].map((w, i) => (
                            <td key={i} className={`px-3 py-2 font-bold ${i === 2 ? 'text-slate-400' : 'text-slate-900'}`}>
                              {S(w)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {resource === 'numbers' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {HUNDREDS.map(([n, w]) => (
                  <button key={n} onClick={() => onSpeak(w)} className="rounded-2xl bg-slate-50 p-3 text-left ring-1 ring-slate-200 transition hover:bg-indigo-50 hover:ring-indigo-300">
                    <div className="font-display text-xl font-semibold text-slate-900">{n}</div>
                    <div className="text-sm font-bold text-indigo-700">{S(w)}</div>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {TENS.map(([n, w]) => (
                  <button key={n} onClick={() => onSpeak(w)} className="rounded-xl bg-white px-3 py-2 text-left ring-1 ring-slate-200 transition hover:bg-indigo-50">
                    <span className="font-bold text-slate-900">{n}</span> <span className="text-sm text-slate-600">{S(w)}</span>
                  </button>
                ))}
              </div>
              <div className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
                <h4 className="font-bold text-amber-900">Рубль, рубля́, рубле́й</h4>
                <ul className="mt-2 space-y-1 text-sm text-amber-900">
                  <li>
                    <b>1, 21, 31…</b> → {S('оди́н рубль')}
                  </li>
                  <li>
                    <b>2–4, 22–24…</b> → {S('два рубля́')}
                  </li>
                  <li>
                    <b>5–20, 100, 400…</b> → {S('пять рубле́й, четы́реста рубле́й')}
                  </li>
                </ul>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <h4 className="font-bold text-slate-900">Чек из кафе</h4>
                <div className="mt-2 space-y-1 font-mono text-sm text-slate-700">
                  <div className="flex justify-between">
                    <span>{S('Капучи́но (большо́й)')}</span>
                    <span>250 ₽</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{S('Круасса́н')}</span>
                    <span>150 ₽</span>
                  </div>
                  <div className="flex justify-between border-t border-dashed border-slate-300 pt-1 font-bold text-slate-900">
                    <span>{S('Итого́: четы́реста рубле́й')}</span>
                    <span>400 ₽</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {resource === 'vocab' && <VocabList {...vocab} stress={stress} onSpeak={onSpeak} />}
        </div>

        <div className="flex justify-end border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button onClick={onClose} className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-extrabold text-white hover:bg-indigo-700">
            Вернуться к видео ▶
          </button>
        </div>
      </div>
    </div>
  );
}
