import { useRef, useState } from 'react'
import Papa from 'papaparse'
import { CheckCircle2, AlertTriangle, FileUp, XCircle } from 'lucide-react'
import clsx from 'clsx'
import { data, num, pct, letter } from '../lib/data'
import { forecastStudent, type Rec } from '../lib/model'
import { Card, Kpi, Button, PageHead, RiskBadge, downloadCsv } from '../components/ui'

const REQUIRED = ['id', 'name', 'group', 'course', 'discipline', 'rk1', 'attendance', 'tasks_on_time', 'lms_hours', 'quiz_avg', 'gpa_prev', 'ent']

// Полосы загрузок за 8 недель (приём status-bars из ObsidianUI): каждая клетка — неделя
const SOURCES: [string, string, string, ('ok' | 'gap')[]][] = [
  ['АИС', 'Оценки РК1 · АИС вуза (Platonus / Univer)', '750 записей · 150 студентов × 5 дисциплин', Array(8).fill('ok')],
  ['ЖП', 'Посещаемость · электронный журнал', '750 записей · доля посещённых занятий', ['ok', 'ok', 'ok', 'gap', 'ok', 'ok', 'ok', 'ok']],
  ['LMS', 'Активность · LMS Moodle', '750 записей · задания в срок, часы, тесты', Array(8).fill('ok')],
  ['ЕНТ', 'ЕНТ и GPA · приёмная комиссия и АИС', '150 студентов · у 50 студентов 1 курса GPA ещё нет', Array(8).fill('ok')],
]

interface Result { students: { id: string; name: string; group: string; forecast: number; risk: number; level: 'Высокий' | 'Средний' | 'Низкий' }[]; records: number; skipped: number; file: string }

const toNum = (v: string) => Number(String(v ?? '').replace(',', '.'))

