"""BGPV каталог: интеграциите се теглят при нужда от хранилището на BGPV.

- Адресът на каталога е записан тук, не идва отвън.
- Всеки zip се проверява по SHA-256 от каталога; при разлика нищо не се слага.
- Вградените в контролера интеграции не се теглят, само се показват като „вградени“.
- Всички команди са само за администратори (BGPV PRO).

WS: bgpv_katalog/list, bgpv_katalog/install {item}, bgpv_katalog/remove {item}.
След install/remove контролерът трябва да се рестартира (казва го в отговора).
"""
from __future__ import annotations

import hashlib
import io
import json
import logging
import os
import shutil
import tempfile
import zipfile

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

_LOGGER = logging.getLogger(__name__)

DOMAIN = "bgpv_katalog"
VERSION = "0.1.1"
CATALOG_URL = "https://raw.githubusercontent.com/bgpv-source/bgpv-addons/main/catalog/catalog.json"
PROTECTED = {"bgpv_prava", "bgpv_katalog"}
MAX_ZIP = 20 * 1024 * 1024


async def _fetch(hass: HomeAssistant, url: str, limit: int) -> bytes:
    session = async_get_clientsession(hass)
    async with session.get(url, timeout=60) as resp:
        resp.raise_for_status()
        data = bytearray()
        async for chunk in resp.content.iter_chunked(65536):
            data += chunk
            if len(data) > limit:
                raise ValueError("файлът е твърде голям")
    return bytes(data)


async def _catalog(hass: HomeAssistant) -> dict:
    raw = await _fetch(hass, CATALOG_URL, 1024 * 1024)
    cat = json.loads(raw)
    if not isinstance(cat, dict) or not isinstance(cat.get("items"), list):
        raise ValueError("каталогът е повреден")
    return cat


def _installed(hass: HomeAssistant, domain: str) -> str | None:
    path = hass.config.path("custom_components", domain, "manifest.json")
    if not os.path.exists(path):
        return None
    try:
        with open(path, encoding="utf-8") as f:
            return str(json.load(f).get("version", "?"))
    except (OSError, ValueError):
        return "?"


def _extract(hass: HomeAssistant, domain: str, data: bytes) -> None:
    """Слага zip-а в custom_components/<domain>. Zip-ът съдържа папка <domain>/..."""
    target = hass.config.path("custom_components", domain)
    base = hass.config.path("custom_components")
    os.makedirs(base, exist_ok=True)
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = zf.namelist()
        if not names or any(
            n.startswith("/") or ".." in n.split("/") or not n.startswith(f"{domain}/") for n in names
        ):
            raise ValueError("неочаквано съдържание в архива")
        if f"{domain}/manifest.json" not in names:
            raise ValueError("архивът няма manifest.json")
        tmp = tempfile.mkdtemp(prefix="bgpv_", dir=base)
        try:
            zf.extractall(tmp)
            if os.path.exists(target):
                shutil.rmtree(target)
            shutil.move(os.path.join(tmp, domain), target)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


def _item(cat: dict, item_id: str) -> dict | None:
    return next((i for i in cat["items"] if i.get("id") == item_id), None)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    for cmd in (ws_list, ws_install, ws_remove):
        websocket_api.async_register_command(hass, cmd)
    _LOGGER.info("BGPV каталог %s", VERSION)
    return True


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_katalog/list"})
@websocket_api.async_response
async def ws_list(hass, connection, msg):
    """Каталогът + какво е сложено на този контролер."""
    try:
        cat = await _catalog(hass)
    except Exception as err:  # noqa: BLE001
        connection.send_error(msg["id"], "catalog", f"каталогът не се чете: {err}")
        return
    loaded = set(hass.config.components)
    items = []
    for it in cat["items"]:
        dom = it.get("domain", "")
        row = dict(it)
        row.pop("sha256", None)
        if it.get("kind") == "custom":
            row["installed"] = await hass.async_add_executor_job(_installed, hass, dom)
        else:
            row["installed"] = "вградена"
        row["configured"] = bool(hass.config_entries.async_entries(dom))
        row["loaded"] = dom in loaded
        items.append(row)
    connection.send_result(msg["id"], {"version": VERSION, "catalog": cat.get("version"), "items": items})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_katalog/install", vol.Required("item"): str})
@websocket_api.async_response
async def ws_install(hass, connection, msg):
    try:
        cat = await _catalog(hass)
        it = _item(cat, msg["item"])
        if it is None:
            raise ValueError("няма такъв елемент в каталога")
        dom = it["domain"]
        if it.get("kind") != "custom":
            connection.send_result(msg["id"], {"domain": dom, "builtin": True, "restart": False})
            return
        if dom in PROTECTED:
            raise ValueError("този модул се слага от добавката BGPV връзка")
        data = await _fetch(hass, it["url"], MAX_ZIP)
        digest = hashlib.sha256(data).hexdigest()
        if digest != str(it.get("sha256", "")).lower():
            raise ValueError("контролната сума не съвпада, нищо не е сложено")
        await hass.async_add_executor_job(_extract, hass, dom, data)
    except Exception as err:  # noqa: BLE001
        _LOGGER.warning("BGPV каталог: %s: %s", msg["item"], err)
        connection.send_error(msg["id"], "install", str(err))
        return
    _LOGGER.info("BGPV каталог: сложен %s %s", dom, it.get("version"))
    connection.send_result(msg["id"], {"domain": dom, "version": it.get("version"), "restart": True})


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "bgpv_katalog/remove", vol.Required("item"): str})
@websocket_api.async_response
async def ws_remove(hass, connection, msg):
    try:
        cat = await _catalog(hass)
        it = _item(cat, msg["item"])
        if it is None or it.get("kind") != "custom" or it["domain"] in PROTECTED:
            raise ValueError("това не се маха от каталога")
        dom = it["domain"]
        for entry in hass.config_entries.async_entries(dom):
            await hass.config_entries.async_remove(entry.entry_id)
        path = hass.config.path("custom_components", dom)
        await hass.async_add_executor_job(lambda: shutil.rmtree(path, ignore_errors=True))
    except Exception as err:  # noqa: BLE001
        connection.send_error(msg["id"], "remove", str(err))
        return
    connection.send_result(msg["id"], {"domain": dom, "restart": True})
