from __future__ import annotations

from homeassistant.components.switch import SwitchDeviceClass, SwitchEntity

from .const import SWITCHES
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimSwitch(engine, *spec) for spec in SWITCHES)


class SimSwitch(SimEntity, SwitchEntity):
    def __init__(self, engine, eid, name, key, dclass, device):
        super().__init__(engine, eid, name, key, device)
        self._attr_device_class = SwitchDeviceClass(dclass)

    @property
    def is_on(self):
        return bool(self.v)

    async def async_turn_on(self, **kwargs) -> None:
        self.engine.set(self.key, True)

    async def async_turn_off(self, **kwargs) -> None:
        self.engine.set(self.key, False)
