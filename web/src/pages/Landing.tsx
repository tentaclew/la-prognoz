import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { data, students, num, pct, letter, weeklyMean, byId } from '../lib/data'
import './landing.css'

/*
  Сцена со скроллом (приём из промпта Arix на ObsidianUI, переложенный на наш предмет):
  150 студентов стоят на медленно вращающемся кольце → при скролле раскладываются
  по уровням риска (114 / 14 / 22) → абзац проявляется по словам → 22 студента
  с высоким риском «летят» на зрителя → снизу поднимается превью дашборда.
  Всё считается в одном requestAnimationFrame и обратимо при скролле вверх.
*/

const COLORS = { 'Низкий': [31, 157, 99], 'Средний': [227, 160, 8], 'Высокий': [217, 61, 66] } as const
const NEUTRAL = [174, 184, 211]
const PARAGRAPH = 'Система смотрит на рубежный контроль, посещаемость, сдачу заданий и активность в Moodle. На 8-й неделе она показывает, кто может получить FX, почему — и какая помощь сработает лучше всего.'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

// детерминированный «случай»: одинаковая картинка при каждой загрузке
const rand = (i: number) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x) }

const LEVELS = ['Низкий', 'Средний', 'Высокий'] as const
const COLS = { 'Низкий': 12, 'Средний': 4, 'Высокий': 5 }

