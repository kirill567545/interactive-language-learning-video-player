import type { AnswerRecord, QuestionItem } from '../types';
import { fmt, stripStress } from '../lib/text';

interface Props {
  questions: QuestionItem[];
  answers: Record<string, AnswerRecord>;
  onReplay: () => void;
  onResetAnswers: () => void;
  onClose: () => void;
  onJump: (q: QuestionItem) => void;
}

export function ResultsOverlay({ questions, answers, onReplay, onResetAnswers, onClose, onJump }: Props) {
  const correct = questions.filter((q) => answers[q.id]?.correct).length;
  const pct = questions.length ? Math.round((correct / questions.length) * 100) : 0;
  const stars = pct >= 90 ? 3 : pct >= 60 ? 2 : pct > 0 ? 1 : 0;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:absolute" onClick={(e) => e.stopPropagation()}>
      <div className="anim-pop thin-scroll max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-white p-6 text-center shadow-2xl">
        <div className="text-4xl tracking-widest">{['🙂', '⭐', '⭐⭐', '⭐⭐⭐'][stars]}</div>
        <h3 className="mt-2 font-display text-2xl font-semibold text-slate-900">Урок пройден!</h3>
        <p className="text-sm text-slate-500">Lesson complete · 课程完成</p>
        <div className="mx-auto mt-4 grid h-28 w-28 place-items-center rounded-full" style={{ background: `conic-gradient(#10b981 ${pct * 3.6}deg, #e2e8f0 0)` }}>
          <div className="grid h-22 w-22 place-items-center rounded-full bg-white">
            <div>
              <div className="text-3xl font-extrabold text-slate-900">
                {correct}/{questions.length}
              </div>
              <div className="text-[11px] font-semibold text-slate-500">верных ответов</div>
            </div>
          </div>
        </div>
        <ul className="mt-5 space-y-1.5 text-left">
          {questions.map((q, i) => {
            const a = answers[q.id];
            return (
              <li key={q.id}>
                <button onClick={() => onJump(q)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm transition hover:bg-slate-50">
                  <span
                    className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-black text-white ${a ? (a.correct ? 'bg-emerald-500' : 'bg-orange-500') : 'bg-slate-300'}`}
                  >
                    {a ? (a.correct ? '✓' : '!') : i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-left text-slate-700">{stripStress(q.prompt)}</span>
                  <span className="font-mono text-xs text-slate-400">{fmt(q.time)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button onClick={onReplay} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-700">
            ↺ Смотреть снова
          </button>
          <button onClick={onResetAnswers} className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
            Пройти вопросы заново
          </button>
          <button onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-500 hover:bg-slate-100">
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
