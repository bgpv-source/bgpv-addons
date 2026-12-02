from __future__ import annotations

from datetime import time

from homeassistant.components.time import TimeEntity

from .const import TIMES
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimTime(engine, *spec) for spec in TIMES)


class SimTime(SimEntity, TimeEntity):
    @property
    def native_value(self) -> time:
        return self.engine.get_time(self.key)

    async def async_set_value(self, value: time) -> None:
        self.engine.set(self.key, f"{value.hour:02d}:{value.minute:02d}")
