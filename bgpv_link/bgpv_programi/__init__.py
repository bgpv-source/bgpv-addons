"""BGPV програми: програма за всеки уред и правата на клиента към него.

Всичко се смята в самия контролер на всеки 5 s, затова уредите продължават по
последната избрана програма и без нашата мрежа, и без телефон.

- Уредите се намират сами (батерия/инвертор Deye, зарядна SMA, климатици,
  прахосмукачки, контакти и реле Shelly/Tuya/Sonoff/ESPHome, генератор).
  Нов уред тръгва с програма „Ръчно“: програмата не го пипа, докато
  администраторът не избере друга.
- Програмата пише в уреда само когато желаното състояние се смени. Ако някой
  промени уреда на ръка, програмата не го връща, докато не реши нещо ново.
- Пазач на мрежата: над лимита не се пуска нищо ново, а включеното от
  програмите се сваля (контакти → бойлер → климатици → колата).
- Права на клиента за всеки уред: hide (скрит), view (само вижда), control
  (сменя програмата). Проверява ги контролерът, не приложението.

Настройките са в /config/bgpv_programi.json. Слага се от добавката „BGPV връзка“.
"""
from __future__ import annotations

import json
import logging
import os
import re
from datetime import datetime, timedelta

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

_LOGGER = logging.getLogger(__name__)

DOMAIN = "bgpv_programi"
VERSION = "0.6.0"
FILE = "bgpv_programi.json"
TICK = timedelta(seconds=5)
NEVER = {"switch.xt_box_switch_0", "switch.xt_box_switch_1"}   # XT-BOX: никога
RIGHTS = ("hide", "view", "control")
MANUAL = ("manual", "Ръчно", "Програмата не го пипа.")

# Програми за всеки вид уред: (ключ, име, обяснение с {параметри})
PROGRAMS: dict[str, list[tuple[str, str, str]]] = {
    "battery": [
        ("night", "Нощно зареждане", "{night_from}–{night_to} пълни от мрежата до {night_soc} %, денем само от слънцето."),
        ("save", "Пази батерията", "Не слиза под {save_soc} %: остатъкът е резерв за авария."),
        ("inv", "По програмите в инвертора", "Нищо не се пипа, важат часовете 1–6 в инвертора."),
    ],
    "ev": [
        ("tomorrow", "За утре", "Денем от слънцето и батерията (над {batt_low} %), нощем от мрежата."),
        ("night", "Нощно зареждане", "Чака {night_from} и зарежда до {night_to} с колкото позволява къщата."),
        ("now", "Веднага", "Зарежда веднага, но отстъпва, ако къщата доближи лимита."),
        ("stop", "СТОП", "Спира зареждането."),
        MANUAL,
    ],
    "climate": [
        ("comfort", "Комфорт", "Държи {t_comfort} °C."),
        ("sun", "От излишък", "При слънце догрява до {t_sun} °C, иначе държи {t_low} °C."),
        ("frost", "Пази от замръзване", "Държи {t_frost} °C."),
        ("off", "Изключен", ""),
        MANUAL,
    ],
    "boiler": [
        ("sun", "От излишък", "Грее, когато слънцето дава над {sun_on} W повече от къщата, или батерията е над {soc_full} %. Ако водата падне под {min_t} °C, догрява на нощен ток."),
        ("night", "Нощен ток", "Грее {night_from}–{night_to}."),
        ("always", "Винаги", "Винаги включен, термостатът му държи водата."),
        ("off", "Изключен", ""),
        MANUAL,
    ],
    "vacuum": [
        ("daily", "Всеки ден в {time}", "Тръгва сама и се връща в базата."),
        MANUAL,
    ],
    "plug": [
        ("sun", "От излишък", "Включва се при излишък над {sun_on} W."),
        ("always", "Винаги включен", ""),
        ("off", "Изключен", ""),
        MANUAL,
    ],
    "light": [
        ("dusk", "Залез → {off}", "Свети от залез до {off}."),
        ("always", "Винаги включена", ""),
        ("off", "Изключена", ""),
        MANUAL,
    ],
    "fridge": [
        ("always", "Винаги включен", "Програмите и пазачът на мрежата не го спират."),
    ],
    "generator": [
        ("auto", "Авто при авария", "Пуска се без мрежа под {start_soc} %, спира над {stop_soc} %."),
        ("off", "Изключен", ""),
        MANUAL,
    ],
}
PARAMS: dict[str, dict] = {
    "site": {"limit_w": 10000, "night_from": "23:00", "night_to": "05:00"},
    "battery": {"night_soc": 40, "save_soc": 50, "day_soc": 20},
    "ev": {"max_a": 32, "min_a": 6, "start_a": 8, "step_a": 2, "batt_allow_w": 3000, "batt_low": 30},
    "climate": {"t_comfort": 22, "t_sun": 24, "t_low": 20, "t_frost": 8, "sun_on": 800},
    "boiler": {"sun_on": 1500, "soc_full": 95, "power": 2000, "min_t": 40},
    "vacuum": {"time": "10:00"},
    "plug": {"sun_on": 500, "power": 100},
    "light": {"off": "23:00"},
    "fridge": {},
    "generator": {"start_soc": 15, "stop_soc": 60},
}
ICON = {"battery": "bat", "ev": "car", "climate": "ac", "boiler": "boil", "vacuum": "vac",
        "plug": "plug", "light": "lamp", "fridge": "plug", "generator": "gen"}
