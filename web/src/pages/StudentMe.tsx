import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import clsx from 'clsx'
import { byId, num, letter } from '../lib/data'
import { useStore } from '../lib/store'

export default function StudentMe() {
  const s = byId('S004')!
  const { role } = useStore()
  const weak = s.disc.filter(d => d.forecast < 50)
  const steps = [
    `Сдать задания по графику — сейчас в срок ${Math.round(s.tasks)}%`,
    'Консультация по темам РК1 — четверг, 15:00, ауд. 214',
    `Посещать занятия — сейчас ${num(s.att)}%, цель 90%`,
    '3 тренировочных теста в Moodle',
  ]
  const [done, setDone] = useState<number[]>([])
  return (
    <div className="flex flex-1 items-center justify-center gap-20">
      <div className="max-w-[420px]">
        <h1 className="font-display text-2xl font-medium leading-8">Личный прогноз для студента</h1>
        <p className="mt-3 text-[15px] text-ink-2">Студент видит свой прогноз и конкретные шаги. Вместо «высокий риск» — «нужна поддержка», вместо ярлыка — что сделать и сколько баллов это даст.</p>
        <p className="mt-5 rounded-xl bg-pri-soft px-4 py-3 text-[13px] text-ink-2">Прогноз не наказывает и не навешивает ярлык. Студент видит те же факторы, что и преподаватель, и может повлиять на результат.</p>
        {role !== 'student' && <Link to={`/app/student/${s.id}`} className="mt-5 inline-flex rounded-[10px] border border-line bg-white px-4 py-2.5 text-sm font-medium">← Карточка студента</Link>}
      </div>
      <div className="rise flex h-[800px] w-[380px] flex-col overflow-hidden rounded-[44px] border-[10px] border-nav bg-white shadow-[0_30px_60px_-30px_rgb(14_22_48/.45)]">
        <div className="bg-nav px-5 pb-5 pt-6 text-white">
          <div className="text-xs text-nav-text">Осенний семестр 2026 · неделя 8</div>
          <div className="mt-1 text-xl">Мой прогноз · {s.name.split(' ')[1]}</div>
          <div className="mt-3.5 flex items-end gap-2.5">
            <b className="text-[40px] leading-[44px]">{num(s.forecast)}</b>
            <span className="pb-1.5"><b className="block">прогноз · {letter(s.forecast)}</b><span className="text-xs text-nav-text">средний по 5 дисциплинам</span></span>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-bg p-4">
          <div className="rounded-2xl bg-risk-mid-soft p-3.5"><b className="text-risk-mid-text">Нужна поддержка по {weak.length} {weak.length === 1 ? 'дисциплине' : 'дисциплинам'}</b><p className="mt-1 text-xs text-ink-2">{weak.map(d => d.name.split(' (')[0]).join(' и ')}: прогноз пока ниже 50 баллов.</p></div>
          <div className="rounded-2xl border border-line bg-white p-3.5">
            <b>Что поможет · до +{num(s.wf - s.forecast)} балла</b>
            <ul className="mt-2.5 flex flex-col gap-2">
              {steps.map((t, i) => {
                const on = done.includes(i)
                return (
                  <li key={t}><button onClick={() => setDone(d => on ? d.filter(x => x !== i) : [...d, i])} className="flex w-full items-start gap-2 text-left text-xs text-ink-2" aria-pressed={on}>
                    <span className={clsx('mt-px grid size-4 flex-none place-items-center rounded border', on ? 'border-risk-low bg-risk-low text-white' : 'border-line')}>{on && <Check size={10} strokeWidth={3} />}</span>
                    <span className={clsx(on && 'text-ink-3 line-through')}>{t}</span>
                  </button></li>
                )
              })}
            </ul>
            <p className="mt-2.5 text-xs font-medium text-risk-low-text">Если выполнить: прогноз {num(s.wf)} · {letter(s.wf)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-3.5">
            <b>Мои дисциплины</b>
            <ul className="mt-2 flex flex-col gap-1.5 text-xs">
              {s.disc.map(d => (
                <li key={d.name} className="flex justify-between gap-3"><span>{d.name.replace('Информационно-коммуникационные технологии', 'ИКТ')}</span><b className={d.forecast < 50 ? 'text-risk-high-text' : ''}>{num(d.forecast)}</b></li>
              ))}
            </ul>
          </div>
          <button className="mt-auto rounded-[10px] bg-pri py-2.5 text-sm font-medium text-white">Записаться к эдвайзеру</button>
        </div>
        <nav className="flex justify-around border-t border-line pb-4 pt-2.5 text-[11px] text-ink-3"><b className="text-pri">Прогноз</b><span>Задания</span><span>Расписание</span><span>Профиль</span></nav>
      </div>
    </div>
  )
}
