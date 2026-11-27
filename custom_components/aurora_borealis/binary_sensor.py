"""Bz southward binary sensor."""
from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .sensor import device


async def async_setup_entry(hass, entry, async_add_entities) -> None:
    async_add_entities([BzSouth(hass.data[DOMAIN][entry.entry_id], entry)])


class BzSouth(CoordinatorEntity, BinarySensorEntity):
    _attr_has_entity_name = True
    _attr_name = "Bz südwärts"
    _attr_icon = "mdi:arrow-down-bold"

    def __init__(self, coord, entry) -> None:
        super().__init__(coord)
        self._attr_unique_id = f"{entry.entry_id}_bz_south"
        self._attr_device_info = device(entry)

    @property
    def is_on(self):
        bz = (self.coordinator.data or {}).get("bz")
        return None if bz is None else bz < -3
