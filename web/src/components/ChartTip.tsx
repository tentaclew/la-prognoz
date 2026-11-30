/* Подсказка при наведении на графики — в стиле интерфейса, текст токенами, цвет только у маркера */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ChartTip({ active, payload, label, fmt, names }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-[10px] border border-line bg-white px-3 py-2 text-xs shadow-[0_8px_24px_-12px_rgb(14_22_48/.35)]">
      {label != null && <div className="mb-1 font-medium text-ink">{label}</div>}
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <div key={p.dataKey ?? p.name} className="flex items-center gap-2 text-ink-2">
          <span className="size-2 rounded-full" style={{ background: p.color ?? p.payload?.c ?? p.payload?.fill }} />
          <span>{names?.[p.dataKey] ?? p.name}</span>
          <b className="ml-auto pl-3 text-ink">{fmt ? fmt(p.value) : p.value}</b>
        </div>
      ))}
    </div>
  )
}
