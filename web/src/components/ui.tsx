import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import clsx from 'clsx'
import type { Level } from '../lib/data'

/** Число, которое «прокручивается» по разрядам до значения (как одометр). Без анимации — сразу значение */
export function Roll({ value, className }: { value: string; className?: string }) {
  const [shown, setShown] = useState(false)
  useEffect(() => { const t = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(t) }, [])
  return (
    <span className={clsx('tabular inline-flex', className)}>
      <span className="sr-only">{value}</span>
      {value.split('').map((ch, i) => /\d/.test(ch) ? (
        <span key={i} className="roll" aria-hidden="true">
          <span style={{ transform: `translateY(-${shown ? Number(ch) * 1.2 : 0}em)`, transitionDelay: `${i * 40}ms` }}>
            {Array.from({ length: 10 }, (_, d) => <span key={d}>{d}</span>)}
          </span>
        </span>
      ) : <span key={i} aria-hidden="true">{ch === ' ' ? '\u00A0' : ch}</span>)}
    </span>
  )
}

export function Card({ title, sub, children, className, action }: { title?: string; sub?: string; children: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <section className={clsx('rise flex flex-col gap-4 rounded-card border border-line bg-card p-5', className)}>
      {title && (
        <header className="flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-base">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-ink-3">{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

/** Карточка показателя: подпись, число, с чем сравнивается. Без украшений */
export function Kpi({ label, value, hint, tone, className }: { label: string; value: string; hint: ReactNode; tone?: Level; className?: string }) {
  return (
    <div className={clsx('rise flex-1 rounded-card border border-line bg-card px-5 py-4', className)}>
      <div className="flex items-center gap-2 text-[13px] text-ink-2">
        {tone && <span className={clsx('size-2 rounded-[3px]', { 'bg-risk-high': tone === 'Высокий', 'bg-risk-mid': tone === 'Средний', 'bg-risk-low': tone === 'Низкий' })} />}
        {label}
      </div>
      <div className="mt-2 text-[30px] font-medium leading-[38px]"><Roll value={value} /></div>
      <div className="mt-1 text-xs text-ink-3">{hint}</div>
    </div>
  )
}

const RISK: Record<Level, string> = {
  'Высокий': 'bg-risk-high-soft text-risk-high-text before:bg-risk-high',
  'Средний': 'bg-risk-mid-soft text-risk-mid-text before:bg-risk-mid',
  'Низкий': 'bg-risk-low-soft text-risk-low-text before:bg-risk-low',
}
/** Бейдж риска. Квадратная точка — та же «точка-студент», что на лендинге и на поле прогнозов */
export function RiskBadge({ level, label }: { level: Level; label?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium before:size-1.5 before:rounded-[2px] before:content-[""]', RISK[level])}>
      {label ?? level}
    </span>
  )
}

export function Button({ children, primary, onClick, className, type = 'button', disabled }: { children: ReactNode; primary?: boolean; onClick?: () => void; className?: string; type?: 'button' | 'submit'; disabled?: boolean }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={clsx('inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[.98] disabled:opacity-50',
        primary ? 'bg-pri text-white hover:bg-[#3451d6]' : 'border border-line bg-white text-ink hover:bg-bg', className)}>
      {children}
    </button>
  )
}

export function PageHead({ title, sub, children, crumbs }: { title: ReactNode; sub: ReactNode; children?: ReactNode; crumbs?: ReactNode }) {
  return (
    <div className="flex items-end gap-3">
      <div className="flex-1">
        {crumbs && <div className="mb-2 text-[13px] text-ink-3">{crumbs}</div>}
        <h1 className="text-[28px] leading-9">{title}</h1>
        <p className="mt-1 text-sm text-ink-2">{sub}</p>
      </div>
      {children}
    </div>
  )
}

/** Строка таблицы, которую можно открыть мышью и с клавиатуры (Enter / пробел) */
export function rowProps(open: () => void) {
  return {
    tabIndex: 0, role: 'link' as const, onClick: open,
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } },
    className: 'row-link cursor-pointer border-t border-grid outline-none',
  }
}

/** Скачать CSV (разделитель «;», BOM — чтобы Excel открыл кириллицу) */
export function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => { const s = String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const csv = '﻿' + [header, ...rows].map(r => r.map(esc).join(';')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = name; a.click(); URL.revokeObjectURL(a.href)
}

export function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current; if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.2 })
    io.observe(el); return () => io.disconnect()
  }, [])
  return [ref, seen] as const
}
