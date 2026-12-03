import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip } from 'recharts'
import { Check, RotateCcw, Trash2, MessageSquare, Phone, Users as UsersIcon, BookOpen } from 'lucide-react'
import clsx from 'clsx'
import { byId, num, pct, letter, data } from '../lib/data'
import { forecastStudent } from '../lib/model'
import { useStore, type NoteKind } from '../lib/store'
import { journal, fmtDate } from '../lib/attendance'
import { liveStudents } from '../lib/journal'
import { useLiveVersion } from '../lib/sync'
import { gpa as calcGpa, gradeOf, CREDITS, CREDITS_PER_SEMESTER_PREV, cumulative } from '../lib/gpa'
import { Card, Kpi, RiskBadge, Button, PageHead } from '../components/ui'
import { ChartTip } from '../components/ChartTip'

function Slider({ label, value, min, max, step = 1, unit, onChange, current }: { label: string; value: number; min: number; max: number; step?: number; unit: string; current: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between text-[13px]"><span className="text-ink-2">{label}</span><span className="tabular">{value}{unit} <span className="text-xs text-ink-3">сейчас {current}{unit}</span></span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-[#4361EE]" />
    </label>
  )
}

export default function StudentCard() {
  const { id = 'S004' } = useParams()
  const nav = useNavigate()
  const v = useLiveVersion()
  const s = useMemo(() => liveStudents().find(x => x.id === id) ?? byId(id), [id, v])
  const { assigned, assign, notes, addNote, removeNote } = useStore()
  const [noteKind, setNoteKind] = useState<NoteKind>('Беседа')
  const [noteText, setNoteText] = useState('')
  const cur = s ? { att: Math.round(s.att), tasks: Math.round(s.tasks), lms: Math.round(s.lms), quiz: Math.round(s.quiz) } : { att: 0, tasks: 0, lms: 0, quiz: 0 }
  const [sim, setSim] = useState(cur)
  const [picked, setPicked] = useState<number[]>([0, 1, 2])

  const scenario = useMemo(() => {
    if (!s) return null
    // ползунок задаёт «не ниже»: по каждой дисциплине берём максимум из текущего и цели (как в forecast.py)
    // ползунок участвует, только если его сдвинули: иначе округление «сейчас» изменило бы прогноз
    const t = (k: keyof typeof sim) => (sim[k] !== cur[k] ? sim[k] : -Infinity)
    return forecastStudent(s.disc.map(d => ({
      rk1: d.rk1, att: Math.max(d.att, t('att')), tasks: Math.max(d.tasks, t('tasks')), lms: Math.max(d.lms, t('lms')),
      quiz: Math.max(d.quiz, t('quiz')), gpa: s.gpa, ent: s.ent, firstYear: s.course === 1,
    })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, sim])
  if (!s || !scenario) return <p>Студент не найден. <Link className="text-pri" to="/app/students">Вернуться к списку</Link></p>

  const band = 1.28 * data.metrics.sigma // 80%-интервал
  const fx = s.disc.filter(d => d.forecast < 50)
  const changed = scenario.forecast - s.forecast > 0.05
  const chart = [
    ...s.weekly.map((v, i) => ({ w: `Н${i + 1}`, fact: v, ...(i === 7 ? { fc: v, wf: v, band: [v, v] } : {}) })),
    { w: '…' },
    { w: 'Итог', fc: +s.forecast.toFixed(1), wf: +scenario.forecast.toFixed(1), band: [+(s.forecast - band).toFixed(1), +(s.forecast + band).toFixed(1)] },
  ]
  const vals = [...s.weekly, s.forecast - band, s.forecast + band, scenario.forecast]
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max(...vals) + 5) / 10) * 10)
  const ticks = Array.from({ length: (hi - lo) / 10 + 1 }, (_, i) => lo + i * 10)
  const factors = s.factors.filter(f => Math.abs(f.v) >= 0.05)
  const maxAbs = Math.max(...factors.map(f => Math.abs(f.v)), 1)
  const initials = s.name.split(' ').map(x => x[0]).join('')
  const isAssigned = (m: string) => assigned.some(a => a.id === s.id && a.measure === m)
  const toAssign = picked.map(i => s.measures[i]).filter(m => m && !isAssigned(m.measure))

  return (
    <>
      <PageHead crumbs={<><Link to="/app/students" className="hover:text-ink">Студенты</Link> / {s.name}</>}
        title={<span className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-pri-soft text-base text-pri">{initials}</span>{s.name}<RiskBadge level={s.level} label={`${s.level} риск`} /></span>}
        sub={`${s.group} · ${s.course} курс · ID ${s.id} · ЕНТ ${s.ent} баллов · ${s.gpa == null ? 'GPA: первый семестр, данных нет' : `GPA ${num(s.gpa, 2)}`}`}>
        <Button onClick={() => nav('/app/me')}>Как видит студент</Button>
        <Button primary onClick={() => document.getElementById('measures')?.scrollIntoView({ behavior: 'smooth' })}>Назначить меры</Button>
      </PageHead>

      <div className="flex gap-4">
        <Kpi label="Прогноз итогового балла" value={`${num(s.forecast)} · ${letter(s.forecast)}`} hint={`80%-интервал: ${Math.round(s.forecast - band)}–${Math.round(s.forecast + band)} балла`} />
        <Kpi label="Риск FX/F" tone={s.level} value={pct(s.risk)} hint="вероятность хотя бы одной оценки ниже 50" />
        <Kpi label="Дисциплин с прогнозом FX" value={`${fx.length} из 5`} hint={fx.length ? fx.map(d => d.name.split(' (')[0]).join(', ') : 'по всем дисциплинам прогноз не ниже 50'} />
        <Kpi label="Если выполнить меры" value={`${num(s.wf)} · ${letter(s.wf)}`} hint={`риск ${pct(s.risk)} → ${pct(s.wr)} · посещаемость и задания ≥ 90%, LMS ≥ 10 ч`} />
      </div>

      <div className="flex gap-4">
        <Card title="Текущий балл и прогноз" sub="Факт по неделям 1–8 · прогноз итога с 80%-интервалом · линия сценария меняется вместе с ползунками" className="min-w-0 flex-[2]">
          <div className="h-[240px]">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ top: 10, right: 100, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#EDF0F6" vertical={false} />
                <XAxis dataKey="w" tick={{ fontSize: 11, fill: '#8A93A8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[lo, hi]} ticks={ticks} tick={{ fontSize: 11, fill: '#8A93A8' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={50} stroke="#D93D42" strokeDasharray="4 4" label={{ value: 'Порог FX/F — 50', position: 'right', fill: '#B42318', fontSize: 11 }} />
                <Tooltip content={<ChartTip fmt={(v: number | number[]) => Array.isArray(v) ? `${num(v[0])}–${num(v[1])}` : num(v)} names={{ fact: 'Факт', fc: 'Прогноз', wf: 'Сценарий', band: '80%-интервал' }} />} />
                <Area dataKey="band" stroke="none" fill="#0EA5A4" fillOpacity={0.12} connectNulls isAnimationActive={false} />
                <Line dataKey="fact" stroke="#4361EE" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                <Line dataKey="fc" stroke="#0EA5A4" strokeWidth={2} strokeDasharray="6 4" connectNulls isAnimationActive={false}
                  dot={(p: { index?: number; cx?: number; cy?: number }) => p.index === 9 ? <circle key="fc" cx={p.cx} cy={p.cy} r={4.5} fill="#0EA5A4" stroke="#fff" strokeWidth={2} /> : <g key={`fc${p.index}`} />} />
                {changed && <Line dataKey="wf" stroke="#1F9D63" strokeWidth={2} strokeDasharray="2 4" connectNulls isAnimationActive={false}
                  dot={(p: { index?: number; cx?: number; cy?: number }) => p.index === 9 ? <circle key="wf" cx={p.cx} cy={p.cy} r={4.5} fill="#1F9D63" stroke="#fff" strokeWidth={2} /> : <g key={`wf${p.index}`} />} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-5 text-xs text-ink-2">
            <span className="flex items-center gap-1.5"><i className="h-0.5 w-3.5 rounded bg-pri" />Факт</span>
            <span className="flex items-center gap-1.5"><i className="h-0.5 w-3.5 rounded bg-forecast" />Прогноз {num(s.forecast)} ± интервал</span>
            {changed && <span className="flex items-center gap-1.5"><i className="h-0.5 w-3.5 rounded bg-risk-low" />Сценарий {num(scenario.forecast)}</span>}
          </div>
        </Card>

        <Card title="Что если" sub="Цели «не ниже» по каждой дисциплине — прогноз пересчитывает та же модель" className="w-[400px]"
          action={<button onClick={() => setSim(cur)} className="text-ink-3 hover:text-ink" aria-label="Сбросить сценарий"><RotateCcw size={16} strokeWidth={1.5} /></button>}>
          <div className="flex flex-col gap-3.5">
            <Slider label="Посещаемость" unit="%" min={0} max={100} value={sim.att} current={num(s.att)} onChange={v => setSim(x => ({ ...x, att: v }))} />
            <Slider label="Задания в срок" unit="%" min={0} max={100} value={sim.tasks} current={num(s.tasks)} onChange={v => setSim(x => ({ ...x, tasks: v }))} />
            <Slider label="Время в LMS" unit=" ч" min={0} max={30} value={sim.lms} current={num(s.lms)} onChange={v => setSim(x => ({ ...x, lms: v }))} />
            <Slider label="Тесты в LMS" unit="" min={0} max={100} value={sim.quiz} current={num(s.quiz)} onChange={v => setSim(x => ({ ...x, quiz: v }))} />
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-bg p-3">
            <div><div className="text-xs text-ink-3">Прогноз</div><div className="tabular text-xl">{num(scenario.forecast)} <span className="text-sm text-ink-3">{letter(scenario.forecast)}</span></div></div>
            <div><div className="text-xs text-ink-3">Риск FX/F</div><div className="tabular text-xl">{pct(scenario.risk)} <RiskBadge level={scenario.level} /></div></div>
          </div>
          <Button onClick={() => setSim({ att: Math.max(cur.att, 90), tasks: Math.max(cur.tasks, 90), lms: Math.max(cur.lms, 10), quiz: cur.quiz })}>Сценарий мер: 90% · 90% · 10 ч</Button>
        </Card>
      </div>

      <div className="flex gap-4">
        <Card title="Прогноз по дисциплинам" sub="Осенний семестр 2026 · данные на 8-й неделе · справа — сценарий" className="min-w-0 flex-[2] gap-2">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-3">
              <th className="py-1.5 font-normal">Дисциплина</th><th className="font-normal">РК1</th><th className="font-normal">Посещ.</th><th className="font-normal">Задания</th><th className="font-normal">Прогноз</th><th className="font-normal">Оценка</th><th className="font-normal">P(FX/F)</th><th className="font-normal">Сценарий</th>
            </tr></thead>
            <tbody>
              {s.disc.map((d, i) => (
                <tr key={d.name} className="border-t border-grid">
                  <td className="py-2.5">{d.name}</td><td>{d.rk1}</td><td>{d.att}%</td><td>{d.tasks}%</td>
                  <td>{num(d.forecast)}</td><td>{d.letter}</td>
                  <td className={clsx(d.p >= 0.5 ? 'text-risk-high-text' : d.p >= 0.2 ? 'text-risk-mid-text' : 'text-ink-2')}>{pct(d.p)}</td>
                  <td className={clsx(scenario.preds[i] - d.forecast > 0.05 ? 'text-risk-low-text' : 'text-ink-3')}>{num(scenario.preds[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Почему такой прогноз" sub="Вклад факторов в баллах относительно среднего студента (SHAP)" className="w-[400px]">
          <ul className="flex flex-col gap-2.5">
            {factors.map(f => (
              <li key={f.key} className="grid grid-cols-[120px_1fr_44px] items-center gap-3 text-[13px]">
                <span className="text-ink-2">{f.label}</span>
                <div className="relative h-3">
                  <div className="absolute inset-y-[-4px] left-1/2 w-px bg-line" />
                  <div className={clsx('bar-grow absolute h-3 rounded-[3px]', f.v < 0 ? 'right-1/2 bg-risk-high' : 'left-1/2 bg-forecast')}
                    style={{ width: `${Math.max(1.5, Math.abs(f.v) / maxAbs * 50)}%` }} />
                </div>
                <span className="tabular text-right text-xs">{f.v > 0 ? '+' : '−'}{num(Math.abs(f.v))}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-3">Красное тянет прогноз вниз, бирюзовое — вверх</p>
        </Card>
      </div>

      <div className="flex gap-4">
        <Card title="Посещаемость по занятиям" sub="Недели 1–8, каждая клетка — занятие. Зелёный — был, жёлтый — опоздал, красный — не был" className="min-w-0 flex-[2] gap-3"
          action={<Link to="/app/attendance" className="text-[13px] text-pri">Журнал группы →</Link>}>
          <ul className="flex flex-col gap-2">
            {s.disc.map((d, k) => { const j = journal(s, k); return (
              <li key={d.name} className="grid grid-cols-[230px_1fr_88px] items-center gap-3 text-[13px]">
                <span className="truncate text-ink-2">{d.name}</span>
                <span className="flex gap-1">{j.rows.map((r, i) => <span key={i} title={`${fmtDate(r.date)}: ${r.mark === 'present' ? 'был' : r.mark === 'late' ? 'опоздал' : r.mark === 'pending' ? 'занятие идёт' : 'не был'}`}
                  className={clsx('h-4 flex-1 rounded-[3px]', r.mark === 'present' ? 'bg-risk-low/85' : r.mark === 'late' ? 'bg-risk-mid' : r.mark === 'pending' ? 'bg-white ring-1 ring-inset ring-line' : 'bg-risk-high-soft ring-1 ring-inset ring-risk-high/40', r.live && 'ring-2 ring-pri/40')} />)}</span>
                <span className={clsx('tabular text-right', j.pct < 75 && 'text-risk-high-text')}>{j.attended}/{j.total} · {Math.round(j.pct)}%</span>
              </li>
            ) })}
          </ul>
        </Card>
        {(() => {
          const sem = calcGpa(s.disc.map(d => ({ name: d.name, credits: CREDITS, score: d.forecast })))
          const prev = (s.course - 1) * 2 * CREDITS_PER_SEMESTER_PREV
          return (
            <Card title="GPA" sub="Прогноз по итоговым оценкам семестра" className="w-[400px]"
              action={<Link to={`/app/gpa?student=${s.id}`} className="text-[13px] text-pri">Калькулятор →</Link>}>
              <div className="grid grid-cols-2 gap-3">
                <div><div className="text-xs text-ink-3">За семестр</div><div className="tabular text-2xl">{num(sem.value, 2)}</div></div>
                <div><div className="text-xs text-ink-3">Накопительный</div><div className="tabular text-2xl">{num(cumulative(s.gpa, prev, sem), 2)}</div></div>
              </div>
              <div className="tabular rounded-lg bg-bg px-3 py-2 text-xs text-ink-2">
                ({s.disc.map(d => `${CREDITS}×${num(gradeOf(d.forecast).gp, 2)}`).join(' + ')}) / {sem.credits} = {num(sem.value, 2)}
              </div>
            </Card>
          )
        })()}
      </div>

      <section className="rise grid grid-cols-[400px_1fr] gap-6 rounded-card border border-line bg-card p-5">
        <form onSubmit={e => { e.preventDefault(); if (!noteText.trim()) return; addNote({ id: s.id, kind: noteKind, text: noteText.trim() }); setNoteText('') }} className="flex flex-col gap-3">
          <div><h2 className="text-base">Журнал общения</h2><p className="mt-0.5 text-xs text-ink-3">Беседы, звонки и консультации эдвайзера — видны всем, кто работает со студентом</p></div>
          <div className="flex gap-1.5">
            {(['Беседа', 'Звонок', 'Сообщение', 'Консультация'] as NoteKind[]).map(k => (
              <button type="button" key={k} onClick={() => setNoteKind(k)} aria-pressed={noteKind === k}
                className={clsx('h-8 rounded-md px-2.5 text-[13px]', noteKind === k ? 'bg-pri-soft text-pri' : 'text-ink-2 hover:bg-bg')}>{k}</button>
            ))}
          </div>
          <textarea value={noteText} onChange={e => setNoteText(e.target.value)} rows={3} placeholder="Что обсудили и о чём договорились"
            className="resize-none rounded-lg border border-line p-3 text-sm outline-none focus:border-pri" />
          <Button primary type="submit" disabled={!noteText.trim()} className="self-start">Добавить запись</Button>
        </form>
        <ul className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
          {notes.filter(n => n.id === s.id).map(n => {
            const Icon = n.kind === 'Звонок' ? Phone : n.kind === 'Сообщение' ? MessageSquare : n.kind === 'Консультация' ? BookOpen : UsersIcon
            return (
              <li key={n.key} className="flex gap-3 rounded-lg border border-grid p-3">
                <Icon size={16} strokeWidth={1.5} className="mt-0.5 flex-none text-ink-3" />
                <div className="min-w-0 flex-1"><div className="text-xs text-ink-3">{n.kind} · {n.at} · {n.author}</div><p className="mt-0.5 whitespace-pre-wrap text-sm">{n.text}</p></div>
                <button onClick={() => removeNote(n.key)} aria-label="Удалить запись" className="self-start text-ink-3 hover:text-risk-high-text"><Trash2 size={14} strokeWidth={1.5} /></button>
              </li>
            )
          })}
          {!notes.some(n => n.id === s.id) && <li className="grid h-full place-items-center rounded-lg bg-bg p-6 text-center text-sm text-ink-2">Записей пока нет. После встречи со студентом запишите, о чём договорились — это увидят преподаватели и руководитель ОП</li>}
        </ul>
      </section>

      <section id="measures" className="rise rounded-card border border-line bg-card p-5">
        <div className="mb-3 flex items-end gap-3">
          <div className="flex-1"><h2 className="text-base">Рекомендуемые меры</h2><p className="mt-0.5 text-xs text-ink-3">Сформированы правилами «сигнал → мера». Назначенные меры попадают в журнал «Решения и меры»</p></div>
          <Button primary disabled={!toAssign.length} onClick={() => assign(toAssign.map(m => ({ id: s.id, measure: m.measure, who: m.who, term: m.term })))}>
            {toAssign.length ? `Назначить выбранные · ${toAssign.length}` : 'Выбранные меры назначены'}
          </Button>
          <Button onClick={() => nav('/app/decisions')}>Открыть журнал</Button>
        </div>
        {s.measures.length === 0 && <p className="text-sm text-ink-2">Сигналов нет, помощь не требуется</p>}
        <div className="grid grid-cols-2 gap-2">
          {s.measures.map((m, i) => {
            const done = isAssigned(m.measure)
            const on = done || picked.includes(i)
            return (
              <button key={i} disabled={done} onClick={() => setPicked(p => on ? p.filter(x => x !== i) : [...p, i])} aria-pressed={on}
                className={clsx('flex gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors', on ? 'border-pri-soft bg-pri-soft' : 'border-grid hover:bg-bg', done && 'cursor-default')}>
                <span className={clsx('mt-0.5 grid size-4 flex-none place-items-center rounded-[4px] border', on ? 'border-pri bg-pri text-white' : 'border-line bg-white')}>{on && <Check size={11} strokeWidth={3} />}</span>
                <span className="flex-1"><span className="block text-[13px]">{m.measure}</span><span className="text-xs text-ink-3">{m.signal} · {m.who} · {m.term}</span></span>
                {done && <span className="self-center text-xs text-pri">назначена</span>}
              </button>
            )
          })}
        </div>
      </section>
    </>
  )
}
