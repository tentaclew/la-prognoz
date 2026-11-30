import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, RotateCcw } from 'lucide-react'
import clsx from 'clsx'
import { students, byId, num } from '../lib/data'
import { SCALE, CREDITS, CREDITS_PER_SEMESTER_PREV, gradeOf, gpa, cumulative, neededEach, plan } from '../lib/gpa'
import { Card, Kpi, Button, PageHead } from '../components/ui'

const n2 = (v: number) => num(v, 2)

export default function Gpa() {
  const [params, setParams] = useSearchParams()
  const id = params.get('student') ?? 'S004'
  const s = byId(id) ?? students[0]
  const base = useMemo(() => s.disc.map(d => ({ name: d.name, credits: CREDITS, score: +d.forecast.toFixed(1), rk1: d.rk1 })), [s])
  const [scores, setScores] = useState<Record<string, number[]>>({})
  const cur = scores[s.id] ?? base.map(r => r.score)
  const rows = base.map((r, i) => ({ ...r, score: cur[i] }))
  const [target, setTarget] = useState(2.5)
  const [pick, setPick] = useState(0)

  const semForecast = gpa(base), semCalc = gpa(rows)
  const prevCredits = (s.course - 1) * 2 * CREDITS_PER_SEMESTER_PREV
  const cumF = cumulative(s.gpa, prevCredits, semForecast), cumC = cumulative(s.gpa, prevCredits, semCalc)
  const p = useMemo(() => plan(rows, target), [rows, target]) // eslint-disable-line react-hooks/exhaustive-deps
  const d = rows[pick]
  const changedCalc = rows.some((r, i) => Math.abs(r.score - base[i].score) > 0.01)
  const setScore = (i: number, v: number) => setScores(x => ({ ...x, [s.id]: cur.map((c, j) => (j === i ? Math.min(100, Math.max(0, v)) : c)) }))

  return (
    <>
      <PageHead title="GPA и калькулятор" sub="Как считается итоговая оценка и GPA, и что поднять, чтобы GPA вырос">
        <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-3 pr-8 text-sm text-ink-2">
          <span className="sr-only">Студент</span>
          <select value={s.id} onChange={e => setParams({ student: e.target.value })} className="max-w-[260px] appearance-none bg-transparent outline-none">
            {[...students].sort((a, b) => a.name.localeCompare(b.name, 'ru')).map(x => <option key={x.id} value={x.id}>{x.name} · {x.group}</option>)}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
        </label>
        <Link to={`/app/student/${s.id}`} className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-bg">Карточка студента</Link>
      </PageHead>

      <div className="flex gap-4">
        <Kpi label="GPA за семестр · прогноз" value={n2(semForecast.value)} hint={`${s.disc.length} дисциплин × ${CREDITS} кредитов`} />
        <Kpi label="Накопительный GPA · прогноз" value={n2(cumF)} hint={s.gpa == null ? 'первый семестр — равен семестровому' : `сейчас ${n2(s.gpa)} за ${prevCredits} кредитов`} />
        <Kpi label="Дисциплин ниже D" tone={base.some(r => r.score < 50) ? 'Высокий' : undefined} value={String(base.filter(r => r.score < 50).length)} hint="FX — пересдача экзамена, F — повторное изучение" />
        <Kpi label="В калькуляторе" value={n2(semCalc.value)} hint={changedCalc ? `накопительный станет ${n2(cumC)}` : 'измените баллы ниже, чтобы проверить сценарий'} />
      </div>

      <div className="flex gap-4">
        <Card title="Как получается GPA" sub="GPA = Σ (кредиты × цифровой эквивалент буквы) / Σ кредитов" className="min-w-0 flex-[3] gap-3">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-3">
              <th className="py-1.5 pr-4 font-normal">Дисциплина</th><th className="pr-4 font-normal">Кредиты</th><th className="pr-4 font-normal">Итог, баллы</th><th className="pr-4 font-normal">Буква</th><th className="pr-4 font-normal">Эквивалент</th><th className="text-right font-normal">Кредиты × эквивалент</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => { const g = gradeOf(r.score); return (
                <tr key={r.name} className="border-t border-grid">
                  <td className="py-2 pr-4">{r.name}</td><td className="pr-4">{r.credits}</td>
                  <td>
                    <input type="number" min={0} max={100} step={0.5} value={r.score} onChange={e => setScore(i, Number(e.target.value))} aria-label={`Итог по дисциплине ${r.name}`}
                      className={clsx('tabular h-8 w-20 rounded-md border px-2 outline-none focus:border-pri', Math.abs(r.score - base[i].score) > 0.01 ? 'border-pri bg-pri-soft' : 'border-line')} />
                  </td>
                  <td className={clsx(r.score < 50 && 'text-risk-high-text')}>{g.letter}</td><td className="tabular">{n2(g.gp)}</td>
                  <td className="tabular text-right">{r.credits} × {n2(g.gp)} = {n2(r.credits * g.gp)}</td>
                </tr>
              ) })}
            </tbody>
            <tfoot><tr className="border-t border-line text-[13px]">
              <td className="py-2.5">Итого</td><td className="tabular">{semCalc.credits}</td><td colSpan={3} /><td className="tabular text-right">{n2(semCalc.sum)}</td>
            </tr></tfoot>
          </table>
          <div className="rounded-lg bg-bg px-4 py-3 text-[13px]">
            <div className="tabular">GPA за семестр = {n2(semCalc.sum)} / {semCalc.credits} = <b>{n2(semCalc.value)}</b></div>
            {s.gpa != null && <div className="tabular mt-1 text-ink-2">Накопительный = ({n2(s.gpa)} × {prevCredits} + {n2(semCalc.sum)}) / ({prevCredits} + {semCalc.credits}) = <b className="text-ink">{n2(cumC)}</b></div>}
          </div>
          <div className="flex items-center gap-3 text-xs text-ink-3">
            <span className="flex-1">Стартовые баллы — прогноз модели на 8-й неделе. Меняйте их, чтобы проверить сценарий</span>
            {changedCalc && <button onClick={() => setScores(x => ({ ...x, [s.id]: base.map(r => r.score) }))} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink"><RotateCcw size={13} strokeWidth={1.5} />Вернуть прогноз</button>}
          </div>
        </Card>

        <Card title="Итоговая оценка по дисциплине" sub="И = 0,6 · РД + 0,4 · Э,  где РД = (РК1 + РК2) / 2" className="w-[400px]">
          <select value={pick} onChange={e => setPick(Number(e.target.value))} className="h-9 rounded-lg border border-line bg-white px-3 text-sm" aria-label="Дисциплина">
            {rows.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}
          </select>
          <div className="tabular flex flex-col gap-1.5 rounded-lg bg-bg px-4 py-3 text-[13px]">
            <div className="flex justify-between"><span className="text-ink-2">РК1 (известен)</span><span>{d.rk1}</span></div>
            <div className="flex justify-between"><span className="text-ink-2">Вклад РК1 в итог</span><span>0,6 × {d.rk1} / 2 = {num(0.3 * d.rk1)}</span></div>
            <div className="flex justify-between"><span className="text-ink-2">РК2 и экзамен дают в итоге {num(d.score)}</span><span>{num(Math.max(0, d.score - 0.3 * d.rk1))}</span></div>
          </div>
          <ul className="flex flex-col gap-1.5 text-[13px]">
            {SCALE.filter(g => g.min >= 50 && g.min <= 85).reverse().map(g => {
              const need = neededEach(d.rk1, g.min)
              return (
                <li key={g.letter} className="flex items-center gap-3">
                  <span className="w-7">{g.letter}</span>
                  <span className="text-ink-3">итог ≥ {g.min}</span>
                  <span className={clsx('tabular ml-auto', need > 100 ? 'text-ink-3' : '')}>{need > 100 ? 'недостижимо' : `РК2 и экзамен ≥ ${Math.max(0, Math.ceil(need))}`}</span>
                </li>
              )
            })}
          </ul>
          <p className="text-xs text-ink-3">Считаем, что РК2 и экзамен сдаются на одинаковый балл: 0,3 · РК2 + 0,4 · Э = И − 0,3 · РК1</p>
        </Card>
      </div>

      <div className="flex gap-4">
        <Card title="Что поднять, чтобы GPA вырос" sub="Каждый шаг — на одну букву там, где для этого нужно набрать меньше всего за РК2 и экзамен" className="min-w-0 flex-[3]">
          <label className="block">
            <span className="flex justify-between text-[13px]"><span className="text-ink-2">Цель по GPA за семестр</span><span className="tabular text-lg">{n2(target)}</span></span>
            <input type="range" min={1} max={4} step={0.05} value={target} onChange={e => setTarget(Number(e.target.value))} className="mt-1 w-full accent-[#4361EE]" />
          </label>
          {p.steps.length === 0 ? <p className="text-sm text-ink-2">{semCalc.value >= target ? 'Цель уже достигнута с текущими баллами' : 'Поднять не получится: остальные шаги требуют больше 100 баллов за РК2 и экзамен'}</p> : (
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-xs text-ink-3"><th className="py-1.5 font-normal">Дисциплина</th><th className="font-normal">Сейчас</th><th className="font-normal">Нужно</th><th className="font-normal">Прибавить</th><th className="text-right font-normal">РК2 и экзамен не ниже</th></tr></thead>
              <tbody>
                {p.steps.map(st => (
                  <tr key={st.name} className="border-t border-grid">
                    <td className="py-2">{st.name}</td>
                    <td className="tabular">{num(st.from)} · {st.fromL}</td>
                    <td className="tabular">{st.to} · {st.toL}</td>
                    <td className="tabular text-risk-low-text">+{num(st.to - st.from)}</td>
                    <td className="tabular text-right">{Math.max(0, Math.ceil(st.need))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex items-center gap-3">
            <span className={clsx('flex-1 text-[13px]', p.reached ? 'text-risk-low-text' : 'text-ink-2')}>
              {p.reached ? `С этим планом GPA за семестр станет ${n2(p.result.value)}` : `Максимум по плану — ${n2(p.result.value)}: цель ${n2(target)} недостижима при РК2 и экзамене до 100`}
            </span>
            {p.steps.length > 0 && <Button primary onClick={() => setScores(x => ({ ...x, [s.id]: p.rows.map(r => r.score) }))}>Подставить в калькулятор</Button>}
          </div>
        </Card>
        <Card title="Шкала оценок" sub="Буквенная система, цифровой эквивалент" className="w-[400px]">
          <table className="w-full text-[13px]">
            <tbody>
              {SCALE.map(g => (
                <tr key={g.letter} className="border-t border-grid first:border-0">
                  <td className="py-1.5">{g.letter}</td><td className="tabular text-ink-2">{g.min === 0 ? '0–24' : `${g.min}–${SCALE[SCALE.indexOf(g) - 1]?.min - 1 || 100}`}</td>
                  <td className="tabular">{n2(g.gp)}</td><td className="text-ink-3">{g.trad}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </>
  )
}
