"""BGPV симулатор: фалшив обект (инвертор, батерия, зарядна, климатици, бойлер...).

Служи за нареждане на картата, програмите, клиентския изглед и правата,
преди да има истински уреди. Entity-тата носят същите id-та като истинските.
"""
from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import PLATFORMS
from .engine import SimEngine


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    engine = SimEngine(hass)
    await engine.async_start()
    entry.runtime_data = engine
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        await entry.runtime_data.async_stop()
    return ok
