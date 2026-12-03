/*
  Посещаемость: расписание, журнал по занятиям и отметка по QR.

  Календарь: осенний семестр 2026 начался 1 сентября (неделя 1 — с понедельника 31.08).
  Прогноз сделан на 8-й неделе (пятница 23.10.2026), «сегодня» в прототипе — понедельник 26.10, неделя 9.
  Журнал недель 1–8 восстановлен из процента посещаемости каждого студента по каждой дисциплине
  (детерминированно, одинаково при каждой загрузке). Новые занятия добавляются отметками по QR
  и хранятся в браузере (localStorage), поэтому страница студента в другой вкладке видна преподавателю сразу.
*/
import { students, type Student } from './data'

export type Mark = 'present' | 'late' | 'absent' | 'pending'
export const TODAY = new Date(2026, 9, 26) // 26.10.2026, пн
export const FORECAST_DATE = '23.10.2026'
const SEMESTER_START = new Date(2026, 7, 31) // понедельник недели 1
// дни недели для двух занятий каждой из 5 дисциплин группы (1 = пн … 5 = пт)
const DAYS: [number, number][] = [[1, 4], [1, 3], [2, 5], [2, 4], [3, 5]]
export const WEEKS_DONE = 8

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const fmtDate = (d: Date) => d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })
export const fmtDay = (d: Date) => d.toLocaleDateString('ru-RU', { weekday: 'short' })
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Даты занятий дисциплины (индекс 0–4 в группе) за недели 1–8 */
export function lessonDates(k: number) {
  const out: Date[] = []
  for (let w = 0; w < WEEKS_DONE; w++) for (const day of DAYS[k]) out.push(addDays(SEMESTER_START, w * 7 + day - 1))
  return out
}
/** Есть ли у дисциплины занятие сегодня */
export const hasLessonToday = (k: number) => DAYS[k].includes(TODAY.getDay())

const rnd = (seed: string) => { let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 } }

/** Журнал недель 1–8: число пропусков = 16 − round(посещаемость × 16), пропуски чаще ближе к концу у тех, кто «сползает» */
export function baseJournal(s: Student, k: number): Mark[] {
  const n = WEEKS_DONE * 2
  const att = s.disc[k].att
  const present = Math.round(att / 100 * n)
  const r = rnd(`${s.id}-${k}`)
  const drift = s.weekly[7] < s.weekly[0] ? 0.35 : 0 // у студентов с падающим баллом пропуски смещены к последним неделям
  const order = Array.from({ length: n }, (_, i) => ({ i, w: r() + drift * (i / n) })).sort((a, b) => b.w - a.w)
  const marks: Mark[] = Array(n).fill('present')
  order.slice(0, n - present).forEach(o => { marks[o.i] = 'absent' })
  marks.forEach((m, i) => { if (m === 'present' && r() < 0.08) marks[i] = 'late' })
  return marks
}

// ---------- занятия с QR-отметкой (живые данные) ----------
export interface CheckIn { id: string; at: number; late: boolean }
export interface Session { id: string; group: string; k: number; discipline: string; date: string; startedAt: number; secret: string; closed?: boolean }

const LS_SESSIONS = 'la.sessions', LS_CHECKINS = 'la.checkins'
const read = <T,>(key: string, d: T): T => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : d } catch { return d } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* без сохранения */ } }

export const getSessions = () => read<Session[]>(LS_SESSIONS, [])

// ---------- правки электронного журнала (ячейка = студент × занятие) ----------
export type Lab = 'done' | 'late' | 'none'
export interface Edit { att?: Mark; grade?: number | null; lab?: Lab; at?: number; by?: string }
const LS_EDITS = 'la.journal'
export const editKey = (group: string, k: number, i: number, id: string) => `${group}|${k}|${i}|${id}`
let editsRaw: string | null = null, editsObj: Record<string, Edit> = {}
/** Правки журнала; разбор JSON кэшируется, пока строка в хранилище не изменилась */
export const getEdits = () => {
  let raw: string | null = null
  try { raw = localStorage.getItem(LS_EDITS) } catch { /* нет хранилища */ }
  if (raw !== editsRaw) { editsRaw = raw; try { editsObj = raw ? JSON.parse(raw) : {} } catch { editsObj = {} } }
  return editsObj
}
export function putEdit(key: string, patch: Edit) {
  const all = { ...getEdits() }; all[key] = { ...all[key], ...patch, at: Date.now() }
  write(LS_EDITS, all); return all[key]
}
export const replaceEdits = (all: Record<string, Edit>) => write(LS_EDITS, all)
let ciRaw: string | null = null, ciObj: Record<string, CheckIn[]> = {}
export const getCheckins = () => {
  let raw: string | null = null
  try { raw = localStorage.getItem(LS_CHECKINS) } catch { /* нет хранилища */ }
  if (raw !== ciRaw) { ciRaw = raw; try { ciObj = raw ? JSON.parse(raw) : {} } catch { ciObj = {} } }
  return ciObj
}
export const sessionFor = (group: string, k: number) => getSessions().find(s => s.group === group && s.k === k && s.date === iso(TODAY))

