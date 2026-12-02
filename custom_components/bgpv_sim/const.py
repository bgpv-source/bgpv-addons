"""BGPV симулатор: описание на уредите и entity-тата.

Entity-тата на инвертора, зарядната, бойлера и климатиците носят СЪЩИТЕ id-та
като истинските интеграции (Solarman/Deye, smaev, Shelly), за да тръгнат
картата и програмите без промени, когато сложим истински уред.
"""
from __future__ import annotations

DOMAIN = "bgpv_sim"
VERSION = "0.1.0"
PLATFORMS = ["sensor", "binary_sensor", "number", "select", "switch", "time", "climate", "vacuum"]

# key: (име, производител, модел)
DEVICES = {
    "deye": ("Deye инвертор", "Deye", "SUN-10K-SG04LP3 (симулация)"),
    "jk": ("JK BMS", "Jikong", "JK-B2A24S (симулация)"),
    "sma": ("SMA зарядна", "SMA", "EVC7.4 (симулация)"),
    "car": ("Кола", "BGPV", "Електромобил 60 kWh (симулация)"),
    "ac1": ("Климатик хол", "Gree", "Inverter 12000 BTU (симулация)"),
    "ac2": ("Климатик спалня", "Gree", "Inverter 9000 BTU (симулация)"),
    "boiler": ("Бойлер", "Shelly", "Shelly 1PM (симулация)"),
    "plug": ("Хладилник", "Shelly", "Shelly Plug S (симулация)"),
    "tuya": ("Tuya контакт", "Tuya", "Smart plug (симулация)"),
    "sonoff": ("Лампа двор", "Sonoff", "MINIR4 (симулация)"),
    "vac": ("Прахосмукачка", "Roborock", "S8 (симулация)"),
    "gen": ("Генератор", "BGPV", "5 kW (симулация)"),
    "sim": ("Симулатор", "BGPV", "Управление на симулацията"),
}

SMA = "smaev_3014022824_"
TOU_CHARGE = ["Disabled", "Grid", "Gen", "Grid & Gen"]
WORK_MODES = ["Selling first", "Zero export to load", "Zero export to CT"]
EV_MODES = ["boost_charging", "optimized_charging", "setpoint_charging", "charge_stop"]
SPEEDS = ["1x", "10x", "60x", "360x"]
WEATHER = ["Ясно", "Променливо", "Облачно"]

