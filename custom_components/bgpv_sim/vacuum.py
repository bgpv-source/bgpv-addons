from __future__ import annotations

from homeassistant.components.vacuum import StateVacuumEntity, VacuumActivity, VacuumEntityFeature

from .const import VACUUMS
from .entity import SimEntity

ACT = {
    "docked": VacuumActivity.DOCKED,
    "cleaning": VacuumActivity.CLEANING,
    "returning": VacuumActivity.RETURNING,
    "paused": VacuumActivity.PAUSED,
    "idle": VacuumActivity.IDLE,
}


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimVacuum(engine, *spec) for spec in VACUUMS)


class SimVacuum(SimEntity, StateVacuumEntity):
    _attr_fan_speed_list = ["quiet", "balanced", "turbo", "max"]
    _attr_supported_features = (
        VacuumEntityFeature.START
        | VacuumEntityFeature.PAUSE
        | VacuumEntityFeature.STOP
        | VacuumEntityFeature.RETURN_HOME
        | VacuumEntityFeature.FAN_SPEED
        | VacuumEntityFeature.STATE
    )

    def __init__(self, engine, eid, name, prefix, device):
        super().__init__(engine, eid, "", prefix, device)
        self._attr_name = name

    @property
    def activity(self):
        return ACT.get(self.engine.s["vac_state"], VacuumActivity.IDLE)

    @property
    def fan_speed(self):
        return self.engine.s["vac_fan"]

    async def async_start(self) -> None:
        self.engine.vacuum("start")

    async def async_pause(self) -> None:
        self.engine.vacuum("pause")

    async def async_stop(self, **kwargs) -> None:
        self.engine.vacuum("stop")

    async def async_return_to_base(self, **kwargs) -> None:
        self.engine.vacuum("home")

    async def async_set_fan_speed(self, fan_speed: str, **kwargs) -> None:
        self.engine.set("vac_fan", fan_speed)
