"""
Сервер электронного журнала LA·Прогноз.

· Общая база (SQLite, файл api/journal.db): каждая ячейка журнала — студент × занятие —
  хранит посещение, оценку и лабораторную, кто и когда её изменил.
· REST: GET /api/journal — все ячейки; PUT /api/journal — сохранить одну ячейку.
· WebSocket /ws: после сохранения сервер рассылает изменение всем подключённым преподавателям,
  поэтому у другого преподавателя оно появляется сразу, без обновления страницы.

Запуск (из папки проекта):
    source api/.venv/bin/activate
    uvicorn api.main:app --host 0.0.0.0 --port 8000
Затем на сайте: «Электронный журнал» → «Сервер» → http://localhost:8000
(для других компьютеров в той же сети — http://<IP этого компьютера>:8000).
"""
import json
import sqlite3
import time
from pathlib import Path

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DB = Path(__file__).with_name("journal.db")

app = FastAPI(title="LA·Прогноз — журнал")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def private_network(request: Request, call_next):
    # Chrome спрашивает разрешение, когда публичный сайт (GitHub Pages) обращается к localhost
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network"):
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


def db():
    con = sqlite3.connect(DB)
    con.execute("CREATE TABLE IF NOT EXISTS journal (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at REAL NOT NULL)")
    return con


class Cell(BaseModel):
    key: str     # «группа|дисциплина|занятие|студент»
    value: dict  # {"att": "present|late|absent", "grade": 0–100 | null, "lab": "done|late|none", "at": ms, "by": "..."}


class Hub:
    def __init__(self):
        self.clients: list[WebSocket] = []

    async def join(self, ws: WebSocket):
        await ws.accept()
        self.clients.append(ws)

    def leave(self, ws: WebSocket):
        if ws in self.clients:
            self.clients.remove(ws)

    async def broadcast(self, message: str):
        for ws in list(self.clients):
            try:
                await ws.send_text(message)
            except Exception:
                self.leave(ws)


hub = Hub()


@app.get("/api/health")
def health():
    return {"ok": True, "clients": len(hub.clients)}


@app.get("/api/journal")
def get_journal():
    with db() as con:
        return {k: json.loads(v) for k, v in con.execute("SELECT key, value FROM journal")}


@app.put("/api/journal")
async def put_cell(cell: Cell):
    with db() as con:
        con.execute("INSERT INTO journal(key, value, updated_at) VALUES(?, ?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
                    (cell.key, json.dumps(cell.value, ensure_ascii=False), time.time()))
    await hub.broadcast(json.dumps({"key": cell.key, "value": cell.value}, ensure_ascii=False))
    return {"saved": True}


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket):
    await hub.join(ws)
    try:
        while True:
            await ws.receive_text()  # клиенты только слушают; держим соединение открытым
    except WebSocketDisconnect:
        hub.leave(ws)
