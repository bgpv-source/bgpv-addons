"""BGPV уведомления: съобщения към приложението bgpv, само през нашата връзка.

Работи сам, без другите модули на BGPV:
- следи сам важните сензори (мрежа, батерия, генератор, изключен контролер);
- ако има други модули, слуша и техните събития `bgpv_event`
  {key, level, title, text}; ако ги няма, нищо не липсва.

Три канала по важност: info (информативни), important (важни), critical (критични).
Всеки телефон избира сам за всеки канал: sound (със звук), silent (тихо) или off
(контролерът не му праща нищо от канала). Администраторът не ограничава каналите.

Телефонът чака съобщения с дълго питане: GET /api/bgpv_uvedomi/wait?dev=…&since=…
(до 50 s отговор, щом има нещо ново). Нищо не минава през външни услуги.
Пази се в /config/bgpv_uvedomi.json.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import time

import voluptuous as vol
from aiohttp import web

from homeassistant.components import websocket_api
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from datetime import timedelta

_LOGGER = logging.getLogger(__name__)

DOMAIN = "bgpv_uvedomi"
VERSION = "0.1.0"
FILE = "bgpv_uvedomi.json"
LEVELS = ("info", "important", "critical")
MODES = ("sound", "silent", "off")
DEFAULT = {"info": "silent", "important": "sound", "critical": "sound"}
KEEP = 300                       # последните съобщения
KEEP_S = 7 * 24 * 3600           # и не по-стари от седмица
SAME_S = 600                     # същото съобщение не се повтаря 10 min
WAIT_MAX = 55

# Какво следи модулът сам (ако го има на контролера)
GRID = "binary_sensor.deye_grid"
SOC = "sensor.deye_battery"
GEN = "binary_sensor.generator_running"


class Uvedomi:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.data: dict = {"devices": {}, "log": [], "next": 1, "alive": 0}
        self.new = asyncio.Event()
        self.flags: dict[str, bool] = {}
        self._dirty = False

    # ---------- пазене ----------
    def _load(self) -> None:
        p = self.hass.config.path(FILE)
        if os.path.exists(p):
            with open(p, encoding="utf-8") as f:
                self.data.update(json.load(f))

    def _save(self) -> None:
        p = self.hass.config.path(FILE)
        with open(p + ".tmp", "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False)
        os.replace(p + ".tmp", p)

    async def save(self) -> None:
        self._dirty = False
        await self.hass.async_add_executor_job(self._save)

    # ---------- съобщения ----------
    @callback
    def add(self, level: str, title: str, text: str = "", key: str = "", to: str | None = None) -> dict | None:
        if level not in LEVELS:
            level = "info"
        now = time.time()
        # същото като последното със същия ключ преди по-малко от 10 min → не се повтаря
        # (авария → възстановена → авария се праща винаги)
        last = next((m for m in reversed(self.data["log"]) if m.get("key") == key and m.get("to") == to), None)
        if key and last and last["title"] == title and now - last["ts"] < SAME_S:
            return None
        m = {"id": self.data["next"], "ts": round(now), "level": level, "title": title[:80], "text": text[:300], "key": key}
        if to:
            m["to"] = to
        self.data["next"] += 1
        log = [x for x in self.data["log"] if now - x["ts"] < KEEP_S] + [m]
        self.data["log"] = log[-KEEP:]
        self._dirty = True
        self.new.set()
        self.new = asyncio.Event()
        _LOGGER.info("BGPV уведомления: [%s] %s", level, title)
        return m

    def prefs(self, dev: str) -> dict:
        return {**DEFAULT, **self.data["devices"].get(dev, {}).get("prefs", {})}

    def for_dev(self, dev: str, since: int) -> list[dict]:
        p = self.prefs(dev)
        out = []
        for m in self.data["log"]:
            if m["id"] <= since or (m.get("to") and m["to"] != dev) or p[m["level"]] == "off":
                continue
            out.append({**m, "mode": p[m["level"]]})
        return out

    def device(self, dev: str, user) -> dict | None:
        """Телефонът се записва при първото питане. Чужд телефон (друг потребител) не може да се ползва."""
        d = self.data["devices"].get(dev)
        if d is None:
            d = self.data["devices"][dev] = {"user": user.id, "name": user.name, "prefs": dict(DEFAULT)}
            self._dirty = True
        elif d["user"] != user.id and not user.is_admin:
            return None
        d["seen"] = round(time.time())
        return d

    # ---------- какво следи сам ----------
    def num(self, eid: str) -> float | None:
        s = self.hass.states.get(eid)
        try:
            return float(s.state) if s else None
        except ValueError:
            return None

    @callback
    def check(self, first: bool = False) -> None:
        st = self.hass.states
        g = st.get(GRID)
        if g and g.state in ("on", "off"):
            off = g.state == "off"
            if self.flags.get("grid_off") != off:
                was = self.flags.get("grid_off")
                self.flags["grid_off"] = off
                if not first and was is not None:
                    soc = self.num(SOC)
                    tail = f" Батерията е на {soc:.0f} %." if soc is not None else ""
                    if off:
                        self.add("critical", "Авария на мрежата", "Къщата е на батерията." + tail, "grid")
                    else:
                        self.add("critical", "Мрежата е възстановена", "Токът от мрежата е пак наличен." + tail, "grid")
        soc = self.num(SOC)
        if soc is not None:
            for k, lo, hi, lvl, title in (("soc30", 30, 35, "important", "Батерията е под 30 %"),
                                          ("soc15", 15, 20, "critical", "Батерията е под 15 % без мрежа")):
                need_off = k == "soc15"
                cond = soc < lo and (not need_off or self.flags.get("grid_off"))
                if cond and not self.flags.get(k):
                    self.flags[k] = True
                    if not first:
                        self.add(lvl, title, f"Остават {soc:.0f} %.", k)
                elif soc >= hi and self.flags.get(k):
                    self.flags[k] = False
        gen = st.get(GEN)
        if gen and gen.state in ("on", "off"):
            on = gen.state == "on"
            if self.flags.get("gen") != on:
                was = self.flags.get("gen")
                self.flags["gen"] = on
                if not first and was is not None:
                    if on:
                        self.add("critical", "Генераторът тръгна", "Работи на генератора.", "gen")
                    else:
                        self.add("info", "Генераторът спря", "", "gen")

    async def start(self) -> None:
        await self.hass.async_add_executor_job(self._load)
        last = self.data.get("alive") or 0
        gap = time.time() - last
        if last and gap > 300:
            mins = int(gap // 60)
            took = f"{mins} мин" if mins < 120 else f"{mins // 60} ч"
            self.add("important", "Контролерът беше изключен", f"Не е работил около {took}. Сега е пак наред.", "boot")
        self.check(first=True)
        @callback
        def _changed(_e) -> None:
            self.check()
        async_track_state_change_event(self.hass, [GRID, SOC, GEN], _changed)
        self.hass.bus.async_listen("bgpv_event", self._event)
        async_track_time_interval(self.hass, self._alive, timedelta(seconds=60))
        await self._alive()

    @callback
    def _event(self, ev: Event) -> None:
        d = ev.data
        if d.get("title"):
            self.add(str(d.get("level", "info")), str(d["title"]), str(d.get("text", "")), str(d.get("key", d.get("source", ""))))

    async def _alive(self, _now=None) -> None:
        self.data["alive"] = round(time.time())
        await self.save()


def _u(hass) -> Uvedomi:
    return hass.data[DOMAIN]


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    u = hass.data[DOMAIN] = Uvedomi(hass)

    async def _go(_e=None):
        await u.start()
        _LOGGER.info("BGPV уведомления %s: %d телефона", VERSION, len(u.data["devices"]))

    if hass.is_running:
        await _go()
    else:
        hass.bus.async_listen_once("homeassistant_started", _go)
    hass.http.register_view(WaitView())
    for cmd in (ws_prefs, ws_history, ws_test, ws_send, ws_devices):
        websocket_api.async_register_command(hass, cmd)

    async def send(call):
        u.add(call.data.get("level", "info"), call.data["title"], call.data.get("text", ""), "service")
    hass.services.async_register(DOMAIN, "send", send, vol.Schema({
        vol.Required("title"): str, vol.Optional("text", default=""): str, vol.Optional("level", default="info"): vol.In(LEVELS)}))
    return True


class WaitView(HomeAssistantView):
    """Дълго питане от телефона: връща новите съобщения или празно след до 50 s."""
    url = "/api/bgpv_uvedomi/wait"
    name = "api:bgpv_uvedomi:wait"
    requires_auth = True

    async def get(self, request: web.Request) -> web.Response:
        from homeassistant.helpers.http import KEY_HASS
        hass = request.app[KEY_HASS]
        u = _u(hass)
        dev = request.query.get("dev", "")[:64]
        if not dev:
            return self.json_message("dev is required", 400)
        d = u.device(dev, request["hass_user"])
        if d is None:
            return self.json_message("чужд телефон", 403)
        try:
            since = int(request.query.get("since", "-1"))
            wait = max(0, min(WAIT_MAX, int(request.query.get("t", "50"))))
        except ValueError:
            return self.json_message("since/t", 400)
        if since < 0:     # първо питане: само докъде сме стигнали
            return self.json({"last": u.data["next"] - 1, "messages": [], "prefs": u.prefs(dev), "version": VERSION})
        end = time.monotonic() + wait
        while True:
            msgs = u.for_dev(dev, since)
            left = end - time.monotonic()
            if msgs or left <= 0:
                break
            try:
                await asyncio.wait_for(u.new.wait(), timeout=left)
            except asyncio.TimeoutError:
                pass
        if u._dirty:
            await u.save()
        return self.json({"last": u.data["next"] - 1, "messages": msgs, "prefs": u.prefs(dev), "version": VERSION})


# ---------- WebSocket ----------
@websocket_api.websocket_command({vol.Required("type"): "bgpv_uvedomi/prefs", vol.Required("dev"): str, vol.Optional("prefs"): dict})
@websocket_api.async_response
async def ws_prefs(hass, connection, msg):
    """Изборът на телефона за трите канала (всеки потребител за своя телефон)."""
    u = _u(hass)
    d = u.device(msg["dev"][:64], connection.user)
    if d is None:
        connection.send_error(msg["id"], "unauthorized", "чужд телефон")
        return
    for k, v in (msg.get("prefs") or {}).items():
        if k in LEVELS and v in MODES:
            d.setdefault("prefs", dict(DEFAULT))[k] = v
    await u.save()
    connection.send_result(msg["id"], {"prefs": u.prefs(msg["dev"]), "version": VERSION})


@websocket_api.websocket_command({vol.Required("type"): "bgpv_uvedomi/history", vol.Required("dev"): str})
@callback
def ws_history(hass, connection, msg):
    """Последните съобщения за този телефон (без изключените канали)."""
    u = _u(hass)
    if u.device(msg["dev"][:64], connection.user) is None:
        connection.send_error(msg["id"], "unauthorized", "чужд телефон")
        return
    connection.send_result(msg["id"], {"messages": u.for_dev(msg["dev"], 0)[-50:]})


@websocket_api.websocket_command({vol.Required("type"): "bgpv_uvedomi/test", vol.Required("dev"): str, vol.Required("level"): vol.In(LEVELS)})
@websocket_api.async_response
async def ws_test(hass, connection, msg):
    """Пробно съобщение само до този телефон."""
    u = _u(hass)
    if u.device(msg["dev"][:64], connection.user) is None:
        connection.send_error(msg["id"], "unauthorized", "чужд телефон")
        return
    names = {"info": "информативно", "important": "важно", "critical": "критично"}
    u.data["log"] = [m for m in u.data["log"] if not (m.get("key") == "test" and m.get("to") == msg["dev"] and m["level"] == msg["level"])]
    m = u.add(msg["level"], f"Пробно {names[msg['level']]} съобщение", "Така ще изглеждат съобщенията от този канал.", "test", to=msg["dev"])
    await u.save()
    connection.send_result(msg["id"], {"id": m["id"] if m else None})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_uvedomi/send", vol.Required("title"): str,
                                  vol.Optional("text", default=""): str, vol.Optional("level", default="info"): vol.In(LEVELS)})
@websocket_api.async_response
async def ws_send(hass, connection, msg):
    """Съобщение до всички телефони (само администратор)."""
    u = _u(hass)
    m = u.add(msg["level"], msg["title"], msg["text"], "admin")
    await u.save()
    connection.send_result(msg["id"], {"id": m["id"] if m else None})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_uvedomi/devices"})
@callback
def ws_devices(hass, connection, msg):
    """Записаните телефони и изборът им (само администратор, само за преглед)."""
    u = _u(hass)
    connection.send_result(msg["id"], {"version": VERSION, "devices": u.data["devices"], "last": u.data["next"] - 1})
