"""Общата основа на entity-тата на симулатора."""
from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DEVICES, DOMAIN, VERSION
from .engine import SimEngine


class SimEntity(Entity):
    _attr_should_poll = False
    _attr_has_entity_name = False

    def __init__(self, engine: SimEngine, entity_id: str, name: str, key: str, device: str) -> None:
        self.engine = engine
        self.key = key
        # Същото id като при истинската интеграция, за да работят картите без промени.
        self.entity_id = entity_id
        self._attr_unique_id = f"{DOMAIN}_{entity_id}"
        dev_name, maker, model = DEVICES[device]
        self._attr_name = f"{dev_name} {name}" if device != "sim" else f"Симулатор {name}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, device)},
            name=dev_name,
            manufacturer=maker,
            model=model,
            sw_version=VERSION,
        )

    @property
    def v(self):
        return self.engine.s.get(self.key)

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self.engine.add_listener(self.async_write_ha_state))
