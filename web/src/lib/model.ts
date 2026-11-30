/*
  Та же модель, что в model/forecast.py: гребневая регрессия на стандартизированных признаках.
  Параметры выгружены скриптом в src/data/model.json, поэтому сайт считает прогноз сам:
  для симулятора «что если» и для пересчёта загруженного CSV.
*/
import params from '../data/model.json'

export interface Rec { rk1: number; att: number; tasks: number; lms: number; quiz: number; gpa: number | null; ent: number; firstYear: boolean }

// erf: приближение Абрамовица–Стиган 7.1.26 (погрешность < 1.5e-7)
function erf(x: number) {
  const s = Math.sign(x); x = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * x)
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return s * y
}
const Phi = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2))

/** Прогноз итоговой оценки (0–100) по одной дисциплине */
export function predict(r: Rec) {
  const x = [r.rk1, r.att, r.tasks, Math.log1p(r.lms), r.quiz, r.gpa ?? NaN, r.ent, r.firstYear ? 1 : 0]
  let y = params.intercept
  x.forEach((v, j) => {
    const val = Number.isNaN(v) ? params.mu[j] : v // пропуск GPA у 1 курса → среднее
    y += params.weights[j] * (val - params.mu[j]) / params.sd[j]
  })
  return Math.min(100, Math.max(0, y))
}

/** Вероятность итоговой оценки ниже 50 (FX/F) */
export const pFail = (pred: number) => Phi((params.threshold_fail - pred) / params.sigma)

/** Риск студента: хотя бы одна FX/F среди дисциплин */
export const studentRisk = (ps: number[]) => 1 - ps.reduce((a, p) => a * (1 - p), 1)

export const levelOf = (risk: number) => (risk >= 0.5 ? 'Высокий' : risk >= 0.2 ? 'Средний' : 'Низкий') as 'Высокий' | 'Средний' | 'Низкий'

/** Пересчёт студента: прогноз по каждой дисциплине, средний прогноз, риск, уровень */
export function forecastStudent(recs: Rec[]) {
  const preds = recs.map(predict)
  const ps = preds.map(pFail)
  const risk = studentRisk(ps)
  return { preds, ps, forecast: preds.reduce((a, b) => a + b, 0) / preds.length, risk, level: levelOf(risk) }
}
