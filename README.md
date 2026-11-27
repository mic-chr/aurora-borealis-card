# Aurora Borealis · Nordlicht für Home Assistant

## Installation per HACS (alles in einem Schritt · alt i ett)

1. HACS → ⋮ → *Benutzerdefinierte Repositories* → `https://github.com/mic-chr/aurora-borealis-card`, Kategorie **Integration** → Herunterladen → HA neu starten.
2. Einstellungen → Geräte & Dienste → *Integration hinzufügen* → **Aurora Borealis** (NOAA-Aurora-Sensor, Wetter-Entität und Sonne wählen).
3. Fertig: Sensoren (`sensor.aurora_kp_echtzeit`, `…_bz`, `…_bt`, `…_sonnenwind_geschwindigkeit`, `…_kp_max_24h`, `…_nordlicht_chance`, `binary_sensor.aurora_bz_suedwaerts`), die Karte `custom:aurora-borealis-card` (ohne manuelle Ressource) und ein eigenes Dashboard **„Nordlicht"** in der Seitenleiste sind da. Browser-Cache leeren (Strg+F5).

**NB:** Samme steg – kategori *Integration*, start HA på nytt, legg til «Aurora Borealis» under Enheter og tjenester. Sensorer, kort og eget dashbord «Nordlicht» i sidemenyen følger med.
**EN:** Same steps – category *Integration*, restart HA, add “Aurora Borealis” under Devices & services. Sensors, the card and an own “Nordlicht” sidebar dashboard are included.

Die manuellen Varianten (nur Karte, YAML-Paket, YAML-Dashboard) unten funktionieren weiterhin. Nach Änderungen an `aurora-borealis-card.js` `scripts/sync.sh` ausführen.

---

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


---

## Sensoren & eigenes Dashboard · Sensorer og eget dashbord · Sensors & own dashboard

**DE:** `packages/aurora_sensors.yaml` legt echte HA-Sensoren aus NOAA-Daten an (Kp Echtzeit, Kp max. 24 h, Bz, Bt, Sonnenwind, „Bz südwärts", Sichtchance). Datei nach `/config/packages/` kopieren, in `configuration.yaml` `homeassistant: packages: !include_dir_named packages` aktivieren, HA neu starten. `aurora-sensors-dashboard.yaml` ist ein separates Dashboard (Tab „Sensoren" mit Kacheln/Verläufen, Tab „Karte" mit der Karte, die diese Sensoren per `kp_entity`/`bz_entity`/`speed_entity` nutzt).

**NB:** `packages/aurora_sensors.yaml` lager ekte HA-sensorer fra NOAA-data. Kopier til `/config/packages/`, aktiver pakker i `configuration.yaml` og start HA på nytt. `aurora-sensors-dashboard.yaml` er et eget dashbord.

**EN:** `packages/aurora_sensors.yaml` creates real HA sensors from NOAA data. Copy it to `/config/packages/`, enable packages in `configuration.yaml`, restart HA. `aurora-sensors-dashboard.yaml` is a separate dashboard.

### Karte: 12-h-Animation (NOAA OVATION)
Optionen: `map_hours` (1–24, Standard 12), `map_step` (Minuten zwischen Bildern, Standard 15), `map_autoplay` (Standard false). Play/Pause und Slider unter der Karte; ist der Animationsordner nicht erreichbar, zeigt die Karte das statische NOAA-Bild.
