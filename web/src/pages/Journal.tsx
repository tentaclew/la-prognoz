import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, Server, Wifi, WifiOff } from 'lucide-react'
import clsx from 'clsx'
import { data, students, num, pct, letter } from '../lib/data'
import { cell, stats, live, journalDates, isLabLesson } from '../lib/journal'
import { editKey, getEdits, fmtDate, fmtDay, TODAY, type Mark, type Lab } from '../lib/attendance'
import { saveCell, useLiveVersion, useServerState, connect, apiUrl } from '../lib/sync'
import { useStore, ROLES } from '../lib/store'
import { Card, Kpi, Button, PageHead, RiskBadge, downloadCsv } from '../components/ui'

const ATT: [Mark, string][] = [['present', 'Был'], ['late', 'Опоздал'], ['absent', 'Не был']]
const LAB: [Lab, string][] = [['done', 'Сдана'], ['late', 'С опозданием'], ['none', 'Не сдана']]

function Select({ value, onChange, children, label }: { value: string; onChange: (v: string) => void; children: React.ReactNode; label: string }) {
  return (
    <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-3 pr-8 text-sm text-ink-2">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)} className="appearance-none bg-transparent outline-none">{children}</select>
      <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
    </label>
  )
}

function ServerBox() {
  const st = useServerState()
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState(apiUrl() ?? 'http://localhost:8000')
  const label = { local: 'Локальный режим', connecting: 'Подключение…', online: 'Сервер подключён', offline: 'Сервер недоступен' }[st]
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open}
        className={clsx('inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm', st === 'online' ? 'border-risk-low/40 bg-risk-low-soft text-risk-low-text' : st === 'offline' ? 'border-risk-high/30 bg-risk-high-soft text-risk-high-text' : 'border-line bg-white text-ink-2')}>
        {st === 'online' ? <Wifi size={15} strokeWidth={1.5} /> : st === 'offline' ? <WifiOff size={15} strokeWidth={1.5} /> : <Server size={15} strokeWidth={1.5} />}{label}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-20 w-[360px] rounded-xl border border-line bg-white p-4 shadow-[0_16px_40px_rgba(14,22,48,0.14)]">
          <p className="text-[13px] text-ink-2">Без сервера изменения сразу видны во всех вкладках этого браузера. Чтобы журнал видели другие преподаватели на своих компьютерах, запустите сервер (<code className="text-xs">uvicorn api.main:app</code>) и укажите его адрес</p>
          <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); void connect(url); setOpen(false) }}>
            <input id="api-url" value={url} onChange={e => setUrl(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-line px-3 text-sm outline-none focus:border-pri" aria-label="Адрес сервера" />
            <Button primary type="submit">Подключить</Button>
          </form>
          {st !== 'local' && <button onClick={() => { void connect(''); setOpen(false) }} className="mt-2 text-xs text-ink-3 hover:text-ink">Отключиться и работать локально</button>}
        </div>
      )}
    </div>
  )
}

