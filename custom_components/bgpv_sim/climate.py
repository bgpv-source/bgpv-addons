from __future__ import annotations

from homeassistant.components.climate import (
    ATTR_HVAC_MODE,
    ClimateEntity,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
)
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature

from .const import CLIMATES
from .entity import SimEntity

MODES = [HVACMode.OFF, HVACMode.HEAT, HVACMode.COOL, HVACMode.AUTO, HVACMode.FAN_ONLY]
FANS = ["auto", "low", "medium", "high"]


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimClimate(engine, *spec) for spec in CLIMATES)


class SimClimate(SimEntity, ClimateEntity):
    _attr_hvac_modes = MODES
    _attr_fan_modes = FANS
    _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_target_temperature_step = 0.5
    _attr_min_temp = 8
    _attr_max_temp = 30
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.FAN_MODE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )

    def __init__(self, engine, eid, name, prefix, device):
        super().__init__(engine, eid, "", prefix, device)
        self._attr_name = name
        self.p = prefix

    @property
    def hvac_mode(self):
        return HVACMode(self.engine.s[f"{self.p}_mode"])

    @property
    def hvac_action(self):
        mode = self.engine.s[f"{self.p}_mode"]
        pw = float(self.engine.s.get(f"{self.p}_p", 0))
        if mode == "off":
            return HVACAction.OFF
        if pw > 500:
            room = float(self.engine.s[f"{self.p}_room"])
            tgt = float(self.engine.s[f"{self.p}_target"])
            return HVACAction.HEATING if room < tgt else HVACAction.COOLING
        return HVACAction.FAN if mode == "fan_only" else HVACAction.IDLE

    @property
    def native_current_temperature(self):
        return round(float(self.engine.s[f"{self.p}_room"]), 1)

    @property
    def native_target_temperature(self):
        return float(self.engine.s[f"{self.p}_target"])

    @property
    def fan_mode(self):
        return self.engine.s[f"{self.p}_fan"]

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        self.engine.set(f"{self.p}_mode", str(hvac_mode))

    async def async_set_temperature(self, **kwargs) -> None:
        if ATTR_HVAC_MODE in kwargs:
            self.engine.set(f"{self.p}_mode", str(kwargs[ATTR_HVAC_MODE]))
        if ATTR_TEMPERATURE in kwargs:
            self.engine.set(f"{self.p}_target", float(kwargs[ATTR_TEMPERATURE]))

    async def async_set_fan_mode(self, fan_mode: str) -> None:
        self.engine.set(f"{self.p}_fan", fan_mode)

    async def async_turn_on(self) -> None:
        self.engine.set(f"{self.p}_mode", "heat")

    async def async_turn_off(self) -> None:
        self.engine.set(f"{self.p}_mode", "off")