export function startSession(group: string, k: number, discipline: string): Session {
  const existing = sessionFor(group, k)
  if (existing) { existing.closed = false; write(LS_SESSIONS, getSessions().map(s => (s.id === existing.id ? existing : s))); return existing }
  const s: Session = { id: Math.random().toString(36).slice(2, 10), group, k, discipline, date: iso(TODAY), startedAt: Date.now(), secret: Math.random().toString(36).slice(2) }
  write(LS_SESSIONS, [...getSessions(), s]); return s
}
export function closeSession(id: string) { write(LS_SESSIONS, getSessions().map(s => (s.id === id ? { ...s, closed: true } : s))) }

/** Одноразовый код окна 15 секунд: QR меняется, поэтому фото кода из чата через минуту уже не сработает */
export const WINDOW_MS = 15000
export function codeAt(secret: string, t = Date.now()) {
  const win = Math.floor(t / WINDOW_MS)
  // FNV-1a + перемешивание (murmur3 fmix): соседние окна дают несвязанные коды, следующий нельзя угадать
  let h = 2166136261
  for (const c of `${secret}:${win}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16
  return ((h >>> 0) % 1000000).toString().padStart(6, '0')
}
const LATE_MS = 10 * 60 * 1000

export type CheckResult = 'ok' | 'already' | 'expired' | 'closed' | 'unknown' | 'wrong-group'
export function checkIn(sessionId: string, code: string, studentId: string): CheckResult {
  const s = getSessions().find(x => x.id === sessionId)
  if (!s) return 'unknown'
  if (s.closed) return 'closed'
  const now = Date.now()
  if (code !== codeAt(s.secret, now) && code !== codeAt(s.secret, now - WINDOW_MS)) return 'expired' // текущее и предыдущее окно
  const st = students.find(x => x.id === studentId)
  if (!st || st.group !== s.group) return 'wrong-group'
  const all = getCheckins(); const list = all[sessionId] ?? []
  if (list.some(c => c.id === studentId)) return 'already'
  all[sessionId] = [...list, { id: studentId, at: now, late: now - s.startedAt > LATE_MS }]
  write(LS_CHECKINS, all)
  return 'ok'
}
/** Отметка вручную (преподаватель исправляет) */
export function setManual(sessionId: string, studentId: string, mark: Mark) {
  const all = getCheckins(); const list = (all[sessionId] ?? []).filter(c => c.id !== studentId)
  if (mark !== 'absent') list.push({ id: studentId, at: Date.now(), late: mark === 'late' })
  all[sessionId] = list; write(LS_CHECKINS, all)
}
export function resetAttendance() { write(LS_SESSIONS, []); write(LS_CHECKINS, {}) }

/** Полный журнал студента по дисциплине: недели 1–8 + сегодняшнее занятие, если оно уже открыто */
export function journal(s: Student, k: number) {
  const dates = lessonDates(k)
  const marks = baseJournal(s, k)
  const edits = getEdits()
  const rows = dates.map((d, i) => ({ date: d, mark: (edits[editKey(s.group, k, i, s.id)]?.att ?? marks[i]) as Mark, live: false }))
  const sess = sessionFor(s.group, k)
  const todayEdit = edits[editKey(s.group, k, dates.length, s.id)]?.att
  if (sess || todayEdit) {
    const c = sess ? (getCheckins()[sess.id] ?? []).find(x => x.id === s.id) : undefined
    // пока занятие идёт, тот, кто ещё не отсканировал, — «ожидается» и в процент не входит; отметка в журнале важнее
    const qr: Mark = c ? (c.late ? 'late' : 'present') : sess && !sess.closed ? 'pending' : 'absent'
    rows.push({ date: TODAY, mark: todayEdit ?? qr, live: true })
  }
  const counted = rows.filter(r => r.mark !== 'pending')
  const attended = counted.filter(r => r.mark === 'present' || r.mark === 'late').length
  return { rows, attended, total: counted.length, pct: attended / counted.length * 100, late: rows.filter(r => r.mark === 'late').length }
}
