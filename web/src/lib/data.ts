import raw from '../data/forecast.json'

export type Level = 'Высокий' | 'Средний' | 'Низкий'

export interface Discipline { name: string; rk1: number; att: number; tasks: number; lms: number; quiz: number; forecast: number; letter: string; p: number }
export interface Factor { key: string; label: string; v: number }
export interface Measure { signal: string; measure: string; who: string; term: string }
export interface Student {
  id: string; name: string; group: string; course: number; ent: number; gpa: number | null
  rk1: number; att: number; tasks: number; lms: number; quiz: number
  forecast: number; risk: number; level: Level; wf: number; wr: number
  weekly: number[]; disc: Discipline[]; factors: Factor[]; measures: Measure[]
}

export const data = raw as unknown as {
  n: number
  levels: Record<Level, number>
  forecastMean: number
  records: number
  groups: { group: string; n: number; forecast: number; high: number; mid: number; attendance: number }[]
  metrics: {
    model: Record<string, number>; baseline: Record<string, number>
    threshold: number; sigma: number; trainStudents: number; trainRecords: number
  }
  importance: Factor[]
  students: Student[]
}

export const students = data.students
export const byId = (id: string) => students.find(s => s.id === id)

/** Число с запятой: 74.8 → «74,8» */
export const num = (v: number, d = 1) => v.toFixed(d).replace('.', ',')

/** Вероятность для показа: 0.9999 → «>99%» */
export const pct = (p: number) => (p >= 0.995 ? '>99%' : `${Math.round(p * 100)}%`)

export const letter = (s: number) =>
  s >= 95 ? 'A' : s >= 90 ? 'A-' : s >= 85 ? 'B+' : s >= 80 ? 'B' : s >= 75 ? 'B-' : s >= 70 ? 'C+'
  : s >= 65 ? 'C' : s >= 60 ? 'C-' : s >= 55 ? 'D+' : s >= 50 ? 'D' : s >= 25 ? 'FX' : 'F'

/** Средний текущий балл по неделям 1–8 для группы студентов */
export const weeklyMean = (list: Student[]) =>
  Array.from({ length: 8 }, (_, i) => list.reduce((a, s) => a + s.weekly[i], 0) / list.length)

/** Главный сигнал студента: первая сработавшая мера, кроме общего правила риска */
export const mainSignal = (s: Student) => {
  const m = s.measures.find(x => !x.signal.startsWith('Риск')) ?? s.measures[0]
  if (!m) return '—'
  if (m.signal.startsWith('Посещаемость')) return `Посещаемость: ${num(s.att)}%`
  if (m.signal.startsWith('Задания')) return `Задания в срок: ${num(s.tasks)}%`
  if (m.signal.startsWith('РК1')) return `РК1: ${Math.min(...s.disc.map(d => d.rk1))} баллов`
  if (m.signal.startsWith('Время')) return `LMS: ${num(s.lms)} ч`
  if (m.signal.startsWith('Тесты')) return `Тесты LMS: ${num(s.quiz)}`
  return m.signal
}
