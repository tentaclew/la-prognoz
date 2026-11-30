import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { students, byId, num, pct, type Student } from '../lib/data'
import { useStore, DEFAULT_THRESHOLDS, type Status, type Thresholds } from '../lib/store'
import { Card, Kpi, Button, PageHead, downloadCsv } from '../components/ui'

// Пример журнала: что уже назначено до этой сессии (статусы — демонстрация); эффект считает модель «что если»
const DEMO: [string, string, string, string, Status][] = [
  ['S111', 'Беседа о посещаемости, уведомление студенту', 'Эдвайзер', '1 неделя', 'В работе'],
  ['S119', 'Индивидуальный график сдачи, напоминания в LMS', 'Преподаватель', '1 неделя', 'В работе'],
  ['S070', 'Тренировочные тесты по слабым темам', 'Система', 'сразу', 'Выполнена'],
  ['S022', 'Беседа о посещаемости, уведомление студенту', 'Эдвайзер', '1 неделя', 'Выполнена'],
]
const ST: Record<Status, string> = { 'Назначена': 'bg-[#EEF0F5] text-ink-2', 'В работе': 'bg-risk-mid-soft text-risk-mid-text', 'Выполнена': 'bg-risk-low-soft text-risk-low-text' }
const NEXT: Record<Status, Status> = { 'Назначена': 'В работе', 'В работе': 'Выполнена', 'Выполнена': 'Назначена' }

/** Правила «сигнал → мера» с порогами, которые можно менять */
const RULES: { key: keyof Thresholds; label: (t: number) => string; measure: string; unit: string; min: number; max: number; test: (s: Student, t: number) => boolean }[] = [
  { key: 'risk', label: t => `Риск FX/F ≥ ${t}%`, measure: 'встреча с эдвайзером, план поддержки', unit: '%', min: 20, max: 90, test: (s, t) => s.risk * 100 >= t },
  { key: 'att', label: t => `Посещаемость < ${t}%`, measure: 'беседа, уведомление студенту', unit: '%', min: 50, max: 95, test: (s, t) => s.att < t },
  { key: 'tasks', label: t => `Задания в срок < ${t}%`, measure: 'индивидуальный график сдачи', unit: '%', min: 30, max: 95, test: (s, t) => s.tasks < t },
  { key: 'rk1', label: t => `РК1 < ${t} баллов`, measure: 'консультация, доп. задание', unit: '', min: 30, max: 70, test: (s, t) => Math.min(...s.disc.map(d => d.rk1)) < t },
  { key: 'lms', label: t => `Время в LMS < ${t} ч`, measure: 'материалы и онлайн-тренажёр', unit: ' ч', min: 2, max: 15, test: (s, t) => s.lms < t },
  { key: 'quiz', label: t => `Тесты LMS < ${t}`, measure: 'тренировочные тесты', unit: '', min: 30, max: 80, test: (s, t) => s.quiz < t },
]

