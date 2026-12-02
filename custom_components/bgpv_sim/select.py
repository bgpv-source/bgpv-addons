from __future__ import annotations

from homeassistant.components.select import SelectEntity

from .const import SELECTS
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimSelect(engine, *spec) for spec in SELECTS)


class SimSelect(SimEntity, SelectEntity):
    def __init__(self, engine, eid, name, key, options, device):
        super().__init__(engine, eid, name, key, device)
        self._attr_options = list(options)

    @property
    def current_option(self):
        return self.v

    async def async_select_option(self, option: str) -> None:
        self.engine.set(self.key, option)
