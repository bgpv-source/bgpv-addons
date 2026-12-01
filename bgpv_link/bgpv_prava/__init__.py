"""BGPV права: група „bgpv-client“ с ограничени права, които самият контролер спазва.

Членовете на групата (главният клиент; подклиентите ползват неговия профил):
- виждат само сензорите (sensor, binary_sensor, sun, input_datetime) и изрично изброените устройства;
- управляват само изрично изброените устройства (бутоните на картата).
Всичко друго (интеграции, табла, настройки, добавки, потребители, рестарт)
е само за администратори и без това.

Слага се от добавката „BGPV връзка“. Списъкът с бутоните се задава от BGPV PRO
(команда bgpv_prava/set) и се пази в /config/bgpv_prava.json.
"""
from __future__ import annotations

import json
import logging
import os

import voluptuous as vol

from homeassistant.auth.models import Group
from homeassistant.components import websocket_api
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import Unauthorized

_LOGGER = logging.getLogger(__name__)

DOMAIN = "bgpv_prava"
VERSION = "0.2.0"
GROUP_ID = "bgpv-client"
READ_DOMAINS = ["sensor", "binary_sensor", "sun", "input_datetime"]
FILE = "bgpv_prava.json"


def _load_control(hass: HomeAssistant) -> list[str]:
    path = hass.config.path(FILE)
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        return [str(e) for e in json.load(f).get("control", [])]


def _save_control(hass: HomeAssistant, control: list[str]) -> None:
    with open(hass.config.path(FILE), "w", encoding="utf-8") as f:
        json.dump({"control": control}, f, ensure_ascii=False, indent=2)


def _policy(control: list[str]) -> dict:
    return {
        "entities": {
            "domains": {d: {"read": True} for d in READ_DOMAINS},
            "entity_ids": {e: True for e in control},
        }
    }


async def _apply(hass: HomeAssistant) -> list[str]:
    control = await hass.async_add_executor_job(_load_control, hass)
    policy = _policy(control)
    store = hass.auth._store  # noqa: SLF001 - HA has no public API for group policies
    group = await store.async_get_group(GROUP_ID)
    if group is None:
        group = Group(name="BGPV клиент", policy=policy, id=GROUP_ID)
        store._groups[GROUP_ID] = group  # noqa: SLF001
    else:
        group.policy = policy
    for user in await store.async_get_users():
        if any(g.id == GROUP_ID for g in user.groups):
            if hasattr(user, "invalidate_cache"):
                user.invalidate_cache()
            else:
                user.__dict__.pop("permissions", None)
    store._async_schedule_save()  # noqa: SLF001
    _LOGGER.info("BGPV права %s: група %s, управление: %s", VERSION, GROUP_ID, control)
    return control


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    await _apply(hass)
    for cmd in (ws_info, ws_set, ws_reload, ws_test):
        websocket_api.async_register_command(hass, cmd)
    return True


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/info"})
@websocket_api.async_response
async def ws_info(hass, connection, msg):
    """Версия и списък с бутоните (само администратор)."""
    control = await hass.async_add_executor_job(_load_control, hass)
    connection.send_result(msg["id"], {"version": VERSION, "group": GROUP_ID, "control": control})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/set", vol.Required("control"): [str]})
@websocket_api.async_response
async def ws_set(hass, connection, msg):
    """Задава бутоните, които клиентът може да управлява (само администратор)."""
    control = sorted({e for e in msg["control"] if "." in e})
    await hass.async_add_executor_job(_save_control, hass, control)
    connection.send_result(msg["id"], {"control": await _apply(hass)})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/reload"})
@websocket_api.async_response
async def ws_reload(hass, connection, msg):
    """Чете наново /config/bgpv_prava.json (само администратор)."""
    connection.send_result(msg["id"], {"control": await _apply(hass)})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "bgpv_prava/test",
        vol.Required("user_id"): str,
        vol.Required("entities"): [str],
    }
)
@websocket_api.async_response
async def ws_test(hass, connection, msg):
    """Проба: какво вижда и управлява даден потребител (само администратор)."""
    user = await hass.auth.async_get_user(msg["user_id"])
    if user is None:
        connection.send_error(msg["id"], "not_found", "няма такъв потребител")
        return
    perms = user.permissions
    visible = [s.entity_id for s in hass.states.async_all() if perms.check_entity(s.entity_id, "read")]
    out = {
        "is_admin": user.is_admin,
        "groups": [g.id for g in user.groups],
        "states_total": len(hass.states.async_all()),
        "states_visible": len(visible),
        "visible_domains": sorted({e.split(".")[0] for e in visible}),
        "check": {},
    }
    for eid in msg["entities"]:
        r = {"read": perms.check_entity(eid, "read"), "control": perms.check_entity(eid, "control")}
        # A real service call in the user's name that changes nothing: turn_on on something already on.
        domain = eid.split(".")[0]
        st = hass.states.get(eid)
        if domain in ("switch", "input_boolean", "light") and st is not None and st.state == "on":
            try:
                await hass.services.async_call(
                    domain, "turn_on", {"entity_id": eid}, blocking=True, context=Context(user_id=user.id)
                )
                r["service"] = "позволено"
            except Unauthorized:
                r["service"] = "отказано"
            except Exception as err:  # noqa: BLE001
                r["service"] = f"грешка: {err}"
        out["check"][eid] = r
    connection.send_result(msg["id"], out)
