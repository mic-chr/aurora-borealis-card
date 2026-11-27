"""NOAA SWPC data coordinator."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import DOMAIN, SCAN_MINUTES, URL_KP_1M, URL_KP_FC, URL_MAG, URL_SPEED

_LOGGER = logging.getLogger(__name__)


def _f(v: Any) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _last(data: Any) -> dict:
    if isinstance(data, list) and data and isinstance(data[-1], dict):
        return data[-1]
    return data if isinstance(data, dict) else {}


class AuroraCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Fetch Kp, Bz/Bt and solar wind from NOAA."""

    def __init__(self, hass: HomeAssistant) -> None:
        super().__init__(hass, _LOGGER, name=DOMAIN, update_interval=timedelta(minutes=SCAN_MINUTES))

    async def _get(self, url: str) -> Any:
        session = async_get_clientsession(self.hass)
        async with session.get(url, timeout=20) as resp:
            resp.raise_for_status()
            return await resp.json(content_type=None)

    async def _async_update_data(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        ok = 0
        for key, url in (("kp", URL_KP_1M), ("fc", URL_KP_FC), ("mag", URL_MAG), ("spd", URL_SPEED)):
            try:
                out[key] = await self._get(url)
                ok += 1
            except Exception as err:  # noqa: BLE001
                _LOGGER.debug("NOAA %s failed: %s", url, err)
        if not ok:
            raise UpdateFailed("NOAA SWPC not reachable")

        kp = _last(out.get("kp"))
        mag = _last(out.get("mag"))
        spd = _last(out.get("spd"))
        data: dict[str, Any] = {
            "kp": _f(kp.get("estimated_kp")),
            "kp_time": kp.get("time_tag"),
            "bz": _f(mag.get("bz_gsm")),
            "bt": _f(mag.get("bt")),
            "mag_time": mag.get("time_tag"),
            "speed": _f(spd.get("proton_speed")),
            "speed_time": spd.get("time_tag"),
            "kp_max_24h": None,
        }
        now = datetime.now(timezone.utc)
        best = None
        fc = out.get("fc")
        for row in fc if isinstance(fc, list) else []:
            if not isinstance(row, dict):
                continue
            try:
                t = datetime.fromisoformat(str(row["time_tag"]).replace("Z", "")).replace(tzinfo=timezone.utc)
            except (KeyError, ValueError):
                continue
            k = _f(row.get("kp"))
            if k is not None and now - timedelta(hours=3) <= t <= now + timedelta(hours=24):
                best = k if best is None or k > best else best
        data["kp_max_24h"] = best
        return data