export default function Decisions() {
  const nav = useNavigate()
  const { assigned, setStatus, remove, thresholds, setThresholds } = useStore()
  const counts = useMemo(() => RULES.map(r => ({ ...r, n: students.filter(s => r.test(s, thresholds[r.key])).length })), [thresholds])
  const flagged = students.filter(s => RULES.some(r => r.test(s, thresholds[r.key]))).length
  const max = Math.max(...counts.map(c => c.n), 1)
  const rows = [
    ...assigned.map(a => ({ ...a, demo: false })),
    ...DEMO.map(([id, measure, who, term, status]) => ({ key: `demo-${id}`, id, measure, who, term, status, at: '—', demo: true })),
  ]
  const uniq = [...new Set(rows.map(r => r.id))].map(id => byId(id)!)
  const effect = uniq.length ? uniq.reduce((a, s) => a + (s.wf - s.forecast), 0) / uniq.length : 0
  const done = rows.filter(r => r.status === 'Выполнена').length

  return (
    <>
      <PageHead title="Решения и меры" sub="Цикл: прогноз → мера → выполнение → пересчёт через 2 недели">
        <Button onClick={() => downloadCsv('zhurnal_mer.csv', ['Студент', 'Группа', 'Мера', 'Ответственный', 'Срок', 'Статус', 'Назначена', 'Прогноз сейчас', 'Прогноз с мерами'],
          rows.map(r => { const s = byId(r.id)!; return [s.name, s.group, r.measure, r.who, r.term, r.status, r.at, num(s.forecast), num(s.wf)] }))}>Экспорт журнала</Button>
      </PageHead>
      <div className="flex gap-4">
        <Kpi label="Мер в журнале" value={String(rows.length)} hint={`${assigned.length} назначено вами · ${done} выполнено`} />
        <Kpi label="Студентов с сигналами" value={String(flagged)} hint="при текущих порогах правил" />
        <Kpi label="Ожидаемый эффект" value={`+${num(effect)}`} hint={`балла к прогнозу в среднем · ${uniq.length} студентов в журнале`} />
        <Kpi label="Следующий пересчёт" value="06.11" hint="неделя 10 · сравнение с прогнозом до мер" />
      </div>
      <div className="flex flex-col gap-4">
        <Card title="Журнал мер" sub="Нажмите на статус, чтобы перевести меру дальше. «С мерами» — прогноз модели при посещаемости и заданиях ≥ 90% и ≥ 10 ч в LMS" className="gap-2">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-3">
              <th className="py-1.5 font-normal">Студент</th><th className="font-normal">Мера</th><th className="font-normal">Ответственный</th><th className="font-normal">Срок</th><th className="font-normal">Статус</th><th className="font-normal">Прогноз</th><th className="font-normal">Риск</th><th />
            </tr></thead>
            <tbody>
              {rows.map(r => {
                const s = byId(r.id)!
                return (
                  <tr key={r.key} className="border-t border-grid">
                    <td className="py-2.5 pr-4"><button className="whitespace-nowrap text-left hover:text-pri" onClick={() => nav(`/app/student/${r.id}`)}><span className="block">{s.name}</span><span className="text-xs text-ink-3">{s.group}{r.demo ? ' · пример' : ` · ${r.at}`}</span></button></td>
                    <td className="pr-4">{r.measure}</td><td className="whitespace-nowrap pr-4">{r.who}</td><td className="whitespace-nowrap pr-4">{r.term}</td>
                    <td><button disabled={r.demo} onClick={() => setStatus(r.key, NEXT[r.status])} className={clsx('rounded-md px-2 py-0.5 text-xs', ST[r.status], !r.demo && 'hover:ring-1 hover:ring-line')}>{r.status}</button></td>
                    <td className="whitespace-nowrap pr-4">{num(s.forecast)} → {num(s.wf)}</td>
                    <td className="whitespace-nowrap pr-4">{pct(s.risk)} → {pct(s.wr)}</td>
                    <td>{!r.demo && <button onClick={() => remove(r.key)} aria-label="Удалить меру" className="text-ink-3 hover:text-risk-high-text"><Trash2 size={15} strokeWidth={1.5} /></button>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {assigned.length === 0 && (
            <div className="mt-2 rounded-lg bg-pri-soft px-4 py-3 text-[13px] text-ink-2">
              Вы ещё не назначили ни одной меры. Откройте студента с высоким риском и выберите меры внизу карточки — они появятся здесь.
              <button className="ml-2 text-pri" onClick={() => nav('/app/student/S004')}>Открыть Исаеву Сабину →</button>
            </div>
          )}
        </Card>
        <Card title="Правила «сигнал → мера»" sub="Двигайте порог — число студентов с сигналом пересчитывается" 
          action={<button onClick={() => setThresholds(DEFAULT_THRESHOLDS)} className="text-xs text-ink-3 hover:text-ink">По умолчанию</button>}>
          <ul className="grid grid-cols-3 gap-x-8 gap-y-5">
            {counts.map(c => (
              <li key={c.key}>
                <div className="flex items-baseline justify-between text-[13px]"><span>{c.label(thresholds[c.key])}</span><span className="tabular text-xs text-ink-3">{c.n} студ.</span></div>
                <div className="text-xs text-ink-3">→ {c.measure}</div>
                <div className="mt-1.5 flex items-center gap-3">
                  <input type="range" min={c.min} max={c.max} value={thresholds[c.key]} aria-label={c.label(thresholds[c.key])}
                    onChange={e => setThresholds({ ...thresholds, [c.key]: Number(e.target.value) })} className="flex-1 accent-[#4361EE]" />
                  <span className="h-1.5 w-20 rounded-full bg-grid"><span className="block h-1.5 rounded-full bg-[#AEB8D3] transition-[width] duration-150" style={{ width: `${c.n / max * 100}%` }} /></span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="text-xs text-ink-3">Ваши назначения и пороги сохраняются в этом браузере. Строки с пометкой «пример» показывают, как выглядит заполненный журнал</p>
    </>
  )
}
