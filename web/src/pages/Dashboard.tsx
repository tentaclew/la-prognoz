import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from 'recharts'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import { data, num, pct, weeklyMean, mainSignal, letter, type Student, type Level } from '../lib/data'
import { Card, Kpi, RiskBadge, Button, PageHead, rowProps, downloadCsv } from '../components/ui'
import { ChartTip } from '../components/ChartTip'
import { liveStudents } from '../lib/journal'
import { useLiveVersion } from '../lib/sync'

const RISK_FILL: Record<Level, string> = { 'Высокий': '#D93D42', 'Средний': '#E3A008', 'Низкий': '#1F9D63' }

/* Главный график: поле прогнозов. Каждый квадрат — студент, по горизонтали — прогноз итогового балла */
function ForecastField({ list }: { list: Student[] }) {
  const nav = useNavigate()
  const [hover, setHover] = useState<{ s: Student; x: number; y: number } | null>(null)
  const W = 860, H = 300, PAD = 36, X0 = 30, X1 = 100, D = 11, G = 2
  const x = (v: number) => PAD + (Math.min(X1, Math.max(X0, v)) - X0) / (X1 - X0) * (W - PAD * 2)
  const mid = H / 2 - 8
  const dots = useMemo(() => {
    const bins = new Map<number, number>()
    return [...list].sort((a, b) => a.forecast - b.forecast).map(s => {
      const b = Math.round(x(s.forecast) / (D + G))
      const k = bins.get(b) ?? 0; bins.set(b, k + 1)
      const off = Math.ceil(k / 2) * (D + G) * (k % 2 ? -1 : 1) // по очереди вверх и вниз от оси
      return { s, cx: b * (D + G), cy: mid + off }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list])
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Прогноз итогового балла для ${list.length} студентов`}>
        <rect x={x(X0)} y={8} width={x(50) - x(X0)} height={H - 44} fill="#FDECEC" opacity={0.55} rx={6} />
        {[30, 40, 50, 60, 70, 80, 90, 100].map(t => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={8} y2={H - 36} stroke={t === 50 ? '#D93D42' : '#EDF0F6'} strokeDasharray={t === 50 ? '4 4' : undefined} />
            <text x={x(t)} y={H - 18} textAnchor="middle" fontSize={11} fill="#8A93A8" className="tabular">{t}</text>
          </g>
        ))}
        <text x={x(50) - 8} y={24} textAnchor="end" fontSize={11} fill="#B42318">ниже 50 — FX/F</text>
        {dots.map(({ s, cx, cy }) => (
          <rect key={s.id} x={cx - D / 2} y={cy - D / 2} width={D} height={D} rx={2.5} fill={RISK_FILL[s.level]}
            opacity={hover && hover.s.id !== s.id ? 0.35 : 1} className="cursor-pointer transition-opacity duration-150"
            onMouseEnter={() => setHover({ s, x: cx, y: cy })} onMouseLeave={() => setHover(null)}
            onClick={() => nav(`/app/student/${s.id}`)} />
        ))}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-10 w-56 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-[0_8px_24px_rgba(0,0,0,0.08)]"
          style={{ left: `${hover.x / W * 100}%`, top: `${(hover.y - 10) / H * 100}%` }}>
          <div className="text-[13px] text-ink">{hover.s.name}</div>
          <div className="text-ink-3">{hover.s.group} · {hover.s.course} курс</div>
          <div className="mt-1 flex justify-between text-ink-2"><span>Прогноз</span><span className="tabular text-ink">{num(hover.s.forecast)} · {letter(hover.s.forecast)}</span></div>
          <div className="flex justify-between text-ink-2"><span>Риск FX/F</span><span className="tabular text-ink">{pct(hover.s.risk)}</span></div>
        </div>
      )}
    </div>
  )
}

export default function Dashboard() {
  const nav = useNavigate()
  const v = useLiveVersion()
  const students = useMemo(() => liveStudents(), [v])
  const [group, setGroup] = useState('all')
  const list = useMemo(() => group === 'all' ? students : students.filter(s => s.group === group), [group, students])
  const cnt = (l: Level) => list.filter(s => s.level === l).length
  const high = list.filter(s => s.level === 'Высокий')
  const mean = list.reduce((a, s) => a + s.forecast, 0) / list.length
  const allW = weeklyMean(list), hiW = high.length ? weeklyMean(high) : null
  const weekly = allW.map((v, i) => ({ w: `Н${i + 1}`, all: +v.toFixed(1), high: hiW ? +hiW[i].toFixed(1) : null }))
  const groups = data.groups.map(g => g.group).map(g => {
    const gs = students.filter(s => s.group === g)
    return { g, n: gs.length, f: gs.reduce((a, s) => a + s.forecast, 0) / gs.length, h: gs.filter(s => s.level === 'Высокий').length }
  }).sort((a, b) => a.f - b.f)
  const scope = group === 'all' ? 'ОП «Информатика» · 6 групп' : `Группа ${group}`

  const exportReport = () => downloadCsv(`prognoz_${group === 'all' ? 'vse' : group}.csv`,
    ['ID', 'ФИО', 'Группа', 'Прогноз', 'Оценка', 'Риск FX/F, %', 'Уровень', 'Главный сигнал'],
    [...list].sort((a, b) => b.risk - a.risk).map(s => [s.id, s.name, s.group, num(s.forecast), letter(s.forecast), Math.round(s.risk * 100), s.level, mainSignal(s)]))

  return (
    <>
      <PageHead title="Дашборд" sub={`${scope} · ${list.length} студентов · прогноз на 8-й неделе, обновлён 23.10.2026 в 09:40`}>
        <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-3 pr-8 text-sm text-ink-2">
          <span className="sr-only">Группа</span>
          <select value={group} onChange={e => setGroup(e.target.value)} className="appearance-none bg-transparent outline-none">
            <option value="all">Все группы</option>
            {data.groups.map(g => <option key={g.group} value={g.group}>{g.group}</option>)}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
        </label>
        <Button onClick={exportReport}>Экспорт в CSV</Button>
        <Button primary onClick={() => nav('/app/data')}>Пересчитать прогноз</Button>
      </PageHead>

      <div key={group} className="flex gap-4">
        <Kpi label="Студентов в анализе" value={String(list.length)} hint={`${list.length * 5} оценок по 5 дисциплинам`} />
        <Kpi label="Высокий риск" tone="Высокий" value={String(cnt('Высокий'))} hint={`${num(cnt('Высокий') / list.length * 100)}% ${group === 'all' ? 'от всех' : 'группы'} · вероятность FX/F ≥ 50%`} />
        <Kpi label="Прогноз среднего балла" value={num(mean)} hint={`${letter(mean)} по буквенной шкале · среднее по ОП ${num(data.forecastMean)}`} />
        <Kpi label="Ошибка модели" value={`±${num(data.metrics.model.MAE)}`} hint={`балла в среднем · ROC-AUC ${num(data.metrics.model.ROC_AUC, 2)}`} />
      </div>

      <div className="flex gap-4">
        <Card title="Поле прогнозов" sub="Каждый квадрат — студент. Наведите, чтобы увидеть прогноз; нажмите, чтобы открыть карточку" className="min-w-0 flex-[2]"
          action={<div className="flex gap-3 text-xs text-ink-2">{(['Низкий', 'Средний', 'Высокий'] as Level[]).map(l => <span key={l} className="flex items-center gap-1.5"><i className="size-2 rounded-[2px]" style={{ background: RISK_FILL[l] }} />{l} · <span className="tabular">{cnt(l)}</span></span>)}</div>}>
          <ForecastField list={list} />
        </Card>
        <Card title="Требуют внимания" sub="Наибольшая вероятность FX/F" className="w-[380px] gap-1"
          action={<Link to="/app/students" className="text-[13px] text-pri">Все →</Link>}>
          {high.length === 0 && <p className="py-6 text-sm text-ink-2">В этой группе нет студентов с высоким риском</p>}
          <ul>
            {high.slice(0, 6).map(s => (
              <li key={s.id} {...rowProps(() => nav(`/app/student/${s.id}`))} className="row-link -mx-2 flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 outline-none hover:bg-bg focus-visible:bg-bg">
                <span className="size-2.5 flex-none rounded-[3px] bg-risk-high" />
                <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{s.name}</span><span className="text-xs text-ink-3">{s.group} · {mainSignal(s)}</span></span>
                <span className="text-right"><span className="tabular block text-[13px]">{num(s.forecast)}</span><span className="tabular text-xs text-risk-high-text">{pct(s.risk)}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="flex gap-4">
        <Card title="Уровни риска" sub="Доля студентов" className="w-[320px]">
          <div className="flex h-2.5 overflow-hidden rounded-full">
            {(['Низкий', 'Средний', 'Высокий'] as Level[]).map(l => <span key={l} style={{ width: `${cnt(l) / list.length * 100}%`, background: RISK_FILL[l] }} className="h-full border-r-2 border-white last:border-0" />)}
          </div>
          <ul className="flex flex-col gap-2 text-[13px]">
            {(['Высокий', 'Средний', 'Низкий'] as Level[]).map(l => (
              <li key={l} className="flex items-center gap-2"><RiskBadge level={l} /><span className="flex-1 text-ink-3">{l === 'Высокий' ? '≥ 50%' : l === 'Средний' ? '20–50%' : '< 20%'}</span><span className="tabular">{cnt(l)} · {num(cnt(l) / list.length * 100)}%</span></li>
            ))}
          </ul>
        </Card>
        <Card title="Группы" sub="Средний прогноз · студентов с высоким риском" className="flex-1">
          <ul className="flex flex-col gap-2">
            {groups.map(g => (
              <li key={g.g}>
                <button onClick={() => setGroup(group === g.g ? 'all' : g.g)} aria-pressed={group === g.g}
                  className={clsx('grid w-full grid-cols-[64px_1fr_40px_56px] items-center gap-3 rounded-md px-1 py-0.5 text-left text-[13px] transition-colors hover:bg-bg', group === g.g && 'bg-pri-soft')}>
                  <span>{g.g}</span>
                  <span className="h-2 rounded-full bg-grid"><span className="bar-grow block h-2 rounded-full bg-[#AEB8D3]" style={{ width: `${g.f}%` }} /></span>
                  <span className="tabular text-right">{num(g.f)}</span>
                  <span className="tabular text-right text-xs text-risk-high-text">риск {g.h}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Текущий балл по неделям" sub="Недели 1–8" className="flex-1">
          <div className="h-[150px]">
            <ResponsiveContainer>
              <LineChart data={weekly} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid stroke="#EDF0F6" vertical={false} />
                <XAxis dataKey="w" tick={{ fontSize: 11, fill: '#8A93A8' }} axisLine={false} tickLine={false} />
                <YAxis domain={[40, 90]} ticks={[40, 50, 60, 70, 80, 90]} tick={{ fontSize: 11, fill: '#8A93A8' }} axisLine={false} tickLine={false} />
                <ReferenceLine y={50} stroke="#D93D42" strokeDasharray="4 4" />
                <Tooltip content={<ChartTip fmt={(v: number) => num(v)} names={{ all: 'Все студенты', high: 'Высокий риск' }} />} />
                <Line dataKey="all" stroke="#8A93A8" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line dataKey="high" stroke="#D93D42" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 text-xs text-ink-2">
            <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-ink-3" />Все · {num(allW[7])}</span>
            {hiW && <span className="flex items-center gap-1.5"><i className="h-0.5 w-3 rounded bg-risk-high" />Высокий риск · {num(hiW[7])}</span>}
          </div>
        </Card>
      </div>
    </>
  )
}
