/* Aurora Borealis – own dashboard panel (sidebar entry "Nordlicht").
 * Shows the animated card, sensor tiles and history graphs. Entities are found by unique id suffix. */
const SENSORS = [
  ['Sichtchance', 'sensor.aurora_nordlicht_chance'],
  ['Aurora NOAA', null],
  ['Kp (Echtzeit)', 'sensor.aurora_kp_echtzeit'],
  ['Kp max. 24 h', 'sensor.aurora_kp_max_24h'],
  ['Bz', 'sensor.aurora_bz'],
  ['Bz südwärts', 'binary_sensor.aurora_bz_suedwaerts'],
  ['Sonnenwind', 'sensor.aurora_sonnenwind_geschwindigkeit'],
  ['Bt', 'sensor.aurora_bt'],
];

class AuroraPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._cards = [];
    this._built = false;
  }
  set hass(h) {
    this._hass = h;
    if (!this._built) this._build();
    this._cards.forEach((c) => { try { c.hass = h; } catch (e) { /* ignore */ } });
  }
  set narrow(v) { this._narrow = v; if (this._menu) this._menu.style.display = v ? '' : 'none'; }
  set panel(p) { this._panelCfg = p; }

  async _build() {
    this._built = true;
    const root = this.shadowRoot;
    root.innerHTML = `
      <style>
        :host { display:block; min-height:100vh; background:var(--primary-background-color); color:var(--primary-text-color); }
        header { display:flex; align-items:center; gap:8px; height:56px; padding:0 12px; background:var(--app-header-background-color, var(--primary-color)); color:var(--app-header-text-color, #fff); position:sticky; top:0; z-index:2; }
        header h1 { font-size:20px; font-weight:400; margin:0; }
        .menu { all:unset; cursor:pointer; padding:8px; display:none; }
        main { padding:16px; max-width:1600px; margin:0 auto; display:grid; gap:16px; }
        .tiles { display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:12px; }
        .charts { display:grid; grid-template-columns:repeat(auto-fit,minmax(380px,1fr)); gap:16px; }
        @media (max-width:600px){ .charts{grid-template-columns:1fr;} main{padding:8px;} }
      </style>
      <header><button class="menu" aria-label="menu"><ha-icon icon="mdi:menu"></ha-icon></button><h1>Nordlicht</h1></header>
      <main><div id="card"></div><div class="tiles"></div><div class="charts"></div></main>`;
    this._menu = root.querySelector('.menu');
    this._menu.style.display = this._narrow ? '' : 'none';
    this._menu.addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true })));

    const helpers = await window.loadCardHelpers();
    const add = async (parent, cfg) => {
      const el = await helpers.createCardElement(cfg);
      el.hass = this._hass;
      parent.appendChild(el);
      this._cards.push(el);
    };
    const exists = (id) => this._hass.states[id];
    const aurora = Object.keys(this._hass.states).find((k) => k.startsWith('sensor.aurora_') && k.includes('synlighet'));

    await add(root.getElementById('card'), {
      type: 'custom:aurora-borealis-card',
      kp_entity: exists('sensor.aurora_kp_echtzeit') ? 'sensor.aurora_kp_echtzeit' : undefined,
      bz_entity: exists('sensor.aurora_bz') ? 'sensor.aurora_bz' : undefined,
      speed_entity: exists('sensor.aurora_sonnenwind_geschwindigkeit') ? 'sensor.aurora_sonnenwind_geschwindigkeit' : undefined,
      aurora_entity: aurora,
    });
    const tiles = root.querySelector('.tiles');
    for (const [name, id] of SENSORS) {
      const ent = id || aurora;
      if (ent && exists(ent)) await add(tiles, { type: 'tile', entity: ent, name, vertical: true });
    }
    const charts = root.querySelector('.charts');
    const g = (title, hours, ents) => ({ type: 'history-graph', title, hours_to_show: hours, entities: ents.filter(exists) });
    for (const cfg of [
      g('Kp & Aktivität (48 h)', 48, ['sensor.aurora_kp_echtzeit', 'sensor.aurora_kp_max_24h', aurora || '']),
      g('Bz / Bt (24 h)', 24, ['sensor.aurora_bz', 'sensor.aurora_bt']),
      g('Sonnenwind (24 h)', 24, ['sensor.aurora_sonnenwind_geschwindigkeit']),
      g('Sichtchance (48 h)', 48, ['sensor.aurora_nordlicht_chance']),
    ]) if (cfg.entities.length) await add(charts, cfg);
  }
}
customElements.define('aurora-panel', AuroraPanel);
