# Aurora Borealis Card 🌌

**DE** · Animiertes Nordlicht-Dashboard für Home Assistant (voreingestellt: Ulsteinvik).
**NB** · Animert nordlys-dashbord for Home Assistant (standard: Ulsteinvik).
**EN** · Animated northern-lights dashboard card for Home Assistant (default: Ulsteinvik).

Aurora probability (NOAA), Kp index + 3-day forecast, Bz, solar wind, clouds, moon phase, darkness and weather – with an animated sky.
Languages: `de`, `nb`, `en` (automatic from your HA profile, or `language: de|nb|en`).

## Install (HACS)
1. HACS → ⋮ → Custom repositories → this repo, category **Dashboard**
2. Download, clear browser cache
3. Add the card: `type: custom:aurora-borealis-card` (a visual editor is included)

Wide screens: use a sections view with `max_columns: 4` and `column_span: 4` (see `aurora-dashboard.yaml`), or a `panel` view.

## Configuration

```yaml
type: custom:aurora-borealis-card
language: auto            # auto | de | nb | en
title:                    # empty = "<Nordlicht> · <location>"
location: Ulsteinvik
height: auto              # auto (scales with width) or pixels
show_chart: true
show_map: true
show_footer: true
show_clock: true
tiles:                    # remove, add or reorder
  - score                 # score kp bz wind clouds moon dark weather
  - kp
  - bz
  - wind
  - clouds
  - moon
  - dark
  - weather
  - entity: sensor.sauna_temp     # any own sensor
    name: Sauna                   # optional
    unit: °C                      # optional
    decimals: 1                   # optional
    attribute: temperature        # optional (show an attribute instead of the state)
    sub: Wood stove               # optional text line
    color: "#ff9a3c"              # optional accent
```

### Entities (all optional – defaults match Ulsteinvik)
| Option | Default | Purpose |
|---|---|---|
| `aurora_entity` | `sensor.aurora_aurora_visibility_synlighet` | aurora probability (%) |
| `aurora_alert_entity` | `binary_sensor.aurora_aurora_visibility_synlighetsvarsel` | alert badge |
| `weather_entity` | `weather.varmelding_fra_yr_for_ulsteinvik_ulsteinvik` | clouds, temperature, wind, humidity, condition |
| `forecast_entity` | – | second weather entity as fallback |
| `cloud_entity` / `temp_entity` / `wind_entity` / `humidity_entity` | – | own sensors override the weather entity |
| `moon_entity` | `sensor.moon_fase` | moon phase name |
| `sun_entity` | `sun.sun` | elevation, sunrise/sunset |
| `kp_entity` / `bz_entity` / `speed_entity` | – | own sensors instead of NOAA |
| `noaa_fetch` | `true` | fetch Kp/Bz/solar wind/map from NOAA in the browser |
| `demo` | `false` | simulate a strong storm |

Tiles are clickable: Home Assistant entities open the more-info dialog with history; NOAA values open the NOAA page (or the history of your own `kp_entity` etc.).

## Extras
- `nordlicht-warnung-automation.yaml` – push notification when aurora chance, clear sky and darkness line up.
- `aurora-dashboard.yaml` – ready-made dashboard.

Data: NOAA SWPC, Home Assistant. MIT license.
