from __future__ import annotations

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass

from .const import SENSORS
from .entity import SimEntity


async def async_setup_entry(hass, entry, async_add_entities):
    engine = entry.runtime_data
    async_add_entities(SimSensor(engine, *spec) for spec in SENSORS)


class SimSensor(SimEntity, SensorEntity):
    def __init__(self, engine, eid, name, key, unit, dclass, sclass, device, prec):
        super().__init__(engine, eid, name, key, device)
        self._attr_native_unit_of_measurement = unit
        self._attr_device_class = SensorDeviceClass(dclass) if dclass else None
        self._attr_state_class = SensorStateClass(sclass) if sclass else None
        self._prec = prec
        if prec is not None:
            self._attr_suggested_display_precision = prec

    @property
    def native_value(self):
        v = self.v
        if isinstance(v, (int, float)) and not isinstance(v, bool) and self._prec is not None:
            return round(float(v), self._prec + 1)
        return v
