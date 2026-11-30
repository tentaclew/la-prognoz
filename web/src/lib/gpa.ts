/*
  Буквенно-рейтинговая система РК: итоговая оценка, буква, цифровой эквивалент и GPA.
  Итоговая оценка по дисциплине: И = 0,6 · РД + 0,4 · Э, где РД = (РК1 + РК2) / 2.
  GPA = Σ (кредиты × цифровой эквивалент) / Σ кредитов.
*/
export const SCALE = [
  { letter: 'A', min: 95, gp: 4.0, trad: 'отлично' }, { letter: 'A-', min: 90, gp: 3.67, trad: 'отлично' },
  { letter: 'B+', min: 85, gp: 3.33, trad: 'хорошо' }, { letter: 'B', min: 80, gp: 3.0, trad: 'хорошо' }, { letter: 'B-', min: 75, gp: 2.67, trad: 'хорошо' },
  { letter: 'C+', min: 70, gp: 2.33, trad: 'удовлетворительно' }, { letter: 'C', min: 65, gp: 2.0, trad: 'удовлетворительно' }, { letter: 'C-', min: 60, gp: 1.67, trad: 'удовлетворительно' },
  { letter: 'D+', min: 55, gp: 1.33, trad: 'удовлетворительно' }, { letter: 'D', min: 50, gp: 1.0, trad: 'удовлетворительно' },
  { letter: 'FX', min: 25, gp: 0.5, trad: 'неудовлетворительно' }, { letter: 'F', min: 0, gp: 0, trad: 'неудовлетворительно' },
] as const

export const CREDITS = 5 // каждая дисциплина семестра — 5 кредитов
export const CREDITS_PER_SEMESTER_PREV = 30

export const gradeOf = (score: number) => SCALE.find(g => score >= g.min) ?? SCALE[SCALE.length - 1]
export const finalScore = (rk1: number, rk2: number, exam: number) => 0.6 * ((rk1 + rk2) / 2) + 0.4 * exam

/** Сколько нужно набрать за РК2 и экзамен (одинаково), чтобы итог был не ниже target */
export const neededEach = (rk1: number, target: number) => (target - 0.3 * rk1) / 0.7

export interface GpaRow { name: string; credits: number; score: number }
export function gpa(rows: GpaRow[]) {
  const credits = rows.reduce((a, r) => a + r.credits, 0)
  const sum = rows.reduce((a, r) => a + r.credits * gradeOf(r.score).gp, 0)
  return { credits, sum, value: credits ? sum / credits : 0 }
}

/** Накопительный GPA: прошлые семестры + текущий */
export const cumulative = (prevGpa: number | null, prevCredits: number, sem: { sum: number; credits: number }) =>
  prevGpa == null || prevCredits === 0 ? sem.credits ? sem.sum / sem.credits : 0 : (prevGpa * prevCredits + sem.sum) / (prevCredits + sem.credits)

/**
  План «что поднять»: на каждом шаге поднимаем на одну букву ту дисциплину, где для этого нужно
  набрать меньше всего за РК2 и экзамен (в расчёте на прибавку к GPA). Так нагрузка распределяется
  по дисциплинам реалистично, а шаги, требующие больше 100 баллов, не предлагаются.
*/
export function plan(rows: (GpaRow & { rk1: number })[], target: number) {
  const cur = rows.map(r => ({ ...r }))
  const steps: { name: string; from: number; to: number; fromL: string; toL: string; need: number }[] = []
  for (let guard = 0; guard < 60 && gpa(cur).value < target - 1e-9; guard++) {
    let best = -1, bestGap = Infinity
    cur.forEach((r, i) => {
      const g = gradeOf(r.score); const idx = SCALE.findIndex(x => x.letter === g.letter)
      if (idx === 0) return
      const nextMin = SCALE[idx - 1].min
      const need = neededEach(r.rk1, nextMin) // сколько нужно за РК2 и экзамен ради следующей буквы
      const cost = Math.max(need, 0) / ((SCALE[idx - 1].gp - g.gp) * r.credits) // чем меньше, тем реалистичнее шаг
      if (need <= 100 && cost < bestGap) { bestGap = cost; best = i }
    })
    if (best < 0) break
    const r = cur[best]; const g = gradeOf(r.score); const idx = SCALE.findIndex(x => x.letter === g.letter)
    const to = SCALE[idx - 1].min
    const prev = steps.find(s => s.name === r.name)
    if (prev) { prev.to = to; prev.toL = SCALE[idx - 1].letter; prev.need = neededEach(r.rk1, to) }
    else steps.push({ name: r.name, from: r.score, to, fromL: g.letter, toL: SCALE[idx - 1].letter, need: neededEach(r.rk1, to) })
    r.score = to
  }
  return { steps, result: gpa(cur), reached: gpa(cur).value >= target - 1e-9, rows: cur }
}
