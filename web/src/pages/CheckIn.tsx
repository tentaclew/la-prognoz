import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CheckCircle2, XCircle } from 'lucide-react'
import { students } from '../lib/data'
import { getSessions, checkIn, TODAY, type CheckResult } from '../lib/attendance'

const MSG: Record<Exclude<CheckResult, 'ok'>, string> = {
  already: 'Вы уже отметились на этом занятии',
  expired: 'Код устарел — отсканируйте QR на экране ещё раз',
  closed: 'Преподаватель уже завершил отметку на этом занятии',
  unknown: 'Занятие не найдено. Отсканируйте QR с экрана в аудитории',
  'wrong-group': 'Вы не в списке этой группы',
}

/** Страница, которая открывается после сканирования QR. В рабочей версии студент входит через аккаунт вуза */
export default function CheckIn() {
  const [params] = useSearchParams()
  const sid = params.get('s') ?? '', code = params.get('c') ?? ''
  const session = getSessions().find(s => s.id === sid)
  const group = session ? students.filter(s => s.group === session.group) : []
  const [who, setWho] = useState('')
  const [res, setRes] = useState<CheckResult | null>(null)
  const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="grid min-h-screen place-items-center bg-bg p-6">
      <div className="w-full max-w-[420px] rounded-card border border-line bg-white p-6">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-pri font-display text-xs text-white">LA</span>
          <span className="font-display">LA·Прогноз</span>
        </div>
        <h1 className="mt-6 text-2xl">Отметка на занятии</h1>
        {session ? <p className="mt-1 text-sm text-ink-2">{session.discipline} · {session.group} · {TODAY.toLocaleDateString('ru-RU')}</p>
          : <p className="mt-1 text-sm text-ink-2">Ссылка без занятия</p>}

        {res === 'ok' ? (
          <div className="mt-6 flex flex-col items-center gap-2 rounded-xl bg-risk-low-soft p-6 text-center">
            <CheckCircle2 className="text-risk-low" size={32} strokeWidth={1.5} />
            <b className="text-lg">Вы отмечены</b>
            <span className="text-sm text-ink-2">{students.find(s => s.id === who)?.name} · {time}</span>
          </div>
        ) : session ? (
          <div className="mt-6 flex flex-col gap-3">
            <label className="text-[13px] text-ink-2" htmlFor="who">Кто вы</label>
            <select id="who" value={who} onChange={e => setWho(e.target.value)} className="h-10 rounded-lg border border-line bg-white px-3 text-sm">
              <option value="">Выберите себя из списка группы</option>
              {group.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <button disabled={!who} onClick={() => setRes(checkIn(sid, code, who))} className="h-11 rounded-lg bg-pri text-sm font-medium text-white disabled:opacity-50">Отметиться</button>
            <p className="text-xs text-ink-3">В рабочей версии вход через аккаунт вуза — выбирать себя из списка не нужно</p>
          </div>
        ) : null}

        {res && res !== 'ok' && <p className="mt-4 flex items-start gap-2 rounded-lg bg-risk-high-soft px-3 py-2.5 text-[13px] text-risk-high-text"><XCircle size={16} className="mt-0.5 flex-none" />{MSG[res]}</p>}
        <Link to="/app/attendance" className="mt-6 block text-center text-xs text-ink-3 hover:text-ink">Открыть журнал преподавателя</Link>
      </div>
    </div>
  )
}
