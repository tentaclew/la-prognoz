import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'
import { ChevronDown, ExternalLink, QrCode, Square } from 'lucide-react'
import clsx from 'clsx'
import { data, students, num, pct } from '../lib/data'
import { forecastStudent } from '../lib/model'
import { journal, lessonDates, hasLessonToday, fmtDate, fmtDay, TODAY, FORECAST_DATE, startSession, closeSession, sessionFor, getCheckins, codeAt, checkIn, setManual, resetAttendance, WINDOW_MS, type Mark, type Session } from '../lib/attendance'
import { Card, Kpi, Button, PageHead, RiskBadge, downloadCsv } from '../components/ui'

const CELL: Record<Mark, string> = { present: 'bg-risk-low/85', late: 'bg-risk-mid', absent: 'bg-risk-high-soft ring-1 ring-inset ring-risk-high/40', pending: 'bg-white ring-1 ring-inset ring-line' }
const LABEL: Record<Mark, string> = { present: 'был', late: 'опоздал', absent: 'не был', pending: 'ещё не отметился' }

function useTick(ms: number) { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => set(x => x + 1), ms); return () => clearInterval(t) }, [ms]) }
function useStorageRefresh() { const [, set] = useState(0); useEffect(() => { const f = () => set(x => x + 1); window.addEventListener('storage', f); return () => window.removeEventListener('storage', f) }, []) }

function Select({ value, onChange, children, label }: { value: string; onChange: (v: string) => void; children: React.ReactNode; label: string }) {
  return (
    <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-2 pr-8 text-sm text-ink-2">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className="appearance-none bg-transparent outline-none">{children}</select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
    </label>
  )
}

function QrPanel({ session, group }: { session: Session; group: string }) {
  useTick(250); useStorageRefresh()
  const [img, setImg] = useState('')
  const code = codeAt(session.secret)
  const url = `${location.origin}${location.pathname}#/checkin?s=${session.id}&c=${code}`
  const left = Math.ceil((WINDOW_MS - (Date.now() % WINDOW_MS)) / 1000)
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 440, color: { dark: '#0E1630', light: '#FFFFFF' } }).then(setImg) }, [url])
  const list = (getCheckins()[session.id] ?? []).slice().sort((a, b) => b.at - a.at)
  const groupSize = students.filter(s => s.group === group).length
  const simulate = () => {
    // демо: студенты «сканируют» код по очереди; вероятность прийти = их посещаемость по этой дисциплине
    const pool = students.filter(s => s.group === group && Math.random() * 100 < s.disc[session.k].att)
    pool.forEach((s, i) => setTimeout(() => { checkIn(session.id, codeAt(session.secret), s.id); window.dispatchEvent(new Event('storage')) }, 350 * (i + 1)))
  }
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6">
      <div className="flex flex-col gap-2">
      <div className="relative">
        {img ? <img src={img} alt={`QR-код для отметки, код ${code}`} className="size-[220px] rounded-lg border border-line" /> : <div className="size-[220px] rounded-lg bg-grid" />}
      </div>
      <div className="text-center">
        <div className="tabular font-display text-2xl tracking-[0.2em]">{code}</div>
        <div className="text-xs text-ink-3">новый код через {left} с</div>
      </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between text-[13px]"><span>Отметились</span><span className="tabular text-xl">{list.length} <span className="text-sm text-ink-3">из {groupSize}</span></span></div>
      <div className="h-1.5 rounded-full bg-grid"><div className="h-1.5 rounded-full bg-risk-low transition-[width] duration-300" style={{ width: `${list.length / groupSize * 100}%` }} /></div>
      <ul className="grid max-h-[132px] grid-cols-2 gap-x-6 gap-y-1 overflow-y-auto text-[13px]">
        {list.map(c => { const s = students.find(x => x.id === c.id)!; return (
          <li key={c.id} className="flex items-center gap-2"><span className={clsx('size-2 rounded-[2px]', c.late ? 'bg-risk-mid' : 'bg-risk-low')} /><span className="flex-1">{s.name}</span><span className="tabular text-xs text-ink-3">{new Date(c.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span></li>
        ) })}
        {!list.length && <li className="text-ink-3">Пока никто не отметился. Покажите QR на проекторе</li>}
      </ul>
      <div className="grid grid-cols-2 gap-2">
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-sm hover:bg-bg"><ExternalLink size={14} strokeWidth={1.5} />Страница студента</a>
        <Button onClick={simulate}>Демо: сканы группы</Button>
      </div>
      <p className="text-xs text-ink-3">Код меняется каждые 15 секунд: фото QR, пересланное в чат, через минуту уже не сработает. Отметка позже 10 минут — опоздание</p>
      </div>
    </div>
  )
}