ORDER = ["battery", "ev", "climate", "boiler", "vacuum", "fridge", "plug", "light", "generator"]
SHED = ["plug", "boiler", "climate", "ev"]   # кой пада пръв при претоварване
HOLD = timedelta(minutes=5)                  # най-малко време вкл./изкл. при излишък

# Общите сензори (Deye през Solarman; симулаторът ползва същите id-та)
SITE = {
    "pv": "sensor.deye_pv_power", "load": "sensor.deye_load_power", "grid": "sensor.deye_grid_power",
    "bat": "sensor.deye_battery_power", "soc": "sensor.deye_battery", "grid_on": "binary_sensor.deye_grid",
}
# Енергийните данни на HA за картите „Енергията сега“ и „Енергията днес“ (Deye)
ENERGY = {
    "grid": ("sensor.deye_today_energy_import", "sensor.deye_today_energy_export", "sensor.deye_grid_power"),
    "solar": ("sensor.deye_today_production", "sensor.deye_pv_power"),
    "battery": ("sensor.deye_today_battery_discharge", "sensor.deye_today_battery_charge", "sensor.deye_battery_power", "sensor.deye_battery"),
    "home": ("sensor.deye_today_load_consumption", "sensor.deye_load_power"),
}
SWITCH_PLATFORMS = {"shelly", "tuya", "sonoff", "esphome", "tasmota", "bgpv_sim"}
SIM_SKIP = re.compile(r"^switch\.(deye_|jk_bms_|smaev_|generator|kola_|bgpv_sim_)")


def _hm(s: str) -> int:
    h, m = str(s).split(":")[:2]
    return int(h) * 60 + int(m)


def _in(now: datetime, a: str, b: str) -> bool:
    cur, x, y = now.hour * 60 + now.minute, _hm(a), _hm(b)
    return x <= cur < y if x <= y else cur >= x or cur < y