export default function Landing() {
  const stageRef = useRef<HTMLDivElement>(null)
  const dotsRef = useRef<(HTMLSpanElement | null)[]>([])
  const heroRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const paraRef = useRef<HTMLParagraphElement>(null)
  const wordsRef = useRef<(HTMLSpanElement | null)[]>([])
  const previewRef = useRef<HTMLDivElement>(null)
  const captionRef = useRef<HTMLDivElement>(null)
  const focusRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const stage = stageRef.current!
    const dots = dotsRef.current
    const words = wordsRef.current

    // порядок на кольце перемешан, чтобы цвета риска не шли блоками
    const ringOrder = students.map((_, i) => i).sort((a, b) => rand(a + 7) - rand(b + 7))
    const ringIndex: number[] = []; ringOrder.forEach((s, k) => { ringIndex[s] = k })
    // место каждого студента внутри своего кластера
    const slot: number[] = []; const counters = { 'Низкий': 0, 'Средний': 0, 'Высокий': 0 }
    students.forEach((s, i) => { slot[i] = counters[s.level]++ })
    const delay = students.map((_, i) => rand(i) * 0.07)

    let raf = 0; const t0 = performance.now()
    const frame = (now: number) => {
      // размеры берём у самой сцены — надёжнее, чем window.inner* при масштабировании
      const sticky = stage.firstElementChild as HTMLElement
      const vw = sticky.clientWidth, vh = sticky.clientHeight
      const rect = stage.getBoundingClientRect()
      const p = reduced ? 0.5 : clamp(-rect.top / (rect.height - vh))
      const cx = vw / 2, cy = vh / 2
      // кольцо — эллипс, шире заголовка: точки не пересекают текст
      const Rx = Math.min(vw * 0.45, vh * 0.78), Ry = vh * 0.4
      const spin = reduced ? 0 : (now - t0) * 0.000035
      const cell = Math.max(13, Math.min(20, vw / 64))

      // ширины кластеров и их центры
      const widths = LEVELS.map(l => COLS[l] * cell)
      const gap = cell * 3
      const total = widths.reduce((a, b) => a + b, 0) + gap * 2
      let x0 = cx - total / 2
      const clusterLeft: Record<string, number> = {}
      LEVELS.forEach((l, k) => { clusterLeft[l] = x0; x0 += widths[k] + gap })
      const clusterTop = vh * 0.2

      const fly = ease(seg(p, 0.7, 0.86))
      const dim = seg(p, 0.38, 0.46)

      students.forEach((s, i) => {
        const el = dots[i]; if (!el) return
        const k = ringIndex[i]
        const ring = k % 2 === 0 ? 1 : 0.9
        const a = (k / students.length) * Math.PI * 2 + spin
        const rx = cx + Math.cos(a) * Rx * ring, ry = cy + Math.sin(a) * Ry * ring
        const tilt = 1 + 0.28 * Math.sin(a)

        const col = COLS[s.level]
        const tx = clusterLeft[s.level] + (slot[i] % col) * cell + cell / 2
        const ty = clusterTop + Math.floor(slot[i] / col) * cell + cell / 2

        const t = reduced ? 1 : ease(seg(p, 0.08 + delay[i], 0.3 + delay[i]))
        let x = lerp(rx, tx, t), y = lerp(ry, ty, t)
        let scale = lerp(tilt, 1, t)
        let opacity = lerp(0.55 + 0.45 * (tilt - 0.72) / 0.56, 1, t)

        const c = COLORS[s.level]; const ct = clamp((t - 0.4) / 0.4)
        const rgb = [0, 1, 2].map(j => Math.round(lerp(NEUTRAL[j], c[j], ct)))

        if (s.level !== 'Высокий') opacity *= lerp(1, 0.18, dim) * (1 - seg(p, 0.54, 0.6))
        else {
          // 22 студента с высоким риском съезжаются в центр…
          const f = ease(seg(p, 0.56, 0.64))
          const hc = clusterLeft['Высокий'] + widths[2] / 2
          const lift = (cy - 70) - (clusterTop + 2.5 * cell)
          x += (cx - hc) * f; y += lift * f
          if (fly > 0) {
            // …и «летят» на зрителя: растут, расходятся от центра во все стороны, гаснут
            const fy = cy - 70
            const dx = x - cx, dy = y - fy
            const push = 1 + fly * (5 + rand(i + 3) * 6)
            x = cx + dx * push; y = fy + dy * push
            scale *= 1 + fly * (5 + rand(i + 5) * 7)
            opacity *= 1 - seg(fly, 0.5, 1)
          }
        }
        el.style.transform = `translate3d(${x - cell * 0.36}px, ${y - cell * 0.36}px, 0) scale(${scale})`
        el.style.width = el.style.height = `${cell * 0.72}px`
        el.style.opacity = String(opacity)
        el.style.backgroundColor = `rgb(${rgb.join(',')})`
      })

      // подписи кластеров
      const lab = labelsRef.current!
      lab.style.opacity = String(seg(p, 0.27, 0.33) * (1 - seg(p, 0.52, 0.58)))
      lab.style.top = `${clusterTop + 10 * cell + 14}px`
      ;[...lab.children].forEach((ch, k) => {
        const el = ch as HTMLElement
        el.style.left = `${clusterLeft[LEVELS[k]]}px`; el.style.width = `${widths[k]}px`
      })
      const cap = captionRef.current!
      cap.style.opacity = String(seg(p, 0.27, 0.33) * (1 - seg(p, 0.38, 0.44)))
      const fc = focusRef.current!
      fc.style.top = `${cy - 70 + 2.5 * cell + 26}px`
      fc.style.opacity = String(seg(p, 0.62, 0.66) * (1 - seg(p, 0.71, 0.75)))

      // текст первого экрана уходит вверх
      const hero = heroRef.current!
      const h = seg(p, 0.03, 0.12)
      hero.style.opacity = String(1 - h)
      hero.style.transform = `translateY(${-h * 60}px)`
      hero.style.pointerEvents = h > 0.5 ? 'none' : 'auto'

      // абзац по словам
      const para = paraRef.current!
      const pin = seg(p, 0.38, 0.44), pout = seg(p, 0.54, 0.6)
      para.style.opacity = String(pin * (1 - pout))
      para.style.transform = `translateY(${(1 - pin) * 24 - pout * 50}px)`
      const reveal = seg(p, 0.42, 0.52) * (words.length + 3)
      words.forEach((w, k) => {
        if (!w) return
        const local = clamp(reveal - k, 0, 3) / 3
        const dimmed = 0
        w.style.color = `rgba(14,22,48,${lerp(0.16, 1, local) * lerp(1, 0.35, dimmed)})`
      })

      // превью дашборда поднимается снизу
      const pv = previewRef.current!
      const r = ease(seg(p, 0.84, 0.97))
      pv.style.opacity = String(r)
      pv.style.transform = `translate(-50%, calc(-50% + ${lerp(110, 0, r)}px))`
      pv.style.pointerEvents = r > 0.9 ? 'auto' : 'none'

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const L = data.levels
  const sab = byId('S004')!
  const high = students.filter(s => s.level === 'Высокий').slice(0, 3)

  return (
    <div className="landing">
      <a className="skip" href="#main">К содержимому</a>
      <header className="l-header">
        <Link to="/" className="l-brand"><span className="l-mark">LA</span>LA·Прогноз</Link>
        <nav className="l-nav" aria-label="Разделы">
          <a href="#how">Как это работает</a><a href="#journal">Журнал</a><a href="#ethics">Данные и этика</a>
        </nav>
        <Link to="/app" className="l-cta">Открыть дашборд</Link>
      </header>

      <main id="main" tabIndex={-1}>
        <div ref={stageRef} className="stage">
          <div className="stage-sticky">
            <div className="dots" aria-hidden="true">
              {students.map((s, i) => <span key={s.id} ref={el => { dotsRef.current[i] = el }} className="dot" />)}
            </div>

            <div ref={heroRef} className="hero">
              <p className="eyebrow">Learning Analytics · ОП «Информатика»</p>
              <h1>Прогнозирование учебных достижений будущих педагогов информатики</h1>
              <p className="hero-sub">Система на основе Learning Analytics: для 150 студентов показывает прогноз итоговых оценок и риск FX уже на 8-й неделе и помогает выбрать меры поддержки.</p>
              <Link to="/app" className="hero-cta">Открыть дашборд</Link>
            </div>

            <div ref={captionRef} className="caption">Неделя 8. Модель разложила 150 студентов по риску FX/F</div>
            <div ref={labelsRef} className="labels" aria-hidden="true">
              <span><b>{L['Низкий']}</b> низкий риск</span>
              <span><b>{L['Средний']}</b> средний</span>
              <span><b>{L['Высокий']}</b> высокий</span>
            </div>

            <p ref={paraRef} className="para">
              {PARAGRAPH.split(' ').map((w, k) => <span key={k} ref={el => { wordsRef.current[k] = el }}>{w} </span>)}
            </p>

            <div ref={focusRef} className="caption focus">{L['Высокий']} студентам помощь нужна уже сейчас</div>

            <div ref={previewRef} className="preview">
              <h2 className="pv-title">Всё это — на одном экране преподавателя</h2>
              <div className="pv-card">
              <div className="pv-top"><span className="l-mark sm">LA</span><b>Дашборд</b><span className="pv-sub">неделя 8 из 15</span></div>
              <div className="pv-kpis">
                <div><span>Студентов</span><b>{data.n}</b></div>
                <div><span>Высокий риск</span><b className="red">{L['Высокий']}</b></div>
                <div><span>Средний прогноз</span><b>{num(data.forecastMean)}</b></div>
                <div><span>Ошибка модели</span><b>±{num(data.metrics.model.MAE)}</b></div>
              </div>
              <div className="pv-list">
                {high.map(s => (
                  <div key={s.id}><span>{s.name}</span><span className="muted">{s.group}</span><span>прогноз {num(s.forecast)}</span><span className="red">{s.risk >= 0.995 ? '>99%' : Math.round(s.risk * 100) + '%'}</span></div>
                ))}
              </div>
              <Link to="/app" className="hero-cta pv-cta">Открыть дашборд</Link>
              </div>
            </div>
          </div>
        </div>

        <section id="how" className="how">
          <h2>Четыре вопроса, на которые отвечает система</h2>
          <p className="how-sub">На примере одной студентки из 150</p>
          <div className="how-grid">
            <article><span className="q">Описание</span><h3>Что происходит</h3><p className="ex"><b>{num(weeklyMean(students)[7])}</b>средний текущий балл 150 студентов на 8-й неделе</p></article>
            <article><span className="q">Диагностика</span><h3>Почему</h3><p className="ex"><b>−{num(Math.abs(sab.factors[0].v))}</b>балла к прогнозу Исаевой С. даёт низкий РК1 — главный фактор</p></article>
            <article><span className="q">Прогноз</span><h3>Что будет</h3><p className="ex"><b>{num(sab.forecast)} · {letter(sab.forecast)}</b>итоговый прогноз и риск FX/F {pct(sab.risk)}</p></article>
            <article><span className="q">Решение</span><h3>Что делать</h3><p className="ex"><b>{num(sab.wf)}</b>прогноз, если посещать занятия, сдавать задания вовремя и заниматься в LMS</p></article>
          </div>
        </section>

        <section id="journal" className="how journal">
          <h2>Электронный журнал внутри системы</h2>
          <p>В систему встроен электронный журнал. Оценки, посещаемость и выполнение лабораторных сохраняются при вводе. На их основе автоматически обновляются показатели и прогноз учебных достижений студентов.</p>
          <Link to="/app/journal" className="hero-cta">Открыть журнал</Link>
        </section>

        <section id="ethics" className="how ethics">
          <h2>Прогноз подсказывает, решает человек</h2>
          <p>Данные хранятся на сервере вуза и обезличиваются для обучения модели (Закон РК «О персональных данных и их защите»). Студент видит свой прогноз в поддерживающей форме, без ярлыка «группа риска».</p>
        </section>
      </main>
      <footer className="l-footer">© 2026 LA·Прогноз · учебный проект · демонстрационные данные</footer>
    </div>
  )
}