# (entity_id, име, ключ, единица, device_class, state_class, уред, знаци след запетаята)
SENSORS = [
    ("sensor.deye_pv_power", "PV мощност", "pv", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_pv1_power", "PV1 мощност", "pv1", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_pv2_power", "PV2 мощност", "pv2", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_load_power", "Товар", "load", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_grid_power", "Мрежа", "grid", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_battery_power", "Батерия мощност", "bat_p", "W", "power", "measurement", "deye", 0),
    ("sensor.deye_battery", "Батерия", "soc", "%", "battery", "measurement", "deye", 0),
    ("sensor.deye_battery_voltage", "Батерия напрежение", "bat_v", "V", "voltage", "measurement", "deye", 2),
    ("sensor.deye_battery_current", "Батерия ток", "bat_i", "A", "current", "measurement", "deye", 1),
    ("sensor.deye_battery_temperature", "Батерия температура", "bat_t", "°C", "temperature", "measurement", "deye", 1),
    ("sensor.deye_grid_l1_voltage", "Мрежа L1 напрежение", "grid_v", "V", "voltage", "measurement", "deye", 1),
    ("sensor.deye_grid_l1_current", "Мрежа L1 ток", "grid_i", "A", "current", "measurement", "deye", 1),
    ("sensor.deye_load_l1_voltage", "Товар L1 напрежение", "load_v", "V", "voltage", "measurement", "deye", 1),
    ("sensor.deye_device_state", "Състояние", "dev_state", None, None, None, "deye", None),
    ("sensor.deye_today_production", "Произведено днес", "e_pv", "kWh", "energy", "total_increasing", "deye", 2),
    ("sensor.deye_today_energy_import", "Внос днес", "e_imp", "kWh", "energy", "total_increasing", "deye", 2),
    ("sensor.deye_today_energy_export", "Износ днес", "e_exp", "kWh", "energy", "total_increasing", "deye", 2),
    ("sensor.deye_today_battery_charge", "Заредено днес", "e_bchg", "kWh", "energy", "total_increasing", "deye", 2),
    ("sensor.deye_today_battery_discharge", "Разредено днес", "e_bdis", "kWh", "energy", "total_increasing", "deye", 2),
    ("sensor.deye_today_load_consumption", "Консумация днес", "e_load", "kWh", "energy", "total_increasing", "deye", 2),
    # JK BMS
    ("sensor.jk_bms_soc_percent", "Заряд", "soc", "%", "battery", "measurement", "jk", 0),
    ("sensor.jk_bms_voltage", "Напрежение", "bat_v", "V", "voltage", "measurement", "jk", 2),
    ("sensor.jk_bms_current", "Ток", "jk_i", "A", "current", "measurement", "jk", 1),
    ("sensor.jk_bms_power", "Мощност", "jk_p", "W", "power", "measurement", "jk", 0),
    ("sensor.jk_bms_cell_voltage_min", "Клетка мин.", "cmin", "V", "voltage", "measurement", "jk", 3),
    ("sensor.jk_bms_cell_voltage_max", "Клетка макс.", "cmax", "V", "voltage", "measurement", "jk", 3),
    ("sensor.jk_bms_cell_voltage_delta", "Разлика клетки", "cdelta", "mV", "voltage", "measurement", "jk", 0),
    ("sensor.jk_bms_temperature_1", "Температура", "bat_t", "°C", "temperature", "measurement", "jk", 1),
    ("sensor.jk_bms_mos_temperature", "Температура MOS", "mos_t", "°C", "temperature", "measurement", "jk", 1),
    ("sensor.jk_bms_cycles", "Цикли", "cycles", None, None, "total_increasing", "jk", 0),
    ("sensor.jk_bms_capacity_remaining", "Оставащ капацитет", "cap_ah", "Ah", None, "measurement", "jk", 1),
    # SMA зарядна (имената са като в smaev)
    (f"sensor.{SMA}charging_station_power", "Мощност на зареждане", "ev_p", "W", "power", "measurement", "sma", 0),
    (f"sensor.{SMA}grid_current_phase_l1", "Ток L1", "ev_i", "A", "current", "measurement", "sma", 1),
    (f"sensor.{SMA}grid_voltage_phase_l1", "Напрежение L1", "ev_v", "V", "voltage", "measurement", "sma", 1),
    (f"sensor.{SMA}charging_session_status", "Състояние", "ev_status", None, None, None, "sma", None),
    (f"sensor.{SMA}charging_session_energy", "Енергия в сесията", "ev_sess", "Wh", "energy", "total_increasing", "sma", 0),
    (f"sensor.{SMA}charging_station_meter_reading", "Брояч", "ev_meter", "Wh", "energy", "total_increasing", "sma", 0),
    # климатици
    ("sensor.c67c4bf0_power", "Мощност", "ac1_p", "W", "power", "measurement", "ac1", 0),
    ("sensor.c67a64e2_power", "Мощност", "ac2_p", "W", "power", "measurement", "ac2", 0),
    # бойлер на Shelly 1PM
    ("sensor.shelly1pm_e8db84d4109c_power", "Мощност", "boiler_p", "W", "power", "measurement", "boiler", 0),
    ("sensor.shelly1pm_e8db84d4109c_energy", "Енергия", "boiler_e", "kWh", "energy", "total_increasing", "boiler", 2),
    ("sensor.bojler_temperatura_voda", "Температура на водата", "boiler_t", "°C", "temperature", "measurement", "boiler", 1),
    # контакти
    ("sensor.shellyplug_s_hladilnik_power", "Мощност", "plug_p", "W", "power", "measurement", "plug", 0),
    ("sensor.shellyplug_s_hladilnik_energy", "Енергия", "plug_e", "kWh", "energy", "total_increasing", "plug", 2),
    ("sensor.tuya_kontakt_power", "Мощност", "tuya_p", "W", "power", "measurement", "tuya", 0),
    # прахосмукачка
    ("sensor.prahosmukachka_battery", "Батерия", "vac_bat", "%", "battery", "measurement", "vac", 0),
    # генератор
    ("sensor.generator_power", "Мощност", "gen_p", "W", "power", "measurement", "gen", 0),
    # кола
    ("sensor.kola_battery", "Батерия на колата", "car_soc", "%", "battery", "measurement", "car", 0),
    # симулатор
    ("sensor.bgpv_sim_time", "Време в симулацията", "sim_time", None, "timestamp", None, "sim", None),
    ("sensor.bgpv_sim_outdoor_temperature", "Температура навън", "out_t", "°C", "temperature", "measurement", "sim", 1),
    ("sensor.bgpv_sim_unserved_power", "Незахранен товар", "unserved", "W", "power", "measurement", "sim", 0),
]

# (entity_id, име, ключ, device_class, уред)
BINARY_SENSORS = [
    ("binary_sensor.deye_grid", "Мрежа", "grid_on", "power", "deye"),
    ("binary_sensor.generator_running", "Работи", "gen_run", "running", "gen"),
    ("binary_sensor.kola_svarzana", "Свързана", "car_conn", "plug", "car"),
]

# (entity_id, име, ключ, мин, макс, стъпка, единица, уред)
NUMBERS = [
    ("number.deye_battery_grid_charging_current", "Заряд от мрежата", "grid_chg_a", 0, 240, 1, "A", "deye"),
    ("number.deye_battery_max_charging_current", "Макс. ток на заряд", "max_chg_a", 0, 240, 1, "A", "deye"),
    ("number.deye_battery_max_discharging_current", "Макс. ток на разряд", "max_dis_a", 0, 240, 1, "A", "deye"),
    ("number.deye_grid_peak_shaving_power", "Peak shaving мощност", "peak_w", 0, 16000, 100, "W", "deye"),
    *[(f"number.deye_program_{i}_soc", f"Програма {i} SOC", f"tou{i}_soc", 0, 100, 1, "%", "deye") for i in range(1, 7)],
    (f"number.{SMA}charge_current_limit", "Лимит на тока", "ev_limit", 6, 32, 1, "A", "sma"),
    (f"number.{SMA}standby_charge_disconnect", "Изчакване преди изключване", "ev_standby", 0, 60, 1, "min", "sma"),
    ("number.generator_start_soc", "Пуска се под", "gen_start", 5, 90, 1, "%", "gen"),
    ("number.generator_stop_soc", "Спира над", "gen_stop", 10, 100, 1, "%", "gen"),
    ("number.kola_zaryad", "Заряд на колата (задай)", "car_soc", 0, 100, 1, "%", "car"),
    ("number.bgpv_sim_pv_kwp", "Панели", "pv_kwp", 1, 40, 0.5, "kWp", "sim"),
    ("number.bgpv_sim_battery_kwh", "Батерия", "bat_kwh", 5, 60, 0.5, "kWh", "sim"),
    ("number.bgpv_sim_base_load", "Базов товар", "base_k", 25, 400, 5, "%", "sim"),
]

# (entity_id, име, ключ, опции, уред)
SELECTS = [
    ("select.deye_work_mode", "Работен режим", "work_mode", WORK_MODES, "deye"),
    *[(f"select.deye_program_{i}_charging", f"Програма {i} заряд", f"tou{i}_chg", TOU_CHARGE, "deye") for i in range(1, 7)],
    (f"select.{SMA}operating_mode_of_charge_session", "Режим на зареждане", "ev_mode", EV_MODES, "sma"),
    ("select.bgpv_sim_speed", "Скорост на времето", "speed", SPEEDS, "sim"),
    ("select.bgpv_sim_weather", "Време", "weather", WEATHER, "sim"),
]

# (entity_id, име, ключ, device_class, уред)
SWITCHES = [
    ("switch.deye_grid_peak_shaving", "Peak shaving", "peak_on", "switch", "deye"),
    ("switch.jk_bms_charge", "Заряд разрешен", "jk_chg", "switch", "jk"),
    ("switch.jk_bms_discharge", "Разряд разрешен", "jk_dis", "switch", "jk"),
    (f"switch.{SMA}manual_charging_release", "Ръчно разрешение", "ev_release", "switch", "sma"),
    ("switch.shelly1pm_e8db84d4109c", "Бойлер", "boiler_on", "outlet", "boiler"),
    ("switch.shellyplug_s_hladilnik", "Хладилник", "plug_on", "outlet", "plug"),
    ("switch.tuya_kontakt", "Контакт", "tuya_on", "outlet", "tuya"),
    ("switch.sonoff_lampa_dvor", "Лампа", "sonoff_on", "switch", "sonoff"),
    ("switch.generator", "Ръчно пускане", "gen_manual", "switch", "gen"),
    ("switch.generator_auto", "Автоматично пускане", "gen_auto", "switch", "gen"),
    ("switch.kola_svarzhi", "Включи кабела", "car_conn", "switch", "car"),
    ("switch.bgpv_sim_grid_outage", "Авария на мрежата", "outage", "switch", "sim"),
]

# (entity_id, име, ключ, уред)
TIMES = [(f"time.deye_program_{i}_time", f"Програма {i} начало", f"tou{i}_time", "deye") for i in range(1, 7)]

# (entity_id, име, префикс, уред)
CLIMATES = [
    ("climate.c67c4bf0", "Климатик хол", "ac1", "ac1"),
    ("climate.c67a64e2", "Климатик спалня", "ac2", "ac2"),
]
VACUUMS = [("vacuum.prahosmukachka", "Прахосмукачка", "vac", "vac")]

DEFAULTS = {
    # инвертор
    "work_mode": "Zero export to load", "grid_chg_a": 40, "max_chg_a": 120, "max_dis_a": 120,
    "peak_w": 10000, "peak_on": True,
    "tou1_time": "00:00", "tou2_time": "05:00", "tou3_time": "09:00",
    "tou4_time": "17:00", "tou5_time": "21:00", "tou6_time": "23:00",
    "tou1_soc": 40, "tou2_soc": 20, "tou3_soc": 20, "tou4_soc": 20, "tou5_soc": 20, "tou6_soc": 40,
    "tou1_chg": "Grid", "tou2_chg": "Disabled", "tou3_chg": "Disabled",
    "tou4_chg": "Disabled", "tou5_chg": "Disabled", "tou6_chg": "Grid",
    # батерия
    "soc": 55.0, "cycles": 123, "jk_chg": True, "jk_dis": True,
    # зарядна и кола
    "ev_mode": "charge_stop", "ev_limit": 16, "ev_release": True, "ev_standby": 5,
    "ev_meter": 1152270.0, "ev_sess": 0.0, "car_conn": True, "car_soc": 45.0, "car_kwh": 60.0,
    # климатици
    "ac1_mode": "heat", "ac1_target": 22.0, "ac1_room": 19.5, "ac1_fan": "auto",
    "ac2_mode": "off", "ac2_target": 20.0, "ac2_room": 17.0, "ac2_fan": "auto",
    # бойлер и контакти
    "boiler_on": True, "boiler_t": 48.0, "boiler_e": 0.0, "plug_on": True, "plug_e": 0.0,
    "tuya_on": False, "sonoff_on": False,
    # прахосмукачка
    "vac_state": "docked", "vac_bat": 100.0, "vac_fan": "balanced", "vac_min": 0.0,
    # генератор
    "gen_manual": False, "gen_auto": True, "gen_start": 15, "gen_stop": 60, "gen_auto_run": False,
    # симулатор
    "speed": "1x", "weather": "Променливо", "outage": False,
    "pv_kwp": 12.0, "bat_kwh": 15.0, "base_k": 100,
    # дневни броячи
    "e_pv": 0.0, "e_imp": 0.0, "e_exp": 0.0, "e_bchg": 0.0, "e_bdis": 0.0, "e_load": 0.0, "day": "",
}
