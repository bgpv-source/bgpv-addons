from __future__ import annotations

from homeassistant.components.number import NumberEntity, NumberMode

from .const import NUMBERS
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimNumber(engine, *spec) for spec in NUMBERS)


class SimNumber(SimEntity, NumberEntity):
    _attr_mode = NumberMode.BOX

    def __init__(self, engine, eid, name, key, lo, hi, step, unit, device):
        super().__init__(engine, eid, name, key, device)
        self._attr_native_min_value = lo
        self._attr_native_max_value = hi
        self._attr_native_step = step
        self._attr_native_unit_of_measurement = unit

    @property
    def native_value(self):
        return round(float(self.v), 1)

    async def async_set_native_value(self, value: float) -> None:
        self.engine.set(self.key, value)
