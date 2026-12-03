import { useState } from 'react'
import { ChevronDown, Printer } from 'lucide-react'
import { data, num, pct, letter, mainSignal } from '../lib/data'
import { journal, FORECAST_DATE, TODAY } from '../lib/attendance'
import { gpa, CREDITS } from '../lib/gpa'
import { useStore, ROLES } from '../lib/store'
import { Button } from '../components/ui'
import { liveStudents } from '../lib/journal'
import { useLiveVersion } from '../lib/sync'

/** Отчёт по группе для деканата: одна страница A4, печатается или сохраняется в PDF из браузера */
export default function Report() {
  const { assigned, role } = useStore()
  useLiveVersion()
  const students = liveStudents()
  const [group, setGroup] = useState('ИНФ-101')
  const list = students.filter(s => s.group === group).sort((a, b) => b.risk - a.risk)
  const g = data.groups.find(x => x.group === group)!
  const rows = list.map(s => {
    const att = s.disc.map((_, k) => journal(s, k))
    const attended = att.reduce((a, j) => a + j.attended, 0), total = att.reduce((a, j) => a + j.total, 0)
    const sem = gpa(s.disc.map(d => ({ name: d.name, credits: CREDITS, score: d.forecast })))
    return { s, attPct: attended / total * 100, gpa: sem.value, measures: assigned.filter(a => a.id === s.id).length }
  })
  const high = list.filter(s => s.level === 'Высокий'), mid = list.filter(s => s.level === 'Средний')
  const avgGpa = rows.reduce((a, r) => a + r.gpa, 0) / rows.length
  const avgAtt = rows.reduce((a, r) => a + r.attPct, 0) / rows.length
  const noMeasure = high.filter(s => !assigned.some(a => a.id === s.id))

  return (
    <>
      <div className="print-hide flex items-end gap-3">
        <div className="flex-1"><h1 className="text-[28px] leading-9">Отчёт по группе</h1><p className="mt-1 text-sm text-ink-2">Для деканата и эдвайзера: одна страница, готова к печати и сохранению в PDF</p></div>
        <label className="relative inline-flex h-9 items-center rounded-lg border border-line bg-white pl-3 pr-8 text-sm text-ink-2">
          <span className="sr-only">Группа</span>
          <select value={group} onChange={e => setGroup(e.target.value)} className="appearance-none bg-transparent outline-none">{data.groups.map(x => <option key={x.group}>{x.group}</option>)}</select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 text-ink-3" />
        </label>
        <Button primary onClick={() => window.print()}><Printer size={16} strokeWidth={1.5} />Печать / PDF</Button>
      </div>

      <article className="report mx-auto w-full max-w-[920px] rounded-card border border-line bg-white px-12 py-10 text-[13px] leading-relaxed">
        <header className="flex items-start justify-between border-b border-line pb-5">
          <div>
            <div className="text-xs text-ink-3">LA·Прогноз · ОП «Информатика» · осенний семестр 2026</div>
            <h2 className="mt-1 text-xl">Прогноз учебных достижений: группа {group}</h2>
            <div className="text-ink-2">{list[0].course} курс · {list.length} студентов · данные на 8-й неделе (прогноз от {FORECAST_DATE})</div>
          </div>
          <div className="text-right text-xs text-ink-3">Сформирован {TODAY.toLocaleDateString('ru-RU')}<br />{ROLES[role === 'student' ? 'teacher' : role].person}</div>
        </header>

        <section className="grid grid-cols-4 gap-4 border-b border-line py-5">
          {[['Средний прогноз', `${num(g.forecast)} · ${letter(g.forecast)}`], ['Высокий риск FX/F', `${high.length} студ.`], ['GPA за семестр (прогноз)', num(avgGpa, 2)], ['Посещаемость по журналу', `${num(avgAtt)}%`]].map(([l, v]) => (
            <div key={l}><div className="text-xs text-ink-3">{l}</div><div className="tabular mt-1 text-lg">{v}</div></div>
          ))}
        </section>

        <section className="border-b border-line py-5">
          <h3 className="mb-2 text-sm">Выводы</h3>
          <ul className="list-disc space-y-1 pl-5 text-ink-2">
            <li>Высокий риск получить FX/F хотя бы по одной дисциплине — у {high.length} из {list.length} студентов, средний — у {mid.length}.</li>
            <li>{noMeasure.length ? `Меры поддержки ещё не назначены ${noMeasure.length} студентам с высоким риском: ${noMeasure.slice(0, 4).map(s => s.name).join(', ')}${noMeasure.length > 4 ? ' и др.' : ''}.` : 'Всем студентам с высоким риском назначены меры поддержки.'}</li>
            <li>Ниже 75% посещаемости по журналу — {rows.filter(r => r.attPct < 75).length} студентов.</li>
            <li>Прогноз носит рекомендательный характер; решения о мерах принимают преподаватель и эдвайзер.</li>
          </ul>
        </section>

        <section className="py-5">
          <h3 className="mb-2 text-sm">Студенты группы — по убыванию риска</h3>
          <table className="w-full">
            <thead><tr className="text-left text-xs text-ink-3"><th className="py-1 font-normal">№</th><th className="font-normal">Студент</th><th className="font-normal">Прогноз</th><th className="font-normal">Риск FX/F</th><th className="font-normal">GPA</th><th className="font-normal">Посещ.</th><th className="font-normal">Главный сигнал</th><th className="font-normal">Меры</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.s.id} className="border-t border-grid">
                  <td className="py-1.5 text-ink-3">{i + 1}</td><td>{r.s.name}</td><td className="tabular">{num(r.s.forecast)} · {letter(r.s.forecast)}</td>
                  <td className="tabular">{pct(r.s.risk)} <span className="text-xs text-ink-3">{r.s.level.toLowerCase()}</span></td>
                  <td className="tabular">{num(r.gpa, 2)}</td><td className="tabular">{Math.round(r.attPct)}%</td>
                  <td className="text-ink-2">{r.s.level === 'Низкий' ? '—' : mainSignal(r.s)}</td><td className="tabular">{r.measures || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <footer className="flex justify-between border-t border-line pt-5 text-xs text-ink-3">
          <span>Эдвайзер группы ____________________</span><span>Руководитель ОП ____________________</span>
        </footer>
      </article>
    </>
  )
}
