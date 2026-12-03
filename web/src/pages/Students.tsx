import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ChevronDown, ArrowDown, ArrowUp } from 'lucide-react'
import clsx from 'clsx'
import { data, num, pct, letter, mainSignal, type Level, type Student } from '../lib/data'
import { RiskBadge, Button, PageHead, rowProps, downloadCsv } from '../components/ui'
import { liveStudents } from '../lib/journal'
import { useLiveVersion } from '../lib/sync'

type SortKey = 'risk' | 'forecast' | 'rk1' | 'att' | 'tasks' | 'name'
const PAGE = 12

function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: [string, string][]; label: string }) {
  return (
    <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-3 pr-8 text-sm text-ink-2">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className="appearance-none bg-transparent pr-1 outline-none">
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
    </label>
  )
}

export default function Students() {
  const nav = useNavigate()
  const v = useLiveVersion()
  const students = useMemo(() => liveStudents(), [v])
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('all')
  const [course, setCourse] = useState('all')
  const [level, setLevel] = useState<'all' | Level>('all')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'risk', dir: -1 })
  const [page, setPage] = useState(0)

  const rows = useMemo(() => {
    const list = students.filter(s =>
      (group === 'all' || s.group === group) && (course === 'all' || String(s.course) === course) &&
      (level === 'all' || s.level === level) &&
      (!q || s.name.toLowerCase().includes(q.toLowerCase()) || s.id.toLowerCase().includes(q.toLowerCase())))
    return [...list].sort((a, b) => {
      const k = sort.key
      const av = a[k] as number | string, bv = b[k] as number | string
      return (typeof av === 'string' ? av.localeCompare(bv as string, 'ru') : (av as number) - (bv as number)) * sort.dir
    })
  }, [q, group, course, level, sort, students])

  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE)
  const reset = (f: () => void) => { f(); setPage(0) }

  const Th = ({ k, children, className }: { k?: SortKey; children: string; className?: string }) => (
    <th className={clsx('py-2.5 text-left text-xs font-medium text-ink-3', className)}>
      {k ? (
        <button onClick={() => setSort(s => ({ key: k, dir: s.key === k ? (s.dir === 1 ? -1 : 1) : -1 }))}
          className={clsx('inline-flex items-center gap-1 hover:text-ink', sort.key === k && 'text-ink')}>
          {children}{sort.key === k && (sort.dir === -1 ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
        </button>
      ) : children}
    </th>
  )

  return (
    <>
      <PageHead title="Студенты" sub="Прогноз итогового балла и риска FX/F для 150 студентов · неделя 8 из 15">
        <Button onClick={() => downloadCsv('studenty_prognoz.csv', ['ID', 'ФИО', 'Группа', 'Курс', 'РК1 ср.', 'Посещаемость, %', 'Задания в срок, %', 'LMS, ч', 'Прогноз', 'Оценка', 'Риск FX/F, %', 'Уровень', 'Главный сигнал'],
          rows.map(s => [s.id, s.name, s.group, s.course, Math.round(s.rk1), Math.round(s.att), Math.round(s.tasks), num(s.lms), num(s.forecast), letter(s.forecast), Math.round(s.risk * 100), s.level, mainSignal(s)]))}>
          Экспорт в CSV · {rows.length}
        </Button>
      </PageHead>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-9 w-[240px] items-center gap-2 rounded-lg border border-line bg-white px-3">
          <Search size={16} className="text-ink-3" />
          <input value={q} onChange={e => reset(() => setQ(e.target.value))} placeholder="Поиск" className="w-full bg-transparent text-sm outline-none placeholder:text-ink-3" />
        </label>
        <Select label="Группа" value={group} onChange={v => reset(() => setGroup(v))} options={[['all', 'Группа: все'], ...data.groups.map(g => [g.group, g.group] as [string, string])]} />
        <Select label="Курс" value={course} onChange={v => reset(() => setCourse(v))} options={[['all', 'Курс: все'], ['1', '1 курс'], ['2', '2 курс'], ['3', '3 курс']]} />
        <div className="flex-1" />
        {(['Высокий', 'Средний', 'Низкий'] as Level[]).map(l => (
          <button key={l} onClick={() => reset(() => setLevel(level === l ? 'all' : l))}
            className={clsx('flex items-center gap-1.5 rounded-lg p-1 pr-2.5 text-sm transition-colors', level === l ? 'bg-white ring-1 ring-pri' : 'hover:bg-white')}
            aria-pressed={level === l}>
            <RiskBadge level={l} />{data.levels[l]}
          </button>
        ))}
      </div>

      <section className="rise rounded-card border border-line bg-card px-5 py-2">
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-grid">
            <Th k="name">ФИО</Th><Th>Группа</Th><Th k="rk1">РК1, ср.</Th><Th k="att">Посещаемость</Th><Th k="tasks">Задания в срок</Th>
            <Th>LMS, ч</Th><Th k="forecast">Прогноз</Th><Th>Оценка</Th><Th k="risk">Риск FX/F</Th><Th className="w-24">Действие</Th>
          </tr></thead>
          <tbody>
            {shown.map((s: Student) => (
              <tr key={s.id} {...rowProps(() => nav(`/app/student/${s.id}`))}>
                <td className="py-2.5 font-medium">{s.name}<span className="ml-2 text-xs font-normal text-ink-3">{s.id}</span></td>
                <td>{s.group}</td><td>{Math.round(s.rk1)}</td><td>{Math.round(s.att)}%</td><td>{Math.round(s.tasks)}%</td>
                <td>{num(s.lms)}</td><td className="font-medium tabular-nums">{num(s.forecast)}</td><td>{letter(s.forecast)}</td>
                <td><span className="flex items-center gap-1.5"><RiskBadge level={s.level} /><span className="text-xs font-medium text-ink-2">{pct(s.risk)}</span></span></td>
                <td className="text-[13px] text-pri">Открыть →</td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr><td colSpan={10} className="py-10 text-center text-ink-2">Никого не нашли. Измените поиск или сбросьте фильтры.</td></tr>
            )}
          </tbody>
        </table>
        <div className="flex items-center gap-2 px-1 pb-2 pt-3.5">
          <span className="flex-1 text-[13px] text-ink-3">Показано {rows.length ? page * PAGE + 1 : 0}–{Math.min(rows.length, (page + 1) * PAGE)} из {rows.length}</span>
          {Array.from({ length: pages }, (_, i) => i).filter(i => i < 3 || i === pages - 1 || Math.abs(i - page) <= 1).map((i, k, arr) => (
            <span key={i} className="flex items-center gap-2">
              {k > 0 && i - arr[k - 1] > 1 && <span className="text-ink-3">…</span>}
              <button onClick={() => setPage(i)} className={clsx('size-8 rounded-lg text-[13px] font-medium', i === page ? 'bg-pri text-white' : 'border border-line bg-white text-ink-2 hover:bg-bg')}>{i + 1}</button>
            </span>
          ))}
        </div>
      </section>
      <p className="rounded-xl bg-pri-soft px-4 py-3 text-[13px] text-ink-2">Риск FX/F — вероятность получить итоговую оценку ниже 50 баллов хотя бы по одной дисциплине. Высокий ≥ 50%, средний 20–50%, низкий &lt; 20%. Прогноз — подсказка для преподавателя, решение принимает человек.</p>
    </>
  )
}
