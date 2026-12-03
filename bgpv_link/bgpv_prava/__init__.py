"""BGPV права: група „bgpv-client“ с ограничени права, които самият контролер спазва.

Членовете на групата (главният клиент; подклиентите ползват неговия профил):
- виждат само сензорите (sensor, binary_sensor, sun, input_datetime) и изрично изброените устройства;
- управляват само изрично изброените устройства (бутоните на картата).

Пазач (0.3.0): за клиента е разрешено САМО изброеното в ALLOW_WS / ALLOW_REST.
Всичко друго (шаблони, дневник, списъци, Assist, търсене, собствени ключове,
други табла, нови команди от бъдещи версии на HA) е забранено от самия контролер.

Слага се от добавката „BGPV връзка“. Списъкът с бутоните се задава от BGPV PRO
(команда bgpv_prava/set) и се пази в /config/bgpv_prava.json.
"""
from __future__ import annotations

import json
import logging
import os

import voluptuous as vol
from aiohttp import web

from homeassistant.auth.models import Group
from homeassistant.components import websocket_api
from homeassistant.components.websocket_api import messages
from homeassistant.components.websocket_api.connection import ActiveConnection
from homeassistant.core import Context, HomeAssistant, callback
from homeassistant.exceptions import Unauthorized

_LOGGER = logging.getLogger(__name__)

DOMAIN = "bgpv_prava"
VERSION = "0.3.1"
GROUP_ID = "bgpv-client"
READ_DOMAINS = ["sensor", "binary_sensor", "sun", "input_datetime"]
FILE = "bgpv_prava.json"
DASH_PREFIX = "bgpv-"

# Само това може клиентът по WS. Записано от таблото на клиента (поток, „Енергията днес“, устройства).
ALLOW_WS = {
    # връзка и потребител
    "ping", "supported_features", "auth/current_user", "get_config", "get_services", "get_panels",
    "brands/access_token", "labs/subscribe",
    # състояния (HA сам филтрира по правата)
    "get_states", "subscribe_entities", "subscribe_events", "unsubscribe_events", "call_service",
    # интерфейс
    "frontend/get_themes", "frontend/subscribe_themes", "frontend/get_translations", "frontend/get_icons",
    "frontend/get_user_data", "frontend/set_user_data", "frontend/subscribe_user_data",
    "frontend/subscribe_system_data", "frontend/get_system_data",
    "lovelace/config", "lovelace/resources", "lovelace/info",
    # имена на обектите и устройствата (филтрирани до видимите)
    "config/entity_registry/list_for_display", "config/device_registry/list",
    "config/area_registry/list", "config/floor_registry/list", "config/label_registry/list",
    "config/category_registry/list",
    # енергийните карти
    "energy/get_prefs", "energy/info", "energy/validate", "energy/fossil_energy_consumption",
    "recorder/statistics_during_period", "recorder/statistic_during_period",
    "recorder/get_statistics_metadata", "recorder/list_statistic_ids", "recorder/info",
    "history/stream", "history/history_during_period",
    "weather/subscribe_forecast",
    # нашите модули (те сами проверяват правата)
    "bgpv_programi/list", "bgpv_programi/set", "bgpv_programi/layout",
    "bgpv_uvedomi/prefs", "bgpv_uvedomi/history", "bgpv_uvedomi/test",
}
# Само тези REST адреси под /api/ (останалото по HTTP е статика на интерфейса).
ALLOW_REST = ("/api/websocket", "/api/bgpv_uvedomi/", "/api/camera_proxy", "/api/image_proxy", "/api/brands/")
# Тези отговори се филтрират до видимите за клиента обекти.
FILTER_WS = {"config/entity_registry/list_for_display", "config/device_registry/list"}
NO_TARGET = ("device_id", "area_id", "floor_id", "label_id")
# Подклиентите (до 5) ползват профила на главния клиент с постоянен ключ с това име.
SUB_PREFIX = "bgpv подклиент: "
MAX_SUBS = 5
TOKEN_WS = {"auth/refresh_tokens", "auth/delete_refresh_token", "auth/long_lived_access_token"}

_STATE: dict = {"control": set(), "mode": "enforce", "extra_ws": set(), "extra_rest": (), "seen": {}, "hass": None}


