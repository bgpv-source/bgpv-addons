from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity

from .const import BINARY_SENSORS
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimBinary(engine, *spec) for spec in BINARY_SENSORS)


class SimBinary(SimEntity, BinarySensorEntity):
    def __init__(self, engine, eid, name, key, dclass, device):
        super().__init__(engine, eid, name, key, device)
        self._attr_device_class = BinarySensorDeviceClass(dclass)

    @property
    def is_on(self):
        return bool(self.v)
