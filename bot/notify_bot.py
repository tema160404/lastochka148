#!/usr/bin/env python3
"""
Ласточка — личный Telegram-бот для уведомлений/автоматизации.

Что он делает:
  1) Long-polling: отвечает на /start, /id и /ping, присылает твой chat_id.
  2) Локальный HTTP-эндпоинт POST /notify — твой СОБСТВЕННЫЙ сервер или скрипт
     может прислать сюда текст (например, код, выданный твоим тестовым
     бэкендом), и бот перешлёт его тебе в Telegram.

Чего он НЕ делает: он не читает и не может читать коды входа других
пользователей Telegram. Он шлёт сообщения только в те chat_id, которые ты
сам авторизовал в ALLOWED_CHAT_IDS. Не используй его для сбора чужих кодов.

Зависимости: только стандартная библиотека Python 3.9+.

Переменные окружения:
  BOT_TOKEN         — токен от @BotFather (обязательно)
  ALLOWED_CHAT_IDS  — через запятую, кому можно слать (например "12345,67890")
  NOTIFY_SECRET     — секрет для эндпоинта /notify (обязательно для HTTP)
  NOTIFY_HOST       — адрес локального эндпоинта (по умолчанию 127.0.0.1)
  NOTIFY_PORT       — порт (по умолчанию 8787)
"""

import json
import os
import sys
import threading
import time
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API = "https://api.telegram.org/bot{token}/{method}"

BOT_TOKEN = os.environ.get("BOT_TOKEN", "").strip()
NOTIFY_SECRET = os.environ.get("NOTIFY_SECRET", "").strip()
NOTIFY_HOST = os.environ.get("NOTIFY_HOST", "127.0.0.1").strip()
NOTIFY_PORT = int(os.environ.get("NOTIFY_PORT", "8787"))
ALLOWED_CHAT_IDS = {
    c.strip() for c in os.environ.get("ALLOWED_CHAT_IDS", "").split(",") if c.strip()
}


def api_call(method, **params):
    """Вызов Bot API. Возвращает dict ответа Telegram."""
    url = API.format(token=BOT_TOKEN, method=method)
    data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(url, data=data)
    with urllib.request.urlopen(req, timeout=65) as resp:
        return json.loads(resp.read().decode())


def send_message(chat_id, text):
    return api_call("sendMessage", chat_id=chat_id, text=text)


def is_allowed(chat_id):
    # Если список пуст — отвечаем всем (режим первичной настройки, чтобы узнать
    # свой chat_id). Как только заполнишь ALLOWED_CHAT_IDS, доступ сузится.
    if not ALLOWED_CHAT_IDS:
        return True
    return str(chat_id) in ALLOWED_CHAT_IDS


# ---------------------------------------------------------------- long polling


def handle_update(update):
    msg = update.get("message") or update.get("edited_message")
    if not msg:
        return
    chat = msg.get("chat", {})
    chat_id = chat.get("id")
    text = (msg.get("text") or "").strip()

    if not is_allowed(chat_id):
        send_message(chat_id, "Этот бот приватный. Твой chat_id: {}".format(chat_id))
        return

    if text.startswith("/start") or text.startswith("/id"):
        send_message(
            chat_id,
            "Привет! Твой chat_id: {}\n"
            "Добавь его в ALLOWED_CHAT_IDS, чтобы получать уведомления.".format(chat_id),
        )
    elif text.startswith("/ping"):
        send_message(chat_id, "pong")
    else:
        send_message(chat_id, "Принято. (Команды: /id, /ping)")


def poll_loop():
    offset = 0
    print("[bot] long-polling запущен", flush=True)
    while True:
        try:
            resp = api_call("getUpdates", offset=offset, timeout=50)
            if not resp.get("ok"):
                print("[bot] getUpdates error:", resp, flush=True)
                time.sleep(3)
                continue
            for upd in resp.get("result", []):
                offset = upd["update_id"] + 1
                try:
                    handle_update(upd)
                except Exception as e:  # noqa: BLE001
                    print("[bot] handle_update error:", e, flush=True)
        except Exception as e:  # noqa: BLE001
            print("[bot] poll error:", e, flush=True)
            time.sleep(3)


# ------------------------------------------------------------- notify endpoint


class NotifyHandler(BaseHTTPRequestHandler):
    def _reply(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.rstrip("/") != "/notify":
            self._reply(404, {"ok": False, "error": "not found"})
            return
        if not NOTIFY_SECRET or self.headers.get("X-Secret", "") != NOTIFY_SECRET:
            self._reply(401, {"ok": False, "error": "bad secret"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length).decode() or "{}")
        except Exception:  # noqa: BLE001
            self._reply(400, {"ok": False, "error": "bad json"})
            return

        text = str(payload.get("text", "")).strip()
        if not text:
            self._reply(400, {"ok": False, "error": "empty text"})
            return

        targets = payload.get("chat_id")
        targets = [str(targets)] if targets else list(ALLOWED_CHAT_IDS)
        if not targets:
            self._reply(400, {"ok": False, "error": "no target chat_id"})
            return

        sent = []
        for cid in targets:
            if not is_allowed(cid):
                continue
            r = send_message(cid, text)
            sent.append({"chat_id": cid, "ok": r.get("ok", False)})
        self._reply(200, {"ok": True, "sent": sent})

    def log_message(self, *a):  # тише в консоли
        pass


def run_notify_server():
    srv = ThreadingHTTPServer((NOTIFY_HOST, NOTIFY_PORT), NotifyHandler)
    print("[bot] /notify слушает http://{}:{}".format(NOTIFY_HOST, NOTIFY_PORT), flush=True)
    srv.serve_forever()


# --------------------------------------------------------------------- main


def main():
    if not BOT_TOKEN:
        sys.exit("BOT_TOKEN не задан. Получи токен у @BotFather и экспортируй его.")

    me = api_call("getMe")
    if not me.get("ok"):
        sys.exit("Токен не принят Telegram: {}".format(me))
    print("[bot] авторизован как @{}".format(me["result"].get("username")), flush=True)

    if NOTIFY_SECRET:
        threading.Thread(target=run_notify_server, daemon=True).start()
    else:
        print("[bot] NOTIFY_SECRET не задан — HTTP-эндпоинт /notify выключен", flush=True)

    poll_loop()


if __name__ == "__main__":
    main()
