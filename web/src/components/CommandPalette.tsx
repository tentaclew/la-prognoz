import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, CornerDownLeft } from 'lucide-react'
import clsx from 'clsx'
import { students, num, pct } from '../lib/data'
import { RiskBadge } from './ui'

export const PAGES = [
  { to: '/app', label: 'Дашборд' }, { to: '/app/students', label: 'Студенты' }, { to: '/app/attendance', label: 'Посещаемость' },
  { to: '/app/gpa', label: 'GPA и калькулятор' }, { to: '/app/decisions', label: 'Решения и меры' }, { to: '/app/alerts', label: 'Уведомления' },
  { to: '/app/analytics', label: 'Аналитика ОП' }, { to: '/app/report', label: 'Отчёт по группе' }, { to: '/app/data', label: 'Загрузка данных' },
  { to: '/app/model', label: 'Качество модели' }, { to: '/app/me', label: 'Мой прогноз (студент)' },
]

/** Быстрый поиск: Ctrl/⌘ + K — студенты по ФИО, ID или группе и разделы */
export function CommandPalette({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open) } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [open, setOpen])
  useEffect(() => { if (open) { setQ(''); setI(0); setTimeout(() => input.current?.focus(), 0) } }, [open])

  const items = useMemo(() => {
    const t = q.trim().toLowerCase()
    const pages = PAGES.filter(p => !t || p.label.toLowerCase().includes(t)).map(p => ({ type: 'page' as const, key: p.to, to: p.to, label: p.label }))
    const st = (t ? students.filter(s => s.name.toLowerCase().includes(t) || s.id.toLowerCase().includes(t) || s.group.toLowerCase().includes(t)) : students.filter(s => s.level === 'Высокий'))
      .slice(0, 7).map(s => ({ type: 'student' as const, key: s.id, to: `/app/student/${s.id}`, label: s.name, s }))
    return [...st, ...pages.slice(0, t ? 6 : 4)]
  }, [q])
  if (!open) return null
  const go = (to: string) => { setOpen(false); nav(to) }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 pt-[12vh]" onMouseDown={() => setOpen(false)}>
      <div role="dialog" aria-label="Быстрый поиск" className="rise w-[560px] overflow-hidden rounded-xl border border-line bg-white shadow-[0_24px_48px_rgba(14,22,48,0.18)]" onMouseDown={e => e.stopPropagation()}>
        <label className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={16} strokeWidth={1.5} className="text-ink-3" />
          <input ref={input} value={q} onChange={e => { setQ(e.target.value); setI(0) }} placeholder="Студент, группа или раздел"
            onKeyDown={e => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(items.length - 1, x + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)) }
              if (e.key === 'Enter' && items[i]) go(items[i].to)
              if (e.key === 'Escape') setOpen(false)
            }}
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
          <kbd className="rounded border border-line px-1.5 text-[11px] text-ink-3">Esc</kbd>
        </label>
        <ul className="max-h-[360px] overflow-y-auto p-1.5">
          {!q && <li className="px-2.5 pb-1 pt-2 text-xs text-ink-3">Высокий риск</li>}
          {items.map((it, k) => (
            <li key={it.key}>
              {k > 0 && it.type === 'page' && items[k - 1].type === 'student' && <div className="px-2.5 pb-1 pt-3 text-xs text-ink-3">Разделы</div>}
              <button onMouseEnter={() => setI(k)} onClick={() => go(it.to)}
                className={clsx('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm', k === i && 'bg-bg')}>
                {it.type === 'student' ? (<>
                  <span className="flex-1">{it.label} <span className="text-xs text-ink-3">{it.s.group} · {it.s.id}</span></span>
                  <span className="tabular text-xs text-ink-2">{num(it.s.forecast)} · {pct(it.s.risk)}</span><RiskBadge level={it.s.level} />
                </>) : <span className="flex-1">{it.label}</span>}
                {k === i && <CornerDownLeft size={14} strokeWidth={1.5} className="text-ink-3" />}
              </button>
            </li>
          ))}
          {!items.length && <li className="px-3 py-6 text-center text-sm text-ink-2">Ничего не нашлось</li>}
        </ul>
      </div>
    </div>
  )
}
