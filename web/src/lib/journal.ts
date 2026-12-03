/*
  Электронный журнал: оценки за занятия, посещение и лабораторные.

  Связь с прогнозом:
  · РК1 = средний балл текущих оценок за недели 1–8 (поэтому исправленная оценка меняет РК1);
  · посещаемость = доля занятий, где студент был или опоздал;
  · «задания в срок» = доля лабораторных, сданных вовремя (8 лабораторных — по одной в неделю).
  Базовый журнал недель 1–8 восстановлен так, что средний балл точно равен РК1 из выгрузки.
  Прогноз после правок = сохранённый прогноз + изменение, которое даёт модель (живой пересчёт),
  поэтому без правок все экраны показывают те же цифры, что и раньше.
*/
import { students, type Student, type Level } from './data'
import { predict, pFail, studentRisk, levelOf, type Rec } from './model'
import { baseJournal, lessonDates, getEdits, editKey, journal as attJournal, TODAY, type Mark, type Lab } from './attendance'

const rnd = (seed: string) => { let h = 2166136261; for (const c of seed) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000 } }

export interface Cell { att: Mark; grade: number | null; lab: Lab | null; edited: boolean }

/** Базовые оценки: только за посещённые занятия, среднее ровно равно РК1 */
function baseGrades(s: Student, k: number, marks: Mark[]) {
  const d = s.disc[k]; const r = rnd(`g-${s.id}-${k}`)
  const idx = marks.map((m, i) => (m !== 'absent' ? i : -1)).filter(i => i >= 0)
  const g = idx.map(() => Math.max(0, Math.min(100, Math.round(d.rk1 + (r() + r() + r() - 1.5) * 12))))
  let diff = d.rk1 * idx.length - g.reduce((a, b) => a + b, 0)
  for (let j = 0; diff !== 0 && j < 2000; j++) { const t = j % g.length; const step = Math.sign(diff); if (g[t] + step >= 0 && g[t] + step <= 100) { g[t] += step; diff -= step } }
  const out: (number | null)[] = marks.map(() => null); idx.forEach((i, j) => { out[i] = g[j] }); return out
}
/** Лабораторные: по одной в неделю (второе занятие недели); сданных вовремя = round(задания в срок × 8) */
function baseLabs(s: Student, k: number): (Lab | null)[] {
  const n = 8, d = s.disc[k], r = rnd(`l-${s.id}-${k}`)
  const onTime = Math.round(d.tasks / 100 * n)
  const order = Array.from({ length: n }, (_, i) => ({ i, w: r() })).sort((a, b) => a.w - b.w)
  const st: Lab[] = Array(n).fill('none')
  order.slice(0, onTime).forEach(o => { st[o.i] = 'done' })
  st.forEach((x, i) => { if (x === 'none' && r() < 0.5) st[i] = 'late' })
  return Array.from({ length: n * 2 }, (_, i) => (i % 2 === 1 ? st[(i - 1) / 2] : null))
}

const cache = new Map<string, { marks: Mark[]; grades: (number | null)[]; labs: (Lab | null)[] }>()
function base(s: Student, k: number) {
  const key = `${s.id}-${k}`
  if (!cache.has(key)) { const marks = baseJournal(s, k); cache.set(key, { marks, grades: baseGrades(s, k, marks), labs: baseLabs(s, k) }) }
  return cache.get(key)!
}

/** Даты занятий для журнала: недели 1–8 и сегодняшнее занятие */
export const journalDates = (k: number) => [...lessonDates(k), TODAY]
export const isLabLesson = (i: number) => i % 2 === 1 && i < 16

/** Ячейка журнала с учётом правок и отметок по QR */
export function cell(s: Student, k: number, i: number, rows = attJournal(s, k).rows): Cell {
  const b = base(s, k); const e = getEdits()[editKey(s.group, k, i, s.id)]
  const att = rows[i]?.mark ?? (e?.att ?? 'pending')
  const grade = e && 'grade' in e ? e.grade ?? null : i < 16 ? b.grades[i] : null
  const lab = e?.lab ?? (i < 16 ? b.labs[i] : null)
  return { att, grade, lab, edited: !!e }
}

/** Показатели студента по дисциплине из журнала (сейчас и в базовом варианте) */
export function stats(s: Student, k: number) {
  const n = journalDates(k).length
  const a = attJournal(s, k)
  const cells = Array.from({ length: n }, (_, i) => cell(s, k, i, a.rows))
  const grades = cells.map(c => c.grade).filter((g): g is number => g != null)
  const labCells = cells.filter((c, i) => isLabLesson(i) || c.lab)
  const done = labCells.filter(c => c.lab === 'done').length, late = labCells.filter(c => c.lab === 'late').length
  return {
    rk1: grades.length ? grades.reduce((x, y) => x + y, 0) / grades.length : 0,
    grades: grades.length, att: a.pct, attended: a.attended, lessons: a.total,
    labsDone: done, labsLate: late, labsTotal: labCells.length, tasks: labCells.length ? done / labCells.length * 100 : 0,
  }
}
function baseStats(s: Student, k: number) {
  const b = base(s, k); const n = b.marks.length
  const att = b.marks.filter(m => m !== 'absent').length / n * 100
  const labs = b.labs.filter((x): x is Lab => x != null)
  return { rk1: s.disc[k].rk1, att, tasks: labs.filter(x => x === 'done').length / labs.length * 100 }
}

export interface Live { forecast: number; risk: number; level: Level; preds: number[]; ps: number[]; changed: boolean; rk1: number; att: number; tasks: number }

/** Живой прогноз студента: сохранённый прогноз + сдвиг модели от правок журнала */
export function live(s: Student): Live {
  const preds: number[] = []
  let changed = false
  s.disc.forEach((d, k) => {
    const now = stats(s, k), was = baseStats(s, k)
    const rec = (x: { rk1: number; att: number; tasks: number }): Rec => ({ rk1: x.rk1, att: x.att, tasks: x.tasks, lms: d.lms, quiz: d.quiz, gpa: s.gpa, ent: s.ent, firstYear: s.course === 1 })
    const delta = predict(rec(now)) - predict(rec(was))
    if (Math.abs(delta) > 0.01) changed = true
    preds.push(Math.min(100, Math.max(0, d.forecast + delta)))
  })
  const ps = preds.map(pFail); const risk = studentRisk(ps)
  const all = s.disc.map((_, k) => stats(s, k))
  return {
    forecast: preds.reduce((a, b) => a + b, 0) / preds.length, risk: changed ? risk : s.risk, level: changed ? levelOf(risk) : s.level, preds, ps, changed,
    rk1: all.reduce((a, x) => a + x.rk1, 0) / all.length, att: all.reduce((a, x) => a + x.att, 0) / all.length, tasks: all.reduce((a, x) => a + x.tasks, 0) / all.length,
  }
}

/** Студенты с живым прогнозом (для дашборда, списка и отчёта) */
export const liveStudents = (): Student[] => students.map(s => {
  const l = live(s)
  if (!l.changed) return s
  return { ...s, forecast: l.forecast, risk: l.risk, level: l.level, disc: s.disc.map((d, k) => ({ ...d, forecast: l.preds[k], p: l.ps[k] })) }
})
