"""Aurora sensors."""
from __future__ import annotations

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfSpeed, PERCENTAGE
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import CONF_AURORA, CONF_SUN, CONF_WEATHER, DEFAULT_AURORA, DEFAULT_SUN, DEFAULT_WEATHER, DOMAIN

SENSORS = {
    "kp": ("Kp Echtzeit", None, "mdi:magnet-on", "kp_time"),
    "kp_max_24h": ("Kp Max 24h", None, "mdi:chart-bar", None),
    "bz": ("Bz", "nT", "mdi:compass-outline", "mag_time"),
    "bt": ("Bt", "nT", "mdi:magnet", "mag_time"),
    "speed": ("Sonnenwind Geschwindigkeit", "km/s", "mdi:weather-windy", "speed_time"),
}


def device(entry: ConfigEntry) -> DeviceInfo:
    return DeviceInfo(identifiers={(DOMAIN, entry.entry_id)}, name="Aurora", manufacturer="NOAA SWPC", entry_type="service")


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    coord = hass.data[DOMAIN][entry.entry_id]
    ents: list[SensorEntity] = [AuroraSensor(coord, entry, k) for k in SENSORS]
    ents.append(AuroraChance(coord, entry))
    async_add_entities(ents)


class AuroraSensor(CoordinatorEntity, SensorEntity):
    _attr_has_entity_name = True
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coord, entry, key: str) -> None:
        super().__init__(coord)
        self._key = key
        name, unit, icon, self._time = SENSORS[key]
        self._attr_name = name
        self._attr_native_unit_of_measurement = unit
        self._attr_icon = icon
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_device_info = device(entry)

    @property
    def native_value(self):
        return (self.coordinator.data or {}).get(self._key)

    @property
    def extra_state_attributes(self):
        t = (self.coordinator.data or {}).get(self._time) if self._time else None
        return {"noaa_time": t} if t else None


class AuroraChance(CoordinatorEntity, SensorEntity):
    """Viewing chance = activity x clear sky x darkness (in %)."""

    _attr_has_entity_name = True
    _attr_name = "Nordlicht Chance"
    _attr_icon = "mdi:aurora"
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_state_class = SensorStateClass.MEASUREMENT

    def __init__(self, coord, entry) -> None:
        super().__init__(coord)
        o = {**entry.data, **entry.options}
        self._aurora = o.get(CONF_AURORA, DEFAULT_AURORA)
        self._weather = o.get(CONF_WEATHER, DEFAULT_WEATHER)
        self._sun = o.get(CONF_SUN, DEFAULT_SUN)
        self._attr_unique_id = f"{entry.entry_id}_chance"
        self._attr_device_info = device(entry)

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        self.async_on_remove(async_track_state_change_event(
            self.hass, [self._aurora, self._weather, self._sun], self._changed))

    @callback
    def _changed(self, _event) -> None:
        self.async_write_ha_state()

    @property
    def native_value(self):
        def num(v):
            try:
                return float(v)
            except (TypeError, ValueError):
                return 0.0

        st = self.hass.states.get(self._aurora)
        prob = num(st.state) / 100 if st else 0.0
        kp = num((self.coordinator.data or {}).get("kp"))
        act = max(prob, 0.9 * min(max((kp - 2) / 6, 0), 1))
        w = self.hass.states.get(self._weather)
        cloud = num(w.attributes.get("cloud_coverage")) if w else 0.0
        s = self.hass.states.get(self._sun)
        elev = num(s.attributes.get("elevation")) if s else 0.0
        dark = min(max((-6 - elev) / 12, 0), 1)
        return round(act * (1 - cloud / 100) * dark * 100)
