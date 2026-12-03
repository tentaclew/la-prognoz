import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Status = 'Назначена' | 'В работе' | 'Выполнена'
export interface Assigned { key: string; id: string; measure: string; who: string; term: string; status: Status; at: string }
export interface Thresholds { risk: number; att: number; tasks: number; rk1: number; lms: number; quiz: number }
export type NoteKind = 'Беседа' | 'Звонок' | 'Сообщение' | 'Консультация'
export interface Note { key: string; id: string; kind: NoteKind; text: string; at: string; author: string }
export type Role = 'teacher' | 'head' | 'student'
export const ROLES: Record<Role, { label: string; person: string; initials: string }> = {
  teacher: { label: 'Преподаватель · эдвайзер', person: 'Турсынбай Нургуль Файзуллаевна', initials: 'ТН' },
  head: { label: 'Руководитель ОП', person: 'Сейткали Марат', initials: 'СМ' },
  student: { label: 'Студент · ИНФ-101', person: 'Исаева Сабина', initials: 'ИС' },
}

export const DEFAULT_THRESHOLDS: Thresholds = { risk: 50, att: 75, tasks: 65, rk1: 50, lms: 7, quiz: 60 }
export const TODAY_LABEL = '26.10' // «сегодня» в прототипе — понедельник недели 9 (см. lib/attendance.ts)

interface Store {
  assigned: Assigned[]
  assign: (items: Omit<Assigned, 'key' | 'status' | 'at'>[]) => void
  setStatus: (key: string, s: Status) => void
  remove: (key: string) => void
  thresholds: Thresholds
  setThresholds: (t: Thresholds) => void
  notes: Note[]
  addNote: (n: Omit<Note, 'key' | 'at' | 'author'>) => void
  removeNote: (key: string) => void
  read: string[]
  markRead: (keys: string[]) => void
  role: Role
  setRole: (r: Role) => void
}

const Ctx = createContext<Store | null>(null)
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) as T : d } catch { return d } }
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* приватный режим — работаем без сохранения */ } }
function usePersist<T>(key: string, init: T) {
  const [v, set] = useState<T>(() => load(key, init))
  useEffect(() => save(key, v), [key, v])
  return [v, set] as const
}

/** Меры, заметки, прочитанные уведомления, роль и пороги живут в браузере и переживают перезагрузку */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [assigned, setAssigned] = usePersist<Assigned[]>('la.assigned', [])
  const [thresholds, setThresholds] = usePersist<Thresholds>('la.thresholds', DEFAULT_THRESHOLDS)
  const [notes, setNotes] = usePersist<Note[]>('la.notes', [])
  const [read, setRead] = usePersist<string[]>('la.read', [])
  const [role, setRole] = usePersist<Role>('la.role', 'teacher')

  const value: Store = {
    assigned,
    assign: items => setAssigned(a => [
      ...items.filter(i => !a.some(x => x.id === i.id && x.measure === i.measure))
        .map(i => ({ ...i, key: `${i.id}-${i.measure}`, status: 'Назначена' as Status, at: TODAY_LABEL })),
      ...a,
    ]),
    setStatus: (key, s) => setAssigned(a => a.map(x => (x.key === key ? { ...x, status: s } : x))),
    remove: key => setAssigned(a => a.filter(x => x.key !== key)),
    thresholds, setThresholds,
    notes,
    addNote: n => setNotes(a => [{ ...n, key: Math.random().toString(36).slice(2), at: `${TODAY_LABEL} ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`, author: ROLES[role].person }, ...a]),
    removeNote: key => setNotes(a => a.filter(x => x.key !== key)),
    read,
    markRead: keys => setRead(r => [...new Set([...r, ...keys])]),
    role, setRole,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider не подключён')
  return s
}