class Programi:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.data: dict = {"site": dict(PARAMS["site"]), "devices": []}
        self.rt: dict[str, dict] = {}   # работни данни на уред (не се пазят)
        self.guard = ""
        self._guard_since: datetime | None = None
        self._guard_was = False
        self._unsub = None

    # ---------- файл ----------
    def _load(self) -> None:
        path = self.hass.config.path(FILE)
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
            self.data["site"].update(d.get("site", {}))
            self.data["devices"] = d.get("devices", [])
            if d.get("layout"):
                self.data["layout"] = d["layout"]

    def _save(self) -> None:
        with open(self.hass.config.path(FILE), "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False, indent=2)

    async def save(self) -> None:
        await self.hass.async_add_executor_job(self._save)

    # ---------- уреди ----------
    def dev(self, did: str) -> dict | None:
        return next((d for d in self.data["devices"] if d["id"] == did), None)

    def detect(self) -> list[str]:
        """Добавя уредите, които още ги няма в списъка. Връща новите id-та."""
        hass, have = self.hass, {d["id"] for d in self.data["devices"]}
        ents = er.async_get(hass)
        devs = dr.async_get(hass)
        new: list[dict] = []

        def add(did, kind, name, entities, program=None):
            if did in have or any(e in NEVER for e in entities.values() if isinstance(e, str)):
                return
            have.add(did)
            p = program or ("always" if kind == "fridge" else "manual")
            new.append({"id": did, "kind": kind, "name": name, "entities": entities, "program": p,
                        "right": "view" if kind in ("battery", "fridge") else "hide" if kind == "generator" else "control",
                        "params": dict(PARAMS[kind])})

        def dev_name(entry, fallback):
            if entry and entry.device_id and (d := devs.async_get(entry.device_id)):
                return d.name_by_user or d.name or fallback
            return fallback

        def sibling(entry, domain, dclass):
            if not entry or not entry.device_id:
                return None
            for e in er.async_entries_for_device(ents, entry.device_id):
                if e.domain == domain and (e.device_class or e.original_device_class) == dclass:
                    return e.entity_id
            return None

        st = hass.states
        if st.get("number.deye_program_1_soc") and st.get(SITE["soc"]):
            add("bat", "battery", "Батерия и инвертор", {"soc": SITE["soc"]}, "inv")
        for s in st.async_all("select"):
            m = re.match(r"select\.(.+_)operating_mode_of_charge_session$", s.entity_id)
            if m and not st.get("sensor.ev_charge_status"):   # ev_charge си управлява колата сам
                p = m.group(1)
                add("ev_" + p.rstrip("_"), "ev", "Кола (зарядна)", {
                    "mode": s.entity_id, "limit": f"number.{p}charge_current_limit",
                    "power": f"sensor.{p}charging_station_power", "status": f"sensor.{p}charging_session_status",
                    "car_soc": "sensor.kola_battery" if st.get("sensor.kola_battery") else None})
        for s in st.async_all("climate"):
            e = ents.async_get(s.entity_id)
            add(s.entity_id, "climate", dev_name(e, s.name), {"climate": s.entity_id, "power": sibling(e, "sensor", "power")})
        for s in st.async_all("vacuum"):
            e = ents.async_get(s.entity_id)
            add(s.entity_id, "vacuum", dev_name(e, s.name), {"vacuum": s.entity_id, "battery": sibling(e, "sensor", "battery")})
        for s in st.async_all("switch"):
            e = ents.async_get(s.entity_id)
            if s.entity_id in NEVER or not e or e.platform not in SWITCH_PLATFORMS or SIM_SKIP.match(s.entity_id):
                continue
            name = dev_name(e, s.name)
            low = f"{name} {s.entity_id}".lower()
            kind = ("boiler" if re.search(r"бойлер|bojler|boiler", low) else
                    "fridge" if re.search(r"хладилник|hladilnik|fridge|фризер", low) else
                    "light" if re.search(r"лампа|lampa|lamp|light|осветление", low) else "plug")
            add(s.entity_id, kind, name, {"switch": s.entity_id, "power": sibling(e, "sensor", "power"),
                                          "temp": sibling(e, "sensor", "temperature")})
        if st.get("switch.generator_auto"):
            add("gen", "generator", "Генератор", {"auto": "switch.generator_auto", "manual": "switch.generator",
                                                  "running": "binary_sensor.generator_running", "power": "sensor.generator_power",
                                                  "start": "number.generator_start_soc", "stop": "number.generator_stop_soc"})
        new.sort(key=lambda d: ORDER.index(d["kind"]))
        self.data["devices"] += new
        return [d["id"] for d in new]

    # ---------- енергийните данни на HA ----------
    def energy_prefs(self) -> dict:
        """Източниците и уредите за стандартните енергийни карти на HA."""
        st, ents = self.hass.states, er.async_get(self.hass)
        ok = lambda e: bool(e) and st.get(e) is not None  # noqa: E731
        src: list[dict] = []
        imp, exp, rate = ENERGY["grid"]
        if ok(imp):
            g = {"type": "grid", "stat_energy_from": imp, "stat_energy_to": exp if ok(exp) else None,
                 "stat_cost": None, "entity_energy_price": None, "number_energy_price": None,
                 "stat_compensation": None, "entity_energy_price_export": None, "number_energy_price_export": None,
                 "cost_adjustment_day": 0.0}
            if ok(rate):
                g["stat_rate"] = rate
            src.append(g)
        e, rate = ENERGY["solar"]
        if ok(e):
            src.append({"type": "solar", "stat_energy_from": e, "config_entry_solar_forecast": None, **({"stat_rate": rate} if ok(rate) else {})})
        dis, ch, rate, soc = ENERGY["battery"]
        if ok(dis) and ok(ch):
            b = {"type": "battery", "stat_energy_from": dis, "stat_energy_to": ch}
            if ok(rate):
                b["stat_rate"] = rate
            if ok(soc):
                b["stat_soc"] = soc
            src.append(b)
        e, rate = ENERGY["home"]
        if ok(e):
            src.append({"type": "home", "stat_energy_to": e, **({"stat_rate": rate} if ok(rate) else {})})
        devs: list[dict] = []
        for d in self.data["devices"]:
            pw = d["entities"].get("power")
            if d["kind"] in ("battery", "generator") or not ok(pw):
                continue
            en = None
            if d["kind"] == "ev":
                en = pw.replace("charging_station_power", "charging_station_meter_reading")
            elif (pe := ents.async_get(pw)) and pe.device_id:
                en = next((x.entity_id for x in er.async_entries_for_device(ents, pe.device_id)
                           if x.domain == "sensor" and (x.device_class or x.original_device_class) == "energy"), None)
            if ok(en):
                devs.append({"stat_consumption": en, "stat_rate": pw, "name": d["name"]})
        return {"energy_sources": src, "device_consumption": devs}

    async def energy(self, force: bool = False) -> str:
        """Попълва енергийните данни на HA. Не пипа настройки, правени на ръка, освен с force."""
        try:
            from homeassistant.components.energy.data import async_get_manager
            m = await async_get_manager(self.hass)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("BGPV програми: няма енергийни данни в HA: %s", err)
            return "error"
        cur, site = m.data or {}, self.data["site"]
        if not force and not site.get("energy_auto") and (cur.get("energy_sources") or cur.get("device_consumption")):
            return "manual"
        prefs = self.energy_prefs()
        if not prefs["energy_sources"]:
            return "none"
        sig = json.dumps(prefs, sort_keys=True, ensure_ascii=False)
        if site.get("energy_auto") and site.get("energy_sig") == sig and not force:
            return "same"
        await m.async_update(prefs)
        site["energy_auto"], site["energy_sig"] = True, sig
        await self.save()
        _LOGGER.info("BGPV програми: енергийните данни са настроени (%d източника, %d уреда)",
                     len(prefs["energy_sources"]), len(prefs["device_consumption"]))
        return "set"

    # ---------- четене ----------
    def f(self, eid: str | None, default: float = 0.0) -> float:
        s = self.hass.states.get(eid) if eid else None
        try:
            return float(s.state)
        except (AttributeError, TypeError, ValueError):
            return default

    def s(self, eid: str | None) -> str | None:
        st = self.hass.states.get(eid) if eid else None
        return st.state if st else None

    def now(self) -> datetime:
        """Часовникът на симулатора, ако го има (тече по-бързо), иначе истинският."""
        t = self.s("sensor.bgpv_sim_time")
        if t and (d := dt_util.parse_datetime(t)):
            return dt_util.as_local(d)
        return dt_util.now()

    # ---------- събития (за който слуша, напр. модул „Уведомления“; без него нищо не се случва) ----------
    def event(self, key: str, level: str, title: str, text: str = "") -> None:
        self.hass.bus.async_fire("bgpv_event", {"source": DOMAIN, "key": key, "level": level, "title": title, "text": text})

    # ---------- писане ----------
    async def call(self, domain: str, service: str, eid: str, **data) -> None:
        if eid in NEVER:
            return
        try:
            await self.hass.services.async_call(domain, service, {"entity_id": eid, **data}, blocking=False)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("BGPV програми: %s.%s %s: %s", domain, service, eid, err)

    async def want(self, d: dict, key: str, val, domain: str, service: str, eid: str, **data) -> None:
        """Пише само когато желаното се смени (ръчната промяна остава)."""
        rt = self.rt.setdefault(d["id"], {})
        if rt.get("w_" + key) == val:
            return
        rt["w_" + key] = val
        await self.call(domain, service, eid, **data)

    async def switch(self, d: dict, on: bool) -> None:
        e = d["entities"]["switch"]
        await self.want(d, "sw", on, "switch", "turn_on" if on else "turn_off", e)
        rt = self.rt.setdefault(d["id"], {})
        if rt.get("on") != on:
            rt["on"], rt["since"] = on, self.now()

    def held(self, d: dict) -> bool:
        rt = self.rt.get(d["id"], {})
        return bool(rt.get("since")) and self.now() - rt["since"] < HOLD

    # ---------- цикъл ----------
    async def start(self) -> None:
        await self.hass.async_add_executor_job(self._load)
        if self.detect():
            await self.save()
        await self.energy()
        self._unsub = async_track_time_interval(self.hass, self._tick, TICK)

    def stop(self) -> None:
        if self._unsub:
            self._unsub()

    async def _tick(self, _now=None) -> None:
        try:
            await self.run()
        except Exception:  # noqa: BLE001
            _LOGGER.exception("BGPV програми: грешка в цикъла")

    async def run(self) -> None:
        site, now = self.data["site"], self.now()
        pv, load, grid = self.f(SITE["pv"]), self.f(SITE["load"]), self.f(SITE["grid"])
        soc = self.f(SITE["soc"])
        grid_on = self.s(SITE["grid_on"]) != "off"
        night = _in(now, site["night_from"], site["night_to"])
        limit = float(site["limit_w"])
        free = pv - load                      # излишък след всичко включено
        if soc >= 98:
            free = max(free, 0) + 1000        # пълна батерия: слънцето се реже, има още

        # пазач на мрежата
        over = grid - limit
        if over > 0:
            self._guard_since = now
            self.guard = f"мрежата над лимита {limit / 1000:.1f} kW, свалям товари"
        elif self._guard_since and now - self._guard_since > timedelta(minutes=2) and grid < limit - min(2000.0, limit * 0.2):
            self._guard_since, self.guard = None, ""
        elif self._guard_since:
            self.guard = f"мрежата над лимита {limit / 1000:.1f} kW, чакам да падне"
        room = limit - max(grid, 0)           # колко още може да се вземе от мрежата
        guard = bool(self.guard)
        if guard != self._guard_was:
            self._guard_was = guard
            if guard:
                self.event("guard", "important", "Пазачът на мрежата сваля товари",
                           f"Къщата взема {grid / 1000:.1f} kW от мрежата при лимит {limit / 1000:.1f} kW.")
            else:
                self.event("guard", "info", "Мрежата е под лимита", "Товарите се връщат по програмите си.")

        devices = sorted(self.data["devices"], key=lambda d: ORDER.index(d["kind"]) if d["kind"] in ORDER else 99)
        for d in devices:
            p, k, e = d["program"], d["kind"], d["entities"]
            par = {**PARAMS.get(k, {}), **d["params"]}
            if p == "manual":
                continue
            rt = self.rt.setdefault(d["id"], {})
            if k == "battery":
                await self.battery(d, p, par)
            elif k == "ev":
                own = self.f(e.get("power"))
                amps = 0
                if p == "now" or (p in ("night", "tomorrow") and night):
                    amps = int((room + own) / 230)
                elif p == "tomorrow":
                    allow = float(par["batt_allow_w"]) if soc > float(par["batt_low"]) else 0
                    amps = int((free + own + allow) / 230)
                    if rt.get("amps", 0) >= par["min_a"] and amps < par["min_a"] and free + own + allow > par["min_a"] * 230 * 0.7:
                        amps = par["min_a"]       # не спира за малко облаче
                if not grid_on:
                    amps = 0
                amps = min(int(par["max_a"]), amps)
                if amps < par["min_a"]:
                    amps = 0
                cur = rt.get("amps", 0)
                if cur == 0 and amps:             # тръгва от start_a, само ако има място за него + 1 A
                    amps = par["start_a"] if amps >= par["start_a"] + 1 and not guard else 0
                elif amps > cur:                  # нагоре по step_a
                    amps = min(amps, cur + par["step_a"])
                rt["amps"] = amps
                if bool(amps) != bool(cur):
                    cs = e.get("car_soc")
                    tail = f" Колата е на {self.f(cs):.0f} %." if cs and self.hass.states.get(cs) else ""
                    if amps:
                        self.event("ev", "info", "Колата започна да зарежда", f"{d['name']}: {amps} A.{tail}")
                    else:
                        self.event("ev", "info", "Колата спря да зарежда", f"{d['name']}.{tail}")
                if amps:
                    await self.want(d, "lim", amps, "number", "set_value", e["limit"], value=amps)
                    await self.want(d, "mode", "boost_charging", "select", "select_option", e["mode"], option="boost_charging")
                else:
                    await self.want(d, "mode", "charge_stop", "select", "select_option", e["mode"], option="charge_stop")
                free -= amps * 230 - own
            elif k == "climate":
                c = e["climate"]
                if p == "off":
                    await self.want(d, "c", "off", "climate", "set_hvac_mode", c, hvac_mode="off")
                    continue
                if p == "sun":
                    hot = rt.get("hot", False)
                    if not self.held(d):
                        hot2 = (free > par["sun_on"] or (hot and free > -300)) and not guard
                        if hot2 != hot:
                            rt["hot"], rt["since"] = hot2, now
                        hot = hot2
                    t = par["t_sun"] if hot else par["t_low"]
                else:
                    t = par["t_comfort"] if p == "comfort" else par["t_frost"]
                await self.want(d, "c", ("heat", t), "climate", "set_temperature", c, hvac_mode="heat", temperature=t)
            elif k in ("boiler", "plug", "light", "fridge"):
                own = self.f(e.get("power"))
                on = rt.get("on", self.s(e["switch"]) == "on")
                if p == "always":
                    want = True
                elif p == "off":
                    want = False
                elif p == "night":
                    want = night and not guard
                elif p == "dusk":
                    want = self.dark(now) and now.hour * 60 + now.minute < _hm(par["off"]) and now.hour >= 12
                elif p == "sun":
                    want = on
                    if guard:
                        want = False
                    elif not self.held(d):
                        need = float(par["sun_on"])
                        if on:
                            want = free > -300 or (k == "boiler" and soc >= par["soc_full"])
                        else:
                            want = free > need or (k == "boiler" and soc >= par["soc_full"] and free > -100)
                    if k == "boiler" and night and self.water(d) < par.get("min_t", 40):
                        rt["cold"] = True
                    if rt.get("cold"):
                        if not night or self.water(d) >= par.get("min_t", 40) + 5:
                            rt["cold"] = False
                        else:
                            want = True
                else:
                    continue
                if guard and k in SHED and p != "always":
                    want = False
                await self.switch(d, want)
                if want and not on:
                    free -= float(par.get("power", own or 100))
            elif k == "vacuum":
                if p == "daily":
                    t = _hm(par["time"])
                    cur = now.hour * 60 + now.minute
                    day = now.date().isoformat()
                    if t <= cur < t + 30 and rt.get("done") != day and self.s(e["vacuum"]) == "docked":
                        rt["done"] = day
                        await self.call("vacuum", "start", e["vacuum"])
                        self.event("vacuum", "info", "Прахосмукачката тръгна", d["name"])
            elif k == "generator":
                if p == "auto":
                    await self.want(d, "a", True, "switch", "turn_on", e["auto"])
                    for n, key in (("start", "start_soc"), ("stop", "stop_soc")):
                        if e.get(n) and self.f(e[n], -1) != par[key]:
                            await self.want(d, n, par[key], "number", "set_value", e[n], value=par[key])
                else:   # off
                    await self.want(d, "a", False, "switch", "turn_off", e["auto"])
                    await self.want(d, "m", False, "switch", "turn_off", e["manual"])

    def water(self, d: dict) -> float:
        e = d["entities"].get("temp") or ("sensor.bojler_temperatura_voda" if self.hass.states.get("sensor.bojler_temperatura_voda") else None)
        return self.f(e, 99.0)

    def dark(self, now: datetime) -> bool:
        """Слънцето под хоризонта в часа now (за часовника на симулатора също)."""
        try:
            from homeassistant.helpers.sun import get_astral_event_date
            rise = get_astral_event_date(self.hass, "sunrise", now.date())
            fall = get_astral_event_date(self.hass, "sunset", now.date())
            return not (rise and fall and rise <= now <= fall)
        except Exception:  # noqa: BLE001
            return now.hour >= 17 or now.hour < 7

    async def battery(self, d: dict, p: str, par: dict) -> None:
        """Записва часовете 1–6 на инвертора само при смяна на програмата."""
        site = self.data["site"]
        if p == "night":
            plan = [("00:00", par["night_soc"], "Grid"), (site["night_to"], par["day_soc"], "Disabled"),
                    ("10:00", par["day_soc"], "Disabled"), ("14:00", par["day_soc"], "Disabled"),
                    ("18:00", par["day_soc"], "Disabled"), (site["night_from"], par["night_soc"], "Grid")]
        elif p == "save":
            plan = [(None, par["save_soc"], "Disabled")] * 6
        else:
            return
        for i, (t, soc, chg) in enumerate(plan, 1):
            if t:
                await self.want(d, f"t{i}", t, "time", "set_value", f"time.deye_program_{i}_time", time=t + ":00")
            await self.want(d, f"s{i}", soc, "number", "set_value", f"number.deye_program_{i}_soc", value=soc)
            await self.want(d, f"c{i}", chg, "select", "select_option", f"select.deye_program_{i}_charging", option=chg)

    # ---------- какво вижда приложението ----------
    def status(self, d: dict) -> tuple[str, float | None]:
        k, e = d["kind"], d["entities"]
        pw = self.f(e.get("power"), None) if e.get("power") else None
        if k == "battery":
            b = self.f(SITE["bat"])
            return f"{self.f(SITE['soc']):.0f} % · {'разрежда' if b > 50 else 'зарежда' if b < -50 else 'покой'}", abs(b)
        if k == "ev":
            st = self.s(e.get("status"))
            car = f"колата {self.f(e['car_soc']):.0f} % · " if e.get("car_soc") and self.s(e["car_soc"]) not in (None, "unavailable") else ""
            if st == "not_connected":
                return "няма кола", pw
            a = self.rt.get(d["id"], {}).get("amps", 0)
            return car + (f"зарежда {a} A" if (pw or 0) > 50 and a else "зарежда" if (pw or 0) > 50 else "чака"), pw
        if k == "climate":
            st = self.hass.states.get(e["climate"])
            if not st:
                return "няма връзка", pw
            room, tgt = st.attributes.get("current_temperature"), st.attributes.get("temperature")
            txt = f"{room} °C" if room is not None else ""
            return (txt + (" · изключен" if st.state == "off" else f" → {tgt} °C" if tgt is not None else "")).strip(" ·"), pw
        if k == "vacuum":
            st = self.s(e["vacuum"])
            name = {"docked": "в базата", "cleaning": "чисти", "returning": "връща се", "paused": "пауза", "idle": "стои"}.get(st, st or "?")
            return name + (f" · {self.f(e['battery']):.0f} %" if e.get("battery") else ""), None
        if k in ("boiler", "plug", "light", "fridge"):
            on = self.s(e["switch"]) == "on"
            txt = ("свети" if on else "не свети") if k == "light" else ("включен" if on else "изключен")
            if k == "boiler":
                t = self.s(e.get("temp")) if e.get("temp") else None
                if t is None and self.hass.states.get("sensor.bojler_temperatura_voda"):
                    t = self.s("sensor.bojler_temperatura_voda")
                txt = (f"водата {float(t):.0f} °C · " if t not in (None, "unknown", "unavailable") else "") + ("грее" if on and (pw or 0) > 100 else txt)
            return txt, pw
        if k == "generator":
            return ("работи" if self.s(e.get("running")) == "on" else "в покой"), pw
        return "", pw

    def view(self, d: dict, admin: bool) -> dict:
        par = {**self.data["site"], **PARAMS.get(d["kind"], {}), **d["params"]}
        progs = []
        for key, name, text in PROGRAMS[d["kind"]]:
            try:
                progs.append({"id": key, "name": name.format(**par), "text": text.format(**par)})
            except (KeyError, IndexError):
                progs.append({"id": key, "name": name, "text": text})
        txt, pw = self.status(d)
        locked = d["kind"] == "fridge"
        out = {"id": d["id"], "name": d["name"], "kind": d["kind"], "icon": ICON.get(d["kind"], "plug"),
               "program": d["program"], "programs": progs, "status": txt,
               "power": None if pw is None else round(pw), "locked": locked,
               "can_set": not locked and (admin or d["right"] == "control")}
        if admin:
            out.update(right=d["right"], params=d["params"], entities=d["entities"])
        return out


# ---------- WebSocket ----------
def _p(hass) -> Programi:
    return hass.data[DOMAIN]


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    pr = hass.data[DOMAIN] = Programi(hass)

    async def _go(_e=None):
        await pr.start()
        _LOGGER.info("BGPV програми %s: %d уреда", VERSION, len(pr.data["devices"]))

    if hass.is_running:
        await _go()
    else:
        hass.bus.async_listen_once("homeassistant_started", _go)
    for cmd in (ws_list, ws_set, ws_edit, ws_detect, ws_remove, ws_site, ws_energy, ws_layout, ws_layout_set, ws_redaktor):
        websocket_api.async_register_command(hass, cmd)
    await _frontend(hass)
    return True


async def _frontend(hass: HomeAssistant) -> None:
    """Картите на таблото идват с модула: картата на енергията и „BGPV уреди“."""
    try:
        from homeassistant.components.frontend import add_extra_js_url
        from homeassistant.components.http import StaticPathConfig

        www = os.path.join(os.path.dirname(__file__), "www")
        await hass.http.async_register_static_paths([StaticPathConfig("/bgpv_programi", www, False)])
        for f in ("energy-flow-hub.js", "bgpv-devices-card.js", "bgpv-flow-card.js"):
            add_extra_js_url(hass, f"/bgpv_programi/{f}?v={VERSION}")
        _redaktor(hass)
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning("BGPV програми: картите не се заредиха: %s", err)


@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/layout"})
@callback
def ws_layout(hass, connection, msg):
    """Подредбата на общата карта (от „Редактор на карта“). Чете я всеки, който вижда таблото."""
    connection.send_result(msg["id"], {"layout": _p(hass).data.get("layout")})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/layout_set", vol.Required("layout"): dict})
@websocket_api.async_response
async def ws_layout_set(hass, connection, msg):
    """Записва подредбата на общата карта. Само администратор."""
    lay = msg["layout"]
    if not isinstance(lay.get("mods"), dict) or not isinstance(lay.get("lines"), dict) or len(json.dumps(lay)) > 400000:
        connection.send_error(msg["id"], "invalid", "това не е подредба")
        return
    pr = _p(hass)
    pr.data["layout"] = lay
    await pr.save()
    connection.send_result(msg["id"], {"ok": True})


# ---------- „Редактор на карта“ ----------
# Редакторът не идва с модула. Качва се на отделен контролер (тестовия) с bgpv_programi/redaktor
# и само там се появява панелът — за администратора. Празен gz го маха.
RED_FILE = "bgpv_redaktor/karta-redaktor.tpl.html"


def _red_build(hass) -> str | None:
    p = hass.config.path(RED_FILE)
    if not os.path.exists(p):
        return None
    with open(p, encoding="utf-8") as f:
        tpl = f.read()
    with open(os.path.join(os.path.dirname(__file__), "www", "bgpv-flow-card.js"), encoding="utf-8") as f:
        card = f.read()
    a = card.index("const DATA = ") + len("const DATA = ")
    b = card.index("const W = 358", a)
    b = card.rindex(";", a, b)
    return tpl.replace("/*DATA*/null", card[a:b])


def _redaktor(hass) -> None:
    """Панелът — само ако редакторът е качен на този контролер."""
    from homeassistant.components import frontend
    from homeassistant.components.http import HomeAssistantView
    from aiohttp import web

    st = hass.data.setdefault(DOMAIN + "_red", {})
    if not st.get("view"):
        class RedaktorView(HomeAssistantView):
            url = "/bgpv_redaktor/karta-redaktor.html"
            name = "bgpv_redaktor"
            requires_auth = False  # отваря се в панел; работи само с входа на администратора в HA

            async def get(self, request):
                html = await hass.async_add_executor_job(_red_build, hass)
                if html is None:
                    return web.Response(status=404)
                return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-store"})

        hass.http.register_view(RedaktorView())
        st["view"] = True
    has = os.path.exists(hass.config.path(RED_FILE))
    if has and not st.get("panel"):
        frontend.async_register_built_in_panel(hass, "iframe", sidebar_title="Редактор на карта", sidebar_icon="mdi:view-dashboard-edit",
                                               frontend_url_path="bgpv-karta", config={"url": "/bgpv_redaktor/karta-redaktor.html"},
                                               require_admin=True)
        st["panel"] = True
    elif not has and st.get("panel"):
        frontend.async_remove_panel(hass, "bgpv-karta")
        st["panel"] = False


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/redaktor", vol.Required("gz"): str})
@websocket_api.async_response
async def ws_redaktor(hass, connection, msg):
    """Качва (gzip + base64) или маха (празно) редактора на този контролер. Само администратор."""
    import base64
    import gzip

    p = hass.config.path(RED_FILE)

    def _put():
        if not msg["gz"]:
            if os.path.exists(p):
                os.remove(p)
            return True
        t = gzip.decompress(base64.b64decode(msg["gz"]))
        if len(t) > 2_000_000 or not t.startswith(b"<!DOCTYPE html>") or b"/*DATA*/null" not in t:
            return False
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as f:
            f.write(t)
        return True

    try:
        ok = await hass.async_add_executor_job(_put)
    except Exception:  # noqa: BLE001
        ok = False
    if not ok:
        connection.send_error(msg["id"], "invalid", "това не е редакторът")
        return
    _redaktor(hass)
    connection.send_result(msg["id"], {"ok": True, "panel": os.path.exists(p)})


@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/list"})
@callback
def ws_list(hass, connection, msg):
    """Уредите с програмите им. Клиентът вижда само нескритите."""
    pr, admin = _p(hass), connection.user.is_admin
    devs = [pr.view(d, admin) for d in pr.data["devices"] if admin or d["right"] != "hide"]
    out = {"version": VERSION, "admin": admin, "clock": pr.now().strftime("%H:%M"), "guard": pr.guard, "devices": devs}
    if admin:
        out["site"] = pr.data["site"]
    connection.send_result(msg["id"], out)


@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/set", vol.Required("device"): str, vol.Required("program"): str})
@websocket_api.async_response
async def ws_set(hass, connection, msg):
    """Смяна на програмата: администратор или клиент с право „control“."""
    pr = _p(hass)
    d = pr.dev(msg["device"])
    if d is None or (not connection.user.is_admin and d["right"] == "hide"):
        connection.send_error(msg["id"], "not_found", "няма такъв уред")
        return
    if d["kind"] == "fridge" or not (connection.user.is_admin or d["right"] == "control"):
        connection.send_error(msg["id"], "unauthorized", "нямаш право да сменяш програмата на този уред")
        return
    if msg["program"] not in [k for k, *_ in PROGRAMS[d["kind"]]]:
        connection.send_error(msg["id"], "invalid", "няма такава програма")
        return
    d["program"] = msg["program"]
    pr.rt.pop(d["id"], None)          # новата програма решава наново
    await pr.save()
    _LOGGER.info("BGPV програми: %s → %s (%s)", d["id"], d["program"], connection.user.name)
    await pr._tick()
    connection.send_result(msg["id"], pr.view(d, connection.user.is_admin))


@websocket_api.require_admin
@websocket_api.websocket_command({
    vol.Required("type"): "bgpv_programi/edit", vol.Required("device"): str,
    vol.Optional("name"): str, vol.Optional("right"): vol.In(RIGHTS), vol.Optional("params"): dict,
})
@websocket_api.async_response
async def ws_edit(hass, connection, msg):
    """Име, права на клиента и параметри на уред (само администратор)."""
    pr = _p(hass)
    d = pr.dev(msg["device"])
    if d is None:
        connection.send_error(msg["id"], "not_found", "няма такъв уред")
        return
    if "name" in msg and msg["name"].strip():
        d["name"] = msg["name"].strip()[:40]
    if "right" in msg:
        d["right"] = msg["right"]
    for k, v in msg.get("params", {}).items():
        base = PARAMS[d["kind"]].get(k)
        if isinstance(base, (int, float)) and isinstance(v, (int, float)) and not isinstance(v, bool):
            d["params"][k] = v
        elif isinstance(base, str) and re.fullmatch(r"\d{1,2}:\d{2}", str(v)):
            d["params"][k] = str(v)
    pr.rt.pop(d["id"], None)
    await pr.save()
    connection.send_result(msg["id"], pr.view(d, True))


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/detect"})
@websocket_api.async_response
async def ws_detect(hass, connection, msg):
    """Търси нови уреди (само администратор)."""
    pr = _p(hass)
    new = pr.detect()
    if new:
        await pr.save()
    energy = await pr.energy()
    connection.send_result(msg["id"], {"new": new, "energy": energy})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/energy", vol.Optional("force", default=False): bool})
@websocket_api.async_response
async def ws_energy(hass, connection, msg):
    """Настройва енергийните данни на HA за стандартните карти (само администратор)."""
    pr = _p(hass)
    res = await pr.energy(msg["force"])
    connection.send_result(msg["id"], {"result": res, "prefs": pr.energy_prefs()})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/remove", vol.Required("device"): str})
@websocket_api.async_response
async def ws_remove(hass, connection, msg):
    """Маха уред от списъка (само администратор; уредът не се пипа)."""
    pr = _p(hass)
    pr.data["devices"] = [d for d in pr.data["devices"] if d["id"] != msg["device"]]
    pr.rt.pop(msg["device"], None)
    await pr.save()
    connection.send_result(msg["id"], {"devices": [d["id"] for d in pr.data["devices"]]})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_programi/site", vol.Required("site"): dict})
@websocket_api.async_response
async def ws_site(hass, connection, msg):
    """Общи настройки: лимит на мрежата и нощната тарифа (само администратор)."""
    pr = _p(hass)
    for k, v in msg["site"].items():
        if k == "limit_w" and isinstance(v, (int, float)) and 1000 <= v <= 100000:
            pr.data["site"][k] = v
        elif k in ("night_from", "night_to") and re.fullmatch(r"\d{1,2}:\d{2}", str(v)):
            pr.data["site"][k] = str(v)
    pr.rt.clear()
    await pr.save()
    connection.send_result(msg["id"], pr.data["site"])
