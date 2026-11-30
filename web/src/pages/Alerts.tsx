import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarX, ClipboardList, UserX } from 'lucide-react'
import clsx from 'clsx'
import { useStore } from '../lib/store'
import { buildAlerts, type Alert } from '../lib/insights'
import { Card, Button, PageHead } from '../components/ui'

const KIND: Record<Alert['kind'], { label: string; icon: typeof AlertTriangle }> = {
  absent: { label: 'Пропуски сегодня', icon: UserX },
  risk: { label: 'Высокий риск без меры', icon: AlertTriangle },
  attendance: { label: 'Посещаемость', icon: CalendarX },
  measure: { label: 'Меры', icon: ClipboardList },
}

export default function Alerts() {
  const nav = useNavigate()
  const { assigned, read, markRead } = useStore()
  const all = useMemo(() => buildAlerts(assigned), [assigned])
  const [tab, setTab] = useState<'new' | 'all'>('new')
  const [kind, setKind] = useState<'all' | Alert['kind']>('all')
  const list = all.filter(a => (tab === 'all' || !read.includes(a.key)) && (kind === 'all' || a.kind === kind))
  const unread = all.filter(a => !read.includes(a.key)).length

  return (
    <>
      <PageHead title="Уведомления" sub="Собираются автоматически из прогноза, журнала посещаемости и журнала мер">
        <Button disabled={!unread} onClick={() => markRead(all.map(a => a.key))}>Отметить все прочитанными</Button>
      </PageHead>
      <div className="flex items-center gap-2">
        {(['new', 'all'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={clsx('h-9 rounded-lg px-3 text-sm', tab === t ? 'bg-white text-ink ring-1 ring-line' : 'text-ink-2 hover:bg-white')}>
            {t === 'new' ? `Новые · ${unread}` : `Все · ${all.length}`}
          </button>
        ))}
        <span className="mx-2 h-5 w-px bg-line" />
        {(['all', 'absent', 'risk', 'attendance', 'measure'] as const).map(k => (
          <button key={k} onClick={() => setKind(k)} className={clsx('h-9 rounded-lg px-3 text-sm', kind === k ? 'bg-white text-ink ring-1 ring-line' : 'text-ink-2 hover:bg-white')}>
            {k === 'all' ? 'Все типы' : KIND[k].label} <span className="tabular text-xs text-ink-3">{k === 'all' ? '' : all.filter(a => a.kind === k).length}</span>
          </button>
        ))}
      </div>
      <Card className="gap-0 p-2">
        {list.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-2">{tab === 'new' ? 'Новых уведомлений нет. Все прочитаны' : 'Уведомлений этого типа нет'}</p>}
        <ul>
          {list.map(a => {
            const Icon = KIND[a.kind].icon; const isNew = !read.includes(a.key)
            return (
              <li key={a.key} className="flex items-start gap-3 rounded-lg px-3 py-3 hover:bg-bg">
                <Icon size={18} strokeWidth={1.5} className={clsx('mt-0.5 flex-none', a.kind === 'risk' || a.kind === 'absent' ? 'text-risk-high' : 'text-ink-3')} />
                <button onClick={() => { markRead([a.key]); nav(a.to) }} className="min-w-0 flex-1 text-left">
                  <span className="flex items-center gap-2 text-sm">{isNew && <span className="size-1.5 rounded-full bg-pri" aria-label="новое" />}{a.title}</span>
                  <span className="block text-xs text-ink-3">{a.text}</span>
                </button>
                <span className="text-xs text-ink-3">{KIND[a.kind].label}</span>
                {isNew && <button onClick={() => markRead([a.key])} className="text-xs text-ink-3 hover:text-ink">Прочитано</button>}
              </li>
            )
          })}
        </ul>
      </Card>
    </>
  )
}
