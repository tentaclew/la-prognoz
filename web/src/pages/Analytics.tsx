import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { students, num, pct, letter } from '../lib/data'
import { clusters, disciplineStats } from '../lib/insights'
import { Card, Kpi, PageHead, RiskBadge, rowProps } from '../components/ui'

const TONES = ['#1F9D63', '#4361EE', '#E3A008', '#D93D42']

export default function Analytics() {
  const nav = useNavigate()
  const cl = useMemo(() => clusters(4), [])
  const ds = useMemo(() => disciplineStats(), [])
  const [open, setOpen] = useState(cl.length - 1)
  const courses = [1, 2, 3].map(c => {
    const ss = students.filter(s => s.course === c)
    return { c, n: ss.length, f: ss.reduce((a, s) => a + s.forecast, 0) / ss.length, high: ss.filter(s => s.level === 'Высокий').length, att: ss.reduce((a, s) => a + s.att, 0) / ss.length }
  })
  const worst = ds[0]
  const sel = cl[open]

  return (
    <>
      <PageHead title="Аналитика ОП" sub="Для руководителя программы: типы студентов, проблемные дисциплины и курсы" />
      <div className="flex gap-4">
        <Kpi label="Типов студентов" value={String(cl.length)} hint="кластеризация k-means по 5 признакам учебной активности" />
        <Kpi label="Самая проблемная дисциплина" tone="Высокий" value={`${Math.round(worst.fxShare * 100)}%`} hint={`прогнозов FX/F · ${worst.name}, ${worst.course} курс`} />
        <Kpi label="Прогнозов FX/F всего" value={String(ds.reduce((a, d) => a + d.fx, 0))} hint={`из ${ds.reduce((a, d) => a + d.n, 0)} оценок по 15 дисциплинам`} />
      </div>

      <div className="flex gap-4">
        <Card title="Типы студентов" sub="Студенты сгруппированы по похожему профилю: РК1, посещаемость, задания в срок, время и тесты в LMS" className="min-w-0 flex-[3]">
          <div className="grid grid-cols-4 gap-3">
            {cl.map((c, i) => (
              <button key={c.idx} onClick={() => setOpen(i)} aria-pressed={open === i}
                className={clsx('flex flex-col gap-2 rounded-xl border p-4 text-left transition-colors', open === i ? 'border-pri bg-pri-soft' : 'border-line hover:bg-bg')}>
                <span className="flex items-center gap-2"><i className="size-2.5 rounded-[3px]" style={{ background: TONES[i] }} /><span className="text-sm">{c.name}</span></span>
                <span className="tabular text-2xl">{c.members.length}<span className="text-sm text-ink-3"> студ.</span></span>
                <span className="text-xs text-ink-3">прогноз {num(c.forecast)} · высокий риск {Math.round(c.highShare * 100)}%</span>
                <span className="text-xs text-ink-2">{c.weak.length ? `Слабее потока: ${c.weak.join(', ')}` : c.strong.length ? `Сильнее потока: ${c.strong.join(', ')}` : 'Около среднего по потоку'}</span>
              </button>
            ))}
          </div>
          {sel && (
            <div className="grid grid-cols-[1fr_260px] gap-6">
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-xs text-ink-3"><th className="py-1.5 font-normal">Студенты типа «{sel.name}»</th><th className="font-normal">Прогноз</th><th className="font-normal">Риск FX/F</th></tr></thead>
                <tbody>
                  {[...sel.members].sort((a, b) => b.risk - a.risk).slice(0, 8).map(s => (
                    <tr key={s.id} {...rowProps(() => nav(`/app/student/${s.id}`))}>
                      <td className="py-2 pr-3">{s.name} <span className="text-xs text-ink-3">{s.group}</span></td><td className="tabular whitespace-nowrap pr-3">{num(s.forecast)} · {letter(s.forecast)}</td>
                      <td><span className="flex items-center gap-2"><RiskBadge level={s.level} /><span className="tabular text-xs">{pct(s.risk)}</span></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex flex-col gap-2 rounded-xl bg-bg p-4">
                <div className="text-xs text-ink-3">Средний профиль типа</div>
                {Object.entries(sel.centroid).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-[13px]"><span className="text-ink-2">{k}</span><span className="tabular">{k === 'время в LMS' ? `${num(v)} ч` : k === 'посещаемость' || k === 'задания в срок' ? `${Math.round(v)}%` : Math.round(v)}</span></div>
                ))}
                <p className="mt-1 text-xs text-ink-3">{sel.members.length > 8 ? `Показаны 8 из ${sel.members.length}, по убыванию риска` : 'Все студенты типа'}</p>
              </div>
            </div>
          )}
        </Card>
        <Card title="Курсы" sub="Средний прогноз и число студентов с высоким риском" className="w-[360px]">
          <ul className="flex flex-col gap-4">
            {courses.map(c => (
              <li key={c.c}>
                <div className="flex justify-between text-[13px]"><span>{c.c} курс · {c.n} студ.</span><span className="tabular">{num(c.f)}</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-grid"><div className="bar-grow h-2 rounded-full bg-[#AEB8D3]" style={{ width: `${c.f}%` }} /></div>
                <div className="mt-1 flex justify-between text-xs text-ink-3"><span>посещаемость {num(c.att)}%</span><span className="text-risk-high-text">высокий риск {c.high}</span></div>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-3">На 1 курсе нет GPA прошлых семестров — модель опирается на ЕНТ, поэтому прогноз там менее точный</p>
        </Card>
      </div>

      <Card title="Проблемные дисциплины" sub="Доля прогнозов FX/F (ниже 50) по каждой из 15 дисциплин — где нужна методическая помощь">
        <table className="w-full text-[13px]">
          <thead><tr className="text-left text-xs text-ink-3"><th className="py-1.5 font-normal">Дисциплина</th><th className="font-normal">Курс</th><th className="font-normal">Средний прогноз</th><th className="font-normal">Посещаемость</th><th className="w-[38%] font-normal">Прогнозов FX/F</th></tr></thead>
          <tbody>
            {ds.map((d, i) => (
              <tr key={d.name} className="border-t border-grid">
                <td className="py-2">{d.name}</td><td>{d.course}</td><td className="tabular">{num(d.forecast)} · {letter(d.forecast)}</td><td className="tabular">{num(d.att)}%</td>
                <td><span className="flex items-center gap-3"><span className="h-2 flex-1 rounded-full bg-grid"><span className={clsx('bar-grow block h-2 rounded-full', i < 3 ? 'bg-risk-high' : 'bg-[#AEB8D3]')} style={{ width: `${d.fxShare / ds[0].fxShare * 100}%` }} /></span><span className="tabular w-24 text-right">{d.fx} из {d.n} · {Math.round(d.fxShare * 100)}%</span></span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  )
}
