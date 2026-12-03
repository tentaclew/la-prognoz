import { useEffect, useMemo, useState } from 'react'
import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, ListChecks, Upload, Gauge, Smartphone, CalendarCheck, Calculator, Bell, PieChart, FileText, Search, ChevronsUpDown, NotebookPen } from 'lucide-react'
import clsx from 'clsx'
import { data, students } from '../lib/data'
import { useStore, ROLES, type Role } from '../lib/store'
import { buildAlerts } from '../lib/insights'
import { CommandPalette } from './CommandPalette'

const navCls = (on: boolean) => clsx('flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors',
  on ? 'bg-nav-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]' : 'text-nav-text hover:bg-nav-2/60 hover:text-white')

export default function AppLayout() {
  const { pathname } = useLocation()
  const nav = useNavigate()
  const { assigned, read, role, setRole } = useStore()
  const [palette, setPalette] = useState(false)
  const [menu, setMenu] = useState(false)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => { if (role === 'student' && pathname !== '/app/me') nav('/app/me', { replace: true }) }, [role, pathname, nav])
  const signals = students.reduce((a, s) => a + s.measures.length, 0)
  const unread = useMemo(() => buildAlerts(assigned).filter(a => !read.includes(a.key)).length, [assigned, read, pathname])

  const TEACH = [
    { to: '/app', label: 'Дашборд', icon: LayoutDashboard, end: true, count: null as number | null },
    { to: '/app/journal', label: 'Электронный журнал', icon: NotebookPen, count: null },
    { to: '/app/students', label: 'Студенты', icon: Users, count: data.n },
    { to: '/app/attendance', label: 'Посещаемость', icon: CalendarCheck, count: null },
    { to: '/app/gpa', label: 'GPA и калькулятор', icon: Calculator, count: null },
    { to: '/app/decisions', label: 'Решения и меры', icon: ListChecks, count: assigned.length || signals },
    { to: '/app/alerts', label: 'Уведомления', icon: Bell, count: unread || null },
  ]
  const PROGRAM = [
    { to: '/app/analytics', label: 'Аналитика ОП', icon: PieChart, count: null },
    { to: '/app/report', label: 'Отчёт по группе', icon: FileText, count: null },
    { to: '/app/data', label: 'Загрузка данных', icon: Upload, count: null },
    { to: '/app/model', label: 'Качество модели', icon: Gauge, count: null },
  ]
  const me = ROLES[role]
  const Item = ({ to, label, icon: Icon, end, count }: (typeof TEACH)[number] & { end?: boolean }) => (
    <NavLink to={to} end={end} className={({ isActive }) => navCls(isActive || (to === '/app/students' && pathname.startsWith('/app/student/')))}>
      <Icon size={18} strokeWidth={1.5} /><span className="flex-1">{label}</span>
      {count != null && <span className={clsx('tabular text-xs', to === '/app/alerts' ? 'rounded bg-risk-high px-1.5 text-white' : 'text-[#6E7A9A]')}>{count}</span>}
    </NavLink>
  )

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 flex-none flex-col bg-nav px-3 pb-4 pt-6">
        <Link to="/" className="mb-5 flex items-center gap-2.5 px-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-pri font-display text-xs text-white">LA</span>
          <span className="font-display text-base text-white">LA·Прогноз</span>
        </Link>
        {role !== 'student' && (
          <button onClick={() => setPalette(true)} className="mb-5 flex h-9 items-center gap-2 rounded-lg bg-nav-2 px-2.5 text-sm text-nav-text hover:text-white">
            <Search size={16} strokeWidth={1.5} /><span className="flex-1 text-left">Поиск</span><kbd className="rounded border border-[#2C3866] px-1.5 text-[11px]">⌘K</kbd>
          </button>
        )}
        {role !== 'student' ? (<>
          <div className="mb-2 px-2.5 text-xs text-[#6E7A9A]">Группы и студенты</div>
          <nav className="flex flex-col gap-0.5" aria-label="Разделы">{TEACH.map(i => <Item key={i.to} {...i} />)}</nav>
          <div className="mb-2 mt-5 px-2.5 text-xs text-[#6E7A9A]">Программа</div>
          <nav className="flex flex-col gap-0.5" aria-label="Программа">{PROGRAM.map(i => <Item key={i.to} {...i} />)}</nav>
        </>) : (
          <nav className="flex flex-col gap-0.5" aria-label="Студент"><Item to="/app/me" label="Мой прогноз" icon={Smartphone} count={null} /></nav>
        )}
        <div className="flex-1" />
        <div className="rounded-xl bg-nav-2 p-3 text-white">
          <div className="text-[13px]">Осенний семестр 2026</div>
          <div className="text-xs text-nav-text">Неделя 9 · прогноз от 23.10</div>
          <div className="mt-2 h-1 rounded-full bg-[#2C3866]"><div className="h-1 w-[60%] rounded-full bg-forecast" /></div>
        </div>
        <div className="relative mt-2">
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-nav-2/60">
            <span className="grid size-8 place-items-center rounded-full bg-[#2C3866] text-xs text-white">{me.initials}</span>
            <span className="min-w-0 flex-1 leading-tight"><span className="block text-[13px] text-white">{me.person}</span><span className="text-xs text-nav-text">{me.label}</span></span>
            <ChevronsUpDown size={14} className="text-nav-text" />
          </button>
          {menu && (
            <div className="absolute bottom-full left-0 right-0 mb-1 rounded-lg border border-[#2C3866] bg-nav-2 p-1 shadow-lg">
              <div className="px-2.5 py-1.5 text-xs text-[#6E7A9A]">Войти как (демо ролей)</div>
              {(Object.keys(ROLES) as Role[]).map(r => (
                <button key={r} onClick={() => { setRole(r); setMenu(false); nav(r === 'student' ? '/app/me' : r === 'head' ? '/app/analytics' : '/app') }}
                  className={clsx('flex w-full flex-col rounded-md px-2.5 py-1.5 text-left hover:bg-nav', r === role && 'bg-nav')}>
                  <span className="text-[13px] text-white">{ROLES[r].person}</span><span className="text-xs text-nav-text">{ROLES[r].label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
      <main key={pathname} className="mx-auto flex w-full min-w-0 max-w-[1600px] flex-1 flex-col gap-5 px-8 py-7">
        <Outlet />
      </main>
      <CommandPalette open={palette} setOpen={setPalette} />
    </div>
  )
}
