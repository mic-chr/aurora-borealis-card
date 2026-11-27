"""Aurora Borealis: NOAA sensors, animated card and own dashboard panel."""
from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from .const import CARD_FILE, DOMAIN, PANEL_FILE, PANEL_URL, URL_BASE
from .coordinator import AuroraCoordinator

PLATFORMS = ["sensor", "binary_sensor"]
VERSION = "2.1.0"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    coord = AuroraCoordinator(hass)
    await coord.async_config_entry_first_refresh()
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coord

    if not hass.data[DOMAIN].get("_frontend"):
        here = Path(__file__).parent / "frontend"
        await hass.http.async_register_static_paths([
            StaticPathConfig(f"{URL_BASE}/{CARD_FILE}", str(here / CARD_FILE), False),
            StaticPathConfig(f"{URL_BASE}/{PANEL_FILE}", str(here / PANEL_FILE), False),
        ])
        # card is available in every dashboard without adding a resource manually
        frontend.add_extra_js_url(hass, f"{URL_BASE}/{CARD_FILE}?v={VERSION}")
        await panel_custom.async_register_panel(
            hass,
            webcomponent_name="aurora-panel",
            frontend_url_path=PANEL_URL,
            module_url=f"{URL_BASE}/{PANEL_FILE}?v={VERSION}",
            sidebar_title="Nordlicht",
            sidebar_icon="mdi:weather-night",
            require_admin=False,
            config={"entry_id": entry.entry_id},
        )
        hass.data[DOMAIN]["_frontend"] = True

    entry.async_on_unload(entry.add_update_listener(_reload))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return ok
