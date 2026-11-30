/*
  Производная аналитика: уведомления, профили студентов (k-means), проблемные дисциплины.
  Всё считается из тех же данных прогноза и журнала посещаемости.
*/
import { students, num, pct, type Student } from './data'
import { journal, getSessions, getCheckins } from './attendance'
import type { Assigned } from './store'

// ---------- уведомления ----------
export interface Alert { key: string; kind: 'risk' | 'attendance' | 'absent' | 'measure'; title: string; text: string; id?: string; to: string }

export function buildAlerts(assigned: Assigned[]): Alert[] {
  const out: Alert[] = []
  // пропуски на закрытых сегодня QR-занятиях
  for (const s of getSessions().filter(x => x.closed)) {
    const came = new Set((getCheckins()[s.id] ?? []).map(c => c.id))
    const missed = students.filter(x => x.group === s.group && !came.has(x.id))
    if (missed.length) out.push({ key: `absent-${s.id}-${missed.length}`, kind: 'absent', title: `${missed.length} не были на занятии сегодня`, text: `${s.discipline} · ${s.group}: ${missed.slice(0, 3).map(m => m.name).join(', ')}${missed.length > 3 ? ' и другие' : ''}`, to: '/app/attendance' })
  }
  // высокий риск без назначенной меры
  for (const s of students.filter(x => x.level === 'Высокий' && !assigned.some(a => a.id === x.id))) {
    out.push({ key: `risk-${s.id}`, kind: 'risk', title: `${s.name}: высокий риск без меры`, text: `${s.group} · прогноз ${num(s.forecast)}, риск FX/F ${pct(s.risk)} — назначьте меру поддержки`, id: s.id, to: `/app/student/${s.id}` })
  }
  // посещаемость ниже 75% хотя бы по одной дисциплине (по журналу)
  for (const s of students) {
    const low = s.disc.map((d, k) => ({ d, j: journal(s, k) })).filter(x => x.j.pct < 75)
    if (low.length >= 2) out.push({ key: `att-${s.id}-${low.length}`, kind: 'attendance', title: `${s.name}: посещаемость ниже 75% по ${low.length} дисциплинам`, text: low.map(x => `${x.d.name.split(' (')[0]} ${Math.round(x.j.pct)}%`).join(' · '), id: s.id, to: `/app/student/${s.id}` })
  }
  // назначенные, но не начатые меры
  for (const a of assigned.filter(x => x.status === 'Назначена')) {
    const s = students.find(x => x.id === a.id)!
    out.push({ key: `measure-${a.key}`, kind: 'measure', title: `Мера ждёт выполнения: ${s.name}`, text: `${a.measure} · ${a.who} · срок ${a.term}, назначена ${a.at}`, id: s.id, to: '/app/decisions' })
  }
  return out
}

// ---------- профили студентов: k-means по 5 признакам ----------
const FEATS: { key: keyof Student; label: string }[] = [
  { key: 'rk1', label: 'РК1' }, { key: 'att', label: 'посещаемость' }, { key: 'tasks', label: 'задания в срок' }, { key: 'lms', label: 'время в LMS' }, { key: 'quiz', label: 'тесты LMS' },
]
export interface Cluster { idx: number; name: string; weak: string[]; strong: string[]; members: Student[]; centroid: Record<string, number>; forecast: number; highShare: number }

export function clusters(k = 4): Cluster[] {
  const X = students.map(s => FEATS.map(f => s[f.key] as number))
  const mu = FEATS.map((_, j) => X.reduce((a, r) => a + r[j], 0) / X.length)
  const sd = FEATS.map((_, j) => Math.sqrt(X.reduce((a, r) => a + (r[j] - mu[j]) ** 2, 0) / X.length))
  const Z = X.map(r => r.map((v, j) => (v - mu[j]) / sd[j]))
  // детерминированный старт: студенты на квантилях прогноза
  const order = students.map((s, i) => [s.forecast, i] as const).sort((a, b) => a[0] - b[0])
  let C = Array.from({ length: k }, (_, c) => [...Z[order[Math.floor((c + 0.5) / k * order.length)][1]]])
  let lab: number[] = []
  for (let it = 0; it < 50; it++) {
    lab = Z.map(z => C.map(c => c.reduce((a, v, j) => a + (v - z[j]) ** 2, 0)).reduce((b, d, c, arr) => (d < arr[b] ? c : b), 0))
    const next = C.map((c, ci) => { const m = Z.filter((_, i) => lab[i] === ci); return m.length ? c.map((_, j) => m.reduce((a, r) => a + r[j], 0) / m.length) : c })
    if (next.every((c, ci) => c.every((v, j) => Math.abs(v - C[ci][j]) < 1e-9))) break
    C = next
  }
  const res = C.map((c, ci) => {
    const members = students.filter((_, i) => lab[i] === ci)
    const ranked = FEATS.map((f, j) => ({ label: f.label, z: c[j] })).sort((a, b) => a.z - b.z)
    const weak = ranked.filter(r => r.z < -0.35).slice(0, 2).map(r => r.label)
    const strong = ranked.filter(r => r.z > 0.35).reverse().slice(0, 2).map(r => r.label)
    const forecast = members.reduce((a, s) => a + s.forecast, 0) / Math.max(1, members.length)
    return { idx: ci, name: '', weak, strong, members, centroid: Object.fromEntries(FEATS.map((f, j) => [f.label, c[j] * sd[j] + mu[j]])), forecast, highShare: members.filter(s => s.level === 'Высокий').length / Math.max(1, members.length) }
  }).filter(c => c.members.length).sort((a, b) => b.forecast - a.forecast)
  // название: по месту в рейтинге прогноза и главному слабому месту относительно потока (без ярлыков «плохие»)
  const WEAK_NAME: Record<string, string> = { 'время в LMS': 'Мало работают в LMS', 'посещаемость': 'Пропускают занятия', 'задания в срок': 'Сдают задания с опозданием', 'РК1': 'Слабый рубежный контроль', 'тесты LMS': 'Низкие результаты тестов' }
  const used = new Set<string>()
  res.forEach((c, i) => {
    let name = i === 0 ? 'Лидеры' : i === res.length - 1 ? 'Нужна поддержка' : c.weak.length ? WEAK_NAME[c.weak[0]] : 'Стабильные'
    if (used.has(name)) name = c.weak[1] ? WEAK_NAME[c.weak[1]] : `${name} (${i + 1})`
    used.add(name); c.name = name
  })
  return res
}

// ---------- дисциплины ----------
export function disciplineStats() {
  const map = new Map<string, { name: string; course: number; f: number[]; fx: number; att: number[] }>()
  for (const s of students) s.disc.forEach(d => {
    const e = map.get(d.name) ?? { name: d.name, course: s.course, f: [], fx: 0, att: [] }
    e.f.push(d.forecast); e.att.push(d.att); if (d.forecast < 50) e.fx++
    map.set(d.name, e)
  })
  return [...map.values()].map(e => ({ name: e.name, course: e.course, n: e.f.length, forecast: e.f.reduce((a, b) => a + b, 0) / e.f.length, fxShare: e.fx / e.f.length, fx: e.fx, att: e.att.reduce((a, b) => a + b, 0) / e.att.length }))
    .sort((a, b) => b.fxShare - a.fxShare || a.forecast - b.forecast)
}
