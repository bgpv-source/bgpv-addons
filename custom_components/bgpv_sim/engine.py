"""BGPV симулатор: физиката на обекта.

Всичко е в една енергийна сметка: товарът на къщата (базов + бойлер + климатици +
кола + контакти) се покрива от панелите, батерията, мрежата и генератора, както
би го направил хибриден инвертор Deye. Знаците са като при Deye:
батерия + = разряд, - = заряд; мрежа + = внос, - = износ.
"""
from __future__ import annotations

import logging
import math
import random
from datetime import datetime, time, timedelta
from typing import Callable

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .const import DEFAULTS, DOMAIN

_LOGGER = logging.getLogger(__name__)

TICK = timedelta(seconds=5)
SUBSTEP = 30.0          # най-дългата стъпка на физиката, s (при ускорено време)
CELLS = 16
LAT, LON = 42.7, 23.3   # София
INV_MAX_W = 10000       # инверторът изкарва най-много толкова към товара
GEN_W = 5000
V_GRID = 230.0


def _hm(value: str) -> int:
    h, m = str(value).split(":")[:2]
    return int(h) * 60 + int(m)


class SimEngine:
    """Пази състоянието, смята го на всеки 5 s и казва на entity-тата да се обновят."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.s: dict = dict(DEFAULTS)
        self._store = Store(hass, 1, f"{DOMAIN}.state")
        self._listeners: list[Callable[[], None]] = []
        self._unsub = None
        self._sim_now: datetime = dt_util.now()
        self._cloud = 1.0
        self._noise = 1.0
        self._save_left = 12
        self._grid_hold = False   # заряд от мрежата по програма (хистерезис)

    # ---------- живот ----------
    async def async_start(self) -> None:
        saved = await self._store.async_load()
        if isinstance(saved, dict):
            for k, v in saved.items():
                if k in DEFAULTS:
                    self.s[k] = v
        self._sim_now = dt_util.now()
        self._step(0.0)
        self._unsub = async_track_time_interval(self.hass, self._tick, TICK)

    async def async_stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None
        await self._store.async_save(self._persist())

    def _persist(self) -> dict:
        return {k: self.s[k] for k in DEFAULTS if k in self.s}

    def add_listener(self, cb: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(cb)
        return lambda: self._listeners.remove(cb)

    # ---------- промени от entity-тата ----------
    @callback
    def set(self, key: str, value) -> None:
        self.s[key] = value
        if key == "car_soc":
            self.s["car_soc"] = float(value)
        if key == "car_conn" and not value:
            self.s["ev_sess"] = 0.0
        if key == "speed" and value == "1x":
            self._sim_now = dt_util.now()   # обратно в реално време
        self._step(0.0)
        self._notify()

    @callback
    def vacuum(self, command: str) -> None:
        st = self.s["vac_state"]
        if command == "start" and self.s["vac_bat"] > 20:
            self.s["vac_state"] = "cleaning"
            if st in ("docked", "idle", "returning"):
                self.s["vac_min"] = 0.0
        elif command == "pause" and st == "cleaning":
            self.s["vac_state"] = "paused"
        elif command == "stop" and st in ("cleaning", "paused"):
            self.s["vac_state"] = "idle"
        elif command == "home" and st != "docked":
            self.s["vac_state"] = "returning"
            self.s["vac_min"] = 0.0
        self._notify()

    # ---------- време ----------
    @property
    def speed(self) -> float:
        return float(str(self.s["speed"]).rstrip("x") or 1)

    @callback
    def _tick(self, _now=None) -> None:
        real_dt = TICK.total_seconds()
        sim_dt = real_dt * self.speed
        if self.speed == 1:
            self._sim_now = dt_util.now()
        else:
            self._sim_now += timedelta(seconds=sim_dt)
        left = sim_dt
        while left > 0:
            step = min(SUBSTEP, left)
            self._step(step)
            left -= step
        self._save_left -= 1
        if self._save_left <= 0:
            self._save_left = 12
            self._store.async_delay_save(self._persist, 5)
        self._notify()

    def _notify(self) -> None:
        for cb in list(self._listeners):
            cb()

    # ---------- природа ----------
    def _sun_elevation(self, now: datetime) -> float:
        utc = dt_util.as_utc(now)
        doy = utc.timetuple().tm_yday
        decl = math.radians(23.44) * math.sin(math.radians(360 / 365 * (doy - 81)))
        b = math.radians(360 / 365 * (doy - 81))
        eot = 9.87 * math.sin(2 * b) - 7.53 * math.cos(b) - 1.5 * math.sin(b)   # минути
        solar_min = utc.hour * 60 + utc.minute + utc.second / 60 + LON * 4 + eot
        ha = math.radians((solar_min / 4) - 180)
        lat = math.radians(LAT)
        sin_el = math.sin(lat) * math.sin(decl) + math.cos(lat) * math.cos(decl) * math.cos(ha)
        return math.degrees(math.asin(max(-1.0, min(1.0, sin_el))))

    def _outdoor(self, now: datetime) -> float:
        doy = now.timetuple().tm_yday
        mean = 12 - 11 * math.cos(2 * math.pi * (doy - 15) / 365)
        hour = now.hour + now.minute / 60
        return mean + 5 * math.sin(2 * math.pi * (hour - 9) / 24)

    def _base_load(self, now: datetime) -> float:
        h = now.hour + now.minute / 60
        if h < 6:
            w = 250
        elif h < 7:
            w = 400
        elif h < 9:
            w = 700
        elif h < 17:
            w = 400
        elif h < 22:
            w = 900
        else:
            w = 450
        return w * self._noise * float(self.s["base_k"]) / 100

    def _tou_slot(self, now: datetime) -> int:
        cur = now.hour * 60 + now.minute
        slots = sorted(range(1, 7), key=lambda i: _hm(self.s[f"tou{i}_time"]))
        active = slots[-1]
        for i in slots:
            if _hm(self.s[f"tou{i}_time"]) <= cur:
                active = i
        return active

    # ---------- една стъпка ----------
    def _step(self, dt: float) -> None:
        s = self.s
        now = self._sim_now
        h = dt / 3600.0

        day = now.date().isoformat()
        if s["day"] != day:
            s["day"] = day
            for k in ("e_pv", "e_imp", "e_exp", "e_bchg", "e_bdis", "e_load"):
                s[k] = 0.0

        # облаци и шум
        if dt:
            w = s["weather"]
            target = 1.0 if w == "Ясно" else 0.25 if w == "Облачно" else random.uniform(0.3, 1.0)
            k = min(1.0, dt / (120 if w == "Променливо" else 600))
            self._cloud += (target - self._cloud) * k
            self._noise += (random.uniform(0.85, 1.15) - self._noise) * min(1.0, dt / 300)
        if s["weather"] == "Ясно":
            self._cloud = max(self._cloud, 0.97)

        out_t = self._outdoor(now)
        s["out_t"] = out_t
        s["sim_time"] = now

        el = self._sun_elevation(now)
        pv_avail = 0.0
        if el > 0:
            pv_avail = float(s["pv_kwp"]) * 1000 * 0.85 * math.sin(math.radians(el)) ** 1.15 * self._cloud

        # ---- уреди ----
        # бойлер 2 kW с термостат 60 °C
        bt = float(s["boiler_t"])
        hot = 7 <= now.hour < 8 or 20 <= now.hour < 21
        boiler_p = 2000.0 if s["boiler_on"] and bt < 60 else 0.0
        bt += h * (boiler_p / 1000 * 10.7)                 # 80 l: ~10.7 °C за kWh
        bt -= h * ((bt - 18) / 36)                          # загуби
        if hot:
            bt -= h * 12                                    # някой се къпе
        s["boiler_t"] = max(10.0, bt)
        s["boiler_p"] = boiler_p
        s["boiler_e"] = float(s["boiler_e"]) + boiler_p * h / 1000

        # хладилник цикли по 20 мин.
        plug_p = 0.0
        if s["plug_on"]:
            plug_p = 110.0 if (now.minute // 20) % 2 == 0 else 3.0
        s["plug_p"] = plug_p
        s["plug_e"] = float(s["plug_e"]) + plug_p * h / 1000
        s["tuya_p"] = 60.0 if s["tuya_on"] else 0.0
        sonoff_p = 40.0 if s["sonoff_on"] else 0.0

        # климатици
        ac_total = 0.0
        for n in ("ac1", "ac2"):
            mode = s[f"{n}_mode"]
            room = float(s[f"{n}_room"])
            tgt = float(s[f"{n}_target"])
            p = 0.0
            if mode in ("heat", "cool", "auto"):
                want_heat = mode == "heat" or (mode == "auto" and room < tgt - 0.5)
                want_cool = mode == "cool" or (mode == "auto" and room > tgt + 0.5)
                if want_heat:
                    p = 1100.0 if room < tgt - 0.2 else 300.0
                    room += h * (3.0 if p > 500 else 0) + h * max(0.0, (room - out_t) / 8)
                elif want_cool:
                    p = 1000.0 if room > tgt + 0.2 else 280.0
                    room -= h * (3.0 if p > 500 else 0) + h * max(0.0, (out_t - room) / 8)
                else:
                    p = 40.0
            elif mode == "fan_only":
                p = 40.0
            room += h * (out_t - room) / 8
            s[f"{n}_room"] = room
            s[f"{n}_p"] = p
            ac_total += p

        # прахосмукачка
        vs = s["vac_state"]
        vb = float(s["vac_bat"])
        mins = dt / 60
        if vs == "cleaning":
            vb -= 1.2 * mins
            s["vac_min"] = float(s["vac_min"]) + mins
            if vb < 20 or s["vac_min"] > 50:
                s["vac_state"], s["vac_min"] = "returning", 0.0
        elif vs == "returning":
            vb -= 0.5 * mins
            s["vac_min"] = float(s["vac_min"]) + mins
            if s["vac_min"] > 2:
                s["vac_state"] = "docked"
        elif vs == "docked":
            vb += 2.0 * mins
        s["vac_bat"] = max(0.0, min(100.0, vb))
        vac_p = 35.0 if s["vac_state"] == "docked" and vb < 100 else 2.0

        # кола и зарядна
        grid_on = not s["outage"]
        s["grid_on"] = grid_on
        base = self._base_load(now)
        house = base + boiler_p + plug_p + s["tuya_p"] + sonoff_p + ac_total + vac_p
        ev_i = 0.0
        if s["car_conn"] and s["ev_release"] and float(s["car_soc"]) < 100:
            lim = float(s["ev_limit"])
            mode = s["ev_mode"]
            if mode in ("boost_charging", "setpoint_charging"):
                ev_i = lim
            elif mode == "optimized_charging":
                spare = pv_avail - house
                if spare >= 6 * V_GRID:
                    ev_i = min(lim, math.floor(spare / V_GRID))
        ev_v = V_GRID + random.uniform(-2, 2)
        ev_p = ev_i * ev_v
        s["ev_i"], s["ev_v"], s["ev_p"] = ev_i, ev_v, ev_p
        s["ev_sess"] = float(s["ev_sess"]) + ev_p * h
        s["ev_meter"] = float(s["ev_meter"]) + ev_p * h
        if s["car_conn"]:
            s["car_soc"] = min(100.0, float(s["car_soc"]) + ev_p * h / 1000 / float(s["car_kwh"]) * 100 * 0.92)
        s["ev_status"] = "not_connected" if not s["car_conn"] else "active_mode" if ev_p > 0 else "sleep_mode"

        load = house + ev_p

        # ---- генератор ----
        soc = float(s["soc"])
        if s["gen_auto"]:
            if not grid_on and soc <= float(s["gen_start"]):
                s["gen_auto_run"] = True
            if grid_on or soc >= float(s["gen_stop"]):
                s["gen_auto_run"] = False
        else:
            s["gen_auto_run"] = False
        gen_run = bool(s["gen_manual"] or s["gen_auto_run"])
        s["gen_run"] = gen_run

        # ---- инверторът ----
        bat_kwh = float(s["bat_kwh"])
        v_bat = 48.0 + 0.08 * soc + random.uniform(-0.05, 0.05)
        can_chg = s["jk_chg"] and soc < 100
        can_dis = s["jk_dis"]
        max_chg = float(s["max_chg_a"]) * v_bat if can_chg else 0.0
        max_dis = float(s["max_dis_a"]) * v_bat if can_dis else 0.0
        slot = self._tou_slot(now)
        slot_soc = float(s[f"tou{slot}_soc"])
        slot_chg = s[f"tou{slot}_chg"]

        gen_p = 0.0
        unserved = 0.0
        export = 0.0
        imp = 0.0
        pv = pv_avail
        bat = 0.0              # + разряд

        if gen_run:
            gen_p = min(GEN_W, load + max_chg)
        supply = pv + gen_p
        if supply >= load:
            surplus = supply - load
            charge = min(surplus, max_chg)
            bat = -charge
            rest = surplus - charge
            if rest > 0:
                if grid_on and s["work_mode"] == "Selling first":
                    export = rest
                else:
                    # няма къде да отиде - панелите се ограничават
                    cut = min(rest, pv)
                    pv -= cut
                    if gen_p:
                        gen_p = max(0.0, gen_p - (rest - cut))
        else:
            deficit = load - supply
            floor = slot_soc if grid_on else 5.0
            dis = min(deficit, max_dis) if soc > floor else 0.0
            bat = dis
            need = deficit - dis
            if grid_on:
                imp = need
            else:
                unserved = need

        # заряд от мрежата по програмата
        if grid_on and slot_chg in ("Grid", "Grid & Gen") and can_chg:
            if soc < slot_soc - 1:
                self._grid_hold = True
            elif soc >= slot_soc:
                self._grid_hold = False
            if self._grid_hold:
                extra = max(0.0, min(float(s["grid_chg_a"]) * v_bat, max_chg + min(bat, 0.0)))
                bat -= extra
                imp += extra
        else:
            self._grid_hold = False

        # peak shaving: вносът не минава над лимита, ако батерията може
        if grid_on and s["peak_on"] and imp > float(s["peak_w"]):
            over = imp - float(s["peak_w"])
            if bat < 0:                       # първо спираме заряда от мрежата
                back = min(over, -bat)
                bat += back
                imp -= back
                over -= back
            if over > 0 and soc > 10 and can_dis:
                add = min(over, max_dis - max(bat, 0.0))
                if add > 0:
                    bat += add
                    imp -= add

        # инверторът не дава повече от INV_MAX_W към товара (без мрежа)
        if not grid_on and load - unserved > INV_MAX_W:
            unserved += load - unserved - INV_MAX_W

        grid = imp - export
        bat_i = bat / v_bat
        soc -= bat * h / (bat_kwh * 1000) * 100 * (1.0 if bat > 0 else 0.95)
        soc = max(0.0, min(100.0, soc))
        if dt and bat < 0 and soc >= 99.9 and float(s["soc"]) < 99.9:
            s["cycles"] = int(s["cycles"]) + 1

        s["soc"] = soc
        s["pv"], s["pv1"], s["pv2"] = pv, pv * 0.55, pv * 0.45
        s["load"] = load - unserved
        s["unserved"] = unserved
        s["grid"] = grid
        s["bat_p"] = bat
        s["bat_v"] = v_bat
        s["bat_i"] = bat_i
        s["bat_t"] = 18.0 + min(20.0, abs(bat_i) * 0.08) + (out_t - 10) * 0.1
        s["mos_t"] = s["bat_t"] + abs(bat_i) * 0.03
        s["grid_v"] = (V_GRID + random.uniform(-3, 3)) if grid_on else 0.0
        s["grid_i"] = abs(grid) / V_GRID
        s["load_v"] = V_GRID + random.uniform(-1, 1) if (grid_on or soc > 5 or gen_run) else 0.0
        s["gen_p"] = gen_p
        s["dev_state"] = "Normal" if (grid_on or soc > 5 or gen_run) else "Fault"
        # JK вижда батерията с обратен знак: + = заряд
        s["jk_i"] = -bat_i
        s["jk_p"] = -bat
        cell = v_bat / CELLS
        spread = 0.004 + abs(bat_i) * 0.00008 + (0.01 if soc > 97 else 0)
        s["cmin"], s["cmax"] = cell - spread / 2, cell + spread / 2
        s["cdelta"] = spread * 1000
        s["cap_ah"] = soc / 100 * bat_kwh * 1000 / 51.2

        # дневни броячи
        s["e_pv"] = float(s["e_pv"]) + pv * h / 1000
        s["e_imp"] = float(s["e_imp"]) + imp * h / 1000
        s["e_exp"] = float(s["e_exp"]) + export * h / 1000
        s["e_bchg"] = float(s["e_bchg"]) + max(0.0, -bat) * h / 1000
        s["e_bdis"] = float(s["e_bdis"]) + max(0.0, bat) * h / 1000
        s["e_load"] = float(s["e_load"]) + (load - unserved) * h / 1000

    # ---------- за time entity-тата ----------
    def get_time(self, key: str) -> time:
        m = _hm(self.s[key])
        return time(m // 60, m % 60)
