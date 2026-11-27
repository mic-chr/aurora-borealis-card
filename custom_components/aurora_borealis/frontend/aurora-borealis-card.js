/*!
 * aurora-borealis-card  v2  –  animated northern-lights dashboard card for Home Assistant
 * animiertes Nordlicht-Dashboard · animert nordlys-dashbord
 *
 * Languages: de · nb · en  (language: auto | de | nb | en)
 * Defaults point to Ulsteinvik (62.34 N, 5.85 E) – every entity is configurable.
 *
 * Data: Home Assistant entities + NOAA SWPC (fetched in the browser: Kp, forecast, Bz, solar wind, map)
 *
 * Install: HACS → custom repository (category "Dashboard"), then
 *   type: custom:aurora-borealis-card
 */

const NOAA = 'https://services.swpc.noaa.gov';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const mixRgb = (a, b, k) => a.map((v, i) => Math.round(lerp(v, b[i], k)));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const tpl = (s, v = {}) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined || v[k] === null ? '' : v[k]));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function seeded(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/* ------------------------------------------------------------------ */
/* Translations                                                        */
/* ------------------------------------------------------------------ */
const I18N = {
  de: {
    locale: 'de-DE', name: 'Deutsch',
    title: 'Nordlicht', chip: 'Nordlicht-Warnung', cap: 'Aurora-Wahrscheinlichkeit (NOAA)',
    chartTitle: 'Kp-Index · Verlauf & 3-Tage-Prognose', mapTitle: 'Aurora-Vorhersage Nordhalbkugel (NOAA OVATION)',
    footer: 'Daten: NOAA SWPC · Home Assistant · Faustregel für {loc}: am Nordhorizont ab etwa Kp 3–4 möglich, über Kopf erst bei starken Stürmen.',
    mapAlt: 'NOAA Aurora-Vorhersage', loadingForecast: 'Prognose wird von NOAA geladen …', loading: 'wird geladen …', noData: 'keine Daten', now: 'JETZT', block3h: '3-h-Block', play: 'Animation abspielen', pause: 'Pause', live: 'AKTUELL', frames: '{n} Bilder',
    tiles: { score: 'Sicht-Score', kp: 'Kp-Index', bz: 'Bz-Magnetfeld', wind: 'Sonnenwind', clouds: 'Wolken', moon: 'Mond', dark: 'Dunkelheit', weather: 'Wetter' },
    scoreSub: 'Aktivität × klar × dunkel × Mond', stormG: 'Geomagnetischer Sturm {g}', kpCalm: 'Ruhig', kpUnrest: 'Unruhig',
    bzSouth: 'Südwärts – Tor offen ✓', bzSlight: 'Leicht südwärts', bzNorth: 'Nordwärts – eher ruhig', measured: 'Messung {t}',
    illuminated: '% beleuchtet', sunDeg: '° Sonne', rise: 'Aufgang {t}', set: 'Untergang {t}', windSub: 'Wind {w} {u}', humSub: '{h} % rF',
    phases: { day: 'Tag', civil: 'Bürgerl. Dämmerung', nautical: 'Naut. Dämmerung', astro: 'Astron. Dämmerung', night: 'Nacht' },
    tooLight: 'Noch zu hell', sunUp: 'Sonne über dem Horizont', darkFrom: 'dunkel ab ca. {t}', twilight: 'Dämmerung – noch nicht dunkel genug',
    activeCloudy: 'Aktiv – aber bewölkt', vNone: 'Keine Chance', vUnlikely: 'Unwahrscheinlich', vPossible: 'Möglich', vGood: 'Gute Chancen', vGo: 'Jetzt rausgehen!',
    subQuiet: 'Geomagnetisch ruhig – derzeit kein Nordlicht erwartet', subClouds: 'Wolken ({c} %) verdecken den Himmel',
    subNotDark: 'Noch nicht richtig dunkel – später erneut prüfen', subMoon: 'Heller Mond stört etwas – Blick nach Norden, weg vom Mond',
    subClear: 'Klarer, dunkler Himmel – Blick nach Norden',
    moon: { new_moon: 'Neumond', waxing_crescent: 'Zunehmende Sichel', first_quarter: 'Erstes Viertel', waxing_gibbous: 'Zunehmender Mond', full_moon: 'Vollmond', waning_gibbous: 'Abnehmender Mond', last_quarter: 'Letztes Viertel', waning_crescent: 'Abnehmende Sichel' },
    cond: { 'clear-night': 'Klar', sunny: 'Sonnig', cloudy: 'Bedeckt', partlycloudy: 'Teils bewölkt', rainy: 'Regen', pouring: 'Starkregen', snowy: 'Schnee', 'snowy-rainy': 'Schneeregen', fog: 'Nebel', windy: 'Windig', 'windy-variant': 'Windig', lightning: 'Gewitter', 'lightning-rainy': 'Gewitter', hail: 'Hagel', exceptional: 'Außergewöhnlich' },
    ed: { language: 'Sprache', title: 'Titel (leer = automatisch)', location: 'Ort (für Titel & Fußzeile)', tiles: 'Angezeigte Kacheln', show_chart: 'Kp-Diagramm', show_map: 'Aurora-Karte', show_footer: 'Fußzeile', show_clock: 'Uhrzeit', height: 'Höhe der Szene in px (leer = automatisch)',
      aurora_entity: 'Aurora-Wahrscheinlichkeit (Sensor, %)', aurora_alert_entity: 'Aurora-Warnung (binary_sensor)', weather_entity: 'Wetter-Entität (Wolken, Temperatur, Wind)', forecast_entity: 'Zweite Wetter-Entität (Fallback)',
      cloud_entity: 'Wolken-Sensor in % (optional)', temp_entity: 'Temperatur-Sensor (optional)', wind_entity: 'Wind-Sensor (optional)', humidity_entity: 'Luftfeuchte-Sensor (optional)', moon_entity: 'Mond-Sensor', sun_entity: 'Sonne (sun.sun)',
      kp_entity: 'Kp-Sensor (optional, sonst NOAA)', bz_entity: 'Bz-Sensor (optional, sonst NOAA)', speed_entity: 'Sonnenwind-Sensor (optional, sonst NOAA)' },
    langAuto: 'Automatisch',
  },
  nb: {
    locale: 'nb-NO', name: 'Norsk',
    title: 'Nordlys', chip: 'Nordlysvarsel', cap: 'Nordlys-sannsynlighet (NOAA)',
    chartTitle: 'Kp-indeks · historikk og 3-dagersvarsel', mapTitle: 'Nordlysvarsel for den nordlige halvkule (NOAA OVATION)',
    footer: 'Data: NOAA SWPC · Home Assistant · Tommelfingerregel for {loc}: mot nordhorisonten fra ca. Kp 3–4, rett over hodet først ved sterke stormer.',
    mapAlt: 'NOAA nordlysvarsel', loadingForecast: 'Varselet lastes fra NOAA …', loading: 'laster …', noData: 'ingen data', now: 'NÅ', block3h: '3-timers blokk', play: 'Spill av animasjon', pause: 'Pause', live: 'NÅ', frames: '{n} bilder',
    tiles: { score: 'Siktscore', kp: 'Kp-indeks', bz: 'Bz-magnetfelt', wind: 'Solvind', clouds: 'Skyer', moon: 'Måne', dark: 'Mørke', weather: 'Vær' },
    scoreSub: 'Aktivitet × klart × mørkt × måne', stormG: 'Geomagnetisk storm {g}', kpCalm: 'Rolig', kpUnrest: 'Urolig',
    bzSouth: 'Sørover – porten er åpen ✓', bzSlight: 'Svakt sørover', bzNorth: 'Nordover – ganske rolig', measured: 'Målt {t}',
    illuminated: '% belyst', sunDeg: '° sol', rise: 'Soloppgang {t}', set: 'Solnedgang {t}', windSub: 'Vind {w} {u}', humSub: '{h} % RF',
    phases: { day: 'Dag', civil: 'Borgerlig skumring', nautical: 'Nautisk skumring', astro: 'Astronomisk skumring', night: 'Natt' },
    tooLight: 'Fortsatt for lyst', sunUp: 'Sola er over horisonten', darkFrom: 'mørkt fra ca. {t}', twilight: 'Skumring – ikke mørkt nok ennå',
    activeCloudy: 'Aktivt – men skyet', vNone: 'Ingen sjanse', vUnlikely: 'Usannsynlig', vPossible: 'Mulig', vGood: 'God sjanse', vGo: 'Gå ut nå!',
    subQuiet: 'Geomagnetisk rolig – ikke ventet nordlys nå', subClouds: 'Skyer ({c} %) dekker himmelen',
    subNotDark: 'Ikke helt mørkt ennå – sjekk igjen senere', subMoon: 'Sterk måne forstyrrer litt – se mot nord, bort fra månen',
    subClear: 'Klar, mørk himmel – se mot nord',
    moon: { new_moon: 'Nymåne', waxing_crescent: 'Tiltakende månesigd', first_quarter: 'Første kvarter', waxing_gibbous: 'Tiltakende måne', full_moon: 'Fullmåne', waning_gibbous: 'Avtagende måne', last_quarter: 'Siste kvarter', waning_crescent: 'Avtagende månesigd' },
    cond: { 'clear-night': 'Klart', sunny: 'Sol', cloudy: 'Overskyet', partlycloudy: 'Delvis skyet', rainy: 'Regn', pouring: 'Styrtregn', snowy: 'Snø', 'snowy-rainy': 'Sludd', fog: 'Tåke', windy: 'Vind', 'windy-variant': 'Vind', lightning: 'Torden', 'lightning-rainy': 'Torden', hail: 'Hagl', exceptional: 'Ekstremt' },
    ed: { language: 'Språk', title: 'Tittel (tom = automatisk)', location: 'Sted (for tittel og bunntekst)', tiles: 'Viste felt', show_chart: 'Kp-diagram', show_map: 'Nordlyskart', show_footer: 'Bunntekst', show_clock: 'Klokke', height: 'Høyde på scenen i px (tom = automatisk)',
      aurora_entity: 'Nordlys-sannsynlighet (sensor, %)', aurora_alert_entity: 'Nordlysvarsel (binary_sensor)', weather_entity: 'Vær-entitet (skyer, temperatur, vind)', forecast_entity: 'Andre vær-entitet (reserve)',
      cloud_entity: 'Skysensor i % (valgfri)', temp_entity: 'Temperatursensor (valgfri)', wind_entity: 'Vindsensor (valgfri)', humidity_entity: 'Fuktighetssensor (valgfri)', moon_entity: 'Månesensor', sun_entity: 'Sol (sun.sun)',
      kp_entity: 'Kp-sensor (valgfri, ellers NOAA)', bz_entity: 'Bz-sensor (valgfri, ellers NOAA)', speed_entity: 'Solvind-sensor (valgfri, ellers NOAA)' },
    langAuto: 'Automatisk',
  },
  en: {
    locale: 'en-GB', name: 'English',
    title: 'Northern lights', chip: 'Aurora alert', cap: 'Aurora probability (NOAA)',
    chartTitle: 'Kp index · history & 3-day forecast', mapTitle: 'Aurora forecast, northern hemisphere (NOAA OVATION)',
    footer: 'Data: NOAA SWPC · Home Assistant · Rule of thumb for {loc}: on the northern horizon from about Kp 3–4, overhead only in strong storms.',
    mapAlt: 'NOAA aurora forecast', loadingForecast: 'Loading forecast from NOAA …', loading: 'loading …', noData: 'no data', now: 'NOW', block3h: '3-h block', play: 'Play animation', pause: 'Pause', live: 'LATEST', frames: '{n} frames',
    tiles: { score: 'View score', kp: 'Kp index', bz: 'Bz field', wind: 'Solar wind', clouds: 'Clouds', moon: 'Moon', dark: 'Darkness', weather: 'Weather' },
    scoreSub: 'Activity × clear × dark × moon', stormG: 'Geomagnetic storm {g}', kpCalm: 'Quiet', kpUnrest: 'Unsettled',
    bzSouth: 'Southward – gate open ✓', bzSlight: 'Slightly southward', bzNorth: 'Northward – rather quiet', measured: 'Measured {t}',
    illuminated: '% lit', sunDeg: '° sun', rise: 'Sunrise {t}', set: 'Sunset {t}', windSub: 'Wind {w} {u}', humSub: '{h} % RH',
    phases: { day: 'Day', civil: 'Civil twilight', nautical: 'Nautical twilight', astro: 'Astronomical twilight', night: 'Night' },
    tooLight: 'Still too bright', sunUp: 'Sun above the horizon', darkFrom: 'dark from about {t}', twilight: 'Twilight – not dark enough yet',
    activeCloudy: 'Active – but cloudy', vNone: 'No chance', vUnlikely: 'Unlikely', vPossible: 'Possible', vGood: 'Good chance', vGo: 'Go outside now!',
    subQuiet: 'Geomagnetically quiet – no aurora expected right now', subClouds: 'Clouds ({c} %) are covering the sky',
    subNotDark: 'Not properly dark yet – check again later', subMoon: 'Bright moon interferes a little – look north, away from the moon',
    subClear: 'Clear, dark sky – look north',
    moon: { new_moon: 'New moon', waxing_crescent: 'Waxing crescent', first_quarter: 'First quarter', waxing_gibbous: 'Waxing gibbous', full_moon: 'Full moon', waning_gibbous: 'Waning gibbous', last_quarter: 'Last quarter', waning_crescent: 'Waning crescent' },
    cond: { 'clear-night': 'Clear', sunny: 'Sunny', cloudy: 'Overcast', partlycloudy: 'Partly cloudy', rainy: 'Rain', pouring: 'Heavy rain', snowy: 'Snow', 'snowy-rainy': 'Sleet', fog: 'Fog', windy: 'Windy', 'windy-variant': 'Windy', lightning: 'Thunderstorm', 'lightning-rainy': 'Thunderstorm', hail: 'Hail', exceptional: 'Exceptional' },
    ed: { language: 'Language', title: 'Title (empty = automatic)', location: 'Location (for title & footer)', tiles: 'Visible tiles', show_chart: 'Kp chart', show_map: 'Aurora map', show_footer: 'Footer', show_clock: 'Clock', height: 'Scene height in px (empty = automatic)',
      aurora_entity: 'Aurora probability (sensor, %)', aurora_alert_entity: 'Aurora alert (binary_sensor)', weather_entity: 'Weather entity (clouds, temperature, wind)', forecast_entity: 'Second weather entity (fallback)',
      cloud_entity: 'Cloud cover sensor in % (optional)', temp_entity: 'Temperature sensor (optional)', wind_entity: 'Wind sensor (optional)', humidity_entity: 'Humidity sensor (optional)', moon_entity: 'Moon sensor', sun_entity: 'Sun (sun.sun)',
      kp_entity: 'Kp sensor (optional, else NOAA)', bz_entity: 'Bz sensor (optional, else NOAA)', speed_entity: 'Solar wind sensor (optional, else NOAA)' },
    langAuto: 'Automatic',
  },
};
const TILE_IDS = ['score', 'kp', 'bz', 'wind', 'clouds', 'moon', 'dark', 'weather'];

function detectLang(hass, pref) {
  if (pref && pref !== 'auto' && I18N[pref]) return pref;
  const l = String((hass && ((hass.locale && hass.locale.language) || hass.language)) || (typeof navigator !== 'undefined' && navigator.language) || 'en').toLowerCase();
  if (l.startsWith('de')) return 'de';
  if (/^(nb|nn|no)/.test(l)) return 'nb';
  return 'en';
}

const SYNODIC = 29.530588853;
function moonPhase(date) {
  const ref = Date.UTC(2000, 0, 6, 18, 14); // known new moon
  const d = (date.getTime() - ref) / 86400000 / SYNODIC;
  return ((d % 1) + 1) % 1; // 0 new, 0.5 full
}
const moonIllum = (p) => (1 - Math.cos(p * TAU)) / 2;
function moonBucket(p) {
  const i = Math.floor(((p + 1 / 16) % 1) * 8);
  return ['new_moon', 'waxing_crescent', 'first_quarter', 'waxing_gibbous', 'full_moon', 'waning_gibbous', 'last_quarter', 'waning_crescent'][i];
}

const kpColor = (kp) =>
  kp < 3 ? '#46e6a0' : kp < 4 ? '#a6e64a' : kp < 5 ? '#ffd54a' : kp < 6 ? '#ff9a3c' : kp < 7 ? '#ff5a4a' : '#ff3fb4';
const gScale = (kp) => (kp >= 9 ? 'G5' : kp >= 8 ? 'G4' : kp >= 7 ? 'G3' : kp >= 6 ? 'G2' : kp >= 5 ? 'G1' : null);

function parseTime(t) {
  if (!t) return null;
  let s = String(t).trim().replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(s)) s += 'Z';
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

/* NOAA JSON comes as array-of-arrays (with header) or array-of-objects */
function rowsToObjects(arr) {
  if (!Array.isArray(arr) || !arr.length) return [];
  if (Array.isArray(arr[0])) {
    const head = arr[0].map((h) => String(h).toLowerCase());
    return arr.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  }
  return arr.map((o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v])));
}

class AuroraBorealisCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }
  static getConfigElement() {
    return document.createElement('aurora-borealis-card-editor');
  }
  getCardSize() {
    return 10;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  setConfig(config) {
    this._cfg = Object.assign(
      {
        title: null, // null = "<Nordlicht> · <location>"
        location: 'Ulsteinvik',
        language: 'auto', // auto | de | nb | en
        height: 'auto', // number (px) or 'auto' (scales with card width)
        tiles: null, // null = all; list of ids and/or custom tiles, see README
        show_chart: true,
        show_map: true,
        show_footer: true,
        show_clock: true,
        map_hours: 12, // length of the OVATION animation
        map_step: 15, // minutes between animation frames (NOAA publishes every 5)
        map_autoplay: false,
        aurora_entity: 'sensor.aurora_aurora_visibility_synlighet',
        aurora_alert_entity: 'binary_sensor.aurora_aurora_visibility_synlighetsvarsel',
        weather_entity: 'weather.varmelding_fra_yr_for_ulsteinvik_ulsteinvik',
        forecast_entity: null, // optional second weather entity as fallback
        cloud_entity: null, // optional cloud-cover sensor in %
        temp_entity: null,
        wind_entity: null,
        humidity_entity: null,
        moon_entity: 'sensor.moon_fase',
        sun_entity: 'sun.sun',
        kp_entity: null, // optional: own Kp sensor instead of NOAA
        bz_entity: null, // optional
        speed_entity: null, // optional solar wind speed sensor
        noaa_fetch: true,
        refresh_minutes: 10,
        demo: false, // simulate a strong storm
      },
      config || {}
    );
    this._d = this._d || {};
    if (!this._root) this._build();
    this._applyLang();
    this._applyLayout();
    const fk = JSON.stringify([this._cfg.demo, this._cfg.noaa_fetch, this._cfg.refresh_minutes]);
    if (this.isConnected && fk !== this._fetchKey) this._startFetch();
    this._sig = null;
    if (this._hass) { this._collect(); this._renderUi(); }
  }

  /* ---------- build ---------- */
  _build() {
    this._root = this.attachShadow({ mode: 'open' });
    this._root.innerHTML = `
      <style>
        :host { display:block; container-type:inline-size; }
        ha-card { background:#04080f; color:#e8f1fb; overflow:hidden; border-radius:var(--ha-card-border-radius,16px);
          font-family:var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif); }
        .hero { position:relative; width:100%; background:#02050f; }
        canvas { position:absolute; inset:0; width:100%; height:100%; display:block; }
        .hero::after { content:''; position:absolute; inset:0; pointer-events:none;
          background:linear-gradient(to bottom, rgba(0,0,0,.50) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 62%, rgba(2,6,14,.78) 100%); }
        .hud { position:absolute; inset:0; z-index:2; padding:18px 22px; display:flex; flex-direction:column;
          justify-content:space-between; pointer-events:none; text-shadow:0 1px 12px rgba(0,0,0,.65); }
        .top { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
        .title { font-size:13px; letter-spacing:.18em; text-transform:uppercase; opacity:.85; }
        .clock { font-size:13px; letter-spacing:.08em; opacity:.7; font-variant-numeric:tabular-nums; text-align:right; }
        .chip { display:none; margin-top:6px; padding:4px 10px; border-radius:999px; font-size:11px; letter-spacing:.14em;
          text-transform:uppercase; background:rgba(60,255,160,.18); border:1px solid rgba(120,255,200,.6); color:#bfffe3;
          animation:pulse 1.8s ease-in-out infinite; }
        .chip.on { display:inline-block; }
        @keyframes pulse { 0%,100%{ box-shadow:0 0 0 0 rgba(80,255,170,.45);} 50%{ box-shadow:0 0 18px 4px rgba(80,255,170,.35);} }
        .verdict { display:flex; align-items:flex-end; gap:22px; flex-wrap:wrap; }
        .pct { font-size:76px; font-weight:200; line-height:.9; letter-spacing:-.02em; color:var(--vc,#9fe8c4);
          text-shadow:0 0 28px var(--vc,#9fe8c4), 0 0 60px rgba(60,255,160,.25); font-variant-numeric:tabular-nums; }
        .pct small { font-size:.34em; font-weight:300; margin-left:2px; opacity:.8; }
        .pct[data-t] { pointer-events:auto; cursor:pointer; }
        .vt .label { font-size:24px; font-weight:400; letter-spacing:.02em; }
        .vt .sub { font-size:14px; opacity:.8; margin-top:3px; max-width:52ch; }
        .vt .cap { font-size:11px; letter-spacing:.14em; text-transform:uppercase; opacity:.6; margin-bottom:6px; }

        .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px; padding:12px; }
        .tile { position:relative; padding:12px 14px 12px; border-radius:14px; overflow:hidden;
          background:linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02));
          border:1px solid rgba(255,255,255,.08); backdrop-filter:blur(6px); }
        .tile.click { cursor:pointer; transition:transform .15s, border-color .15s, background .15s; }
        .tile.click:hover { transform:translateY(-2px); border-color:rgba(255,255,255,.28); background:linear-gradient(160deg, rgba(255,255,255,.12), rgba(255,255,255,.04)); }
        .tile::before { content:''; position:absolute; left:0; top:0; bottom:0; width:3px; background:var(--acc,#46e6a0);
          box-shadow:0 0 14px var(--acc,#46e6a0); opacity:.9; }
        .tl { font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; opacity:.62; padding-right:46px; }
        .tv { font-size:30px; font-weight:300; margin-top:4px; line-height:1.1; font-variant-numeric:tabular-nums; }
        .tv small { font-size:13px; opacity:.65; margin-left:4px; font-weight:400; }
        .ts { font-size:12px; opacity:.7; margin-top:3px; min-height:1.2em; }
        .tile .ico { position:absolute; right:10px; top:10px; }
        .lower { display:grid; grid-template-columns:minmax(0,1fr); }
        .section { padding:4px 14px 14px; min-width:0; }
        .section h3 { margin:10px 2px 6px; font-size:11px; font-weight:500; letter-spacing:.16em; text-transform:uppercase; opacity:.62; }
        .muted { opacity:.55; font-size:13px; padding:14px 2px; }
        svg text { font-family:inherit; }
        .kp { overflow-x:auto; }
        .mapwrap { display:none; }
        .map { position:relative; }
        .mctl { position:absolute; left:0; right:0; bottom:0; display:none; align-items:center; gap:10px; padding:26px 12px 10px;
          background:linear-gradient(to top, rgba(0,0,0,.78), rgba(0,0,0,0)); }
        .map.anim .mctl { display:flex; }
        .mplay { all:unset; cursor:pointer; width:32px; height:32px; border-radius:50%; background:rgba(255,255,255,.18); display:grid; place-items:center; font-size:12px; flex:none; }
        .mplay:hover { background:rgba(255,255,255,.3); }
        .mrange { flex:1; min-width:0; accent-color:#46e6a0; }
        .mtime { font-size:12px; font-variant-numeric:tabular-nums; text-align:right; opacity:.92; white-space:nowrap; }
        .map { display:none; margin-top:2px; border-radius:14px; overflow:hidden; border:1px solid rgba(255,255,255,.08); background:#000; }
        .map img { display:block; width:100%; max-height:420px; object-fit:contain; }
        .foot { padding:0 16px 14px; font-size:11px; opacity:.45; }
        @container (max-width:600px){ .grid{ grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; padding:10px; } .tv{font-size:26px;} .tile{padding:10px 12px;} .tl{padding-right:36px;} }
        @media (max-width:560px){ .pct{font-size:58px;} .vt .label{font-size:20px;} .hud{padding:14px 16px;} }
        @container (min-width:900px){
          .pct{font-size:104px;} .vt .label{font-size:32px;} .vt .sub{font-size:16px;} .vt .cap{font-size:12px;}
          .title,.clock{font-size:15px;} .hud{padding:26px 36px;} .tv{font-size:36px;} .tl{font-size:11.5px;} .ts{font-size:13px;}
          .grid{gap:14px;padding:16px;} .section{padding:6px 18px 18px;}
        }
        @container (min-width:1100px){ .lower.two{ grid-template-columns:minmax(0,3fr) minmax(0,2fr); } }
        @container (min-width:1500px){
          .pct{font-size:136px;} .vt .label{font-size:42px;} .vt .sub{font-size:18px;} .tv{font-size:42px;} .hud{padding:32px 48px;}
        }
      </style>
      <ha-card>
        <div class="hero">
          <canvas></canvas>
          <div class="hud">
            <div class="top">
              <div><div class="title"></div><div class="chip"></div></div>
              <div class="clock"></div>
            </div>
            <div class="verdict">
              <div class="pct">–<small>%</small></div>
              <div class="vt"><div class="cap"></div><div class="label">…</div><div class="sub"></div></div>
            </div>
          </div>
        </div>
        <div class="grid"></div>
        <div class="lower">
          <div class="section chartwrap"><h3 class="chartTitle"></h3><div class="kp"></div></div>
          <div class="section mapwrap"><h3 class="mapTitle"></h3><div class="map"><img><div class="mctl"><button class="mplay" type="button">▶</button><input class="mrange" type="range" min="0" max="0" value="0"><span class="mtime"></span></div></div></div>
        </div>
        <div class="foot"></div>
      </ha-card>`;
    const $ = (s) => this._root.querySelector(s);
    this._el = {
      hero: $('.hero'), canvas: $('canvas'), title: $('.title'), clock: $('.clock'), chip: $('.chip'), cap: $('.cap'),
      pct: $('.pct'), label: $('.vt .label'), sub: $('.vt .sub'), grid: $('.grid'), kp: $('.kp'), lower: $('.lower'),
      chartwrap: $('.chartwrap'), chartTitle: $('.chartTitle'), mapTitle: $('.mapTitle'),
      map: $('.map'), mapImg: $('.map img'), mplay: $('.mplay'), mrange: $('.mrange'), mtime: $('.mtime'), mapwrap: $('.mapwrap'), foot: $('.foot'),
    };
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    this._ctx = this._el.canvas.getContext('2d');
    this._ac = document.createElement('canvas');
    this._actx = this._ac.getContext('2d');
    this._terrain = document.createElement('canvas');
    this._initSprites();
    this._initScene();
    this._A = 0.1;
    this._C = 0.5;
    this._light = 0;
    this._last = 0;
    this._visible = true;
    this._tz = 'Europe/Oslo';
    this._reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._loop = this._loop.bind(this);
    this._el.mapImg.onerror = () => {
      if (this._mapMode === 'anim') return;
      this._mapOk = false; this._el.map.style.display = 'none'; this._el.mapwrap.style.display = 'none'; this._updateLower();
    };
    this._el.mapImg.onload = () => { this._el.map.style.display = 'block'; this._mapOk = true; this._updateLower(); };
    this._el.mplay.addEventListener('click', () => this._toggleMap());
    this._el.mrange.addEventListener('input', () => this._scrubMap());
  }

  _applyLang() {
    this._lang = detectLang(this._hass, this._cfg.language);
    const L = (this._L = I18N[this._lang]);
    const c = this._cfg, e = this._el;
    e.title.textContent = c.title || `${L.title} · ${c.location}`;
    e.chip.textContent = L.chip;
    e.cap.textContent = L.cap;
    e.chartTitle.textContent = L.chartTitle;
    e.mapTitle.textContent = L.mapTitle;
    e.mapImg.alt = L.mapAlt;
    e.mplay.setAttribute('aria-label', L.play);
    e.mplay.title = L.play;
    e.foot.textContent = tpl(L.footer, { loc: c.location });
    e.foot.style.display = c.show_footer === false ? 'none' : '';
    e.clock.style.display = c.show_clock === false ? 'none' : '';
    this._updateLower();
  }

  _updateLower() {
    const c = this._cfg, e = this._el;
    const showChart = c.show_chart !== false;
    const showMap = c.show_map !== false && this._mapOk !== false;
    e.chartwrap.style.display = showChart ? '' : 'none';
    e.mapwrap.style.display = showMap && this._mapOk ? 'block' : 'none';
    e.lower.classList.toggle('two', showChart && showMap && !!this._mapOk);
    e.lower.style.display = showChart || (showMap && this._mapOk) ? '' : 'none';
  }

  _heroHeight(width) {
    const h = this._cfg.height;
    if (typeof h === 'number' && h > 0) return h;
    if (width < 560) return 330;
    return Math.round(clamp(width * 0.34, 360, 640));
  }

  _applyLayout() {
    if (!this._el) return;
    this._el.hero.style.height = this._heroHeight(this._el.hero.getBoundingClientRect().width || 600) + 'px';
    this._resize();
  }

  connectedCallback() {
    if (!this._root) return;
    this._ro = new ResizeObserver(() => { this._applyLayout(); this._maybeRerenderChart(); });
    this._ro.observe(this._el.hero);
    if ('IntersectionObserver' in window) {
      this._io = new IntersectionObserver((e) => (this._visible = e[0].isIntersecting), { threshold: 0.01 });
      this._io.observe(this._el.hero);
    }
    this._applyLayout();
    this._raf = requestAnimationFrame(this._loop);
    this._startFetch();
  }
  disconnectedCallback() {
    cancelAnimationFrame(this._raf);
    clearInterval(this._timer);
    this._stopMap();
    this._fetchKey = null;
    this._ro && this._ro.disconnect();
    this._io && this._io.disconnect();
  }

  /* ---------- hass in ---------- */
  _watched() {
    const c = this._cfg;
    const ids = [c.aurora_entity, c.aurora_alert_entity, c.weather_entity, c.forecast_entity, c.cloud_entity, c.temp_entity, c.wind_entity, c.humidity_entity, c.moon_entity, c.sun_entity, c.kp_entity, c.bz_entity, c.speed_entity];
    (Array.isArray(c.tiles) ? c.tiles : []).forEach((t) => { if (t && typeof t === 'object' && t.entity) ids.push(t.entity); });
    return ids.filter(Boolean);
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._cfg) return;
    if (hass.config && hass.config.time_zone) this._tz = hass.config.time_zone;
    const lang = detectLang(hass, this._cfg.language);
    let force = false;
    if (lang !== this._lang) { this._applyLang(); force = true; }
    const sig = this._watched().map((k) => { const s = hass.states[k]; return s ? s.last_updated : '-'; }).join(';');
    if (force || sig !== this._sig) {
      this._sig = sig;
      this._collect();
      this._renderUi();
    }
  }

  _collect() {
    const h = this._hass, c = this._cfg, d = this._d;
    const st = (e) => (e && h.states[e]) || null;
    const sv = (e) => { const s = st(e); return s && s.state !== 'unavailable' && s.state !== 'unknown' ? s.state : null; };
    const nv = (e) => num(sv(e));
    const unit = (e) => { const s = st(e); return s && s.attributes ? s.attributes.unit_of_measurement : undefined; };
    d.prob = nv(c.aurora_entity);
    d.alert = sv(c.aurora_alert_entity) === 'on';
    const w = st(c.weather_entity), wf = st(c.forecast_entity);
    const wa = (w && w.attributes) || {}, wfa = (wf && wf.attributes) || {};
    d.cloud = nv(c.cloud_entity) ?? num(wa.cloud_coverage) ?? num(wfa.cloud_coverage);
    d.temp = nv(c.temp_entity) ?? num(wa.temperature) ?? num(wfa.temperature);
    d.tempUnit = (c.temp_entity && unit(c.temp_entity)) || wa.temperature_unit || wfa.temperature_unit || '°C';
    d.hum = nv(c.humidity_entity) ?? num(wa.humidity) ?? num(wfa.humidity);
    d.wind = nv(c.wind_entity) ?? num(wa.wind_speed) ?? num(wfa.wind_speed);
    d.windUnit = (c.wind_entity && unit(c.wind_entity)) || wa.wind_speed_unit || wfa.wind_speed_unit || 'km/h';
    d.cond = (w && w.state) || (wf && wf.state) || '';
    const sun = st(c.sun_entity);
    d.sunElev = sun ? num(sun.attributes.elevation) : null;
    d.sunState = sun ? sun.state : null;
    d.sun = sun ? sun.attributes : {};
    d.moonState = sv(c.moon_entity);
    d.kpEntity = nv(c.kp_entity);
    d.bzEntity = nv(c.bz_entity);
    d.speedEntity = nv(c.speed_entity);
    if (c.demo) this._applyDemo();
  }

  _applyDemo() {
    const d = this._d;
    Object.assign(d, { prob: 78, alert: true, cloud: 14, sunElev: -32, sunState: 'below_horizon', cond: 'clear-night', temp: -6, wind: 9, hum: 71, windUnit: 'km/h', tempUnit: '°C' });
    const now = Date.now();
    const vals = [2.3, 3, 3.7, 4.3, 5.3, 6.3, 6.7, 5.7, 5, 4.3, 3.7, 3.3, 3, 2.7, 3, 2.3, 2, 2.3, 2, 1.7, 2, 2.3, 2, 1.7, 2, 2.3];
    d.kpSeries = vals.map((v, i) => ({ t: new Date(Math.floor(now / 10800000) * 10800000 + (i - 6) * 10800000), kp: v, kind: i < 7 ? 'observed' : 'predicted' }));
    d.kp = 6.3; d.kpRt = 5.7; d.bz = -11.4; d.speed = 642; d.speedAt = new Date();
    d.kpEntity = d.bzEntity = d.speedEntity = null;
  }

  /* ---------- NOAA fetch ---------- */
  _startFetch() {
    clearInterval(this._timer);
    this._fetchKey = JSON.stringify([this._cfg.demo, this._cfg.noaa_fetch, this._cfg.refresh_minutes]);
    this._fetchNoaa();
    this._timer = setInterval(() => this._fetchNoaa(), Math.max(2, this._cfg.refresh_minutes) * 60000);
  }

  /* ---------- OVATION map: latest frame + 12 h animation ---------- */
  _frameUrl(t) {
    const d = new Date(t), p = (n) => String(n).padStart(2, '0');
    return `${NOAA}/images/animations/ovation/north/aurora_N_${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}_${p(d.getUTCHours())}${p(d.getUTCMinutes())}.jpg`;
  }

  _probe(url, ms = 8000) {
    return new Promise((resolve) => {
      const im = new Image();
      const to = setTimeout(() => { im.onload = im.onerror = null; resolve(null); }, ms);
      im.onload = () => { clearTimeout(to); resolve(im); };
      im.onerror = () => { clearTimeout(to); resolve(null); };
      im.src = url;
    });
  }

  _setMap() {
    if (this._cfg.show_map === false || this._mapPlaying) return;
    this._initMap();
  }

  async _initMap() {
    const tok = (this._mapTok = (this._mapTok || 0) + 1);
    const step5 = 300000, base = Math.floor(Date.now() / step5) * step5;
    const tries = await Promise.all(Array.from({ length: 8 }, (_, i) => base - i * step5).map(async (t) => ({ t, im: await this._probe(this._frameUrl(t)) })));
    if (tok !== this._mapTok) return;
    const latest = tries.find((x) => x.im);
    if (latest) {
      this._mapMode = 'anim';
      this._mapLatest = latest.t;
      this._mapFrames = null;
      this._el.map.classList.add('anim');
      this._el.mapImg.src = this._frameUrl(latest.t);
      this._el.mrange.max = 0; this._el.mrange.value = 0;
      this._el.mtime.textContent = this._frameLabel(latest.t, true);
      if (this._cfg.map_autoplay) this._toggleMap();
    } else {
      // animation folder not reachable: fall back to NOAA's static forecast picture
      this._mapMode = 'static';
      this._el.map.classList.remove('anim');
      this._el.mapImg.src = `${NOAA}/images/aurora-forecast-northern-hemisphere.jpg?_=${Math.floor(Date.now() / 600000)}`;
    }
  }

  _frameLabel(t, live) {
    const s = new Date(t).toLocaleString(this._L.locale, { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: this._tz });
    return live ? `${s} · ${this._L.live}` : s;
  }

  async _loadFrames() {
    const L = this._L;
    const stepMs = Math.max(5, this._cfg.map_step) * 60000, hours = clamp(this._cfg.map_hours, 1, 24);
    const end = this._mapLatest, targets = [];
    for (let t = end - hours * 3600000; t <= end; t += stepMs) targets.push(t);
    const frames = new Array(targets.length).fill(null);
    let next = 0, done = 0;
    const worker = async () => {
      while (next < targets.length) {
        const i = next++, t = targets[i];
        for (const off of [0, -60000, 60000, -120000, 120000]) {
          const im = await this._probe(this._frameUrl(t + off), 6000);
          if (im) { frames[i] = { t: t + off, src: im.src, im }; break; }
        }
        done++;
        if (this._mapPlaying === false) return;
        this._el.mtime.textContent = `${done}/${targets.length}`;
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    this._mapFrames = frames.filter(Boolean);
    if (this._mapFrames.length < 3) { this._mapFrames = null; return false; }
    this._el.mrange.max = this._mapFrames.length - 1;
    this._el.mplay.title = tpl(L.frames, { n: this._mapFrames.length });
    return true;
  }

  _showFrame(i) {
    const f = this._mapFrames && this._mapFrames[i];
    if (!f) return;
    this._mapIdx = i;
    this._el.mapImg.src = f.src;
    this._el.mrange.value = i;
    this._el.mtime.textContent = this._frameLabel(f.t, i === this._mapFrames.length - 1);
  }

  async _toggleMap() {
    if (this._mapPlaying) { this._stopMap(); return; }
    this._mapPlaying = true;
    this._el.mplay.textContent = '❚❚';
    this._el.mplay.setAttribute('aria-label', this._L.pause);
    if (!this._mapFrames) {
      const ok = await this._loadFrames();
      if (!this._mapPlaying) return;
      if (!ok) { this._stopMap(); this._el.mtime.textContent = this._L.noData; return; }
    }
    let i = this._mapFrames.length > 1 && this._mapIdx === this._mapFrames.length - 1 ? 0 : this._mapIdx || 0;
    let hold = 0;
    this._showFrame(i);
    clearInterval(this._mapTimer);
    this._mapTimer = setInterval(() => {
      if (hold > 0) { hold--; return; }
      i = (i + 1) % this._mapFrames.length;
      if (i === this._mapFrames.length - 1) hold = 5;
      this._showFrame(i);
    }, 220);
  }

  _stopMap() {
    clearInterval(this._mapTimer);
    this._mapPlaying = false;
    if (this._el && this._el.mplay) {
      this._el.mplay.textContent = '▶';
      this._el.mplay.setAttribute('aria-label', this._L.play);
    }
  }

  _scrubMap() {
    if (!this._mapFrames) return;
    this._stopMap();
    this._showFrame(parseInt(this._el.mrange.value, 10) || 0);
  }

  async _fetchNoaa() {
    if (this._cfg.demo || !this._cfg.noaa_fetch) {
      this._setMap();
      return;
    }
    const get = async (p) => {
      const r = await fetch(NOAA + p, { cache: 'no-store' });
      if (!r.ok) throw new Error(p + ' ' + r.status);
      return r.json();
    };
    const [fc, kp, mag, spd, rt] = await Promise.allSettled([
      get('/products/noaa-planetary-k-index-forecast.json'),
      get('/products/noaa-planetary-k-index.json'),
      get('/products/summary/solar-wind-mag-field.json'),
      get('/products/summary/solar-wind-speed.json'),
      get('/json/planetary_k_index_1m.json'),
    ]);
    const d = this._d;
    const last = (rows, key) => {
      for (let i = rows.length - 1; i >= 0; i--) { const v = num(rows[i][key]); if (v !== null) return v; }
      return null;
    };
    if (fc.status === 'fulfilled') {
      const rows = rowsToObjects(fc.value).map((r) => ({
        t: parseTime(r.time_tag), kp: num(r.kp), kind: String(r.observed || '').toLowerCase(),
      })).filter((r) => r.t && r.kp !== null);
      const now = Date.now();
      d.kpSeries = rows.filter((r) => r.t.getTime() > now - 21 * 3600000 && r.t.getTime() < now + 66 * 3600000);
      // the 3-hour interval that contains "now" (time_tag = start of the interval)
      const cur = rows.find((r) => r.t.getTime() <= now && now < r.t.getTime() + 10800000);
      if (cur) { d.kp = cur.kp; d.kpBin = cur.t; d.kpKind = cur.kind; }
      else {
        const act = rows.filter((r) => r.kind !== 'predicted' && r.t.getTime() <= now);
        if (act.length) { d.kp = act[act.length - 1].kp; d.kpBin = act[act.length - 1].t; d.kpKind = act[act.length - 1].kind; }
      }
    }
    if (d.kp === undefined && kp.status === 'fulfilled') {
      const rows = rowsToObjects(kp.value);
      d.kp = last(rows, 'kp_index') ?? last(rows, 'kp');
    }
    // 1-minute NOAA estimate (real time), file is ascending: take the last entry
    if (rt.status === 'fulfilled') {
      const rows = rowsToObjects(rt.value);
      const r = rows[rows.length - 1] || {};
      d.kpRt = num(r.estimated_kp); d.kpRtAt = parseTime(r.time_tag);
    }
    // summary files: array with exactly one object {bz_gsm, bt, time_tag} / {proton_speed, time_tag}
    if (mag.status === 'fulfilled') {
      const r = rowsToObjects(mag.value).pop() || {};
      d.bz = num(r.bz_gsm); d.bt = num(r.bt); d.bzAt = parseTime(r.time_tag);
    }
    if (spd.status === 'fulfilled') {
      const r = rowsToObjects(spd.value).pop() || {};
      d.speed = num(r.proton_speed); d.speedAt = parseTime(r.time_tag);
    }
    d.noaaAt = new Date();
    this._setMap();
    this._renderUi();
  }

  /* ---------- formatting ---------- */
  _n(v, dec = 1) {
    return Number(v).toLocaleString(this._L.locale, { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  _time(d) {
    return d ? d.toLocaleTimeString(this._L.locale, { hour: '2-digit', minute: '2-digit', timeZone: this._tz }) : '–';
  }

  /* ---------- derived values ---------- */
  _kp() { const d = this._d; return d.kpEntity ?? d.kpRt ?? d.kp ?? null; } // real-time estimate first, then 3-hour interval
  _bz() { const d = this._d; return d.bzEntity ?? d.bz ?? null; }
  _speed() { const d = this._d; return d.speedEntity ?? d.speed ?? null; }
  _activity() {
    const d = this._d;
    const p = clamp((d.prob ?? 0) / 100, 0, 1);
    const kp = this._kp();
    const k = kp === null ? 0 : clamp((kp - 2) / 6, 0, 1);
    return Math.max(p, k * 0.9);
  }
  _cloudFrac() { return clamp((this._d.cloud ?? 40) / 100, 0, 1); }
  _lightFrac() {
    const e = this._d.sunElev;
    return e === null || e === undefined ? 0 : clamp((e + 6) / 12, 0, 1);
  }
  _dark() {
    const e = this._d.sunElev;
    if (e === null || e === undefined) return 0.6;
    return clamp((-e - 6) / 12, 0, 1);
  }
  _moon() {
    const p = moonPhase(new Date());
    return { phase: p, illum: moonIllum(p), state: this._d.moonState || moonBucket(p) };
  }
  _score() {
    const m = this._moon();
    return this._activity() * (1 - this._cloudFrac()) * this._dark() * (1 - 0.3 * m.illum);
  }

  _verdict() {
    const L = this._L, d = this._d, A = this._activity(), C = 1 - this._cloudFrac(), D = this._dark(), m = this._moon();
    const dusk = parseTime(d.sun && d.sun.next_dusk);
    if (D < 0.08) {
      const sub = d.sunState === 'above_horizon'
        ? `${L.sunUp}${dusk ? ' · ' + tpl(L.darkFrom, { t: this._time(dusk) }) : ''}`
        : L.twilight;
      return { label: L.tooLight, sub, color: '#9fb6d6' };
    }
    const s = this._score();
    let label, color;
    if (A >= 0.4 && C < 0.35) { label = L.activeCloudy; color = '#ffd27a'; }
    else if (s < 0.03) { label = L.vNone; color = '#9fb3c8'; }
    else if (s < 0.12) { label = L.vUnlikely; color = '#a6e6c8'; }
    else if (s < 0.30) { label = L.vPossible; color = '#7dffb8'; }
    else if (s < 0.55) { label = L.vGood; color = '#4dff9f'; }
    else { label = L.vGo; color = '#3dffa0'; }
    let sub;
    if (A < 0.08) sub = L.subQuiet;
    else if (C < 0.35) sub = tpl(L.subClouds, { c: Math.round(d.cloud ?? 0) });
    else if (D < 0.6) sub = L.subNotDark;
    else if (m.illum > 0.8) sub = L.subMoon;
    else sub = L.subClear;
    return { label, sub, color };
  }

  /* ---------- UI ---------- */
  _renderUi() {
    if (!this._el || !this._d || !this._L) return;
    const d = this._d, e = this._el;
    const v = this._verdict();
    e.pct.innerHTML = `${d.prob === null || d.prob === undefined ? '–' : Math.round(d.prob)}<small>%</small>`;
    e.pct.style.setProperty('--vc', v.color);
    const pt = this._tgt(this._cfg.aurora_entity);
    if (pt) e.pct.dataset.t = pt; else delete e.pct.dataset.t;
    e.label.textContent = v.label;
    e.sub.textContent = v.sub;
    e.chip.classList.toggle('on', !!d.alert);
    this._renderTiles();
    this._renderChart();
  }

  _tgt(entityId) {
    return entityId && this._hass && this._hass.states[entityId] ? 'entity:' + entityId : '';
  }

  _onClick(ev) {
    const el = ev.target.closest && ev.target.closest('[data-t]');
    if (!el) return;
    const t = el.dataset.t, i = t.indexOf(':'), kind = t.slice(0, i), val = t.slice(i + 1);
    if (kind === 'entity' && val) {
      this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: val } }));
    } else if (kind === 'url' && val) {
      window.open(val, '_blank', 'noopener');
    }
  }

  _tile(label, value, unit, sub, acc, extra = '', target = '') {
    return `<div class="tile${target ? ' click' : ''}"${target ? ` data-t="${esc(target)}"` : ''} style="--acc:${acc}">${extra}<div class="tl">${esc(label)}</div><div class="tv">${value}<small>${esc(unit || '')}</small></div><div class="ts">${sub ? esc(sub) : '&nbsp;'}</div></div>`;
  }

  _moonSvg(phase, r = 16) {
    const k = Math.cos(phase * TAU);
    const rx = (r * Math.abs(k)).toFixed(2);
    const sweep = k > 0 ? 0 : 1;
    const flip = phase >= 0.5 ? 'scale(-1,1)' : '';
    return `<svg class="ico" width="${r * 2 + 4}" height="${r * 2 + 4}" viewBox="${-r - 2} ${-r - 2} ${r * 2 + 4} ${r * 2 + 4}">
      <circle r="${r}" fill="#101828" stroke="rgba(255,255,255,.15)"/>
      <g transform="${flip}"><path d="M0,${-r} A${r},${r} 0 0 1 0,${r} A${rx},${r} 0 0 ${sweep} 0,${-r}Z" fill="#f4efd6"/></g></svg>`;
  }

  _ring(frac, color) {
    const R = 17, C = 2 * Math.PI * R;
    return `<svg class="ico" width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="${R}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="4"/>
      <circle cx="22" cy="22" r="${R}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(C * clamp(frac, 0, 1)).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 22 22)"/></svg>`;
  }

  _tileDefs() {
    const L = this._L, d = this._d, c = this._cfg, T = L.tiles;
    const pend = d.noaaAt ? L.noData : L.loading;
    const defs = {};

    defs.score = () => {
      const sc = Math.round(this._score() * 100);
      const col = sc >= 30 ? '#3dffa0' : sc >= 10 ? '#ffd54a' : '#7a8aa5';
      return this._tile(T.score, sc, '%', L.scoreSub, col, this._ring(sc / 100, col), this._tgt(c.aurora_entity));
    };

    defs.kp = () => {
      const kp = this._kp(), g = kp === null ? null : gScale(kp);
      return this._tile(T.kp, kp === null ? '–' : this._n(kp, 1), '',
        (g ? tpl(L.stormG, { g }) : kp === null ? pend : kp >= 4 ? L.kpUnrest : L.kpCalm)
          + (kp !== null && d.kpEntity === null && d.kpRt !== null && d.kpRt !== undefined && d.kp !== null && d.kp !== undefined ? ` · ${L.block3h} ${this._n(d.kp, 1)}` : ''),
        kp === null ? '#7a8aa5' : kpColor(kp), '',
        c.kp_entity ? this._tgt(c.kp_entity) : 'url:https://www.swpc.noaa.gov/products/planetary-k-index');
    };

    defs.bz = () => {
      const bz = this._bz();
      return this._tile(T.bz, bz === null ? '–' : this._n(bz, 1), 'nT',
        bz === null ? pend : bz <= -5 ? L.bzSouth : bz < 0 ? L.bzSlight : L.bzNorth,
        bz !== null && bz <= -5 ? '#3dffa0' : bz !== null && bz < 0 ? '#ffd54a' : '#7a8aa5', '',
        c.bz_entity ? this._tgt(c.bz_entity) : 'url:https://www.swpc.noaa.gov/products/real-time-solar-wind');
    };

    defs.wind = () => {
      const sp = this._speed();
      return this._tile(T.wind, sp === null ? '–' : Math.round(sp), 'km/s',
        sp === null ? pend : d.speedAt && d.speedEntity === null ? tpl(L.measured, { t: this._time(d.speedAt) }) : '',
        sp >= 600 ? '#ff9a3c' : sp >= 450 ? '#ffd54a' : '#46e6a0', '',
        c.speed_entity ? this._tgt(c.speed_entity) : 'url:https://www.swpc.noaa.gov/products/real-time-solar-wind');
    };

    defs.clouds = () => {
      const cl = d.cloud;
      return this._tile(T.clouds, cl === null || cl === undefined ? '–' : Math.round(cl), '%', L.cond[d.cond] || d.cond || '',
        cl < 30 ? '#46e6a0' : cl < 65 ? '#ffd54a' : '#ff7a6a', '', this._tgt(c.cloud_entity || c.weather_entity));
    };

    defs.moon = () => {
      const m = this._moon();
      return this._tile(T.moon, Math.round(m.illum * 100), L.illuminated, L.moon[m.state] || m.state,
        m.illum < 0.3 ? '#46e6a0' : m.illum < 0.7 ? '#ffd54a' : '#ff9a3c', this._moonSvg(m.phase), this._tgt(c.moon_entity));
    };

    defs.dark = () => {
      const e = d.sunElev, P = L.phases;
      let phase = '–';
      if (e !== null && e !== undefined) phase = e > 0 ? P.day : e > -6 ? P.civil : e > -12 ? P.nautical : e > -18 ? P.astro : P.night;
      const rise = parseTime(d.sun && d.sun.next_rising), set = parseTime(d.sun && d.sun.next_setting);
      const nxt = d.sunState === 'above_horizon' ? tpl(L.set, { t: this._time(set) }) : tpl(L.rise, { t: this._time(rise) });
      return this._tile(T.dark, e === null || e === undefined ? '–' : Math.round(e), L.sunDeg, `${phase} · ${nxt}`,
        this._dark() > 0.6 ? '#46e6a0' : this._dark() > 0.1 ? '#ffd54a' : '#ff9a3c', '', this._tgt(c.sun_entity));
    };

    defs.weather = () => {
      const t = d.temp;
      const parts = [tpl(L.windSub, { w: d.wind === null || d.wind === undefined ? '–' : Math.round(d.wind), u: d.windUnit })];
      if (d.hum !== null && d.hum !== undefined) parts.push(tpl(L.humSub, { h: Math.round(d.hum) }));
      return this._tile(T.weather, t === null || t === undefined ? '–' : this._n(t, 1), d.tempUnit, parts.join(' · '), '#6aa8ff', '',
        this._tgt(c.temp_entity || c.weather_entity));
    };
    return defs;
  }

  _customTile(t) {
    const s = this._hass && this._hass.states[t.entity];
    let raw = s ? (t.attribute ? s.attributes[t.attribute] : s.state) : null;
    if (raw === undefined || raw === 'unavailable' || raw === 'unknown') raw = null;
    const n = num(raw);
    const isNum = n !== null && String(raw).trim() !== '' && /^-?[\d.,]+$/.test(String(raw).trim());
    const dec = t.decimals !== undefined ? t.decimals : Number.isInteger(n) ? 0 : 1;
    const value = raw === null ? '–' : isNum ? this._n(n, dec) : esc(raw);
    const unit = t.unit !== undefined ? t.unit : (s && s.attributes.unit_of_measurement) || '';
    const name = t.name || (s && s.attributes.friendly_name) || t.entity;
    return this._tile(name, value, unit, t.sub || '', t.color || '#6aa8ff', '', this._tgt(t.entity));
  }

  _renderTiles() {
    const defs = this._tileDefs();
    const list = Array.isArray(this._cfg.tiles) ? this._cfg.tiles : TILE_IDS;
    const out = [];
    for (const t of list) {
      if (typeof t === 'string') { if (defs[t]) out.push(defs[t]()); }
      else if (t && typeof t === 'object' && t.entity) out.push(this._customTile(t));
      else if (t && typeof t === 'object' && t.type && defs[t.type]) out.push(defs[t.type]());
    }
    this._el.grid.innerHTML = out.join('');
    this._el.grid.style.display = out.length ? '' : 'none';
  }

  _maybeRerenderChart() {
    const w = this._el.kp.clientWidth || 0;
    if (Math.abs(w - (this._chartW || 0)) > 24) this._renderChart();
  }

  _renderChart() {
    if (this._cfg.show_chart === false) return;
    this._el.kp.innerHTML = this._kpChart();
  }

  _kpChart() {
    const L = this._L, list = this._d.kpSeries;
    if (!list || !list.length) return `<div class="muted">${esc(this._d.noaaAt ? L.noData : L.loadingForecast)}</div>`;
    const cw = this._el.kp.clientWidth || 0;
    this._chartW = cw;
    const W = Math.max(480, cw || 720), H = 168, padL = 26, padB = 30, padT = 10;
    const n = list.length, bw = (W - padL) / n, ph = H - padT - padB;
    const y = (k) => padT + ph - (clamp(k, 0, 9) / 9) * ph;
    const now = Date.now(), tz = this._tz, loc = L.locale;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block;width:100%;height:auto;min-width:480px">`;
    [[3, '3'], [5, '5'], [7, '7']].forEach(([k, l]) => {
      s += `<line x1="${padL}" x2="${W}" y1="${y(k)}" y2="${y(k)}" stroke="rgba(255,255,255,${k === 5 ? 0.28 : 0.1})" stroke-dasharray="${k === 5 ? '5 4' : '2 4'}"/>`;
      s += `<text x="${padL - 4}" y="${y(k) + 3}" fill="rgba(255,255,255,.5)" font-size="9" text-anchor="end">${l}</text>`;
    });
    s += `<text x="${W - 2}" y="${y(5) - 3}" fill="rgba(255,255,255,.45)" font-size="9" text-anchor="end">G1</text>`;
    let nowX = null, prevDay = '', lastLabelX = -999;
    list.forEach((r, i) => {
      const x = padL + i * bw, top = y(r.kp), col = kpColor(r.kp), pred = r.kind === 'predicted';
      s += `<rect x="${(x + 2).toFixed(1)}" y="${top.toFixed(1)}" width="${Math.max(2, bw - 4).toFixed(1)}" height="${(padT + ph - top).toFixed(1)}" rx="3" fill="${col}" fill-opacity="${pred ? 0.42 : 0.95}"${pred ? ` stroke="${col}" stroke-dasharray="3 2"` : ''}/>`;
      if (r.kp >= 4) s += `<text x="${(x + bw / 2).toFixed(1)}" y="${(top - 3).toFixed(1)}" fill="${col}" font-size="9" text-anchor="middle">${this._n(r.kp, 1)}</text>`;
      const hr = parseInt(r.t.toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: tz }), 10);
      if (hr % 6 === 0) s += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 15}" fill="rgba(255,255,255,.5)" font-size="9" text-anchor="middle">${String(hr).padStart(2, '0')}</text>`;
      const day = r.t.toLocaleDateString(loc, { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: tz });
      if ((day !== prevDay && hr < 3) || i === 0) {
        if (day !== prevDay && x - lastLabelX > 78) { s += `<text x="${(x + 3).toFixed(1)}" y="${H - 3}" fill="rgba(255,255,255,.75)" font-size="9.5">${esc(day)}</text>`; lastLabelX = x; }
        prevDay = day;
      }
      if (nowX === null && r.t.getTime() + 10800000 > now) nowX = x + bw * clamp((now - r.t.getTime()) / 10800000, 0, 1);
    });
    if (nowX !== null) s += `<line x1="${nowX.toFixed(1)}" x2="${nowX.toFixed(1)}" y1="${padT - 4}" y2="${padT + ph}" stroke="#fff" stroke-opacity=".85" stroke-width="1.5"/><text x="${(nowX + 4).toFixed(1)}" y="${padT + 6}" fill="#fff" font-size="9.5" letter-spacing=".1em">${esc(L.now)}</text>`;
    return s + '</svg>';
  }

  /* ---------- size ---------- */
  _resize() {
    if (!this._el || !this._el.hero) return;
    const rect = this._el.hero.getBoundingClientRect();
    const W = Math.max(280, Math.round(rect.width || 600)), H = this._heroHeight(W);
    this._el.hero.style.height = H + 'px';
    if (W === this._W && H === this._H) return;
    this._W = W; this._H = H;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._dpr = dpr;
    const cv = this._el.canvas; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    this._ac.width = Math.ceil(W / 2); this._ac.height = Math.ceil(H / 2);
    this._renderTerrain();
  }

  /* ---------- Canvas-Szene ---------- */
  _initSprites() {
    const col = (h, s, l, shift = 22) => {
      const c = document.createElement('canvas'); c.width = 1; c.height = 128;
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, `hsla(${h},${s}%,${l}%,0)`);
      gr.addColorStop(0.42, `hsla(${h},${s}%,${l}%,0.16)`);
      gr.addColorStop(0.82, `hsla(${h},${s}%,${l + 6}%,0.78)`);
      gr.addColorStop(0.95, `hsla(${h - shift},${s}%,${l + 14}%,0.95)`);
      gr.addColorStop(1, `hsla(${h - shift},${s}%,${l + 14}%,0)`);
      g.fillStyle = gr; g.fillRect(0, 0, 1, 128);
      return c;
    };
    this._layers = [
      { sprite: col(142, 100, 52), off: 0.0, f1: 1.3, s1: 0.25, f2: 3.1, s2: 0.4, f3: 11, s3: 0.9, p: 0.3, hm: 1.0, w: () => 1 },
      { sprite: col(172, 95, 52), off: -0.07, f1: 0.9, s1: -0.18, f2: 2.3, s2: 0.33, f3: 8, s3: -0.7, p: 1.7, hm: 0.85, w: (A) => 0.45 + 0.4 * A },
      { sprite: col(285, 90, 62, -20), off: -0.14, f1: 1.7, s1: 0.2, f2: 2.7, s2: -0.3, f3: 9, s3: 0.6, p: 3.1, hm: 0.8, w: (A) => clamp((A - 0.3) / 0.5, 0, 1) * 0.8 },
      { sprite: col(335, 100, 58, 12), off: -0.03, f1: 1.1, s1: -0.3, f2: 3.6, s2: 0.5, f3: 13, s3: 0.8, p: 4.4, hm: 0.55, w: (A) => clamp((A - 0.6) / 0.4, 0, 1) * 0.75 },
    ];
    const mk = (seed) => {
      const R = seeded(seed), c = document.createElement('canvas'); c.width = 300; c.height = 120;
      const g = c.getContext('2d');
      for (let i = 0; i < 14; i++) {
        const x = 40 + R() * 220, y = 40 + R() * 40, r = 22 + R() * 30;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(70,86,120,.34)'); gr.addColorStop(1, 'rgba(70,86,120,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      return c;
    };
    this._cloudSprites = [mk(11), mk(23), mk(37)];
  }

  _initScene() {
    const R = seeded(7);
    this._stars = Array.from({ length: 230 }, () => ({ x: R(), y: Math.pow(R(), 1.35) * 0.68, r: 0.4 + R() * 1.1, ph: R() * TAU, sp: 0.6 + R() * 2.4, b: 0.35 + R() * 0.65 }));
    const R2 = seeded(99);
    this._clouds = Array.from({ length: 13 }, () => ({ x: R2(), y: 0.08 + R2() * 0.46, s: 0.7 + R2() * 1.1, v: 6 + R2() * 14, k: Math.floor(R2() * 3), a: 0.6 + R2() * 0.4 }));
    this._flakes = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), r: 0.8 + Math.random() * 1.8, v: 18 + Math.random() * 36, dr: Math.random() * TAU }));
    this._shoot = null;
  }

  _renderTerrain() {
    const W = this._W, H = this._H, dpr = this._dpr, c = this._terrain;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const wl = H * 0.8;
    const ridge = (u, sd) => clamp(Math.abs(Math.sin(u * 5.3 + sd * 2.1)) * 0.5 + Math.abs(Math.sin(u * 11.7 + sd * 5.3)) * 0.27 + 0.2 * Math.sin(u * 23 + sd) + 0.12, 0, 1);
    const layers = [
      { col: '#0c1930', amp: 0.27, base: 0.70, sd: 1, snow: true },
      { col: '#07111f', amp: 0.17, base: 0.745, sd: 2.6 },
      { col: '#030811', amp: 0.08, base: 0.79, sd: 4.2 },
    ];
    layers.forEach((L) => {
      g.beginPath(); g.moveTo(0, wl);
      const pts = [];
      for (let x = 0; x <= W + 4; x += 4) { const yy = H * (L.base - L.amp * ridge(x / W, L.sd)); pts.push([x, yy]); g.lineTo(x, yy); }
      g.lineTo(W + 4, wl); g.closePath(); g.fillStyle = L.col; g.fill();
      if (L.snow) {
        g.beginPath(); pts.forEach(([x, yy], i) => (i ? g.lineTo(x, yy) : g.moveTo(x, yy)));
        g.strokeStyle = 'rgba(190,215,255,.22)'; g.lineWidth = 1.4; g.stroke();
      }
    });
    // Lichter am Ufer
    const R = seeded(5);
    for (let i = 0; i < 26; i++) {
      const x = R() * W, y = wl - 2 - R() * 5;
      g.fillStyle = `rgba(255,${190 + Math.floor(R() * 40)},110,${0.55 + R() * 0.4})`;
      g.fillRect(x, y, 1.6, 1.6);
    }
  }

  _loop(ts) {
    this._raf = requestAnimationFrame(this._loop);
    if (!this._visible || document.hidden || !this._W) return;
    const minGap = this._reduced ? 1000 : 33;
    if (ts - this._last < minGap) return;
    const dt = clamp((ts - (this._last || ts)) / 1000, 0, 0.1);
    this._last = ts;
    const t = this._reduced ? 42 : ts / 1000;
    this._frame(t, dt);
    if (!this._clockAt || ts - this._clockAt > 1000) {
      this._clockAt = ts;
      this._el.clock.innerHTML = new Date().toLocaleString(this._L.locale, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: this._tz });
    }
  }

  _frame(t, dt) {
    const ctx = this._ctx, W = this._W, H = this._H, d = this._d;
    // sanfte Übergänge
    const k = 0.04;
    this._A += (this._activity() - this._A) * k;
    this._C += (this._cloudFrac() - this._C) * k;
    this._light += (this._lightFrac() - this._light) * k;
    const A = this._A, C = this._C, light = this._light;
    const m = this._moon();
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);

    // Himmel
    const night = [[3, 6, 17], [7, 17, 40], [11, 36, 54]];
    const day = [[64, 112, 176], [128, 172, 212], [196, 216, 234]];
    const sky = night.map((c, i) => mixRgb(c, day[i], light));
    const twi = 1 - Math.abs(2 * light - 1);
    sky[2] = mixRgb(sky[2], [150, 84, 80], twi * 0.55);
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.8);
    g.addColorStop(0, rgb(sky[0])); g.addColorStop(0.55, rgb(sky[1])); g.addColorStop(1, rgb(sky[2]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const dark = 1 - light;
    // grünliches Himmelsleuchten
    if (A > 0.02) {
      const hz = ctx.createRadialGradient(W * 0.5, H * 0.72, 0, W * 0.5, H * 0.72, W * 0.65);
      hz.addColorStop(0, `rgba(40,255,160,${0.20 * A * dark})`); hz.addColorStop(1, 'rgba(40,255,160,0)');
      ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H * 0.8);
    }

    // Sterne
    const starVis = dark * (1 - 0.88 * C) * (1 - 0.5 * m.illum);
    if (starVis > 0.02) {
      for (const s of this._stars) {
        const tw = 0.65 + 0.35 * Math.sin(t * s.sp + s.ph);
        ctx.fillStyle = `rgba(235,244,255,${(s.b * tw * starVis).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, TAU); ctx.fill();
      }
      if (!this._shoot && C < 0.5 && Math.random() < 0.0025) {
        this._shoot = { x: 0.15 + Math.random() * 0.6, y: 0.04 + Math.random() * 0.25, life: 0 };
      }
      if (this._shoot) {
        const s = this._shoot; s.life += dt;
        const p = s.life / 0.9;
        if (p >= 1) this._shoot = null;
        else {
          const x = s.x * W + p * 170, y = s.y * H + p * 70;
          const sg = ctx.createLinearGradient(x, y, x - 70, y - 28);
          sg.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - p)})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.strokeStyle = sg; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 70, y - 28); ctx.stroke();
        }
      }
    }

    // Mond
    this._drawMoon(ctx, W * (W < 520 ? 0.84 : 0.85), H * 0.2, clamp(W * 0.026, 15, 44), m, light);

    // Polarlicht (Offscreen, halbe Auflösung)
    this._drawAurora(t, A, C, light);
    ctx.drawImage(this._ac, 0, 0, W, H);

    // Wolken
    this._drawClouds(ctx, t, C, light);

    // Niederschlag
    this._drawPrecip(ctx, dt);

    // Gelände + Wasser
    const wl = H * 0.8;
    const wg = ctx.createLinearGradient(0, wl, 0, H);
    wg.addColorStop(0, rgb(mixRgb([8, 20, 34], [40, 70, 100], light))); wg.addColorStop(1, rgb(mixRgb([2, 5, 10], [14, 28, 44], light)));
    ctx.fillStyle = wg; ctx.fillRect(0, wl, W, H - wl);

    // Spiegelung Polarlicht (wellige Streifen)
    const ks = this._ac.width / W;
    ctx.globalAlpha = 0.42;
    for (let y = 0; y < H - wl; y += 3) {
      const sy = (wl - y - 3) * ks; if (sy < 0) break;
      const dx = Math.sin(y * 0.45 + t * 1.4) * (1 + y * 0.04);
      ctx.drawImage(this._ac, 0, sy, this._ac.width, 3 * ks, dx, wl + y, W, 3);
    }
    ctx.globalAlpha = 1;
    // Spiegelung Berge
    ctx.save();
    ctx.beginPath(); ctx.rect(0, wl, W, H - wl); ctx.clip();
    ctx.translate(0, 2 * wl); ctx.scale(1, -1); ctx.globalAlpha = 0.5;
    ctx.drawImage(this._terrain, 0, 0, W, H);
    ctx.restore(); ctx.globalAlpha = 1;
    // Wasser-Verlauf zur Tiefe
    const fade = ctx.createLinearGradient(0, wl, 0, H);
    fade.addColorStop(0, 'rgba(2,6,12,0)'); fade.addColorStop(1, 'rgba(2,6,12,.75)');
    ctx.fillStyle = fade; ctx.fillRect(0, wl, W, H - wl);
    // Glitzerlinien
    ctx.strokeStyle = `rgba(150,255,210,${0.10 + 0.25 * A * dark})`; ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const yy = wl + 6 + i * ((H - wl - 8) / 9), xx = ((i * 137 + t * (8 + i * 2)) % (W + 80)) - 40, len = 18 + i * 6;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + len, yy); ctx.stroke();
    }
    ctx.drawImage(this._terrain, 0, 0, W, H);
  }

  _drawMoon(ctx, x, y, r, m, light) {
    const vis = 1 - 0.75 * light;
    const halo = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 8);
    halo.addColorStop(0, `rgba(190,215,255,${0.28 * m.illum * vis})`); halo.addColorStop(1, 'rgba(190,215,255,0)');
    ctx.fillStyle = halo; ctx.fillRect(x - r * 8, y - r * 8, r * 16, r * 16);
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = vis;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#121a2c'; ctx.fill();
    if (m.phase >= 0.5) ctx.scale(-1, 1);
    const kk = Math.cos(m.phase * TAU);
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    if (kk > 0) ctx.ellipse(0, 0, r * kk, r, 0, Math.PI / 2, -Math.PI / 2, true);
    else ctx.ellipse(0, 0, r * -kk, r, 0, Math.PI / 2, Math.PI * 1.5, false);
    ctx.closePath();
    const mg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r * 1.1);
    mg.addColorStop(0, '#fffdf0'); mg.addColorStop(1, '#d6d8c4');
    ctx.fillStyle = mg; ctx.shadowColor = 'rgba(255,250,220,.8)'; ctx.shadowBlur = r * 0.9; ctx.fill();
    ctx.restore();
  }

  _drawAurora(t, A, C, light) {
    const ac = this._actx, W = this._ac.width, H = this._ac.height;
    ac.clearRect(0, 0, W, H);
    const dark = 1 - light;
    if (dark < 0.03) return;
    const vis = (0.10 + 0.90 * Math.pow(A, 0.8)) * dark * (1 - 0.35 * C);
    ac.globalCompositeOperation = 'lighter';
    for (const L of this._layers) {
      const w = L.w(A);
      if (w < 0.02) continue;
      for (let x = 0; x < W; x += 2) {
        const u = x / W;
        const wave = Math.sin(u * L.f1 * TAU + t * L.s1 + L.p) * 0.06 + Math.sin(u * L.f2 * TAU - t * L.s2 + L.p * 2) * 0.035 + Math.sin(u * L.f1 * 0.5 * TAU + t * 0.07) * 0.05;
        const base = H * (0.66 + L.off + wave * (0.6 + 0.9 * A));
        const ray = 0.5 + 0.5 * Math.sin(u * L.f3 * TAU + t * L.s3 + Math.sin(u * 5 + t * 0.35) * 2.2);
        const env = 0.55 + 0.45 * Math.sin(u * TAU * 1.7 + t * 0.11 + L.p);
        const hgt = H * (0.16 + 0.46 * A) * L.hm * (0.55 + 0.45 * ray) * (0.6 + 0.4 * env);
        const edge = Math.min(1, u * 7, (1 - u) * 7);
        const a = w * vis * (0.25 + 0.75 * ray) * (0.3 + 0.7 * env) * edge;
        if (a < 0.012) continue;
        ac.globalAlpha = Math.min(1, a * 1.25);
        ac.drawImage(L.sprite, x, base - hgt, 3, hgt);
      }
    }
    ac.globalAlpha = 1; ac.globalCompositeOperation = 'source-over';
  }

  _drawClouds(ctx, t, C, light) {
    if (C < 0.04) return;
    const n = Math.round(2 + 11 * C), W = this._W, H = this._H;
    const tint = 1 - 0.55 * (1 - light) * 0; // Sprite-Farbe bleibt dunkelblau, tagsüber heller:
    for (let i = 0; i < n; i++) {
      const c = this._clouds[i];
      const x = ((c.x * (W + 400) + t * c.v) % (W + 400)) - 250;
      const w = 300 * c.s * (W < 520 ? 0.8 : 1.15), h = 120 * c.s * 1.1;
      ctx.globalAlpha = clamp((0.20 + 0.75 * C) * c.a, 0, 0.95) * (1 - 0.25 * light);
      ctx.drawImage(this._cloudSprites[c.k], x, c.y * H * 0.9, w, h);
      if (light > 0.3) { ctx.globalAlpha = 0.3 * light * c.a * C; ctx.fillStyle = 'rgba(235,242,250,1)'; ctx.fillRect(x + w * 0.2, c.y * H * 0.9 + h * 0.3, w * 0.6, h * 0.35); }
    }
    ctx.globalAlpha = 1; void tint;
  }

  _drawPrecip(ctx, dt) {
    const c = this._d.cond || '';
    const snow = /snow/.test(c), rain = /rain|pouring|lightning/.test(c);
    if (!snow && !rain) return;
    const W = this._W, H = this._H, wl = H * 0.8;
    if (snow) {
      ctx.fillStyle = 'rgba(235,243,255,.75)';
      for (const f of this._flakes) {
        f.y += (f.v * dt) / H; f.dr += dt;
        if (f.y > wl / H) { f.y = 0; f.x = Math.random(); }
        ctx.beginPath(); ctx.arc(f.x * W + Math.sin(f.dr * 1.3) * 10, f.y * H, f.r, 0, TAU); ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(170,200,255,.35)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const f of this._flakes) {
        f.y += (f.v * 14 * dt) / H;
        if (f.y > wl / H) { f.y = 0; f.x = Math.random(); }
        const x = f.x * W, y = f.y * H; ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12);
      }
      ctx.stroke();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Visual editor (ha-form)                                             */
/* ------------------------------------------------------------------ */
class AuroraBorealisCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    if (this._form) { this._form.hass = hass; this._form.computeLabel = this._label(); this._form.schema = this._schema(); }
  }
  _lang() { return detectLang(this._hass, 'auto'); }
  _label() {
    const ed = I18N[this._lang()].ed;
    return (s) => ed[s.name] || s.name;
  }
  _schema() {
    const L = I18N[this._lang()];
    const ent = (name, domain) => ({ name, selector: { entity: domain ? { domain } : {} } });
    return [
      { name: 'language', selector: { select: { mode: 'dropdown', options: [{ value: 'auto', label: L.langAuto }, ...Object.keys(I18N).map((k) => ({ value: k, label: I18N[k].name }))] } } },
      { name: 'title', selector: { text: {} } },
      { name: 'location', selector: { text: {} } },
      { name: 'tiles', selector: { select: { multiple: true, mode: 'list', options: TILE_IDS.map((id) => ({ value: id, label: L.tiles[id] })) } } },
      { type: 'grid', name: '', schema: [
        { name: 'show_chart', selector: { boolean: {} } },
        { name: 'show_map', selector: { boolean: {} } },
        { name: 'show_footer', selector: { boolean: {} } },
        { name: 'show_clock', selector: { boolean: {} } },
      ] },
      { name: 'height', selector: { number: { min: 240, max: 900, step: 10, mode: 'box' } } },
      ent('aurora_entity', 'sensor'),
      ent('aurora_alert_entity', 'binary_sensor'),
      ent('weather_entity', 'weather'),
      ent('forecast_entity', 'weather'),
      ent('cloud_entity', 'sensor'),
      ent('temp_entity', 'sensor'),
      ent('wind_entity', 'sensor'),
      ent('humidity_entity', 'sensor'),
      ent('moon_entity', 'sensor'),
      ent('sun_entity', 'sun'),
      ent('kp_entity', 'sensor'),
      ent('bz_entity', 'sensor'),
      ent('speed_entity', 'sensor'),
    ];
  }
  _render() {
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        const value = { ...ev.detail.value };
        Object.keys(value).forEach((k) => { if (value[k] === '' || value[k] === undefined || value[k] === null) delete value[k]; });
        // keep custom tile objects that the form cannot show: merge them back
        const custom = (Array.isArray(this._config.tiles) ? this._config.tiles : []).filter((t) => t && typeof t === 'object');
        if (Array.isArray(value.tiles) && custom.length) value.tiles = [...value.tiles, ...custom];
        this._config = value;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: value }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    const tiles = Array.isArray(this._config.tiles) ? this._config.tiles.filter((t) => typeof t === 'string') : TILE_IDS;
    this._form.hass = this._hass;
    this._form.data = { language: 'auto', show_chart: true, show_map: true, show_footer: true, show_clock: true, ...this._config, tiles };
    this._form.schema = this._schema();
    this._form.computeLabel = this._label();
  }
}

if (!customElements.get('aurora-borealis-card')) customElements.define('aurora-borealis-card', AuroraBorealisCard);
if (!customElements.get('aurora-borealis-card-editor')) customElements.define('aurora-borealis-card-editor', AuroraBorealisCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'aurora-borealis-card',
  name: 'Aurora Borealis Card',
  description: 'Animated northern-lights dashboard · Nordlicht · Nordlys (NOAA Kp, aurora probability, clouds, moon, darkness) – de/nb/en',
  preview: false,
});
