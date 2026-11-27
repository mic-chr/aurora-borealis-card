"""Config flow."""
from __future__ import annotations

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_AURORA, CONF_SUN, CONF_WEATHER, DEFAULT_AURORA, DEFAULT_SUN, DEFAULT_WEATHER, DOMAIN


def _schema(d: dict) -> vol.Schema:
    return vol.Schema({
        vol.Required(CONF_AURORA, default=d.get(CONF_AURORA, DEFAULT_AURORA)): selector.EntitySelector(selector.EntitySelectorConfig(domain="sensor")),
        vol.Required(CONF_WEATHER, default=d.get(CONF_WEATHER, DEFAULT_WEATHER)): selector.EntitySelector(selector.EntitySelectorConfig(domain="weather")),
        vol.Required(CONF_SUN, default=d.get(CONF_SUN, DEFAULT_SUN)): selector.EntitySelector(selector.EntitySelectorConfig(domain="sun")),
    })


class AuroraFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            return self.async_create_entry(title="Aurora Borealis", data=user_input)
        return self.async_show_form(step_id="user", data_schema=_schema({}))

    @staticmethod
    @callback
    def async_get_options_flow(entry):
        return AuroraOptions()


class AuroraOptions(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        cur = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(step_id="init", data_schema=_schema(cur))
