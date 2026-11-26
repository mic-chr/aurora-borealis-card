/*!
 * aurora-borealis-card  –  animiertes Nordlicht-Dashboard für Home Assistant
 * Standort-Standard: Ulsteinvik (62.34 N, 5.85 E)
 *
 * Datenquellen
 *   - Home Assistant: Aurora-Integration (NOAA), Wetter, Sonne, Mond
 *   - NOAA SWPC (direkt im Browser): Kp-Index + 3-Tage-Prognose, Sonnenwind, Bz, Aurora-Karte
 *
 * Installation: Datei nach /config/www/ kopieren, als Ressource (JavaScript-Modul)
 *               /local/aurora-borealis-card.js?v=1 eintragen, dann
 *               type: custom:aurora-borealis-card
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

function seeded(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const MOON_DE = {
  new_moon: 'Neumond',
  waxing_crescent: 'Zunehmende Sichel',
  first_quarter: 'Erstes Viertel',
  waxing_gibbous: 'Zunehmender Mond',
  full_moon: 'Vollmond',
  waning_gibbous: 'Abnehmender Mond',
  last_quarter: 'Letztes Viertel',
  waning_crescent: 'Abnehmende Sichel',
};
const COND_DE = {
  'clear-night': 'Klar', sunny: 'Sonnig', cloudy: 'Bedeckt', partlycloudy: 'Teils bewölkt',
  rainy: 'Regen', pouring: 'Starkregen', snowy: 'Schnee', 'snowy-rainy': 'Schneeregen',
  fog: 'Nebel', windy: 'Windig', 'windy-variant': 'Windig', lightning: 'Gewitter',
  'lightning-rainy': 'Gewitter', hail: 'Hagel', exceptional: 'Außergewöhnlich',
};

const SYNODIC = 29.530588853;
function moonPhase(date) {
  const ref = Date.UTC(2000, 0, 6, 18, 14); // bekannter Neumond
  const d = (date.getTime() - ref) / 86400000 / SYNODIC;
  return ((d % 1) + 1) % 1; // 0 neu, 0.5 voll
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
const TZ = 'Europe/Oslo';
const fmtT = (d) => (d ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '–');

/* NOAA-JSON gibt es als Array-of-Arrays (mit Kopfzeile) oder Array-of-Objects */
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
  getCardSize() {
    return 10;
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  setConfig(config) {
    this._cfg = Object.assign(
      {
        title: 'Nordlicht · Ulsteinvik',
        aurora_entity: 'sensor.aurora_aurora_visibility_synlighet',
        aurora_alert_entity: 'binary_sensor.aurora_aurora_visibility_synlighetsvarsel',
        weather_entity: 'weather.varmelding_fra_yr_for_ulsteinvik_ulsteinvik', // Met.no/YR: genauer für Norwegen
        forecast_entity: null, // optional zweite Wetter-Entität als Fallback
        cloud_entity: null, // optional eigener Wolken-Sensor in %; sonst cloud_coverage der Wetter-Entität
        moon_entity: 'sensor.moon_fase',
        sun_entity: 'sun.sun',
        kp_entity: null, // optional: eigener Kp-Sensor aus HA statt NOAA-Direktabruf
        height: 380,
        show_map: true,
        noaa_fetch: true,
        refresh_minutes: 10,
        demo: false, // true = simuliert einen starken Sturm (zum Ausprobieren)
      },
      config || {}
    );
    this._d = this._d || {};
    if (!this._root) this._build();
    this._applyHeight();
  }

  /* ---------- Aufbau ---------- */
  _build() {
    this._root = this.attachShadow({ mode: 'open' });
    this._root.innerHTML = `
      <style>
        :host { display:block; }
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
        .pct small { font-size:26px; font-weight:300; margin-left:2px; opacity:.8; }
        .vt .label { font-size:24px; font-weight:400; letter-spacing:.02em; }
        .vt .sub { font-size:14px; opacity:.8; margin-top:3px; max-width:46ch; }
        .vt .cap { font-size:11px; letter-spacing:.14em; text-transform:uppercase; opacity:.6; margin-bottom:6px; }

        .grid { display:grid; grid-template-columns:repeat(auto-fit, minmax(228px, 1fr)); gap:10px; padding:12px; }
        .tile { position:relative; padding:12px 14px 12px; border-radius:14px; overflow:hidden;
          background:linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02));
          border:1px solid rgba(255,255,255,.08); backdrop-filter:blur(6px); }
        .tile::before { content:''; position:absolute; left:0; top:0; bottom:0; width:3px; background:var(--acc,#46e6a0);
          box-shadow:0 0 14px var(--acc,#46e6a0); opacity:.9; }
        .tile.click { cursor:pointer; transition:transform .15s, border-color .15s, background .15s; }
        .tile.click:hover { transform:translateY(-2px); border-color:rgba(255,255,255,.28); background:linear-gradient(160deg, rgba(255,255,255,.12), rgba(255,255,255,.04)); }
        .pct[data-t] { pointer-events:auto; cursor:pointer; }
        .tl { font-size:10.5px; letter-spacing:.16em; text-transform:uppercase; opacity:.62; }
        .tv { font-size:30px; font-weight:300; margin-top:4px; line-height:1.1; font-variant-numeric:tabular-nums; }
        .tv small { font-size:13px; opacity:.65; margin-left:4px; font-weight:400; }
        .ts { font-size:12px; opacity:.7; margin-top:3px; min-height:1.2em; }
        .tile .ico { position:absolute; right:10px; top:10px; }
        .section { padding:4px 14px 14px; }
        .section h3 { margin:10px 2px 6px; font-size:11px; font-weight:500; letter-spacing:.16em; text-transform:uppercase; opacity:.62; }
        .muted { opacity:.55; font-size:13px; padding:14px 2px; }
        svg text { font-family:inherit; }
        .mapwrap { display:none; }
        .kp { overflow-x:auto; }
        .map { display:none; margin-top:2px; border-radius:14px; overflow:hidden; border:1px solid rgba(255,255,255,.08); background:#000; }
        .map img { display:block; width:100%; max-height:420px; object-fit:contain; }
        .foot { padding:0 16px 14px; font-size:11px; opacity:.45; }
        @media (max-width:560px){ .pct{font-size:58px;} .vt .label{font-size:20px;} .hud{padding:14px 16px;} }
      </style>
      <ha-card>
        <div class="hero">
          <canvas></canvas>
          <div class="hud">
            <div class="top">
              <div><div class="title"></div><div class="chip">Nordlicht-Warnung</div></div>
              <div class="clock"></div>
            </div>
            <div class="verdict">
              <div class="pct">–<small>%</small></div>
              <div class="vt"><div class="cap">Aurora-Wahrscheinlichkeit (NOAA)</div><div class="label">…</div><div class="sub"></div></div>
            </div>
          </div>
        </div>
        <div class="grid"></div>
        <div class="section"><h3>Kp-Index · Verlauf &amp; 3-Tage-Prognose</h3><div class="kp"></div></div>
        <div class="section mapwrap"><h3>Aurora-Vorhersage Nordhalbkugel (NOAA OVATION)</h3><div class="map"><img alt="NOAA Aurora-Vorhersage" loading="lazy"></div></div>
        <div class="foot">Daten: NOAA SWPC · Home Assistant · Faustregel für Ulsteinvik: am Nordhorizont ab etwa Kp 3–4 möglich, über Kopf erst bei starken Stürmen.</div>
      </ha-card>`;
    const $ = (s) => this._root.querySelector(s);
    this._el = {
      hero: $('.hero'), canvas: $('canvas'), title: $('.title'), clock: $('.clock'), chip: $('.chip'),
      pct: $('.pct'), label: $('.vt .label'), sub: $('.vt .sub'), grid: $('.grid'), kp: $('.kp'),
      map: $('.map'), mapImg: $('.map img'), mapwrap: $('.mapwrap'),
    };
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    this._ctx = this._el.canvas.getContext('2d');
    this._ac = document.createElement('canvas');
    this._actx = this._ac.getContext('2d');
    this._terrain = document.createElement('canvas');
    this._initSprites();
    this._initScene();
    this._A = 0.1; // geglättete Aktivität
    this._C = 0.5;
    this._light = 0;
    this._last = 0;
    this._visible = true;
    this._reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._loop = this._loop.bind(this);
    this._el.mapImg.onerror = () => { this._el.map.style.display = 'none'; this._el.mapwrap.style.display = 'none'; };
    this._el.mapImg.onload = () => { this._el.map.style.display = 'block'; this._el.mapwrap.style.display = this._cfg.show_map ? 'block' : 'none'; };
  }

  _applyHeight() {
    if (!this._el) return;
    this._el.hero.style.height = (this._cfg.height || 380) + 'px';
    this._el.title.textContent = this._cfg.title;
        this._resize();
  }

  connectedCallback() {
    if (!this._root) return;
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this._el.hero);
    if ('IntersectionObserver' in window) {
      this._io = new IntersectionObserver((e) => (this._visible = e[0].isIntersecting), { threshold: 0.01 });
      this._io.observe(this._el.hero);
    }
    this._resize();
    this._raf = requestAnimationFrame(this._loop);
    this._startFetch();
  }
  disconnectedCallback() {
    cancelAnimationFrame(this._raf);
    clearInterval(this._timer);
    this._ro && this._ro.disconnect();
    this._io && this._io.disconnect();
  }

  /* ---------- hass-Eingang ---------- */
  set hass(hass) {
    this._hass = hass;
    if (!this._cfg) return;
    const c = this._cfg;
    const keys = [c.aurora_entity, c.aurora_alert_entity, c.weather_entity, c.forecast_entity, c.cloud_entity, c.moon_entity, c.sun_entity, c.kp_entity];
    const sig = keys.map((k) => {
      const s = k && hass.states[k];
      return s ? s.state + '|' + (k === c.sun_entity ? s.attributes.elevation : s.attributes.temperature) : '-';
    }).join(';');
    if (sig !== this._sig) {
      this._sig = sig;
      this._collect();
      this._renderUi();
    }
  }

  _collect() {
    const h = this._hass, c = this._cfg, d = this._d;
    const st = (e) => (e && h.states[e]) || null;
    const sv = (e) => { const s = st(e); return s && s.state !== 'unavailable' && s.state !== 'unknown' ? s.state : null; };
    d.prob = num(sv(c.aurora_entity));
    d.alert = sv(c.aurora_alert_entity) === 'on';
    const w = st(c.weather_entity), wf = st(c.forecast_entity);
    const wa = (w && w.attributes) || {}, wfa = (wf && wf.attributes) || {};
    d.cloud = num(sv(c.cloud_entity));
    if (d.cloud === null) d.cloud = num(wa.cloud_coverage) ?? num(wfa.cloud_coverage);
    d.temp = num(wa.temperature) ?? num(wfa.temperature);
    d.hum = num(wa.humidity) ?? num(wfa.humidity);
    d.wind = num(wa.wind_speed) ?? num(wfa.wind_speed);
    d.windUnit = wa.wind_speed_unit || wfa.wind_speed_unit || 'km/h';
    d.tempUnit = wa.temperature_unit || '°C';
    d.cond = (w && w.state) || (wf && wf.state) || '';
    const sun = st(c.sun_entity);
    d.sunElev = sun ? num(sun.attributes.elevation) : null;
    d.sunState = sun ? sun.state : null;
    d.sun = sun ? sun.attributes : {};
    d.moonState = sv(c.moon_entity);
    const kpE = num(sv(c.kp_entity));
    if (kpE !== null) d.kpEntity = kpE;
    if (c.demo) this._applyDemo();
  }

  _applyDemo() {
    const d = this._d;
    Object.assign(d, { prob: 78, alert: true, cloud: 14, sunElev: -32, sunState: 'below_horizon', cond: 'clear-night', temp: -6, wind: 9, hum: 71, windUnit: 'km/h' });
    const now = Date.now();
    const vals = [2.3, 3, 3.7, 4.3, 5.3, 6.3, 6.7, 5.7, 5, 4.3, 3.7, 3.3, 3, 2.7, 3, 2.3, 2, 2.3, 2, 1.7, 2, 2.3, 2, 1.7, 2, 2.3];
    d.kpSeries = vals.map((v, i) => ({ t: new Date(Math.floor(now / 10800000) * 10800000 + (i - 6) * 10800000), kp: v, kind: i < 7 ? 'observed' : 'predicted' }));
    d.kp = 6.3; d.bz = -11.4; d.speed = 642; d.speedAt = new Date();
  }

  /* ---------- NOAA-Abruf ---------- */
  _startFetch() {
    clearInterval(this._timer);
    this._fetchNoaa();
    this._timer = setInterval(() => this._fetchNoaa(), Math.max(2, this._cfg.refresh_minutes) * 60000);
  }

  async _fetchNoaa() {
    if (this._cfg.demo || !this._cfg.noaa_fetch) {
      this._el.mapImg.src = `${NOAA}/images/aurora-forecast-northern-hemisphere.jpg?_=${Math.floor(Date.now() / 600000)}`;
      return;
    }
    const get = async (p) => {
      const r = await fetch(NOAA + p, { cache: 'no-store' });
      if (!r.ok) throw new Error(p + ' ' + r.status);
      return r.json();
    };
    const [fc, kp, mag, spd] = await Promise.allSettled([
      get('/products/noaa-planetary-k-index-forecast.json'),
      get('/products/noaa-planetary-k-index.json'),
      get('/products/summary/solar-wind-mag-field.json'),
      get('/products/summary/solar-wind-speed.json'),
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
      const act = rows.filter((r) => r.kind !== 'predicted' && r.t.getTime() <= now + 3600000);
      if (act.length) d.kp = act[act.length - 1].kp;
    }
    if (d.kp === undefined && kp.status === 'fulfilled') {
      const rows = rowsToObjects(kp.value);
      d.kp = last(rows, 'kp_index') ?? last(rows, 'kp');
    }
    // Zusammenfassungs-Dateien: Array mit genau einem Objekt {bz_gsm, bt, time_tag} bzw. {proton_speed, time_tag}
    if (mag.status === 'fulfilled') {
      const r = rowsToObjects(mag.value).pop() || {};
      d.bz = num(r.bz_gsm); d.bt = num(r.bt); d.bzAt = parseTime(r.time_tag);
    }
    if (spd.status === 'fulfilled') {
      const r = rowsToObjects(spd.value).pop() || {};
      d.speed = num(r.proton_speed); d.speedAt = parseTime(r.time_tag);
    }
    d.noaaAt = new Date();
    this._el.mapImg.src = `${NOAA}/images/aurora-forecast-northern-hemisphere.jpg?_=${Math.floor(Date.now() / 600000)}`;
    this._renderUi();
  }

  /* ---------- abgeleitete Größen ---------- */
  _kp() {
    const d = this._d;
    return d.kp ?? d.kpEntity ?? null;
  }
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
    const d = this._d, A = this._activity(), C = 1 - this._cloudFrac(), D = this._dark(), m = this._moon();
    const dusk = parseTime(d.sun && d.sun.next_dusk);
    if (D < 0.08) {
      const sub = d.sunState === 'above_horizon'
        ? `Sonne über dem Horizont${dusk ? ' · dunkel ab ca. ' + fmtT(dusk) : ''}`
        : 'Dämmerung – noch nicht dunkel genug';
      return { label: 'Noch zu hell', sub, color: '#9fb6d6' };
    }
    const s = this._score();
    let label, color;
    if (A >= 0.4 && C < 0.35) { label = 'Aktiv – aber bewölkt'; color = '#ffd27a'; }
    else if (s < 0.03) { label = 'Keine Chance'; color = '#9fb3c8'; }
    else if (s < 0.12) { label = 'Unwahrscheinlich'; color = '#a6e6c8'; }
    else if (s < 0.30) { label = 'Möglich'; color = '#7dffb8'; }
    else if (s < 0.55) { label = 'Gute Chancen'; color = '#4dff9f'; }
    else { label = 'Jetzt rausgehen!'; color = '#3dffa0'; }
    let sub;
    if (A < 0.08) sub = 'Geomagnetisch ruhig – derzeit kein Nordlicht erwartet';
    else if (C < 0.35) sub = `Wolken (${Math.round(d.cloud ?? 0)} %) verdecken den Himmel`;
    else if (D < 0.6) sub = 'Noch nicht richtig dunkel – später erneut prüfen';
    else if (m.illum > 0.8) sub = 'Heller Mond stört etwas – Blick nach Norden, weg vom Mond';
    else sub = 'Klarer, dunkler Himmel – Blick nach Norden';
    return { label, sub, color };
  }

  /* ---------- UI (Texte, Kacheln, Chart) ---------- */
  _renderUi() {
    if (!this._el || !this._d) return;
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
    e.kp.innerHTML = this._kpChart();
  }

  _tile(label, value, unit, sub, acc, extra = '', target = '') {
    return `<div class="tile${target ? ' click' : ''}"${target ? ` data-t="${target}"` : ''} style="--acc:${acc}">${extra}<div class="tl">${label}</div><div class="tv">${value}<small>${unit || ''}</small></div><div class="ts">${sub || '&nbsp;'}</div></div>`;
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

  _renderTiles() {
    const d = this._d, kp = this._kp(), m = this._moon();
    const sc = Math.round(this._score() * 100);
    const scColor = sc >= 30 ? '#3dffa0' : sc >= 10 ? '#ffd54a' : '#7a8aa5';
    const tiles = [];

    tiles.push(this._tile('Sicht-Score', sc, '%', 'Aktivität × klar × dunkel × Mond', scColor, this._ring(sc / 100, scColor), this._tgt(this._cfg.aurora_entity)));

    const g = kp === null ? null : gScale(kp);
    tiles.push(this._tile('Kp-Index', kp === null ? '–' : kp.toFixed(1).replace('.', ','), '', g ? `Geomagnetischer Sturm ${g}` : kp === null ? (d.noaaAt ? 'keine Daten' : 'wird geladen …') : kp >= 4 ? 'Unruhig' : 'Ruhig', kp === null ? '#7a8aa5' : kpColor(kp), '', this._cfg.kp_entity ? this._tgt(this._cfg.kp_entity) : 'url:https://www.swpc.noaa.gov/products/planetary-k-index'));

    const bz = d.bz;
    tiles.push(this._tile('Bz-Magnetfeld', bz === null || bz === undefined ? '–' : bz.toFixed(1).replace('.', ','), 'nT',
      bz === null || bz === undefined ? (d.noaaAt ? 'keine Daten' : 'wird geladen …') : bz <= -5 ? 'Südwärts – Tor offen ✓' : bz < 0 ? 'Leicht südwärts' : 'Nordwärts – eher ruhig',
      bz !== null && bz !== undefined && bz <= -5 ? '#3dffa0' : bz < 0 ? '#ffd54a' : '#7a8aa5', '', 'url:https://www.swpc.noaa.gov/products/real-time-solar-wind'));

    const sp = d.speed;
    tiles.push(this._tile('Sonnenwind', sp === null || sp === undefined ? '–' : Math.round(sp), 'km/s',
      sp === null || sp === undefined ? (d.noaaAt ? 'keine Daten' : 'wird geladen …') : d.speedAt ? `Messung ${fmtT(d.speedAt)}` : '',
      sp >= 600 ? '#ff9a3c' : sp >= 450 ? '#ffd54a' : '#46e6a0', '', 'url:https://www.swpc.noaa.gov/products/real-time-solar-wind'));

    const cl = d.cloud;
    tiles.push(this._tile('Wolken', cl === null || cl === undefined ? '–' : Math.round(cl), '%', COND_DE[d.cond] || d.cond || '',
      cl < 30 ? '#46e6a0' : cl < 65 ? '#ffd54a' : '#ff7a6a', '', this._tgt(this._cfg.weather_entity)));

    tiles.push(this._tile('Mond', Math.round(m.illum * 100), '% beleuchtet', MOON_DE[m.state] || m.state, m.illum < 0.3 ? '#46e6a0' : m.illum < 0.7 ? '#ffd54a' : '#ff9a3c', this._moonSvg(m.phase), this._tgt(this._cfg.moon_entity)));

    const e = d.sunElev;
    let phase = '–';
    if (e !== null && e !== undefined) phase = e > 0 ? 'Tag' : e > -6 ? 'Bürgerl. Dämmerung' : e > -12 ? 'Naut. Dämmerung' : e > -18 ? 'Astron. Dämmerung' : 'Nacht';
    const rise = parseTime(d.sun && d.sun.next_rising), set = parseTime(d.sun && d.sun.next_setting);
    const nxt = d.sunState === 'above_horizon' ? `Untergang ${fmtT(set)}` : `Aufgang ${fmtT(rise)}`;
    tiles.push(this._tile('Dunkelheit', e === null || e === undefined ? '–' : e.toFixed(0), '° Sonne', `${phase} · ${nxt}`, this._dark() > 0.6 ? '#46e6a0' : this._dark() > 0.1 ? '#ffd54a' : '#ff9a3c', '', this._tgt(this._cfg.sun_entity)));

    const t = d.temp;
    tiles.push(this._tile('Wetter', t === null || t === undefined ? '–' : t.toFixed(1).replace('.', ','), d.tempUnit,
      `Wind ${d.wind === null || d.wind === undefined ? '–' : Math.round(d.wind)} ${d.windUnit}${d.hum != null ? ' · ' + Math.round(d.hum) + ' % rF' : ''}`, '#6aa8ff', '', this._tgt(this._cfg.weather_entity)));

    this._el.grid.innerHTML = tiles.join('');
  }

  _kpChart() {
    const list = this._d.kpSeries;
    if (!list || !list.length) return '<div class="muted">Prognose wird von NOAA geladen …</div>';
    const W = 720, H = 168, padL = 26, padB = 30, padT = 10;
    const n = list.length, bw = (W - padL) / n, ph = H - padT - padB;
    const y = (k) => padT + ph - (clamp(k, 0, 9) / 9) * ph;
    const now = Date.now();
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="display:block;min-width:560px">`;
    [[3, '3'], [5, '5 · G1'], [7, '7 · G3']].forEach(([k, l]) => {
      s += `<line x1="${padL}" x2="${W}" y1="${y(k)}" y2="${y(k)}" stroke="rgba(255,255,255,${k === 5 ? 0.28 : 0.1})" stroke-dasharray="${k === 5 ? '5 4' : '2 4'}"/>`;
      s += `<text x="${padL - 4}" y="${y(k) + 3}" fill="rgba(255,255,255,.5)" font-size="9" text-anchor="end">${k}</text>`;
    });
    let nowX = null, prevDay = '';
    list.forEach((r, i) => {
      const x = padL + i * bw, top = y(r.kp), col = kpColor(r.kp), pred = r.kind === 'predicted';
      s += `<rect x="${(x + 2).toFixed(1)}" y="${top.toFixed(1)}" width="${(bw - 4).toFixed(1)}" height="${(padT + ph - top).toFixed(1)}" rx="3" fill="${col}" fill-opacity="${pred ? 0.42 : 0.95}"${pred ? ` stroke="${col}" stroke-dasharray="3 2"` : ''}/>`;
      if (r.kp >= 4) s += `<text x="${(x + bw / 2).toFixed(1)}" y="${(top - 3).toFixed(1)}" fill="${col}" font-size="9" text-anchor="middle">${r.kp.toFixed(1).replace('.', ',')}</text>`;
      const hr = parseInt(r.t.toLocaleTimeString('de-DE', { hour: '2-digit', timeZone: TZ }), 10);
      if (hr % 6 === 0) s += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 15}" fill="rgba(255,255,255,.5)" font-size="9" text-anchor="middle">${String(hr).padStart(2, '0')}</text>`;
      const day = r.t.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: TZ });
      if (day !== prevDay && hr < 3 || i === 0) {
        if (day !== prevDay) s += `<text x="${(x + 3).toFixed(1)}" y="${H - 3}" fill="rgba(255,255,255,.75)" font-size="9.5">${day}</text>`;
        prevDay = day;
      }
      if (nowX === null && r.t.getTime() + 10800000 > now) nowX = x + bw * clamp((now - r.t.getTime()) / 10800000, 0, 1);
    });
    if (nowX !== null) s += `<line x1="${nowX.toFixed(1)}" x2="${nowX.toFixed(1)}" y1="${padT - 4}" y2="${padT + ph}" stroke="#fff" stroke-opacity=".85" stroke-width="1.5"/><text x="${(nowX + 4).toFixed(1)}" y="${padT + 6}" fill="#fff" font-size="9.5" letter-spacing=".1em">JETZT</text>`;
    return s + '</svg>';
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

  _resize() {
    if (!this._el || !this._el.hero) return;
    const rect = this._el.hero.getBoundingClientRect();
    const W = Math.max(280, Math.round(rect.width || 600)), H = Math.round(this._cfg.height || 380);
    if (W === this._W && H === this._H) return;
    this._W = W; this._H = H;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._dpr = dpr;
    const cv = this._el.canvas; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    this._ac.width = Math.ceil(W / 2); this._ac.height = Math.ceil(H / 2);
    this._renderTerrain();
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
      this._el.clock.innerHTML = new Date().toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: TZ });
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
    this._drawMoon(ctx, W * (W < 520 ? 0.84 : 0.85), H * 0.2, clamp(W * 0.026, 15, 28), m, light);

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

if (!customElements.get('aurora-borealis-card')) customElements.define('aurora-borealis-card', AuroraBorealisCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: 'aurora-borealis-card',
  name: 'Aurora Borealis Card',
  description: 'Animiertes Nordlicht-Dashboard (NOAA Kp, Aurora-Wahrscheinlichkeit, Wolken, Mond, Dunkelheit)',
});