def _load(hass: HomeAssistant) -> dict:
    path = hass.config.path(FILE)
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _save(hass: HomeAssistant, data: dict) -> None:
    with open(hass.config.path(FILE), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def _policy(control: list[str]) -> dict:
    return {
        "entities": {
            "domains": {d: {"read": True} for d in READ_DOMAINS},
            "entity_ids": {e: True for e in control},
        }
    }


def _is_client(user) -> bool:
    return user is not None and not user.is_admin and any(g.id == GROUP_ID for g in user.groups)


def _ids(v) -> list[str]:
    if v is None:
        return []
    return [v] if isinstance(v, str) else [str(x) for x in v]


def _check_tokens(conn, t: str, msg: dict) -> str | None:
    """Ключове: само главният клиент, само за подклиенти и само до MAX_SUBS."""
    auth = conn.hass.auth
    me = auth.async_get_refresh_token(conn.refresh_token_id) if conn.refresh_token_id else None
    if me is None or me.token_type == "long_lived_access_token":
        return "само главният клиент"
    subs = [x for x in conn.user.refresh_tokens.values()
            if x.token_type == "long_lived_access_token" and str(x.client_name or "").startswith(SUB_PREFIX)]
    if t == "auth/long_lived_access_token":
        if not str(msg.get("client_name") or "").startswith(SUB_PREFIX):
            return "ключ само за подклиент"
        if len(subs) >= MAX_SUBS:
            return f"най-много {MAX_SUBS} подклиента"
    elif t == "auth/delete_refresh_token":
        if msg.get("refresh_token_id") not in {x.id for x in subs}:
            return "само ключ на подклиент"
    return None


def _check_ws(conn, t: str, msg: dict) -> str | None:
    """None = позволено, иначе причината за отказа."""
    user = conn.user
    if t in TOKEN_WS:
        return _check_tokens(conn, t, msg)
    if t not in ALLOW_WS and t not in _STATE["extra_ws"]:
        return "забранено за клиента"
    if t == "call_service":
        data, target = msg.get("service_data") or {}, msg.get("target") or {}
        if any(k in data or k in target for k in NO_TARGET):
            return "само по устройство"
        ids = _ids(target.get("entity_id")) + _ids(data.get("entity_id"))
        if not ids or "all" in ids:
            return "няма устройство"
        dom = msg.get("domain")
        for e in ids:
            if e not in _STATE["control"]:
                return f"{e} не е за управление"
            if dom not in (e.split(".")[0], "homeassistant"):
                return f"{dom} не е за {e}"
    elif t == "lovelace/config":
        if not str(msg.get("url_path") or "").startswith(DASH_PREFIX):
            return "само таблото на клиента"
    elif t.startswith("recorder/") or t.startswith("history/"):
        ids = _ids(msg.get("statistic_ids")) + _ids(msg.get("statistic_id")) + _ids(msg.get("entity_ids"))
        for e in ids:
            if ":" not in e and not user.permissions.check_entity(e, "read"):
                return f"{e} е скрит"
    return None


def _seen(kind: str, what: str, why: str | None) -> None:
    s = _STATE["seen"]
    k = f"{kind} {what}"
    if k not in s and len(s) < 500:
        s[k] = why or "ok"
        if why:
            _LOGGER.info("BGPV права: клиент %s %s — %s", kind, what, why)


class _Filtered:
    """Подава се на командата вместо истинската връзка и филтрира отговора до видимото."""

    def __init__(self, conn, msg_id: int):
        self._c, self._id = conn, msg_id

    def __getattr__(self, name):
        return getattr(self._c, name)

    def send_message(self, m):
        try:
            d = m if isinstance(m, dict) else json.loads(m)
            if d.get("id") == self._id and d.get("type") == "result" and d.get("success"):
                d["result"] = _filter_result(self._c.user, d["result"])
                m = d
        except Exception:  # noqa: BLE001
            _LOGGER.exception("BGPV права: филтър")
            m = messages.error_message(self._id, "unauthorized", "BGPV")
        self._c.send_message(m)

    def send_result(self, msg_id, result=None):
        self.send_message(messages.result_message(msg_id, result))


def _filter_result(user, r):
    perms = user.permissions
    if isinstance(r, dict) and isinstance(r.get("entities"), list):  # list_for_display
        r["entities"] = [e for e in r["entities"] if perms.check_entity(e.get("ei", ""), "read")]
        return r
    if isinstance(r, list):  # device_registry/list: само устройства с видим обект
        hass = _STATE["hass"]
        from homeassistant.helpers import entity_registry as er

        reg = er.async_get(hass)
        keep = {en.device_id for en in reg.entities.values() if en.device_id and perms.check_entity(en.entity_id, "read")}
        return [d for d in r if d.get("id") in keep]
    return r


def _install_guard() -> None:
    if getattr(ActiveConnection, "_bgpv_orig", None):
        return
    orig = ActiveConnection.async_handle

    def async_handle(self, msg):
        if type(msg) is dict and _is_client(self.user) and isinstance(msg.get("type"), str):
            t, cur = msg["type"], msg.get("id")
            why = _check_ws(self, t, msg)
            _seen("ws", t, why)
            if why and _STATE["mode"] != "record":
                if type(cur) is int and cur > self.last_id:
                    self.last_id = cur
                self.send_message(messages.error_message(cur, "unauthorized", "BGPV: " + why))
                return
            if t in FILTER_WS and type(cur) is int and cur > self.last_id and (hs := self.handlers.get(t)):
                handler, schema = hs
                try:
                    handler(self.hass, _Filtered(self, cur), msg if schema is False else schema(msg))
                except Exception as err:  # noqa: BLE001
                    self.async_handle_exception(msg, err)
                self.last_id = cur
                return
        return orig(self, msg)

    ActiveConnection._bgpv_orig = orig
    ActiveConnection.async_handle = async_handle


@web.middleware
async def _rest_guard(request, handler):
    p = request.path
    if p.startswith("/api/") and _is_client(request.get("hass_user")):
        ok = (p.startswith(ALLOW_REST) or p.startswith(tuple(_STATE["extra_rest"]))
              # числата на главния екран: един обект (HA сам проверява дали е видим) и проба за връзка
              or (request.method == "GET" and (p == "/api/" or (p.startswith("/api/states/") and p.count("/") == 3))))
        _seen("rest", request.method + " " + p.split("?")[0][:60], None if ok else "забранено за клиента")
        if not ok and _STATE["mode"] != "record":
            return web.json_response({"message": "BGPV: забранено"}, status=403)
    return await handler(request)


def _install_rest(hass: HomeAssistant) -> None:
    """Слага пазача за REST. Сървърът на HA вече тече, затова се добавя към готовия списък."""
    app = hass.http.app
    try:
        app.middlewares.append(_rest_guard)
        return
    except RuntimeError:
        pass
    try:
        cur = tuple(app._middlewares_handlers or ())  # noqa: SLF001
        if not any(getattr(m, "__name__", "") == "_rest_guard" for m, _ in cur):
            # aiohttp държи списъка обърнат: първият е най-вътрешният, т.е. след проверката на входа.
            app._middlewares_handlers = ((_rest_guard, True),) + cur  # noqa: SLF001
            app._run_middlewares = True  # noqa: SLF001
            import aiohttp.web_app as wa

            wa._cached_build_middleware.cache_clear()  # noqa: SLF001
    except Exception:  # noqa: BLE001
        _LOGGER.exception("BGPV права: пазачът за REST не се сложи")


async def _apply(hass: HomeAssistant) -> list[str]:
    data = await hass.async_add_executor_job(_load, hass)
    control = [str(e) for e in data.get("control", [])]
    _STATE["control"] = set(control)
    _STATE["mode"] = "record" if data.get("mode") == "record" else "enforce"
    _STATE["extra_ws"] = {str(x) for x in data.get("extra_ws", [])}
    _STATE["extra_rest"] = tuple(str(x) for x in data.get("extra_rest", []))
    policy = _policy(control)
    store = hass.auth._store  # noqa: SLF001 - HA has no public API for group policies
    group = await store.async_get_group(GROUP_ID)
    if group is None:
        group = Group(name="BGPV клиент", policy=policy, id=GROUP_ID)
        store._groups[GROUP_ID] = group  # noqa: SLF001
    else:
        group.policy = policy
    removed = 0
    for user in await store.async_get_users():
        if any(g.id == GROUP_ID for g in user.groups):
            if hasattr(user, "invalidate_cache"):
                user.invalidate_cache()
            else:
                user.__dict__.pop("permissions", None)
            # Постоянни ключове само за подклиентите; всеки друг (направен на ръка) се маха.
            for tok in list(user.refresh_tokens.values()):
                if tok.token_type == "long_lived_access_token" and not str(tok.client_name or "").startswith(SUB_PREFIX):
                    hass.auth.async_remove_refresh_token(tok)
                    removed += 1
    store._async_schedule_save()  # noqa: SLF001
    _LOGGER.info("BGPV права %s: група %s, режим %s, управление: %s, махнати ключове: %d",
                 VERSION, GROUP_ID, _STATE["mode"], control, removed)
    return control


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    _STATE["hass"] = hass
    await _apply(hass)
    _install_guard()
    _install_rest(hass)
    for cmd in (ws_info, ws_set, ws_reload, ws_test, ws_seen):
        websocket_api.async_register_command(hass, cmd)
    return True


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/info"})
@websocket_api.async_response
async def ws_info(hass, connection, msg):
    """Версия и списък с бутоните (само администратор)."""
    data = await hass.async_add_executor_job(_load, hass)
    connection.send_result(msg["id"], {"version": VERSION, "group": GROUP_ID, "mode": _STATE["mode"],
                                       "control": data.get("control", [])})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/set", vol.Required("control"): [str]})
@websocket_api.async_response
async def ws_set(hass, connection, msg):
    """Задава бутоните, които клиентът може да управлява (само администратор). Другото във файла остава."""
    data = await hass.async_add_executor_job(_load, hass)
    data["control"] = sorted({e for e in msg["control"] if "." in e})
    await hass.async_add_executor_job(_save, hass, data)
    connection.send_result(msg["id"], {"control": await _apply(hass)})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/reload"})
@websocket_api.async_response
async def ws_reload(hass, connection, msg):
    """Чете наново /config/bgpv_prava.json (само администратор)."""
    connection.send_result(msg["id"], {"control": await _apply(hass), "mode": _STATE["mode"]})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_prava/seen", vol.Optional("clear"): bool})
@callback
def ws_seen(hass, connection, msg):
    """Какво е искал клиентът и какво е отказано (само администратор)."""
    connection.send_result(msg["id"], {"mode": _STATE["mode"], "seen": dict(sorted(_STATE["seen"].items()))})
    if msg.get("clear"):
        _STATE["seen"].clear()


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
