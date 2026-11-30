import { data, num } from '../lib/data'
import { Card, Kpi, Button, PageHead, downloadCsv } from '../components/ui'

export default function ModelQuality() {
  const m = data.metrics.model, b = data.metrics.baseline
  const fails = m.tp + m.fn
  const imp = data.importance; const total = imp.reduce((a, f) => a + f.v, 0)
  const rows: [string, number, number, number, string, boolean][] = [
    ['MAE, баллов', m.MAE, b.MAE, 2, 'меньше — точнее', false], ['RMSE, баллов', m.RMSE, b.RMSE, 2, 'меньше — меньше крупных ошибок', false],
    ['R²', m.R2, b.R2, 3, 'больше — лучше', true], ['ROC-AUC', m.ROC_AUC, b.ROC_AUC, 3, 'больше — лучше различает риск', true],
    ['Recall (полнота)', m.recall, b.recall, 2, 'не пропустить студента в риске', true], ['Precision (точность)', m.precision, b.precision, 2, 'доля верных сигналов', true],
    ['F1', m.f1, b.f1, 2, 'баланс полноты и точности', true],
  ]
  return (
    <>
      <PageHead title="Качество модели" sub={`Модель v1.0 · гребневая регрессия · обучена на ${data.metrics.trainStudents} студентах прошлых потоков (${data.metrics.trainRecords} оценок) · 5-кратная кросс-валидация`}>
        <Button onClick={() => downloadCsv('kachestvo_modeli.csv', ['Метрика', 'Модель', 'Базовый уровень'], rows.map(([n, mv, bv, d]) => [n, num(mv, d), num(bv, d)]))}>Экспорт метрик</Button>
      </PageHead>
      <div className="flex gap-4">
        <Kpi label="Средняя ошибка (MAE)" value={num(m.MAE, 2)} hint={`балла · базовый уровень ${num(b.MAE, 2)} · цель ≤ 7`} />
        <Kpi label="ROC-AUC" value={num(m.ROC_AUC, 3)} hint={`различение FX/F · цель ≥ 0,80`} />
        <Kpi label="Полнота (Recall)" tone="Высокий" value={num(m.recall, 2)} hint={`найдено ${m.tp} из ${fails} случаев FX/F · базовый уровень ${num(b.recall, 2)}`} />
      </div>
      <div className="flex gap-4">
        <Card title="Сравнение с базовым уровнем" sub="Базовый уровень: «итоговая оценка = балл РК1» · кросс-валидация на истории" className="min-w-0 flex-[2]">
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-xs text-ink-3"><th className="py-1.5 font-normal">Метрика</th><th className="font-normal">Модель</th><th className="font-normal">Базовый уровень</th><th className="font-normal">Что значит</th></tr></thead>
            <tbody>
              {rows.map(([n, mv, bv, d, txt, higher]) => {
                const win = higher ? mv > bv : mv < bv
                return (
                  <tr key={n} className="border-t border-grid">
                    <td className="py-2.5">{n}</td>
                    <td className={win ? 'text-ink' : 'text-ink-3'}>{num(mv, d)}{win && <span className="ml-1.5 text-xs text-risk-low-text">лучше</span>}</td>
                    <td className={!win ? 'text-ink' : 'text-ink-3'}>{num(bv, d)}</td>
                    <td className="text-ink-2">{txt}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="rounded-lg bg-pri-soft px-4 py-3 text-[13px] text-ink-2">Порог сигнала {num(data.metrics.threshold, 2)} выбран так, чтобы полнота была не ниже 0,8: лишний сигнал стоит дешевле, чем пропущенный студент. Поэтому точность ниже, чем у базового уровня. Значения получены на демонстрационных данных.</p>
        </Card>
        <div className="flex w-[420px] flex-col gap-4">
          <Card title="Важность признаков" sub="Доля |коэффициента| стандартизированной модели">
            <ul className="flex flex-col gap-2">
              {imp.map((f, i) => (
                <li key={f.key} className="grid grid-cols-[130px_1fr_44px] items-center gap-2 text-xs">
                  <span className="text-ink-2">{f.label}</span>
                  <span className="h-2 rounded-full bg-grid"><span className={`bar-grow block h-2 rounded-full ${i === 0 ? 'bg-pri' : 'bg-[#AEB8D3]'}`} style={{ width: `${f.v / imp[0].v * 100}%` }} /></span>
                  <span className="tabular text-right">{num(f.v / total * 100)}%</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Матрица ошибок (риск FX/F)" sub={`${data.metrics.trainRecords} оценок истории · порог ${num(data.metrics.threshold, 2)}`}>
            <div className="grid grid-cols-[96px_1fr_1fr] gap-1.5 text-center text-[13px]">
              <span /><span className="text-xs text-ink-3">Факт: FX/F</span><span className="text-xs text-ink-3">Факт: сдал</span>
              <span className="self-center text-left text-xs text-ink-3">Сигнал: риск</span>
              <div className="rounded-lg bg-risk-low-soft p-3"><div className="tabular text-lg">{m.tp}</div><div className="text-xs text-ink-2">верно найдено</div></div>
              <div className="rounded-lg bg-risk-mid-soft p-3"><div className="tabular text-lg">{m.fp}</div><div className="text-xs text-ink-2">лишний сигнал</div></div>
              <span className="self-center text-left text-xs text-ink-3">Нет сигнала</span>
              <div className="rounded-lg bg-risk-high-soft p-3"><div className="tabular text-lg">{m.fn}</div><div className="text-xs text-ink-2">пропущено</div></div>
              <div className="rounded-lg bg-grid p-3"><div className="tabular text-lg">{m.tn}</div><div className="text-xs text-ink-2">верно без риска</div></div>
            </div>
          </Card>
        </div>
      </div>
    </>
  )
}