export default function Attendance() {
  const nav = useNavigate()
  useStorageRefresh(); useTick(1000)
  const [group, setGroup] = useState('ИНФ-101')
  const list = useMemo(() => students.filter(s => s.group === group), [group])
  const discs = list[0].disc.map(d => d.name)
  const [k, setK] = useState(() => Math.max(0, [0, 1, 2, 3, 4].findIndex(hasLessonToday)))
  const session = sessionFor(group, k)
  const dates = lessonDates(k)

  const rows = list.map(s => {
    const j = journal(s, k)
    // прогноз с посещаемостью из живого журнала по этой дисциплине
    const recs = s.disc.map((d, i) => ({ rk1: d.rk1, att: i === k ? j.pct : d.att, tasks: d.tasks, lms: d.lms, quiz: d.quiz, gpa: s.gpa, ent: s.ent, firstYear: s.course === 1 }))
    const f = forecastStudent(recs)
    return { s, j, f }
  })
  const avg = rows.reduce((a, r) => a + r.j.pct, 0) / rows.length
  const below = rows.filter(r => r.j.pct < 75).length
  const late = rows.reduce((a, r) => a + r.j.late, 0)
  const changed = rows.filter(r => r.f.level !== r.s.level).length
  const today = session ? (getCheckins()[session.id] ?? []).length : 0

  const exportJournal = () => downloadCsv(`posechaemost_${group}_${k + 1}.csv`, ['ФИО', ...dates.map(fmtDate), ...(session ? [fmtDate(TODAY)] : []), 'Посещено', 'Всего', '%'],
    rows.map(({ s, j }) => [s.name, ...j.rows.map(r => r.mark === 'present' ? '+' : r.mark === 'late' ? 'оп' : r.mark === 'pending' ? '?' : 'н'), j.attended, j.total, num(j.pct)]))

  return (
    <>
      <PageHead title="Посещаемость" sub={`Журнал занятий и отметка по QR · сегодня ${fmtDay(TODAY)} ${TODAY.toLocaleDateString('ru-RU')}, неделя 9`}>
        <Select label="Группа" value={group} onChange={v => setGroup(v)}>{data.groups.map(g => <option key={g.group}>{g.group}</option>)}</Select>
        <Select label="Дисциплина" value={String(k)} onChange={v => setK(Number(v))}>{discs.map((d, i) => <option key={d} value={i}>{d}{hasLessonToday(i) ? ' · сегодня' : ''}</option>)}</Select>
        <Button onClick={exportJournal}>Экспорт журнала</Button>
      </PageHead>

      <div className="flex gap-4">
        <Kpi label="Посещаемость по журналу" value={`${num(avg)}%`} hint={`${group} · ${dates.length + (session ? 1 : 0)} занятий`} />
        <Kpi label="Ниже 75%" tone="Высокий" value={String(below)} hint="студентов — сработает правило «беседа о посещаемости»" />
        <Kpi label="Опоздания" value={String(late)} hint="отметка позже 10 минут от начала" />
        <Kpi label="Сегодня отметились" value={session ? `${today} из ${list.length}` : '—'} hint={session ? (session.closed ? 'занятие завершено' : 'занятие идёт, список обновляется сам') : 'занятие ещё не начато'} />
      </div>

      <div className="flex flex-col gap-4">
        <Card title="Занятие по QR" sub={session && !session.closed ? `${discs[k]} · идёт` : `${discs[k]} · ${hasLessonToday(k) ? 'по расписанию сегодня' : 'сегодня нет в расписании — можно провести дополнительное'}`} >
          {session && !session.closed ? (
            <>
              <QrPanel session={session} group={group} />
              <Button className="self-start" onClick={() => closeSession(session.id)}><Square size={14} strokeWidth={1.5} />Завершить занятие</Button>
            </>
          ) : (
            <div className="flex max-w-[640px] flex-col items-start gap-3 text-[13px] text-ink-2">
              <p>Преподаватель показывает QR-код на проекторе, студенты сканируют его телефоном и выбирают себя. Код меняется каждые 15 секунд, отметиться можно один раз.</p>
              {session?.closed && <p className="rounded-lg bg-bg px-3 py-2">Занятие завершено: отметились {today} из {list.length}. Можно открыть его снова</p>}
              <Button primary onClick={() => { startSession(group, k, discs[k]); window.dispatchEvent(new Event('storage')) }}><QrCode size={16} strokeWidth={1.5} />{session ? 'Открыть занятие снова' : 'Начать занятие'}</Button>
              <button onClick={() => { if (confirm('Удалить все сегодняшние занятия и отметки по QR в этом браузере?')) { resetAttendance(); window.dispatchEvent(new Event('storage')) } }} className="text-left text-xs text-ink-3 hover:text-ink">Сбросить отметки по QR</button>
            </div>
          )}
        </Card>
        <Card title="Журнал" sub={`${discs[k]} · недели 1–8${session ? ' + сегодня' : ''} · клик по сегодняшней клетке меняет отметку`} className="gap-3"
          action={<div className="flex gap-3 text-xs text-ink-2">{(['present', 'late', 'absent', ...(session && !session.closed ? ['pending'] : [])] as Mark[]).map(m => <span key={m} className="flex items-center gap-1.5"><i className={clsx('size-2.5 rounded-[3px]', CELL[m])} />{LABEL[m]}</span>)}</div>}>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-xs text-ink-3">
                <th className="py-1.5 pr-3 font-normal">Студент</th>
                {dates.map((d, i) => <th key={i} className="px-px text-center font-normal"><div className="text-[10px]">{fmtDay(d)}</div>{fmtDate(d).slice(0, 5)}</th>)}
                {session && <th className="px-px text-center font-normal text-pri"><div className="text-[10px]">сегодня</div>{fmtDate(TODAY)}</th>}
                <th className="pl-2 text-right font-normal">По журналу</th><th className="pl-2 text-right font-normal">В прогнозе</th><th className="pl-2 text-right font-normal">Риск сейчас</th>
              </tr></thead>
              <tbody>
                {rows.map(({ s, j, f }) => (
                  <tr key={s.id} className="border-t border-grid">
                    <td className="whitespace-nowrap py-1.5 pr-3"><button onClick={() => nav(`/app/student/${s.id}`)} className="hover:text-pri">{s.name}</button></td>
                    {j.rows.map((r, i) => (
                      <td key={i} className="px-px text-center">
                        {r.live ? (
                          <button aria-label={`${s.name}, сегодня: ${LABEL[r.mark]}`} onClick={() => setManual(session!.id, s.id, r.mark === 'absent' || r.mark === 'pending' ? 'present' : r.mark === 'present' ? 'late' : 'absent')}
                            className={clsx('mx-auto block size-4 rounded-[3px] outline-offset-1 ring-2 ring-pri/30', CELL[r.mark])} />
                        ) : <span title={`${fmtDate(r.date)}: ${LABEL[r.mark]}`} className={clsx('mx-auto block size-4 rounded-[3px]', CELL[r.mark])} />}
                      </td>
                    ))}
                    <td className={clsx('tabular whitespace-nowrap pl-2 text-right', j.pct < 75 && 'text-risk-high-text')}>{j.attended}/{j.total} · {Math.round(j.pct)}%</td>
                    <td className="tabular pl-2 text-right text-ink-3">{Math.round(s.disc[k].att)}%</td>
                    <td className="pl-2 text-right"><span className="inline-flex items-center gap-1.5"><span className="tabular text-xs">{pct(f.risk)}</span><RiskBadge level={f.level} /></span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-3">«В прогнозе» — посещаемость из выгрузки {FORECAST_DATE}. «Риск сейчас» пересчитан моделью с посещаемостью из журнала{changed ? ` — уровень изменился у ${changed} студентов` : ''}</p>
        </Card>

      </div>
    </>
  )
}