export default function Journal() {
  const nav = useNavigate()
  useLiveVersion()
  const { role } = useStore()
  const [group, setGroup] = useState('ИНФ-101')
  const [k, setK] = useState(0)
  const dates = journalDates(k)
  const [i, setI] = useState(dates.length - 1) // по умолчанию — сегодняшнее занятие
  const [saved, setSaved] = useState<Record<string, number>>({})
  const list = useMemo(() => students.filter(s => s.group === group), [group])
  const discs = list[0].disc.map(d => d.name)
  useEffect(() => { const t = setInterval(() => setSaved(x => Object.fromEntries(Object.entries(x).filter(([, at]) => Date.now() - at < 2200))), 500); return () => clearInterval(t) }, [])

  const save = async (id: string, patch: Parameters<typeof saveCell>[1], field: string) => {
    await saveCell(editKey(group, k, i, id), { ...patch, by: ROLES[role].person })
    setSaved(x => ({ ...x, [`${id}-${field}`]: Date.now() }))
  }
  const Saved = ({ id, field }: { id: string; field: string }) => saved[`${id}-${field}`] ? <span className="inline-flex items-center gap-1 text-xs text-risk-low-text"><Check size={12} strokeWidth={2.5} />Сохранено</span> : null

  const rows = list.map(s => ({ s, c: cell(s, k, i), st: stats(s, k), lv: live(s) }))
  const g = {
    rk1: rows.reduce((a, r) => a + r.st.rk1, 0) / rows.length,
    att: rows.reduce((a, r) => a + r.st.att, 0) / rows.length,
    labs: rows.reduce((a, r) => a + r.st.labsDone, 0), labsTotal: rows.reduce((a, r) => a + r.st.labsTotal, 0),
    high: rows.filter(r => r.lv.level === 'Высокий').length,
  }
  const prefix = `${group}|${k}|`
  const recent = Object.entries(getEdits()).filter(([key, e]) => key.startsWith(prefix) && e.at).sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0)).slice(0, 8)
  const isToday = i === dates.length - 1
  const lab = isLabLesson(i) || isToday

  const exportCsv = () => downloadCsv(`zhurnal_${group}_${k + 1}.csv`, ['ФИО', ...dates.map(d => fmtDate(d)), 'РК1 (средний балл)', 'Посещаемость, %', 'Лабораторные вовремя'],
    list.map(s => [s.name, ...dates.map((_, j) => { const c = cell(s, k, j); return c.att === 'absent' ? 'н' : c.grade ?? (c.att === 'late' ? 'оп' : '+') }), num(stats(s, k).rk1), Math.round(stats(s, k).att), `${stats(s, k).labsDone}/${stats(s, k).labsTotal}`]))

  return (
    <>
      <PageHead title="Электронный журнал" sub="Оценки, посещаемость и лабораторные сохраняются при вводе — показатели и прогноз обновляются сразу">
        <ServerBox />
      </PageHead>
      <div className="flex flex-wrap items-center gap-3">
        <Select label="Группа" value={group} onChange={setGroup}>{data.groups.map(x => <option key={x.group}>{x.group}</option>)}</Select>
        <Select label="Дисциплина" value={String(k)} onChange={v => { setK(Number(v)); setI(journalDates(Number(v)).length - 1) }}>{discs.map((d, j) => <option key={d} value={j}>{d}</option>)}</Select>
        <Select label="Дата занятия" value={String(i)} onChange={v => setI(Number(v))}>
          {dates.map((d, j) => <option key={j} value={j}>{j === dates.length - 1 ? `Сегодня, ${fmtDate(d)}` : `${fmtDay(d)} ${fmtDate(d)}${isLabLesson(j) ? ' · лабораторная' : ''}`}</option>).reverse()}
        </Select>
      </div>

      <div className="flex gap-4">
        <Kpi label="Средний балл группы (РК1)" value={num(g.rk1)} hint={`${discs[k]} · по оценкам за занятия`} />
        <Kpi label="Посещаемость" value={`${num(g.att)}%`} hint="по журналу, включая отметки по QR" />
        <Kpi label="Лабораторные вовремя" value={`${g.labs} из ${g.labsTotal}`} hint={`${Math.round(g.labs / g.labsTotal * 100)}% по группе`} />
        <Kpi label="Высокий риск сейчас" tone="Высокий" value={String(g.high)} hint="пересчитывается после каждой правки" />
      </div>

      <div className="flex flex-col gap-4">
        <Card title={`${isToday ? 'Сегодня' : fmtDay(dates[i])}, ${fmtDate(dates[i])} · ${discs[k]}`} sub={lab ? 'Посещение, оценка за занятие и лабораторная работа' : 'Посещение и оценка за занятие · лабораторной на этом занятии нет'} className="gap-2">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-3">
              <th className="py-1.5 pr-3 font-normal">Студент</th><th className="pr-3 font-normal">Посещение</th><th className="pr-3 font-normal">Оценка</th><th className="pr-3 font-normal">Лабораторная</th>
              <th className="pr-3 text-right font-normal">РК1</th><th className="pr-3 text-right font-normal">Посещ.</th><th className="pr-3 text-right font-normal">Лаб.</th><th className="pr-3 text-right font-normal">Прогноз</th><th className="font-normal">Риск</th>
            </tr></thead>
            <tbody>
              {rows.map(({ s, c, st, lv }) => (
                <tr key={s.id} className={clsx('border-t border-grid', c.edited && 'bg-pri-soft/40')}>
                  <td className="py-1.5 pr-3"><button onClick={() => nav(`/app/student/${s.id}`)} className="whitespace-nowrap hover:text-pri">{s.name}</button></td>
                  <td className="pr-3">
                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-md border border-line p-0.5" role="radiogroup" aria-label={`Посещение: ${s.name}`}>
                        {ATT.map(([m, t]) => (
                          <button key={m} role="radio" aria-checked={c.att === m} onClick={() => save(s.id, m === 'absent' ? { att: m, grade: null } : { att: m }, 'att')}
                            className={clsx('h-7 rounded px-2 text-xs transition-colors', c.att === m ? (m === 'absent' ? 'bg-risk-high-soft text-risk-high-text' : m === 'late' ? 'bg-risk-mid-soft text-risk-mid-text' : 'bg-risk-low-soft text-risk-low-text') : 'text-ink-3 hover:text-ink')}>{t}</button>
                        ))}
                      </div>
                      <Saved id={s.id} field="att" />
                    </div>
                  </td>
                  <td className="pr-3">
                    <div className="flex items-center gap-2">
                      <input key={`${s.id}-${k}-${i}-${c.grade}`} id={`grade-${s.id}`} type="number" min={0} max={100} defaultValue={c.grade ?? ''} disabled={c.att === 'absent'} placeholder="—"
                        aria-label={`Оценка: ${s.name}`}
                        onBlur={e => { const v = e.target.value === '' ? null : Math.max(0, Math.min(100, Math.round(Number(e.target.value)))); if (v !== c.grade) void save(s.id, { grade: v }, 'grade') }}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                        className="tabular h-8 w-16 rounded-md border border-line px-2 outline-none focus:border-pri disabled:bg-bg disabled:text-ink-3" />
                      <Saved id={s.id} field="grade" />
                    </div>
                  </td>
                  <td className="pr-3">
                    {lab ? (
                      <div className="flex items-center gap-2">
                        <select value={c.lab ?? ''} onChange={e => save(s.id, { lab: e.target.value as Lab }, 'lab')} aria-label={`Лабораторная: ${s.name}`}
                          className={clsx('h-8 rounded-md border border-line bg-white px-2 text-xs', c.lab === 'done' ? 'text-risk-low-text' : c.lab === 'late' ? 'text-risk-mid-text' : c.lab === 'none' ? 'text-risk-high-text' : 'text-ink-3')}>
                          <option value="" disabled>—</option>
                          {LAB.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                        </select>
                        <Saved id={s.id} field="lab" />
                      </div>
                    ) : <span className="text-xs text-ink-3">—</span>}
                  </td>
                  <td className="tabular pr-3 text-right">{num(st.rk1)}</td>
                  <td className={clsx('tabular pr-3 text-right', st.att < 75 && 'text-risk-high-text')}>{Math.round(st.att)}%</td>
                  <td className="tabular pr-3 text-right">{st.labsDone}/{st.labsTotal}</td>
                  <td className="tabular whitespace-nowrap pr-3 text-right">
                    {lv.changed ? <>{num(s.forecast)} → <b className={lv.forecast > s.forecast ? 'text-risk-low-text' : 'text-risk-high-text'}>{num(lv.forecast)}</b></> : <>{num(s.forecast)} · {letter(s.forecast)}</>}
                  </td>
                  <td><span className="inline-flex items-center gap-1.5"><span className="tabular text-xs">{pct(lv.risk)}</span><RiskBadge level={lv.level} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-ink-3">РК1 — средний балл текущих оценок за недели 1–8. Подсвеченные строки изменены в журнале. Отсутствие очищает оценку за занятие</p>
        </Card>

        <div className="grid grid-cols-[1fr_340px] gap-4">
          <Card title="Последние изменения" sub="Видны всем, кто работает с журналом">
            <ul className="grid grid-cols-2 gap-x-8 gap-y-2.5">
              {recent.map(([key, e]) => {
                const [, , li, id] = key.split('|'); const s = students.find(x => x.id === id)
                const what = [e.att && ATT.find(a => a[0] === e.att)?.[1], e.grade != null && `оценка ${e.grade}`, 'grade' in e && e.grade == null && 'оценка снята', e.lab && LAB.find(l => l[0] === e.lab)?.[1].toLowerCase()].filter(Boolean).join(', ')
                return (
                  <li key={key} className="text-[13px]">
                    <div>{s?.name} · <span className="text-ink-2">{what}</span></div>
                    <div className="text-xs text-ink-3">{fmtDate(dates[Number(li)] ?? TODAY)} · {e.by ?? 'преподаватель'} · {new Date(e.at!).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
                  </li>
                )
              })}
              {!recent.length && <li className="text-[13px] text-ink-2">Изменений пока нет. Отметьте посещение или поставьте оценку — запись появится здесь и во всех открытых вкладках</li>}
            </ul>
          </Card>
          <Card title="Excel" sub="Для первичной загрузки и отчётов">
            <Button onClick={exportCsv}>Скачать журнал (CSV)</Button>
            <button onClick={() => nav('/app/data')} className="text-left text-[13px] text-pri">Загрузить данные из Excel/CSV →</button>
          </Card>
        </div>
      </div>
    </>
  )
}
