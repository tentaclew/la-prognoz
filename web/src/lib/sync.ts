/*
  Синхронизация журнала.
  · Без сервера: изменения расходятся по вкладкам этого браузера мгновенно (BroadcastChannel + событие storage).
  · С сервером (api/main.py: FastAPI + SQLite + WebSocket): каждая ячейка сохраняется в общей базе,
    а сервер рассылает изменение всем подключённым преподавателям — они видят его сразу.
*/
import { useEffect, useState } from 'react'
import { getEdits, putEdit, replaceEdits, type Edit } from './attendance'

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('la-sync') : null
const fire = () => window.dispatchEvent(new Event('la-change'))
channel?.addEventListener('message', fire)
window.addEventListener('storage', fire)

/** Сообщить всем экранам и вкладкам, что данные изменились */
export function notify() { fire(); channel?.postMessage('change') }

/** Номер версии данных: компонент перерисовывается при любом изменении журнала, отметок или мер */
export function useLiveVersion() {
  const [v, setV] = useState(0)
  useEffect(() => { const f = () => setV(x => x + 1); window.addEventListener('la-change', f); return () => window.removeEventListener('la-change', f) }, [])
  return v
}

// ---------- сервер ----------
export type ServerState = 'local' | 'connecting' | 'online' | 'offline'
const LS_API = 'la.api'
let ws: WebSocket | null = null
let state: ServerState = 'local'
const listeners = new Set<(s: ServerState) => void>()
const setState = (s: ServerState) => { state = s; listeners.forEach(f => f(s)) }

export const apiUrl = () => { try { return localStorage.getItem(LS_API) } catch { return null } }

export function useServerState() {
  const [s, set] = useState(state)
  useEffect(() => { listeners.add(set); return () => { listeners.delete(set) } }, [])
  return s
}

/** Подключиться к серверу журнала, например http://localhost:8000; пустая строка — работать локально */
export async function connect(url: string) {
  ws?.close(); ws = null
  const clean = url.trim().replace(/\/$/, '')
  try { if (clean) localStorage.setItem(LS_API, clean); else localStorage.removeItem(LS_API) } catch { /* без сохранения */ }
  if (!clean) { setState('local'); return }
  setState('connecting')
  try {
    const res = await fetch(`${clean}/api/journal`)
    if (!res.ok) throw new Error(String(res.status))
    const server: Record<string, Edit> = await res.json()
    // локальные правки, сделанные без сервера, отправляем, серверные — принимаем
    const local = getEdits()
    for (const [k, v] of Object.entries(local)) if (!server[k] || (v.at ?? 0) > (server[k].at ?? 0)) await send(clean, k, v)
    replaceEdits({ ...local, ...server }); notify()
    ws = new WebSocket(clean.replace(/^http/, 'ws') + '/ws')
    ws.onopen = () => setState('online')
    ws.onclose = () => { if (apiUrl() === clean) setState('offline') }
    ws.onmessage = e => {
      const msg = JSON.parse(e.data) as { key: string; value: Edit }
      replaceEdits({ ...getEdits(), [msg.key]: msg.value }); notify()
    }
  } catch { setState('offline') }
}

async function send(base: string, key: string, value: Edit) {
  await fetch(`${base}/api/journal`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value }) })
}

/** Сохранить ячейку журнала: локально сразу, на сервер — если он подключён. Возвращает признак успеха */
export async function saveCell(key: string, patch: Edit): Promise<boolean> {
  const value = putEdit(key, patch); notify()
  const base = apiUrl()
  if (!base || state !== 'online') return true
  try { await send(base, key, value); return true } catch { setState('offline'); return false }
}

// при загрузке страницы восстанавливаем подключение, если сервер был указан
const saved = apiUrl()
if (saved) void connect(saved)