export default function DataUpload() {
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<Result | null>(null)

  const read = (f: File) => {
    setError(null); setRes(null)
    Papa.parse<Record<string, string>>(f, {
      header: true, skipEmptyLines: true, transformHeader: h => h.trim().replace(/^\uFEFF/, ''),
      complete: r => {
        const fields = r.meta.fields ?? []
        const missing = REQUIRED.filter(c => !fields.includes(c))
        if (missing.length) { setError(`В файле нет столбцов: ${missing.join(', ')}. Скачайте пример и сверьте заголовки`); return }
        const by = new Map<string, { name: string; group: string; recs: Rec[] }>()
        let skipped = 0
        for (const row of r.data) {
          const rec: Rec = { rk1: toNum(row.rk1), att: toNum(row.attendance), tasks: toNum(row.tasks_on_time), lms: toNum(row.lms_hours), quiz: toNum(row.quiz_avg),
            gpa: row.gpa_prev?.trim() ? toNum(row.gpa_prev) : null, ent: toNum(row.ent), firstYear: String(row.course).trim() === '1' }
          const bad = [rec.rk1, rec.att, rec.tasks, rec.lms, rec.quiz, rec.ent].some(v => !Number.isFinite(v))
          if (bad || !row.id) { skipped++; continue }
          const e = by.get(row.id) ?? { name: row.name, group: row.group, recs: [] }
          e.recs.push(rec); by.set(row.id, e)
        }
        if (!by.size) { setError('Не нашлось ни одной корректной строки. Проверьте, что числа записаны цифрами'); return }
        const students = [...by.entries()].map(([id, e]) => ({ id, name: e.name, group: e.group, ...forecastStudent(e.recs) })).sort((a, b) => b.risk - a.risk)
        setRes({ students, records: r.data.length - skipped, skipped, file: f.name })
      },
      error: () => setError('Файл не удалось прочитать. Нужен CSV в кодировке UTF-8'),
    })
  }

  const levels = res ? (['Высокий', 'Средний', 'Низкий'] as const).map(l => [l, res.students.filter(s => s.level === l).length] as const) : null

  return (
    <>
      <PageHead title="Загрузка данных" sub="Загрузите выгрузку на текущую неделю — прогноз пересчитается в браузере той же моделью">
        <a href="primer_150_studentov.csv" download className="inline-flex h-9 items-center rounded-lg border border-line bg-white px-4 text-sm font-medium hover:bg-bg">Скачать пример CSV</a>
      </PageHead>

      <div className="flex gap-4">
        <Card title="Новая выгрузка" sub={`Столбцы: ${REQUIRED.join(', ')} · разделитель «;» или «,»`} className="min-w-0 flex-[2]">
          <button onClick={() => input.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) read(f) }}
            className={clsx('rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors', drag ? 'border-pri bg-pri-soft' : 'border-[#C5CEE3] bg-[#FAFBFE] hover:border-pri')}>
            <FileUp className="mx-auto text-ink-3" strokeWidth={1.5} />
            <span className="mt-2 block text-[15px]">{res ? res.file : 'Перетащите CSV сюда или нажмите, чтобы выбрать'}</span>
            <span className="mt-1 block text-xs text-ink-3">{res ? `${res.records} записей · ${res.students.length} студентов${res.skipped ? ` · пропущено строк с ошибками: ${res.skipped}` : ''}` : 'Попробуйте файл-пример: в нём те же 150 студентов'}</span>
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = '' }} />
          {error && <p className="flex items-start gap-2 rounded-lg bg-risk-high-soft px-4 py-3 text-[13px] text-risk-high-text"><XCircle size={16} className="mt-0.5 flex-none" />{error}</p>}

          {res && levels && (
            <>
              <div className="flex gap-3">
                {levels.map(([l, n]) => (
                  <Kpi key={l} label={`${l} риск`} tone={l} value={String(n)} hint={l === 'Высокий' && res.students.length === data.n ? `в текущем прогнозе ${data.levels['Высокий']}` : `${num(n / res.students.length * 100)}% студентов`} />
                ))}
              </div>
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-xs text-ink-3"><th className="py-1.5 font-normal">Студент</th><th className="font-normal">Группа</th><th className="font-normal">Прогноз</th><th className="font-normal">Оценка</th><th className="font-normal">Риск FX/F</th></tr></thead>
                <tbody>
                  {res.students.slice(0, 6).map(s => (
                    <tr key={s.id} className="border-t border-grid"><td className="py-2">{s.name}</td><td>{s.group}</td><td>{num(s.forecast)}</td><td>{letter(s.forecast)}</td><td><span className="flex items-center gap-2"><RiskBadge level={s.level} />{pct(s.risk)}</span></td></tr>
                  ))}
                </tbody>
              </table>
              <div className="flex gap-2">
                <Button primary onClick={() => downloadCsv('novyi_prognoz.csv', ['ID', 'ФИО', 'Группа', 'Прогноз', 'Оценка', 'Риск FX/F, %', 'Уровень'],
                  res.students.map(s => [s.id, s.name, s.group, num(s.forecast), letter(s.forecast), Math.round(s.risk * 100), s.level]))}>Скачать прогноз по всем · {res.students.length}</Button>
              </div>
            </>
          )}
        </Card>

        <div className="flex w-[420px] flex-col gap-4">
          <Card title="Проверка при загрузке" sub="Выполняется автоматически">
            {[['Обязательные столбцы', `${REQUIRED.length} полей, как в примере`, true], ['Числа и диапазоны', 'строки с нечисловыми значениями пропускаются', true],
              ['Пропуски GPA у 1 курса', 'заменяются средним + признак «первый курс»', false], ['Обезличивание для модели', 'модель видит только признаки, без ФИО', true]].map(([t, d, ok]) => (
              <div key={t as string} className="flex gap-3">
                {ok ? <CheckCircle2 size={18} strokeWidth={1.5} className="flex-none text-risk-low" /> : <AlertTriangle size={18} strokeWidth={1.5} className="flex-none text-risk-mid" />}
                <span><span className="block text-sm">{t}</span><span className="text-xs text-ink-3">{d}</span></span>
              </div>
            ))}
          </Card>
          <Card title="Источники" sub="Загрузки за последние 8 недель">
            {SOURCES.map(([ic, t, d, weeks]) => (
              <div key={ic} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between"><span className="text-[13px]">{t}</span><span className="text-xs text-ink-3">{ic}</span></div>
                <div className="flex gap-1">{weeks.map((w, i) => <span key={i} title={`Неделя ${i + 1}: ${w === 'ok' ? 'загружено' : 'пропуск, данные дозагружены'}`} className={clsx('h-5 flex-1 rounded-[3px]', w === 'ok' ? 'bg-risk-low/80' : 'bg-risk-mid')} />)}</div>
                <span className="text-xs text-ink-3">{d}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  )
}
