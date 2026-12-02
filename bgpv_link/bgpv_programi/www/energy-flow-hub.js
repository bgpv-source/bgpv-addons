/* Energy Flow Hub — карта за енергиен поток. Създадено от Claude. */
const EFH_VERSION = '1.8.9';
const VBW = 420; let VBH = 670;
const DEF_COLORS = {
  pv: '#22c55e', grid_import: '#3b82f6', grid_export: '#a855f7',
  battery_charge: '#06b6d4', battery_discharge: '#f59e0b', transfer: '#eab308',
  generator: '#a16207', charge_text: '#22c55e', discharge_text: '#ef4444', home: '#ec4899', ev_charge: '#8b5cf6', ev_discharge: '#14b8a6', inverter: '#f97316'
};
const EV_TXT = { not_connected: 'няма кола', connected: 'колата е включена', sleep_mode: 'свързана', active_mode: 'зарежда', station_locked: 'заключена', charging: 'зарежда' };
const MODE_TXT = { '1': 'Включване', '2': 'Готовност', '3': 'От мрежата', '4': 'На батерия', '5': 'ГРЕШКА', '6': 'Пестене' };
const EXPLAIN = [
  ['deye_work_mode', 'Сменя как инверторът се държи спрямо мрежата: Export First = продава излишъка, Zero Export To Load = покрива само товара на изхода си, Zero Export To CT = покрива целия товар, измерен от клещата на мрежата, без да продава.'],
  ['deye_energy_pattern', 'Сменя накъде отива соларната енергия първо: Load First = първо към къщата, Battery First = първо към батериите.'],
  ['deye_time_of_use', 'Включва/изключва графика по часове (програми 1–6). Изключен = инверторът не следи часовете и границите на заряда от програмите.'],
  ['deye_program_', 'Променя една от шестте програми по часове: от кога важи, с каква мощност, до какъв заряд (%) да стигат батериите и дали да се зареждат от мрежата.'],
  ['deye_battery_grid_charging', 'Разрешава/забранява зареждане на батериите от мрежата.'],
  ['deye_battery_grid_charging_current', 'Задава с какъв ток (A) батериите се зареждат от мрежата.'],
  ['deye_battery_max_', 'Задава максималния ток (A) на заряд или разряд на батериите.'],
  ['deye_battery_shutdown_soc', 'При този заряд (%) инверторът спира батериите напълно.'],
  ['deye_battery_restart_soc', 'След изключване батериите се включват отново, когато заредят до този процент.'],
  ['deye_battery_low_soc', 'При този заряд (%) инверторът минава на мрежата и пести батериите.'],
  ['deye_export_surplus', 'Разрешава продажба на излишната соларна енергия в мрежата.'],
  ['deye_zero_export_power', 'Колко W инверторът оставя да се взимат от мрежата при нулев износ (буфер срещу продаване).'],
  ['deye_grid_peak_shaving', 'Ограничава колко мощност се взима от мрежата – над нея се включват батериите.'],
  ['izkhoden_prioritet', 'Сменя откъде се захранва къщата: Utility = първо мрежата, Solar first = първо соларите, SBU = солари → батерия → мрежа. При смяна инверторът може за миг да превключи между мрежа и батерия.'],
  ['prioritet_na_zarezhdaneto', 'Сменя откъде се зарежда батерията: само солари, солари + мрежа или първо солари.'],
  ['maks_tok_ot_mrezhata', 'Задава максималния ток, с който инверторът зарежда батерията от мрежата.'],
  ['maks_tok_na_zarezhdane', 'Задава максималния общ ток на зареждане (солари + мрежа).'],
  ['maks_tok_na_razrezhdane', 'Задава максималния ток на разреждане на батерията.'],
  ['izkhodno_naprezhenie', 'Сменя изходното напрежение към къщата. ВНИМАНИЕ: влияе на всички уреди.'],
  ['izkhodna_chestota', 'Сменя изходната честота (50/60 Hz). ВНИМАНИЕ: влияе на всички уреди.'],
  ['tip_bateriia', 'Сменя типа батерия в инвертора – променя напреженията за заряд и защити.'],
  ['logika_na_rabota', 'Сменя логиката на работа на инвертора.'],
  ['balans_na_solarnata', 'Включва/изключва баланса на соларната мощност.'],
  ['led', 'Само LED подсветката – не влияе на захранването.'],
  ['alarma', 'Звуков сигнал (бийпър) – не влияе на захранването.'],
  ['_float_charge', 'Включва/изключва поддържащия (float) заряд в BMS.'],
  ['_discharge', 'MOSFET за РАЗРЕЖДАНЕ в BMS. Изключен = батерията спира да захранва инвертора – ако няма мрежа, къщата остава без ток!'],
  ['_balance', 'Включва/изключва активния балансьор на клетките.'],
  ['_charge', 'MOSFET за ЗАРЕЖДАНЕ в BMS. Изключен = батерията не приема заряд. Пазителят на батерията също управлява този ключ.'],
  ['set_soc', 'Калибрира показанието за заряд (SOC) в BMS на тази стойност. Не променя реалната енергия в батерията.'],
  ['programa_evtin_tok', 'Включва/изключва „Програма евтин ток“ (спиране на разряда и нощно зареждане).'],
  ['spirane_na_razriada', 'Под този процент къщата минава на мрежата, за да пази батерията.'],
  ['noshchen_zariad_do', 'До колко процента се зарежда батерията от мрежата през нощта.'],
  ['Връщане на батерия', 'При какво напрежение на батерията инверторът се връща от мрежата обратно на батерия.'],
  ['Връщане на мрежа', 'Под какво напрежение на батерията инверторът минава на мрежата.'],
  ['Входен диапазон', 'Колко широк е допустимият диапазон на мрежата: APL (уреди) е по-толерантен, UPS превключва по-бързо.'],
  ['Bulk', 'Напрежение на основния заряд (CV). Влияе пряко на това колко се пълни батерията.'],
  ['Float', 'Поддържащо напрежение, след като батерията е заредена.'],
  ['ниско напрежение', 'Под това напрежение инверторът спира разреждането на батерията (защита).'],
  ['CV заряд', 'Колко дълго инверторът държи CV напрежението при заряд.'],
  ['Зумер', 'Звуков сигнал (бийпър) – не влияе на захранването.'],
  ['Байпас', 'При претоварване инверторът да минава автоматично на мрежата.'],
  ['Икономичен', 'Икономичен режим: инверторът спира изхода, когато няма товар.'],
  ['Рестарт', 'Автоматичен рестарт на инвертора след такава защита.'],
  ['LCD', 'Само поведение на дисплея – не влияе на захранването.'],
  ['Запис на кодове', 'Дали инверторът да записва кодовете на грешки.'],
  ['Аларма', 'Звуков сигнал при отпадане на основния източник.'],
];
const BAT_NAMES = { charge: 'Заряд (MOSFET)', discharge: 'Разряд (MOSFET)', balance: 'Балансьор на клетките', float_charge: 'Поддържащ заряд', set_soc: 'Калибриране на SOC' };

const fmtW = (w) => {
  if (w == null || isNaN(w)) return '—';
  const a = Math.abs(w);
  if (a < 1000) return Math.round(a) + ' W';
  return (a / 1000).toFixed(a < 10000 ? 2 : 1) + ' kW';
};
/* батерия: заряд = ▼ червено, разряд = ▲ зелено с минус */
const bpw = (p, th) => p > th ? '▼ ' + fmtW(p) : p < -th ? '▲ −' + fmtW(p) : '';
const fx = (v, d = 1, u = '') => (v == null || isNaN(v)) ? '—' : (Number(v).toFixed(d) + (u ? ' ' + u : ''));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const px = (x) => (x / VBW * 100) + '%';
const py = (y) => (y / VBH * 100) + '%';

const PV_ICON = `<svg viewBox="0 0 48 40" class="pvi"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
<path d="M9 5 H39 L46 27 H2 Z" fill="currentColor" fill-opacity=".14"/><path d="M19 5 L17 27 M29 5 L31 27 M5.5 16 H42.5" stroke-width="1.6"/><path d="M24 27 V34 M15 35 H33"/></g></svg>`;
const PV_SUM_ICON = `<svg viewBox="0 0 48 40" class="pvi"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
<circle cx="38" cy="8" r="4.5" fill="currentColor" fill-opacity=".25"/><path d="M38 0.5 V1.8 M45.5 8 H44.2 M43.3 2.7 L42.4 3.6 M43.3 13.3 L42.4 12.4 M32.7 2.7 L33.6 3.6" stroke-width="1.6"/>
<path d="M6 14 H28 L33 30 H1 Z" fill="currentColor" fill-opacity=".14"/><path d="M13.3 14 L12 30 M20.7 14 L22 30 M3.5 22 H30.5" stroke-width="1.6"/><path d="M17 30 V36 M10 37 H24"/></g></svg>`;
const PYLON = `<svg viewBox="0 0 48 64" class="pylon"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
<path d="M20 6 L10 62 M28 6 L38 62 M20 6 L28 6 M4 14 L44 14 M8 26 L40 26 M13.9 40 L34.1 40 M11.8 52 L36.2 52"/>
<path d="M18.6 14 L31.6 26 M29.4 14 L16.4 26 M16.4 26 L34.1 40 M31.6 26 L13.9 40 M13.9 40 L36.2 52 M34.1 40 L11.8 52 M11.8 52 L38 62 M36.2 52 L10 62" stroke-width="1.3"/>
<path d="M4 14 V20 M44 14 V20 M8 26 V32 M40 26 V32" stroke-width="2.4"/></g></svg>`;

class EnergyFlowHubCard extends HTMLElement {
  static getStubConfig() { return {}; }
  setConfig(c) {
    const cfg = Object.assign({ title: 'Енергиен поток', slots: 4, threshold: 15, battery_threshold: 100 }, JSON.parse(JSON.stringify(c || {})));
    cfg.colors = Object.assign({}, DEF_COLORS, cfg.colors || {});
    cfg.pv = cfg.pv || []; cfg.batteries = cfg.batteries || [];
    cfg.inverter = cfg.inverter || {}; cfg.grid = cfg.grid || {}; cfg.ev = cfg.ev || {}; cfg.home = cfg.home || {};
    cfg.battery_style = cfg.battery_style || 'gradient';
    cfg.program = cfg.program || {}; cfg.generator = cfg.generator || {};
    cfg.layout = cfg.layout || {}; for (const k of ['pos', 'size', 'bg', 'dim', 'dims']) cfg.layout[k] = cfg.layout[k] || {};
    if (cfg.rack) { cfg.rack = Object.assign({ columns: 4, rows: 8 }, cfg.rack === true ? {} : cfg.rack); cfg.slots = cfg.rack.columns * cfg.rack.rows; }
    this._c = cfg; this._built = false;
    if (this._hass) { this._build(); this._update(); }
  }
  getCardSize() { return 12; }
  set hass(h) {
    this._hass = h;
    if (!this._c) return;
    if (!this._built) this._build();
    const now = Date.now();
    if (!this._t || now - this._t > 1500) { this._t = now; this._update(); }
    else if (!this._pend) this._pend = setTimeout(() => { this._pend = null; this._t = Date.now(); this._update(); }, 1500);
  }

  _st(e) { const o = e && this._hass.states[e]; return o ? o.state : undefined; }
  _n(e) { const v = parseFloat(this._st(e)); return isNaN(v) ? null : v; }
  /* сензор на батерия: entities.{ключ} > map.{ключ} > sensor.<id>_<ключ> */
  _be(b, k) { const c = b.cfg || b; if (c.entities && c.entities[k]) return c.entities[k]; return `sensor.${b.id}_${(c.map && c.map[k]) || k}`; }
  _bn(b, k) { return this._n(this._be(b, k)); }
  _btemps(b) { const t = [1, 2, 3, 4].map((k) => this._bn(b, 'temperatures_' + k)).filter((x) => x != null); if (!t.length) { const x = this._bn(b, 'temperature'); if (x != null) t.push(x); } return t; }
  _modeTxt(d) { return MODE_TXT[d.mode] || (this._c.inverter.mode_text && this._st(this._c.inverter.mode_text)) || (d.mode ? 'Режим ' + d.mode : ''); }
  _fn(e) {
    const m = e.match(/_bat\d+_(charge|discharge|balance|float_charge|set_soc)(_switch)?$/);
    if (m) return BAT_NAMES[m[1]];
    const o = this._hass.states[e]; let n = (o && o.attributes.friendly_name) || e;
    if (this._c.labels && this._c.labels[e]) return this._c.labels[e];
    return n.replace(/^Voltronic Inverter\s*/i, '').replace(/^Deye\s+/i, '').replace(/^Зареждане на колата\s+/i, '').replace(/^\S+ \(BAT\d+\)\s*/i, '');
  }

  /* ---------- данни ---------- */
  _data() {
    const c = this._c, inv = c.inverter;
    const pv = c.pv.map((p, i) => {
      if (c.demo) { const w = 1500 + ((i * 37) % 5) * 55; const v = 405 + i * 2; return { name: p.name || ('PV' + (i + 1)), v, a: w / v, w }; }
      const v = this._n(p.voltage), a = this._n(p.current); let w = this._n(p.power);
      if (w == null && v != null && a != null) w = v * a;
      w = Math.max(0, w || 0);
      if (w < (c.pv_min_w ?? 20)) w = 0;   // 1.8.8: under 20 W = no sun, the string counts as off
      return { name: p.name || ('PV' + (i + 1)), v, a, w };
    });
    const pvTot = pv.reduce((s, p) => s + p.w, 0);
    const bats = [];
    for (let k = 0; k < c.slots; k++) {
      const b = c.batteries[k];
      if (!b) { bats.push({ empty: true, name: 'Свободно място ' + (k + 1) }); continue; }
      if (b.disabled) { bats.push({ disabled: true, name: b.name || ('Батерия ' + (k + 1)), cfg: b }); continue; }
      if (c.demo) { const soc = 58 + (k * 5) % 14, p = 220 + (k % 3) * 30; bats.push({ cfg: b, id: b.id, name: b.name || ('Модул ' + (k + 1)), soc, v: 52.4, cur: p / 52.4, pr: p, p, ah: 280 * soc / 100, cap: 280, online: true }); continue; }
      const g = (s) => this._bn({ id: b.id, cfg: b }, s);
      const soc = g('soc'), v = g('voltage'), cur = g('current'); let p = g('power');
      if (p == null && v != null && cur != null) p = v * cur;
      bats.push({ cfg: b, id: b.id, name: b.name || ('Батерия ' + (k + 1)), soc, v, cur, pr: p || 0, p: Math.abs(p || 0) < c.battery_threshold ? 0 : (p || 0), ah: g('charge') ?? (g('stored_energy') != null && v ? g('stored_energy') / v : null), cap: g('capacity') ?? b.capacity_ah ?? null, online: soc != null });
    }
    const on = bats.filter((b) => b.online);
    const chg = on.reduce((s, b) => s + Math.max(0, b.p), 0);
    const dis = on.reduce((s, b) => s + Math.max(0, -b.p), 0);
    const net = chg - dis;
    const capW = on.reduce((s, b) => s + (b.cap || 0) * (b.v || 0), 0);
    const kwh = on.reduce((s, b) => s + (b.ah || 0) * (b.v || 0), 0) / 1000;
    const socAvg = on.length ? (capW > 0 ? on.reduce((s, b) => s + (b.soc || 0) * (b.cap || 0) * (b.v || 0), 0) / capW : on.reduce((s, b) => s + b.soc, 0) / on.length) : null;
    const bank = { chg, dis, net, transfer: Math.min(chg, dis), kwh, capKwh: capW / 1000, soc: socAvg, n: on.length };
    /* bank_source: общите стойности на батерията направо от инвертора (Solarman) */
    const bs = c.bank_source;
    if (bs && !c.demo) {
      const bp = this._n(bs.power), bsoc = this._n(bs.soc);
      if (bp != null) { const nn = bs.discharge_positive ? -bp : bp; bank.net = nn; bank.chg = Math.max(0, nn); bank.dis = Math.max(0, -nn); bank.transfer = 0; }
      if (bsoc != null) bank.soc = bsoc;
      if (bs.voltage) bank.v = this._n(bs.voltage);
    }
    let home = c.demo ? 2100 : Math.max(0, this._n(c.home.power) || 0);
    const evOn = !!c.ev.power && this._st(c.ev.power) !== undefined;
    const ev = evOn ? (this._n(c.ev.power) || 0) : 0;
    const homeRaw = home; /* стойността от инвертора без промени */
    let mode = c.demo ? '4' : this._st(inv.mode);
    if (!c.demo && !inv.mode && inv.grid_status) { const gs = String(this._st(inv.grid_status) || ''); mode = /off/i.test(gs) ? '4' : gs ? '3' : undefined; }
    const genOn = !!c.generator.power;
    const gen = genOn ? Math.max(0, this._n(c.generator.power) || 0) : 0;
    let grid, gridEst = false;
    if (c.grid.power && this._n(c.grid.power) != null) grid = this._n(c.grid.power);
    else {
      gridEst = true;
      const need = home + (c.ev.in_home ? 0 : Math.max(0, ev)) + Math.max(0, bank.net) - pvTot - gen - Math.max(0, -bank.net) - Math.max(0, -ev);
      grid = (mode === '3' || mode === '2') ? Math.max(0, need) : 0;
    }
    /* разпределение: кой източник какво захранва */
    const rem = { pv: pvTot, gen, batt: Math.max(0, -bank.net), grid: Math.max(0, grid), ev: Math.max(0, -ev) };
    const sinks = { home: (evOn && c.ev.in_home && ev > 0) ? Math.max(0, home - ev) : home, ev: Math.max(0, ev), batt: Math.max(0, bank.net), export: Math.max(0, -grid) };
    const order = { home: ['pv', 'gen', 'batt', 'ev', 'grid'], ev: ['pv', 'gen', 'batt', 'grid'], batt: ['pv', 'gen', 'grid'], export: ['pv', 'batt'] };
    const alloc = {};
    for (const sk of ['home', 'ev', 'batt', 'export']) {
      let need = sinks[sk]; alloc[sk] = {};
      for (const sr of order[sk]) { const t = Math.min(rem[sr], need); if (t > 0) { alloc[sk][sr] = t; rem[sr] -= t; need -= t; } }
      if (need > 1 && sk === 'home') alloc[sk].grid = (alloc[sk].grid || 0) + need; /* загуби/неточност */
    }
    return { pv, pvTot, bats, bank, home, ev, evOn, grid, gridEst, mode, alloc, gen, genOn };
  }

  /* ---------- геометрия ---------- */
  _layout() {
    const n = Math.max(1, this._c.pv.length);
    const pvStep = n === 2 ? 140 : 95; /* до 4 PV: събрани към центъра */
    const pvX = n > 4 ? Array.from({ length: n }, (_, i) => 38 + i * (344 / (n - 1))) : Array.from({ length: n }, (_, i) => 210 + (i - (n - 1) / 2) * pvStep);
    const c = this._c, nb = c.rack ? 0 : Math.max(1, c.batteries.length);
    const mode = this._bankMode = c.rack ? 'rack' : nb === 1 ? 'single' : 'multi';
    /* вътрешни батерии: до 5 на ред, разпределени равномерно */
    const perRow = nb <= 5 ? nb : Math.ceil(nb / Math.ceil(nb / 5)), rows = Math.ceil(nb / Math.max(1, perRow));
    this._mini = { n: nb, perRow, w: Math.min(17, (84 - (perRow - 1) * 3) / Math.max(1, perRow)) };
    const top = 484, U = VBW / 100;
    const vbh = mode === 'rack' ? 545 : mode === 'single' ? 650 : Math.round(top + (17 + 12.6 * nb) * U + 10);
    const ey = mode === 'rack' ? 450 : 428;
    const R = {
      pv: pvX.map((x) => ({ x, y: 136 })), pvt: { x: 210, y: 232 }, inv: { x: 210, y: 330 },
      grid: { x: 55, y: 330 }, gen: { x: 55, y: ey }, home: { x: 365, y: 330 }, ev: { x: 365, y: mode === 'rack' ? ey : 434 },
      bank: mode === 'rack' ? { x: 210, y: 450 } : mode === 'single' ? { x: 210, y: 565 } : { x: 210, y: top },
      bats: [], busY: 525, vbh,
    };
    if (c.generator.power) { R.grid = { x: 55, y: 304 }; R.gen = { x: 55, y: 404 }; }
    this._pvMerged = c.pv.length >= 1 && c.pv.length <= 4 && !c.pv_split;
    if (this._pvMerged) R.pvt = { x: 210, y: 176 };
    /* подредба, зададена с мишката */
    const pos = c.layout.pos;
    const ov = (k, o) => { const p = pos[k]; if (o && Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])) { o.x = +p[0]; o.y = +p[1]; } };
    R.pv.forEach((p, i) => ov('pv' + i, p));
    ['pvt', 'inv', 'grid', 'home', 'ev', 'gen'].forEach((k) => ov(k, R[k]));
    ov('bank_' + mode, R.bank);
    if (Object.keys(pos).length) {
      const bankBottom = mode === 'multi' ? R.bank.y + (vbh - top) : mode === 'single' ? R.bank.y + 85 : R.bank.y + 95;
      const ys = [R.pvt, R.inv, R.grid, R.home, R.ev, ...R.pv].concat(c.generator.power ? [R.gen] : []).map((o) => o.y);
      R.vbh = Math.round(Math.max(bankBottom, Math.max(...ys) + 55));
    }
    return R;
  }

  _build() {
    const c = this._c;
    const L = this._L = this._layout(); VBH = L.vbh;
    this.innerHTML = '';
    const root = this._root = this.attachShadow ? (this.shadowRoot || this.attachShadow({ mode: 'open' })) : this;
    root.innerHTML = '';
    const links = this._links = this._mkLinks(L);

    let svg = `<svg viewBox="0 0 ${VBW} ${VBH}" preserveAspectRatio="xMidYMid meet" class="lines">
      <path class="arc" d="M30 62 Q210 -38 390 62"/>
      <circle class="sun" r="9" cx="30" cy="62"/>
      <text class="sunt" x="30" y="80" text-anchor="middle" id="sr"></text>
      <text class="sunt" x="390" y="80" text-anchor="middle" id="ss"></text>`;
    for (const l of links) {
      svg += `<path class="track" id="t_${l.id}" d="${this._d(l.pts)}"/>`;
      for (let k = 0; k < l.n; k++) svg += `<path class="st" id="s_${l.id}_${k}" d=""/>`;
      svg += `<path class="chev" id="c_${l.id}" d="M-4 -5 L3 0 L-4 5"/>`;
    }
    svg += `</svg>`;

    let nodes = '';
    const pvSz = L.pv.length > 4 ? 'many' : L.pv.length > 2 ? 'mid' : '';
    if (this._pvMerged) {
      const cols = c.pv.map((p, i) => `<div class="pvcol" id="n_pv${i}"><div class="nm" id="nm_pv${i}"></div><div class="vl" id="v_pv${i}">—</div><div class="sb" id="sb_pv${i}"></div></div>`).join('');
      if (c.pv_style === 'roof') {
        const N = c.pv.length, gap = 4, w = (200 - gap * (N - 1)) / N;
        let roof = '<defs><pattern id="pvpat" width="11" height="8" patternUnits="userSpaceOnUse"><rect x=".6" y=".6" width="9.8" height="6.8" rx=".6" fill="#1e3a5f"/></pattern></defs>';
        for (let i = 0; i < N; i++) {
          const l = 10 + i * (w + gap), r = l + w, tl = i === 0 ? l + 30 : l, tr = i === N - 1 ? r - 30 : r;
          roof += `<polygon class="rfp" id="rf${i}" points="${l.toFixed(1)},52 ${tl.toFixed(1)},4 ${tr.toFixed(1)},4 ${r.toFixed(1)},52"/>`;
        }
        const rcols = c.pv.map((p, i) => `<div class="pvcol" id="n_pv${i}"><div class="nm"><span id="nm_pv${i}"></span> · <span id="sb_pv${i}"></span></div><div class="vl" id="v_pv${i}">—</div></div>`).join('');
        nodes += `<div class="node pvm roof" data-k="pv" data-id="pvt" id="n_pvt" style="left:${px(L.pvt.x)};top:${py(L.pvt.y)}">
          <svg class="roofsvg" viewBox="0 0 220 56">${roof}</svg>
          <div class="pvc" style="grid-template-columns:repeat(${N},minmax(0,1fr))">${rcols}</div>
          <div class="pvtot"><div class="vl" id="v_pvt">—</div></div></div>`;
      } else
      nodes += `<div class="node box pvm" data-k="pv" data-id="pvt" id="n_pvt" style="left:${px(L.pvt.x)};top:${py(L.pvt.y)}">
        <div class="pvh"><div class="bi">${PV_SUM_ICON}</div><div class="pvhx"><div class="vl" id="v_pvt">—</div></div></div>
        <div class="pvc" style="grid-template-columns:repeat(${c.pv.length},minmax(0,1fr))">${cols}</div></div>`;
    } else {
      L.pv.forEach((p, i) => { nodes += this._boxHtml('pv' + i, p, 'v ' + pvSz, PV_ICON, 'pv'); });
      nodes += this._boxHtml('pvt', L.pvt, 'h', PV_SUM_ICON, 'pv');
    }
    nodes += `<div class="node inv" data-k="inv" data-id="inv" style="left:${px(L.inv.x)};top:${py(L.inv.y)}"><ha-icon icon="mdi:sine-wave"></ha-icon><div class="iv-m" id="v_inv_m">—</div><div class="iv-t" id="v_inv_t"></div></div>`;
    nodes += this._boxHtml('grid', L.grid, 'v grid eq', PYLON, 'grid');
    nodes += this._boxHtml('home', L.home, 'v eq', '<ha-icon icon="mdi:home-lightning-bolt"></ha-icon>', 'home');
    if (!c.hide_ev) nodes += this._boxHtml('ev', L.ev, 'v eq', '<ha-icon icon="mdi:car-electric"></ha-icon>', 'ev');
    if (c.generator.power) nodes += this._boxHtml('gen', L.gen, 'v eq', '<ha-icon icon="mdi:engine"></ha-icon>', 'gen');
    const BOLT = (i) => `<svg viewBox="0 0 24 24" class="bolt" id="bb${i}"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="var(--card-background-color,#fff)" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
    const bpos = `left:${px(L.bank.x)};top:${py(L.bank.y)}`;
    if (this._bankMode === 'rack') {
      nodes += `<div class="node bigbat" data-k="bank" data-id="bank" id="n_bank" style="${bpos}">
      <div class="cap"></div><div class="cell"><div class="fill grad" id="bf_bank"></div><div class="flowfx" id="bx_bank"></div>
      <div class="pct"><span class="bpc" id="bp_bank"></span><span class="kwh" id="v_bank"></span><span class="eta" id="x_bank"></span><span class="dots" id="dots_bank"></span></div></div></div>`;
    } else if (this._bankMode === 'single') {
      nodes += `<div class="node bigbat single" data-k="bat" data-i="0" data-id="bank" id="n_bank" style="${bpos}">
      <div class="cap"></div><div class="cell"><div class="fill grad" id="bf_bank"></div><div class="flowfx" id="bx_bank"></div>
      <div class="pct"><span class="bnm" id="nm_bank"></span><span class="bpc" id="bp_bank"></span><span class="kwh" id="v_bank"></span><span class="kwh" id="d_bank"></span><span class="kwh" id="a_bank"></span><span class="eta" id="x_bank"></span></div></div></div>`;
    } else {
      const M = this._mini; let rows = '';
      for (const i of this._order(M.n)) {
        rows += `<div class="bat row" data-k="bat" data-i="${i}"><div class="flowfx" id="bx${i}"></div>
          <div class="rbox"><div class="rn"><b id="bn${i}"></b><small id="bw${i}"></small></div>
          <div class="rbar"><div class="fill hbar" id="bf${i}"></div></div><b class="rp" id="bp${i}"></b><div class="rr"><b class="rw" id="ba${i}"></b><small id="bv${i}"></small></div></div></div>`;
      }
      nodes += `<div class="node bigbat wide cab" data-k="bank" data-id="bank" id="n_bank" style="${bpos};width:86cqw">
      <div class="cap"></div><div class="cell"><div class="fill grad" id="bf_bank"></div><div class="bus"><div class="flowfx" id="bx_bank"></div></div>
      <div class="whd"><span class="bpc" id="bp_bank"></span><span class="kwh" id="v_bank"></span><span class="two va"><span id="vv_bank"></span><span id="vA_bank"></span></span><span class="two eta2"><span id="x1_bank"></span><span id="x2_bank"></span></span></div>
      <div class="rows">${rows}</div></div></div>`;
    }
    L.bats.forEach((b, i) => {
      nodes += `<div class="node bat" data-k="bat" data-i="${i}" style="left:${px(b.x)};top:${py(b.y)}">
        <svg viewBox="0 0 24 24" class="bolt" id="bb${i}"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="var(--card-background-color,#fff)" stroke-width="1.2" stroke-linejoin="round"/></svg><div class="cap"></div><div class="cell">${this._c.battery_style === 'bars' ? `<div class="segs" id="bf${i}"><i></i><i></i><i></i><i></i><i></i></div>` : `<div class="fill ${this._c.battery_style}" id="bf${i}"></div>`}<div class="flowfx" id="bx${i}"></div><div class="pct"><span id="bp${i}"></span><span class="kwh" id="bt${i}"></span><span class="kwh" id="bk${i}"></span><span class="kwh" id="ba${i}"></span></div></div>
        <div class="lb lb-below"><div class="nm" id="bn${i}"></div><div class="vl" id="bw${i}"></div></div></div>`;
    });

    root.innerHTML = `<style>${this._css()}</style>
      <ha-card>
        <div class="hdr"><div class="ttl">${esc(c.title)}</div><div class="chips" id="chips"></div></div>
        <div class="wrap"><div class="stage${c.pv.length > 4 ? ' many' : ''}">${svg}<div class="nodes">${nodes}</div></div>${c.rack ? this._rackHtml() : ''}</div>
        <div id="pop"></div>
      </ha-card>`;
    root.querySelectorAll('.node, .mod, .bat.mini, .bat.row').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation(); if (this._arrange) return; this._open(el.dataset.k, el.dataset.i != null ? +el.dataset.i : null);
    }));
    root.querySelectorAll('.node[data-id]').forEach((el) => {
      const h = document.createElement('i'); h.className = 'rsz'; h.title = 'Размер'; el.appendChild(h); this._applyLook(el);
    });
    this._dragInit(root); this._arrCls();
    this._built = true;
  }

  _mkLinks(L) {
    const c = this._c, pos = c.layout.pos, links = [];
    const add = (id, pts, n = 3) => links.push({ id, pts, n });
    if (!this._pvMerged) L.pv.forEach((p, i) => add('pv' + i, [[p.x, p.y], [L.pvt.x, L.pvt.y]], 1));
    add('pvt', [[L.pvt.x, L.pvt.y], [L.inv.x, L.inv.y]], 1);
    add('grid', [[L.grid.x, L.grid.y], [L.inv.x, L.inv.y]], 2);
    add('home', [[L.inv.x, L.inv.y], [L.home.x, L.home.y]], 4);
    if (!c.hide_ev) add('ev', [[L.home.x, L.home.y], [L.ev.x, L.ev.y]], 3);
    if (this._bankMode === 'multi') {
      const sc = +c.layout.size.bank_multi || 1, bx = L.bank.x - 35.9 * (VBW / 100) * sc, ey = Math.max(L.inv.y + 45, L.bank.y - 26);
      add('bank', L.bank.y > L.inv.y + 70 ? [[L.inv.x, L.inv.y], [L.inv.x, ey], [bx, ey], [bx, L.bank.y]] : [[L.inv.x, L.inv.y], [bx, L.bank.y]], 3);
    } else add('bank', [[L.inv.x, L.inv.y], [L.bank.x, L.bank.y]], 3);
    if (c.generator.power) add('gen', [[L.gen.x, L.gen.y], [L.inv.x, L.inv.y]], 1);
    if (c.rack) add('rack', [[L.bank.x, L.bank.y], [L.bank.x, VBH]], 3);
    L.bats.forEach((b, i) => add('b' + i, [[L.bank.x, L.bank.y], [L.bank.x, L.busY], [b.x, L.busY], [b.x, b.y - 40]], 4));
    /* само прави ъгли: мрежата и генераторът влизат в инвертора на различна височина, за да не се застъпват */
    const gOn = !!c.generator.power, iy = L.inv.y;
    for (const l of links) {
      let p = l.pts.map((q) => [q[0], q[1]]);
      if (l.id === 'grid' && gOn) p[p.length - 1][1] = iy - 14;
      if (l.id === 'gen') p[p.length - 1][1] = iy + 14;
      const horiz = l.id === 'grid' || l.id === 'gen' || l.id === 'home';
      const out = [p[0]];
      for (let k = 1; k < p.length; k++) {
        const a = out[out.length - 1], b = p[k];
        if (Math.abs(a[0] - b[0]) > .5 && Math.abs(a[1] - b[1]) > .5) {
          if (horiz) { const mx = (a[0] + b[0]) / 2; out.push([mx, a[1]], [mx, b[1]]); }
          else { const my = (a[1] + b[1]) / 2; out.push([a[0], my], [b[0], my]); }
        }
        out.push(b);
      }
      l.pts = out;
    }
    return links;
  }

  /* ---------- подреждане с мишката ---------- */
  set arrange(v) { this._arrange = !!v; this._arrCls(); }
  get arrange() { return !!this._arrange; }
  set snap(v) { this._snap = !!v; this._arrCls(); }
  _arrCls() {
    const hc = this._root && this._root.querySelector('ha-card'); if (!hc) return;
    hc.classList.toggle('arranging', !!this._arrange); hc.classList.toggle('snap', !!this._snap);
  }
  _key(id) { return id === 'bank' ? 'bank_' + this._bankMode : id; }
  _sizeKey(id) { return ['grid', 'gen', 'home', 'ev'].includes(id) ? 'eq' : this._key(id); }
  _applyLook(el) {
    const lay = this._c.layout, k = this._key(el.dataset.id), sc = +lay.size[this._sizeKey(el.dataset.id)] || 1;
    el.style.setProperty('--sc', String(sc));
    if (el.dataset.id !== 'bank') {
      const dm = lay.dims[this._sizeKey(el.dataset.id)];
      el.style.width = dm ? dm[0] + 'cqw' : ''; el.style.height = dm ? dm[1] + 'cqw' : '';
    }
    const t = el.classList.contains('bigbat') ? el.querySelector('.cell') || el : el, url = lay.bg[k];
    if (url) {
      const d = Math.round((lay.dim[k] != null ? +lay.dim[k] : .45) * 100);
      const veil = `color-mix(in srgb,var(--card-background-color,#fff) ${d}%,transparent)`;
      t.style.backgroundImage = `linear-gradient(${veil},${veil}),url("${String(url).replace(/"/g, '%22')}")`;
      t.style.backgroundSize = 'cover'; t.style.backgroundPosition = 'center';
      el.classList.add('has-bg');
    } else { t.style.backgroundImage = ''; el.classList.remove('has-bg'); }
  }
  /* пясъчник/редактор: нов размер, снимка или затъмняване без пълно преначертаване */
  setLook(lay) {
    if (!this._c) return;
    for (const k of ['size', 'bg', 'dim', 'dims']) this._c.layout[k] = JSON.parse(JSON.stringify((lay && lay[k]) || {}));
    if (this._root) this._root.querySelectorAll('.node[data-id]').forEach((el) => this._applyLook(el));
  }
  nodeDims(id) {
    const st = this._root && this._root.querySelector('.stage'), n = this._root && this._root.querySelector(`.node[data-id="${id}"]`);
    if (!st || !n) return null;
    const W = st.getBoundingClientRect().width / 100;
    return [Math.round(n.offsetWidth / W * 2) / 2, Math.round(n.offsetHeight / W * 2) / 2];
  }
  select(id) {
    this._sel = id || null;
    if (this._root) this._root.querySelectorAll('.node[data-id]').forEach((el) => el.classList.toggle('sel', el.dataset.id === this._sel));
  }
  _order(n) {
    const o = (this._c.layout.order || []).filter((i) => Number.isInteger(i) && i >= 0 && i < n);
    for (let i = 0; i < n; i++) if (!o.includes(i)) o.push(i);
    return [...new Set(o)];
  }
  _relink() {
    for (const l of this._mkLinks(this._L)) {
      const o = this._links.find((x) => x.id === l.id); if (!o) continue;
      o.pts = l.pts; const t = this._root.getElementById('t_' + l.id); if (t) t.setAttribute('d', this._d(l.pts));
    }
    if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = null; if (this._hass) this._update(); });
  }
  _emitLayout() {
    const lay = this._c.layout, detail = JSON.parse(JSON.stringify({ pos: lay.pos, order: lay.order || [], size: lay.size, bg: lay.bg, dim: lay.dim, dims: lay.dims }));
    this.dispatchEvent(new CustomEvent('efh-layout', { detail, bubbles: true, composed: true }));
  }
  _dragInit(root) {
    const stage = root.querySelector('.stage'); if (!stage) return;
    stage.addEventListener('pointerdown', (ev) => {
      if (!this._arrange || ev.button > 0) return;
      const mini = ev.target.closest('.bat.mini, .bat.row'), node = ev.target.closest('.node');
      if (mini) { this._dragMini(ev, mini, root); return; }
      if (!node || !node.dataset.id) return;
      ev.preventDefault();
      if (ev.target.closest('.rsz')) { this._resize(ev, node); return; }
      const L = this._L, key = node.dataset.id;
      const o = key === 'bank' ? L.bank : /^pv\d+$/.test(key) ? L.pv[+key.slice(2)] : L[key]; if (!o) return;
      const r = stage.getBoundingClientRect(), nr = node.getBoundingClientRect();
      const toVB = (e) => [(e.clientX - r.left) / r.width * VBW, (e.clientY - r.top) / r.height * VBH];
      const [sx, sy] = toVB(ev), ox = o.x, oy = o.y;
      const hw = nr.width / r.width * VBW / 2, hh = nr.height / r.height * VBH, topA = node.classList.contains('wide');
      try { node.setPointerCapture(ev.pointerId); } catch (e) { /* */ } node.classList.add('dragging');
      const mv = (e) => {
        let [x, y] = toVB(e); x = ox + x - sx; y = oy + y - sy;
        if (this._snap) { x = Math.round(x / 10) * 10; y = Math.round(y / 10) * 10; }
        x = Math.max(hw, Math.min(VBW - hw, x));
        y = topA ? Math.max(0, Math.min(VBH - hh + (key === 'bank' ? 160 : 0), y)) : Math.max(hh / 2, Math.min(VBH - hh / 2, y));
        o.x = x; o.y = y; o._m = true; node.style.left = px(x); node.style.top = py(y); this._relink();
      };
      const up = () => {
        node.removeEventListener('pointermove', mv); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up);
        node.classList.remove('dragging');
        this.select(key); this.dispatchEvent(new CustomEvent('efh-select', { detail: { id: key, key: this._key(key) }, bubbles: true, composed: true }));
        if (o.x !== ox || o.y !== oy) { this._c.layout.pos[key === 'bank' ? 'bank_' + this._bankMode : key] = [Math.round(o.x), Math.round(o.y)]; this._emitLayout(); }
      };
      node.addEventListener('pointermove', mv); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
    });
  }
  _resize(ev, node) {
    ev.stopPropagation();
    if (node.dataset.id !== 'bank') { this._resizeFree(ev, node); return; }
    const k = this._sizeKey(node.dataset.id), s0 = +this._c.layout.size[k] || 1, r = node.getBoundingClientRect();
    const topA = node.classList.contains('wide');
    const cx = r.left + r.width / 2, cy = topA ? r.top : r.top + r.height / 2;
    const d0 = Math.max(8, Math.hypot(ev.clientX - cx, ev.clientY - cy));
    try { node.setPointerCapture(ev.pointerId); } catch (e) { /* */ }
    node.classList.add('dragging');
    const mv = (e) => {
      let sc = s0 * Math.hypot(e.clientX - cx, e.clientY - cy) / d0;
      sc = Math.max(.5, Math.min(2.5, Math.round(sc * 20) / 20));
      this._c.layout.size[k] = sc; (k === 'eq' ? this._root.querySelectorAll('.node.eq') : [node]).forEach((n) => n.style.setProperty('--sc', String(sc))); this._relink();
    };
    const up = () => {
      node.removeEventListener('pointermove', mv); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up);
      node.classList.remove('dragging'); this.select(node.dataset.id);
      this.dispatchEvent(new CustomEvent('efh-select', { detail: { id: node.dataset.id, key: k }, bubbles: true, composed: true }));
      if ((+this._c.layout.size[k] || 1) !== s0) this._emitLayout();
    };
    node.addEventListener('pointermove', mv); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }
  _resizeFree(ev, node) {
    const lay = this._c.layout, id = node.dataset.id, k = this._sizeKey(id), stage = this._root.querySelector('.stage');
    const U = stage.getBoundingClientRect().width / 100, r = node.getBoundingClientRect();
    const w0 = r.width / U, h0 = r.height / U, x0 = ev.clientX, y0 = ev.clientY;
    delete lay.size[k];
    const group = k === 'eq' ? [...this._root.querySelectorAll('.node.eq')] : [node];
    group.forEach((n) => n.style.setProperty('--sc', '1'));
    try { node.setPointerCapture(ev.pointerId); } catch (e) { /* */ }
    node.classList.add('dragging');
    const mv = (e) => {
      const w = Math.max(12, Math.min(94, Math.round((w0 + 2 * (e.clientX - x0) / U) * 2) / 2));
      const h = Math.max(9, Math.min(80, Math.round((h0 + 2 * (e.clientY - y0) / U) * 2) / 2));
      lay.dims[k] = [w, h];
      group.forEach((n) => { n.style.width = w + 'cqw'; n.style.height = h + 'cqw'; });
    };
    const up = () => {
      node.removeEventListener('pointermove', mv); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up);
      node.classList.remove('dragging'); this.select(id);
      this.dispatchEvent(new CustomEvent('efh-select', { detail: { id, key: k }, bubbles: true, composed: true }));
      if (lay.dims[k]) this._emitLayout();
    };
    node.addEventListener('pointermove', mv); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up);
  }
  _dragMini(ev, mini, root) {
    ev.preventDefault(); ev.stopPropagation();
    const box = mini.parentElement, before = [...box.children].map((x) => +x.dataset.i).join();
    try { mini.setPointerCapture(ev.pointerId); } catch (e) { /* */ } mini.classList.add('dragging');
    const mv = (e) => {
      const t = root.elementFromPoint(e.clientX, e.clientY), over = t && t.closest && t.closest('.bat.mini, .bat.row');
      if (!over || over === mini || over.parentElement !== box) return;
      const rr = over.getBoundingClientRect();
      const after = mini.classList.contains('row') ? e.clientY > rr.top + rr.height / 2 : e.clientX > rr.left + rr.width / 2;
      box.insertBefore(mini, after ? over.nextSibling : over);
    };
    const up = () => {
      mini.removeEventListener('pointermove', mv); mini.removeEventListener('pointerup', up); mini.removeEventListener('pointercancel', up);
      mini.classList.remove('dragging');
      const ord = [...box.children].map((x) => +x.dataset.i);
      if (ord.join() !== before) { this._c.layout.order = ord; this._emitLayout(); }
    };
    mini.addEventListener('pointermove', mv); mini.addEventListener('pointerup', up); mini.addEventListener('pointercancel', up);
  }

  _rackHtml() {
    const r = this._c.rack; let h = '<div class="racks" style="grid-template-columns:repeat(' + r.columns + ',minmax(0,1fr))">';
    for (let col = 0; col < r.columns; col++) {
      h += `<div class="rack"><div class="rh"><b>Рак ${col + 1}</b><span id="rh${col}"></span></div>`;
      for (let row = 0; row < r.rows; row++) {
        const i = col * r.rows + row;
        h += `<div class="mod" data-k="bat" data-i="${i}" id="m${i}"><div class="mf" id="mf${i}"></div><span class="mn">${row + 1}</span><span id="mp${i}"></span><span class="mw" id="mw${i}"></span></div>`;
      }
      h += '</div>';
    }
    return h + '</div>';
  }

  _battFill(i, soc) {
    const f = this._root.getElementById('bf' + i), st = this._c.battery_style, v = Math.max(0, Math.min(100, soc)); if (!f) return;
    if (f.classList.contains('hbar')) { f.style.clipPath = `inset(0 ${(100 - (soc > 0 ? Math.max(2, v) : 0)).toFixed(1)}% 0 0)`; return; }
    if (st === 'bars') { f.dataset.n = soc > 0 ? String(Math.max(1, Math.min(5, Math.ceil(v / 20)))) : '0'; return; }
    if (st === 'gradient') { f.style.clipPath = `inset(${(100 - (soc > 0 ? Math.max(3, v) : 0)).toFixed(1)}% 0 0 0 round 0 0 1.4cqw 1.4cqw)`; return; }
    f.style.height = (soc > 0 ? Math.max(3, v) : 0) + '%';
    f.style.backgroundColor = v < 20 ? '#ef4444' : v < 40 ? '#f97316' : v < 60 ? '#eab308' : v < 80 ? '#84cc16' : '#22c55e';
  }

  _boxHtml(id, p, cls, icon, k) {
    return `<div class="node box ${cls}" data-k="${k}" data-id="${id}" id="n_${id}" style="left:${px(p.x)};top:${py(p.y)}">
      <div class="bi">${icon}</div><div class="bx"><div class="nm" id="nm_${id}"></div><div class="vl" id="v_${id}">—</div><div class="sb" id="sb_${id}"></div></div></div>`;
  }

  _nodeHtml(id, p, size, icon, lb, k) {
    return `<div class="node circ ${size}" data-k="${k}" data-id="${id}" id="n_${id}" style="left:${px(p.x)};top:${py(p.y)}">
      <ha-icon icon="${icon}" id="i_${id}"></ha-icon>
      <div class="lb ${lb}"><div class="nm" id="nm_${id}"></div><div class="vl" id="v_${id}">—</div><div class="sb" id="sb_${id}"></div><div class="sb" id="x_${id}"></div></div></div>`;
  }

  _offsetPts(pts, off) {
    const seg = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [-dy / L, dx / L]; };
    return pts.map((p, i) => {
      let nx = 0, ny = 0;
      if (i > 0) { const q = seg(pts[i - 1], p); nx += q[0]; ny += q[1]; }
      if (i < pts.length - 1) { const q = seg(p, pts[i + 1]); nx += q[0]; ny += q[1]; }
      const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      let k = 1;
      if (i > 0 && i < pts.length - 1) { const q = seg(p, pts[i + 1]); k = 1 / Math.max(0.5, nx * q[0] + ny * q[1]); }
      return [p[0] + nx * off * k, p[1] + ny * off * k];
    });
  }

  _d(pts) { return 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L'); }

  /* потоци: list = [{w, color}], reverse = обратна посока */
  _setLink(id, list, reverse) {
    const l = this._links.find((x) => x.id === id); if (!l) return;
    const R = this._root, th = this._c.threshold;
    const act = list.filter((s) => s.w > th);
    const tot = act.reduce((s, x) => s + x.w, 0);
    let pts = reverse ? [...l.pts].reverse() : l.pts;
    R.getElementById('t_' + id).classList.toggle('on', act.length > 0);
    for (let k = 0; k < l.n; k++) {
      const el = R.getElementById(`s_${id}_${k}`); const s = act[k];
      if (!s) { el.style.display = 'none'; continue; }
      let pp = pts;
      if (act.length > 1) pp = this._offsetPts(pts, (k - (act.length - 1) / 2) * 6.5);
      const speed = 22 + 95 * Math.sqrt(Math.min(s.w, 11000) / 11000);
      el.setAttribute('d', this._d(pp));
      el.style.display = '';
      el.style.stroke = s.color;
      el.style.strokeWidth = (2.6 + 4.2 * Math.sqrt(Math.min(s.w, 8000) / 8000)).toFixed(2);
      el.style.setProperty('--glow', s.color);
      const dur = (28 / speed).toFixed(2) + 's';
      if (el.style.animationDuration !== dur) el.style.animationDuration = dur;
    }
    const ch = R.getElementById('c_' + id);
    if (!act.length) { ch.style.display = 'none'; return; }
    let best = 0, bi = 0;
    for (let i = 0; i < pts.length - 1; i++) { const L2 = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); if (L2 > best) { best = L2; bi = i; } }
    const a = pts[bi], b = pts[bi + 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    const big = act.reduce((m, x) => x.w > m.w ? x : m, act[0]);
    ch.style.display = ''; ch.style.stroke = big.color;
    ch.setAttribute('transform', `translate(${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}) rotate(${ang.toFixed(1)})`);
    void tot;
  }

  _txt(id, t) { const el = this._root.getElementById(id); if (el && el.textContent !== t) el.textContent = t; }

  _update() {
    if (!this._built || !this._hass) return;
    const d = this._D = this._data(), c = this._c, C = c.colors, R = this._root, L = this._L;
    const srcCol = { pv: C.pv, gen: C.generator, batt: C.battery_discharge, grid: C.grid_import, ev: C.ev_discharge };
    const streams = (sink) => Object.entries(d.alloc[sink] || {}).map(([s, w]) => ({ w, color: srcCol[s] })).sort((a, b) => b.w - a.w);

    /* PV */
    d.pv.forEach((p, i) => {
      this._setLink('pv' + i, [{ w: p.w, color: C.pv }], false);
      this._txt('nm_pv' + i, p.name); this._txt('v_pv' + i, fmtW(p.w));
      if (this._pvMerged) this._txt('sb_pv' + i, `${fx(p.v, 0, 'V')}/${fx(p.a, 1, 'A')}`); else
      this._txt('sb_pv' + i, d.pv.length > 2 ? `${fx(p.v, 0)}V·${fx(p.a, 1)}A` : `${fx(p.v, 0, 'V')} · ${fx(p.a, 1, 'A')}`);
      const pe = R.getElementById('n_pv' + i); if (pe) pe.classList.toggle('idle', p.w <= c.threshold);
      const rf = R.getElementById('rf' + i); if (rf) rf.classList.toggle('idle', p.w <= c.threshold);
    });
    this._setLink('pvt', [{ w: d.pvTot, color: C.pv }], false);
    this._txt('v_pvt', fmtW(d.pvTot));
    R.getElementById('n_pvt').classList.toggle('idle', d.pvTot <= c.threshold);

    /* мрежа */
    const gImp = Math.max(0, d.grid), gExp = Math.max(0, -d.grid);
    this._setLink('grid', gExp > 0 ? streams('export').map((s) => ({ ...s, color: C.grid_export })) : [{ w: gImp, color: C.grid_import }], gExp > 0);
    const gEl = R.getElementById('n_grid');
    gEl.style.setProperty('--c', gExp > 0 ? C.grid_export : C.grid_import);
    gEl.classList.toggle('idle', gImp <= c.threshold && gExp <= c.threshold);
    this._txt('v_grid', (gExp > c.threshold ? '−' + fmtW(gExp) : gImp > c.threshold ? fmtW(gImp) : '0 W'));
    { /* 1.8.8: ток на мрежата; честотата само ако няма данни за тока */
      const gA = this._n(c.grid.current || (this._hass.states['sensor.deye_grid_l1_current'] ? 'sensor.deye_grid_l1_current' : null));
      this._txt('sb_grid', `${fx(this._n(c.grid.voltage), 0, 'V')} · ${gA != null ? fx(Math.abs(gA), 1, 'A') : fx(this._n(c.grid.frequency), 1, 'Hz')}`);
    }

    /* къща / кола */
    this._setLink('home', streams('home'), false);
    this._txt('v_home', fmtW(d.home));
    { /* 1.8.5: напрежение и ток на къщата вместо процент */ const hV = this._n(c.home.voltage || c.inverter.ac_out_voltage); this._txt('sb_home', hV > 100 ? `${fx(hV, 0, 'V')} · ${fx(d.home / hV, 1, 'A')}` : (c.home.percent ? fx(this._n(c.home.percent), 0, ' %') : '')); }
    R.getElementById('n_home').style.setProperty('--c', C.home);
    if (d.evOn) {
      const evc = d.ev >= 0 ? C.ev_charge : C.ev_discharge;
      this._setLink('ev', d.ev >= 0 ? streams('ev') : [{ w: -d.ev, color: C.ev_discharge }], d.ev < 0);
      { /* 1.8.5: вместо надпис „Кола“ – ток и напрежение на зарядната */ const nn = (e) => { const v = e ? this._n(e) : null; return v == null ? NaN : v; }; const evV = nn(c.ev.voltage); let evA = nn(c.ev.current); if (isNaN(evA) && !isNaN(evV) && evV > 100) evA = Math.max(0, d.ev) / evV; this._txt('nm_ev', [isNaN(evV) ? '' : fx(evV, 0, 'V'), isNaN(evA) ? '' : fx(evA, 1, 'A')].filter(Boolean).join(' · ')); const evS = this._st(c.ev.status); const nEv = R.getElementById('n_ev'); const chg = d.ev > c.threshold || evS === 'active_mode' || evS === 'charging'; nEv.classList.toggle('ev-chg', chg); nEv.classList.toggle('ev-full', !chg && evS === 'sleep_mode'); nEv.classList.toggle('ev-off', !chg && evS !== 'sleep_mode'); } this._txt('v_ev', (d.ev < -c.threshold ? '↑ ' : d.ev > c.threshold ? '↓ ' : '') + fmtW(d.ev));
      this._txt('sb_ev', d.ev > c.threshold ? 'зарежда' : d.ev < -c.threshold ? 'отдава към къщата' : (c.ev.status && EV_TXT[this._st(c.ev.status)]) || this._st(c.ev.status) || 'в готовност');
      R.getElementById('n_ev').style.setProperty('--c', evc);
      R.getElementById('n_ev').classList.toggle('idle', Math.abs(d.ev) <= c.threshold);
    } else if (!c.hide_ev) {
      this._setLink('ev', [], false);
      this._txt('nm_ev', 'Зарядна'); this._txt('v_ev', 'не е свързана'); this._txt('sb_ev', '');
      R.getElementById('n_ev').classList.add('idle', 'ghost', 'ev-off'); R.getElementById('n_ev').classList.remove('ev-chg', 'ev-full');
    }

    /* генератор */
    if (d.genOn) {
      this._setLink('gen', [{ w: d.gen, color: C.generator }], false);
      this._txt('nm_gen', 'Генератор'); this._txt('v_gen', fmtW(d.gen)); this._txt('sb_gen', d.gen > c.threshold ? 'работи' : 'спрян');
      const ge = R.getElementById('n_gen'); ge.style.setProperty('--c', C.generator); ge.classList.toggle('idle', d.gen <= c.threshold);
    }

    /* инвертор */
    const mt = (this._c.inverter.status && this._st(this._c.inverter.status) && (this._st(this._c.inverter.status) === 'Normal' ? 'Нормална работа' : this._st(this._c.inverter.status))) || MODE_TXT[d.mode] || (d.mode ? 'Режим ' + d.mode : 'няма връзка');
    this._txt('v_inv_m', mt);
    this._txt('v_inv_t', `${fx(this._n(c.inverter.temperature), 0, '°C')} · ${this._st(c.inverter.output_priority) || ''}`);
    const iv = R.querySelector('.node.inv'); iv.style.setProperty('--c', C.inverter); iv.classList.toggle('fault', d.mode === '5');

    /* батерии */
    const b = d.bank;
    if (b.net > c.threshold) this._setLink('bank', streams('batt'), false);
    else if (b.net < -c.threshold) this._setLink('bank', [{ w: -b.net, color: C.battery_discharge }], true);
    else this._setLink('bank', [], false);
    this._txt('bp_bank', b.soc != null ? b.soc.toFixed(0) + '%' : '—');
    this._txt('v_bank', bpw(b.net, c.threshold));
    {
      // 1.8.7: total voltage and current of the bank
      const on = d.bats.filter((x) => x.online && !x.disabled && !x.empty);
      const bv = b.v ?? (on.length ? on.reduce((s, x) => s + (x.v || 0), 0) / on.length : null);
      const cs = on.filter((x) => x.cur != null);
      let ba = cs.length ? cs.reduce((s, x) => s + Math.abs(x.cur), 0) : null;
      if ((ba == null || ba < 0.5) && bv) ba = Math.abs(b.net) / bv;
      const act = Math.abs(b.net) > c.threshold;
      this._txt('vv_bank', bv != null ? bv.toFixed(1) + ' V' : '');
      this._txt('vA_bank', act && ba != null ? (b.net < 0 ? '−' : '') + ba.toFixed(1) + ' A' : '');
    }
    R.getElementById('v_bank').style.color = b.net > c.threshold ? C.charge_text : b.net < -c.threshold ? C.discharge_text : '';
    const bsoc = b.soc == null ? 0 : Math.max(3, Math.min(100, b.soc));
    R.getElementById('bf_bank').style.clipPath = `inset(${(100 - bsoc).toFixed(1)}% 0 0 0)`;
    const dots = d.bats.filter((x) => !x.empty).map((x) => `<i class="${x.online && !x.disabled ? 'on' : ''}" title="${esc(x.name || '')}"></i>`).join('');
    const de = R.getElementById('dots_bank'); if (de && de.innerHTML !== dots) de.innerHTML = dots;
    const bxe = R.getElementById('bx_bank'); if (bxe) bxe.className = 'flowfx' + (b.net > c.threshold ? ' up' : b.net < -c.threshold ? ' down' : '');
    if (this._bankMode === 'single') {
      const x = d.bats[0] || {};
      this._txt('nm_bank', x.name || '');
      if (!x.online) { this._txt('bp_bank', x.disabled ? 'изкл.' : '—'); this._txt('v_bank', x.disabled ? 'изключена' : 'няма връзка'); this._txt('d_bank', ''); this._txt('a_bank', ''); }
      else {
        const tb = this._btemps(x);
        this._txt('d_bank', [tb.length ? Math.max(...tb).toFixed(1) + ' °C' : '', x.ah != null && x.v != null ? (x.ah * x.v / 1000).toFixed(1) + ' kWh' : ''].filter(Boolean).join(' · '));
        this._txt('a_bank', x.ah != null ? x.ah.toFixed(0) + ' Ah' : '');
      }
    }
    const bk = R.getElementById('n_bank');
    bk.style.setProperty('--c', b.net > c.threshold ? C.battery_charge : b.net < -c.threshold ? C.battery_discharge : '#9ca3af');
    const chColor = (streams('batt')[0] || {}).color || C.battery_charge;
    if (c.rack) {
      if (b.net > c.threshold) this._setLink('rack', streams('batt'), false);
      else if (b.net < -c.threshold) this._setLink('rack', [{ w: -b.net, color: C.battery_discharge }], true);
      else this._setLink('rack', [], false);
      this._updRack(d, chColor);
    }
    if (!c.rack) d.bats.forEach((x, i) => {
      const el = R.querySelector(`.bat[data-i="${i}"]`); if (!el) return;
      el.classList.toggle('empty', !!x.empty); el.classList.toggle('off', !!x.disabled || (!x.empty && !x.disabled && !x.online));
      this._txt('bn' + i, x.empty ? '+ Слот ' + (i + 1) : this._bankMode === 'multi' ? String(x.name).replace(/^Батерия\s*/i, 'Бат. ') : x.name);
      if (x.empty || x.disabled || !x.online) {
        this._setLink('b' + i, [], false);
        this._txt('bp' + i, x.empty ? '' : x.disabled ? 'изкл.' : '—');
        this._txt('bk' + i, ''); this._txt('bt' + i, ''); this._txt('ba' + i, ''); this._txt('bv' + i, '');
        this._txt('bw' + i, x.empty ? 'свободно' : x.disabled ? 'изключена' : 'няма връзка');
        this._battFill(i, 0); el.classList.remove('chg');
        R.getElementById('bx' + i).className = 'flowfx';
        return;
      }
      const charging = x.p > c.threshold, disch = x.p < -c.threshold;
      const fromTransfer = b.transfer > c.threshold;
      const col = charging ? (fromTransfer && b.net <= c.threshold ? C.transfer : chColor) : (fromTransfer && disch && b.net >= -c.threshold ? C.transfer : C.battery_discharge);
      let list = [];
      if (charging) {
        const ext = b.net > 0 ? x.p * Math.min(1, b.net / b.chg) : 0, trf = x.p - ext;
        list = b.net > 0 ? streams('batt').map((q) => ({ w: q.w * ext / b.net, color: q.color })) : [];
        if (trf > c.threshold) list.push({ w: trf, color: C.transfer });
      } else if (disch) list = [{ w: -x.p, color: col }];
      this._setLink('b' + i, list, disch);
      this._txt('bp' + i, x.soc.toFixed(0) + '%');
      this._txt('bk' + i, x.ah != null && x.v != null ? (x.ah * x.v / 1000).toFixed(1) + ' kWh' : '');
      this._txt('ba' + i, x.ah != null ? x.ah.toFixed(0) + ' Ah' : '');
      this._txt('bv' + i, x.cur != null && (charging || disch) ? (disch ? '−' : '') + Math.abs(x.cur).toFixed(1) + ' A' : '');
      const tb = this._btemps(x);
      this._txt('bt' + i, tb.length ? Math.max(...tb).toFixed(1) + ' °C' : '');
      this._txt('bw' + i, bpw(x.p, c.threshold) || 'в покой');
      R.getElementById('bw' + i).style.color = charging ? C.charge_text : disch ? C.discharge_text : '';
      this._battFill(i, x.soc); el.classList.toggle('chg', charging);
      const fxEl = R.getElementById('bx' + i);
      fxEl.className = 'flowfx' + (charging ? ' up' : disch ? ' down' : '');
      el.style.setProperty('--c', charging ? C.battery_charge : disch ? C.battery_discharge : '#9ca3af');
    });

    /* слънце */
    this._sun();
    /* чипове и статистика */
    this._chips(d); this._stats(d);
    if (this._pop && !this._pop.gear && !this._pop.confirm && !this._pop.evGear && !this._pop.evEdit) this._renderPop();
  }

  _updRack(d, chColor) {
    const c = this._c, C = c.colors, R = this._root, rows = c.rack.rows;
    for (let col = 0; col < c.rack.columns; col++) {
      const mods = d.bats.slice(col * rows, col * rows + rows), on = mods.filter((x) => x.online);
      const net = on.reduce((s, x) => s + x.p, 0), soc = on.length ? on.reduce((s, x) => s + x.soc, 0) / on.length : null;
      this._txt('rh' + col, on.length ? `${soc.toFixed(0)}% · ${bpw(net, c.threshold) || 'покой'}` : 'няма модули');
      R.getElementById('rh' + col).style.color = net > c.threshold ? C.charge_text : net < -c.threshold ? C.discharge_text : '';
    }
    d.bats.forEach((x, i) => {
      const el = R.getElementById('m' + i); if (!el) return;
      el.classList.toggle('empty', !!x.empty); el.classList.toggle('off', !!x.disabled || (!x.empty && !x.disabled && !x.online));
      const mf = R.getElementById('mf' + i);
      if (!x.online) { mf.style.width = '0%'; this._txt('mp' + i, x.empty ? '+' : x.disabled ? 'изкл.' : '—'); this._txt('mw' + i, ''); el.style.setProperty('--mc', '#9ca3af'); return; }
      const col = x.soc < 20 ? '#ef4444' : x.soc < 40 ? '#f59e0b' : '#22c55e';
      mf.style.width = Math.max(2, Math.min(100, x.soc)) + '%'; mf.style.background = col;
      el.style.setProperty('--mc', x.p > c.threshold ? (chColor || C.battery_charge) : x.p < -c.threshold ? C.battery_discharge : col);
      this._txt('mp' + i, x.soc.toFixed(0) + '%');
      this._txt('mw' + i, x.p > c.threshold ? '▼' + (x.p / 1000).toFixed(2) : x.p < -c.threshold ? '▲−' + (-x.p / 1000).toFixed(2) : '');
      R.getElementById('mw' + i).style.color = x.p > c.threshold ? C.charge_text : x.p < -c.threshold ? C.discharge_text : '';
    });
  }

  _sun() {
    const s = this._hass.states['sun.sun']; if (!s) return;
    const R = this._root, a = s.attributes, now = Date.now();
    let rise = new Date(a.next_rising).getTime(), set = new Date(a.next_setting).getTime();
    if (rise > set) rise -= 86400000; /* слънцето е горе: изгревът е бил днес */
    else if (set - rise > 86400000) set -= 86400000;
    const tf = (t) => new Date(t).toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' });
    this._txt('sr', '☀ ' + tf(rise)); this._txt('ss', tf(set) + ' ☾');
    const up = s.state === 'above_horizon';
    let t = (now - rise) / (set - rise); t = Math.max(0, Math.min(1, t));
    const x = (1 - t) * (1 - t) * 30 + 2 * (1 - t) * t * 210 + t * t * 390;
    const y = (1 - t) * (1 - t) * 62 + 2 * (1 - t) * t * -38 + t * t * 62;
    const sun = R.querySelector('circle.sun');
    sun.setAttribute('cx', x.toFixed(1)); sun.setAttribute('cy', y.toFixed(1));
    sun.style.display = up ? '' : 'none';
  }

  _chips(d) {
    const c = this._c, h = [];
    const chip = (t, col, k) => h.push(`<span class="chip" ${k ? `data-k="${k}"` : ''} style="--c:${col}">${esc(t)}</span>`);
    chip((inv => inv.grid_status ? (/off/i.test(this._st(inv.grid_status) || '') ? 'Без мрежа' : 'Към мрежата') : (MODE_TXT[d.mode] || '—'))(c.inverter), d.mode === '4' ? c.colors.battery_discharge : d.mode === '3' ? c.colors.grid_import : '#9ca3af', 'inv');
    if (c.inverter.mode_text) chip(this._st(c.inverter.mode_text) || '—', '#64748b', 'inv');
    if (c.inverter.output_priority) chip('Изход: ' + (this._st(c.inverter.output_priority) || '—'), '#64748b', 'inv');
    if (c.inverter.charger_priority) chip('Заряд: ' + (this._st(c.inverter.charger_priority) || '—'), '#64748b', 'inv');
    if (c.program.switch) chip('Евтин ток: ' + (this._st(c.program.switch) === 'on' ? 'вкл' : 'изкл'), this._st(c.program.switch) === 'on' ? '#22c55e' : '#9ca3af', 'bank');
    const el = this._root.getElementById('chips'), html = h.join('');
    if (el.innerHTML !== html) {
      el.innerHTML = html;
      el.querySelectorAll('.chip[data-k]').forEach((x) => x.addEventListener('click', () => this._open(x.dataset.k, null)));
    }
  }

  _cells(b) {
    const out = [];
    for (let i = 1; i <= 32; i++) { const v = this._bn(b, 'cell_volt_' + String(i).padStart(2, '0')); if (v == null) { if (i > 16) break; continue; } out.push(v); }
    return out;
  }

  _stats(d) {
    const c = this._c, on = d.bats.filter((b) => b.online), tiles = [];
    let mn = null, mx = null, tmax = null;
    for (const b of on) {
      const a = this._bn(b, 'cell_volt_min'), z = this._bn(b, 'cell_volt_max');
      if (a != null) mn = mn == null ? a : Math.min(mn, a); if (z != null) mx = mx == null ? z : Math.max(mx, z);
      for (const t of this._btemps(b)) tmax = tmax == null ? t : Math.max(tmax, t);
    }
    const stop = this._n(c.program.stop_soc) ?? 20;
    let eta = '—', etaL = 'Автономия', at = '';
    const clock = (h) => {
      if (h > 48) return 'след > 2 дни';
      const t = new Date(Date.now() + h * 3600e3), n = new Date();
      const hm = t.toLocaleTimeString('bg-BG', { hour: '2-digit', minute: '2-digit' });
      return (t.toDateString() === n.toDateString() ? '' : 'утре ') + 'в ' + hm;
    };
    if (d.bank.soc != null && d.bank.net < -c.threshold) {
      const kwhLeft = Math.max(0, (d.bank.soc - stop) / 100 * d.bank.capKwh);
      const h = kwhLeft * 1000 / -d.bank.net; etaL = `До ${stop}%`;
      eta = h > 48 ? '> 2 дни' : `${Math.floor(h)} ч ${Math.round((h % 1) * 60)} мин`;
      at = d.bank.soc <= stop ? '' : `до ${stop}% ${clock(h)}`;
    } else if (d.bank.soc != null && d.bank.net > c.threshold) {
      // 1.8.7: target = SoC of the inverter's grid-charge slot (e.g. 60%) while it is active, else 100%
      const tt = this._touTarget(), useT = tt && d.bank.soc < tt.soc - 0.5;
      const target = useT ? tt.soc : 100;
      const h = (target - d.bank.soc) / 100 * d.bank.capKwh * 1000 / d.bank.net; etaL = `До ${target}% след`;
      eta = h > 48 ? '> 2 дни' : `${Math.floor(h)} ч ${Math.round((h % 1) * 60)} мин`;
      if (d.bank.soc >= 99.5) at = '';
      else if (useT && h > tt.left) {
        // the slot ends first - show what it will reach by then
        const reach = Math.min(target, Math.floor(d.bank.soc + tt.left * d.bank.net / (d.bank.capKwh * 10)));
        at = `~${reach}% в ${tt.end}`; etaL = `В края на заряда от мрежата (${tt.end})`; eta = `~${reach}%`;
      } else at = `до ${target}% ${clock(h)}`;
    } else if (d.bank.soc != null) eta = 'в покой';
    if (this.shadowRoot.getElementById('x1_bank')) {
      // two lines: "до 60%" / "в 04:08"
      const m = at.match(/^(.*?)\s((?:утре )?в \d\d:\d\d|след .+)$/);
      this._txt('x1_bank', m ? m[1] : at); this._txt('x2_bank', m ? m[2] : '');
    } else this._txt('x_bank', at);
  }

  /* active TOU slot of the inverter that charges from the grid: {soc, left (h), end 'HH:MM'} or null */
  _touTarget() {
    const st = this._hass.states, pre = this._c.tou_prefix || 'deye_program', slots = [];
    for (let i = 1; i <= 6; i++) {
      const t = st[`time.${pre}_${i}_time`]?.state;
      if (!t || !t.includes(':')) continue;
      const [hh, mm] = t.split(':');
      slots.push({ m: +hh * 60 + +mm, soc: +st[`number.${pre}_${i}_soc`]?.state, grid: /Grid|Both/.test(st[`select.${pre}_${i}_charging`]?.state || '') });
    }
    if (!slots.length) return null;
    slots.sort((a, b) => a.m - b.m);
    const now = new Date(), n = now.getHours() * 60 + now.getMinutes();
    let ci = slots.length - 1; slots.forEach((s, i) => { if (s.m <= n) ci = i; });
    const cur = slots[ci]; if (!cur.grid || !(cur.soc > 0)) return null;
    let end = null;
    for (let k = 1; k <= slots.length; k++) { const s = slots[(ci + k) % slots.length]; if (!s.grid) { end = s.m; break; } }
    if (end == null) return { soc: cur.soc, left: 99, end: '' };
    const p2 = (x) => String(x).padStart(2, '0');
    return { soc: cur.soc, left: ((end - n + 1440) % 1440) / 60, end: `${p2(Math.floor(end / 60))}:${p2(end % 60)}` };
  }

  /* ---------- прозорци ---------- */
  _open(k, i) { this._pop = { k, i, gear: false, confirm: null, msg: '' }; this._renderPop(); }
  _close() { this._pop = null; this._root.getElementById('pop').innerHTML = ''; }

  _popInfo() {
    const p = this._pop, c = this._c, d = this._D || this._data(), n = (e) => this._n(e);
    const inv = c.inverter;
    const row = (l, v) => [l, v];
    if (p.k === 'bat') {
      const b = d.bats[p.i];
      if (!b || b.empty) return { title: 'Свободно място ' + (p.i + 1), icon: 'mdi:battery-plus-outline', rows: [], note: 'Тук ще се появи нова батерия, когато я добавиш в настройките на картата.', settings: [] };
      if (b.disabled) return { title: b.name, icon: 'mdi:battery-off-outline', rows: [], note: 'Изключена по твой избор. Картата не я чете и не я управлява.', settings: [] };
      const g = (s) => this._bn(b, s);
      const rows = [row('Заряд (SOC)', fx(b.soc, 1, '%')), row('Мощност', (bpw(b.pr, 0) || '0 W') + (b.p === 0 && b.pr ? ' (покой)' : '')), row('Напрежение', fx(b.v, 2, 'V')), row('Ток', fx(b.cur, 1, 'A')),
        row('Остатък', `${fx(b.ah, 0, 'Ah')} · ${b.ah != null && b.v != null ? (b.ah * b.v / 1000).toFixed(1) : '—'} kWh`), row('Капацитет', fx(b.cap, 0, 'Ah')), row('Здраве (SOH)', fx(g('soh'), 0, '%')), row('Цикли', fx(g('num_cycles'), 0)),
        row('Мин клетка', `${fx(g('cell_volt_min'), 3, 'V')} (#${fx(g('cell_index_min'), 0)})`), row('Макс клетка', `${fx(g('cell_volt_max'), 3, 'V')} (#${fx(g('cell_index_max'), 0)})`),
        row('Разлика', g('cell_volt_delta') != null ? (g('cell_volt_delta') * 1000).toFixed(0) + ' mV' : '—'), row('Състояние', this._st(this._be(b, 'problem')) === 'on' ? 'ПРОБЛЕМ' : this._st(this._be(b, 'problem')) === 'off' ? 'нормално' : '—'), row('Ток баланс', fx(g('balance_current'), 2, 'A')),
        row('Температури', (this._btemps(b).map((t) => fx(t, 1)).join(' / ') || '—') + ' °C'), row('MOSFET', fx(g('mos_temperature'), 1, '°C'))];
      const sw = ['charge', 'discharge', 'balance', 'float_charge'].map((s) => `binary_sensor.${b.id}_${s}_switch`);
      const state = sw.map((e) => [this._fn(e).replace(/ switch$/i, ''), this._st(e) === 'on' ? 'вкл' : this._st(e) === 'off' ? 'ИЗКЛ' : '—']);
      return { title: b.name, icon: 'mdi:battery-high', rows: rows.concat(state.map((s) => row('Ключ ' + s[0], s[1]))), cells: this._cells(b),
        settings: ['charge', 'discharge', 'balance', 'float_charge'].map((s) => `switch.${b.id}_${s}`).concat([`number.${b.id}_set_soc`]).filter((e) => this._hass.states[e]) };
    }
    if (p.k === 'bank') {
      const rows = [row('Общо мощност', bpw(d.bank.net, 0) || '0 W'), row('Среден заряд', fx(d.bank.soc, 1, '%')), row('Енергия', `${d.bank.kwh.toFixed(2)} / ${d.bank.capKwh.toFixed(1)} kWh`), row('Активни батерии', `${d.bank.n} от ${c.slots}`),
        row('Прехвърляне между батерии', d.bank.transfer > c.threshold ? fmtW(d.bank.transfer) : 'няма')];
      d.bats.forEach((b) => { if (b.online) rows.push(row(b.name, `${b.soc.toFixed(0)}% · ${bpw(b.p, 0) || 'в покой'}`)); else if (b.disabled) rows.push(row(b.name, 'изключена')); });
      return { title: 'Батерии – общо', icon: 'mdi:battery-charging-high', rows, settings: (c.bank_settings || [c.program.switch, c.program.stop_soc, c.program.night_soc]).filter((e) => e && this._hass.states[e]) };
    }
    const invAll = Object.keys(this._hass.states).filter((e) => /^(select|switch|number)\./.test(e) && e.includes(inv.prefix || 'voltronic_inverter_') && !/pbatcd|pin/.test(e));
    if (p.k === 'inv') {
      return { title: 'Инвертор', icon: 'mdi:sine-wave', rows: [row('Режим', this._modeTxt(d) || '—'), row('Състояние', this._st(inv.status) || '—'), row('Изходен приоритет', this._st(inv.output_priority) || '—'), row('Приоритет на заряда', this._st(inv.charger_priority) || '—'),
        row('Батерия', `${fx(n(inv.battery_voltage), 2, 'V')} · ▼${fx(n(inv.battery_charge_current), 0, 'A')} ▲${fx(n(inv.battery_discharge_current), 0, 'A')}`), row('Изход', `${fx(n(inv.ac_out_voltage), 1, 'V')} · ${fx(n(inv.ac_out_frequency), 1, 'Hz')}`),
        row('Товар', `${fmtW(d.home)} · ${fx(n(c.home.va), 0, 'VA')} · ${fx(n(c.home.percent), 0, '%')}`), row('Радиатор', fx(n(inv.temperature), 0, '°C')), row('DC шина', fx(n(inv.bus_voltage), 0, 'V')),
        row('Предупреждения', this._st(inv.warnings) || '—'), row('Последен отговор', this._st(inv.last_reply) || '—')], settings: inv.settings ? inv.settings.filter((e) => this._hass.states[e]) : invAll, link: inv.more };
    }
    if (p.k === 'grid') {
      return { title: 'Външна мрежа', icon: 'mdi:transmission-tower', rows: [row('Мощност', (d.grid < 0 ? '−' : '') + fmtW(Math.abs(d.grid))), row('Напрежение', fx(n(c.grid.voltage), 1, 'V')), row('Честота', fx(n(c.grid.frequency), 2, 'Hz')), row('Режим', this._modeTxt(d) || '—')],
        note: d.gridEst ? 'Няма измервателен уред за мрежата – мощността е изчислена от товара, батерията и соларите (≈). За точни стойности може да се добави Shelly EM.' : '', settings: invAll.filter((e) => /mrezh|grid|utility/.test(e)) };
    }
    if (p.k === 'home') {
      const a = d.alloc.home || {};
      return { title: 'Къща', icon: 'mdi:home-lightning-bolt', rows: [row('Консумация', fmtW(d.home)), row('Привидна мощност', fx(n(c.home.va), 0, 'VA')), row('Натоварване', fx(n(c.home.percent), 0, '%')), row('Напрежение', fx(n(inv.ac_out_voltage), 1, 'V')),
        row('От соларите', fmtW(a.pv || 0)), row('От батерията', fmtW(a.batt || 0)), row('От мрежата', (d.gridEst ? '≈' : '') + fmtW(a.grid || 0))], settings: invAll.filter((e) => /izkhod/.test(e)) };
    }
    if (p.k === 'pv') {
      const rows = []; d.pv.forEach((s) => { rows.push(row(s.name, `${fmtW(s.w)} · ${fx(s.v, 0, 'V')} · ${fx(s.a, 1, 'A')}`)); });
      const a = d.alloc;
      rows.push(row('Общо', fmtW(d.pvTot)), row('→ към къщата', fmtW((a.home || {}).pv || 0)), row('→ към батериите', fmtW((a.batt || {}).pv || 0)), row('→ към колата', fmtW((a.ev || {}).pv || 0)), row('→ износ', fmtW((a.export || {}).pv || 0)), row('Произведено общо', fx((n(inv.pv_total_wh) || 0) / 1000, 0, 'kWh')));
      return { title: 'Солари', icon: 'mdi:solar-power-variant', rows, settings: invAll.filter((e) => /solar|pv/.test(e)) };
    }
    if (p.k === 'gen') {
      return { title: 'Генератор', icon: 'mdi:engine', rows: [row('Мощност', fmtW(d.gen)), row('Към къщата', fmtW((d.alloc.home || {}).gen || 0)), row('Към батериите', fmtW((d.alloc.batt || {}).gen || 0))], settings: (c.generator.settings || []).filter((e) => this._hass.states[e]) };
    }
    if (p.k === 'ev') {
      if (!d.evOn) return { title: 'Зарядна станция', icon: 'mdi:ev-station', rows: [], note: 'Зарядната станция още не е открита и интегрирана. Когато я добавим, тук ще се виждат мощност, ток, енергия за сесията и бутони старт/стоп.', settings: [] };
      return { title: 'Зарядна станция', icon: 'mdi:ev-station', rows: [row('Мощност', fmtW(d.ev)), row('Посока', d.ev > 0 ? 'зарежда колата' : d.ev < 0 ? 'колата отдава към къщата' : 'в покой'), row('Състояние', (c.ev.status && (EV_TXT[this._st(c.ev.status)] || this._st(c.ev.status))) || '—'), row('Тази сесия', c.ev.session_energy ? fx((n(c.ev.session_energy) || 0) / 1000, 2, 'kWh') : '—'), row('Общо заредено', c.ev.total_energy ? fx((n(c.ev.total_energy) || 0) / 1000, 0, 'kWh') : '—'), row('Режим', this._st(c.ev.mode) || '—')], settings: (c.ev.settings || []).filter((e) => this._hass.states[e]) };
    }
    return { title: '', rows: [], settings: [] };
  }

  _renderPop() {
    const p = this._pop, el = this._root.getElementById('pop'); if (!p) return;
    const info = this._popInfo();
    let body = '';
    const evp = p.k === 'ev' && !!this._hass.states['sensor.ev_charge_status'];
    if (evp && !p.confirm) body = this._evHtml(p);
    else if (p.confirm) {
      const f = p.confirm;
      body = `<div class="confirm"><div class="cq">${esc(f.label)}</div><div class="cv"><b>${esc(f.from)}</b> → <b>${esc(f.to)}</b></div><div class="cx">${esc(f.explain)}</div>${f.warn ? `<div class="cw">${esc(f.warn)}</div>` : ''}
        <div class="cb"><button class="btn sec" data-a="cancel">Откажи</button><button class="btn pri" data-a="ok">Потвърди</button></div></div>`;
    } else if (p.gear) {
      body = info.settings.length ? info.settings.map((e) => this._ctrl(e)).join('') : `<div class="note">Няма настройки за това устройство.</div>`;
      if (info.link) body += `<a class="more" href="${esc(info.link)}">Още настройки и действия →</a>`;
    } else {
      body = `<div class="rows">${info.rows.map((r) => `<div class="r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>`;
      if (info.cells && info.cells.length) {
        const mn = Math.min(...info.cells), mx = Math.max(...info.cells), lo = mn - 0.01, hi = mx + 0.01;
        body += `<div class="cells">${info.cells.map((v, i) => `<div class="cl ${v === mn ? 'mn' : v === mx ? 'mx' : ''}" title="#${i + 1}: ${v.toFixed(3)} V"><div class="cb2" style="height:${(15 + 85 * (v - lo) / (hi - lo)).toFixed(0)}%"></div><span>${i + 1}</span></div>`).join('')}</div>
          <div class="cellcap">Клетки: ${mn.toFixed(3)} – ${mx.toFixed(3)} V</div>`;
      }
      if (info.note) body += `<div class="note">${esc(info.note)}</div>`;
    }
    if (p.msg) body = `<div class="msg">${esc(p.msg)}</div>` + body;
    if (evp) { info.settings = []; info.link = ''; }
    const oldDlg = el.querySelector('.dlg'), keep = oldDlg ? oldDlg.scrollTop : 0;
    const gearBtn = info.settings.length || info.link ? `<button class="ib ${p.gear ? 'act' : ''}" data-a="gear" title="Настройки"><ha-icon icon="mdi:cog"></ha-icon></button>` : '';
    el.innerHTML = `<div class="ov" data-a="close"><div class="dlg">
      <div class="dh"><ha-icon icon="${info.icon || 'mdi:information'}"></ha-icon><div class="dt">${esc(info.title)}${p.gear ? ' · настройки' : ''}</div>${gearBtn}<button class="ib" data-a="close" title="Затвори"><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="db">${body}</div></div></div>`;
    const dlg = el.querySelector('.dlg');
    if (keep && !p.confirm) dlg.scrollTop = keep;
    dlg.addEventListener('click', (e) => e.stopPropagation());
    el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', (e) => {
      const a = b.dataset.a; e.stopPropagation();
      if (a === 'close') this._close();
      else if (a === 'gear') { p.gear = !p.gear; p.confirm = null; p.msg = ''; this._renderPop(); }
      else if (a === 'cancel') { p.confirm = null; this._renderPop(); }
      else if (a === 'ok') this._doConfirm();
    }));
    el.querySelectorAll('[data-e]').forEach((x) => {
      const ev = x.tagName === 'SELECT' ? 'change' : 'click';
      x.addEventListener(ev, () => this._ask(x.dataset.e, x));
    });
    el.querySelectorAll('[data-ev]').forEach((x) => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'click', (e) => { e.stopPropagation(); this._evAct(x); }));
  }

  /* 1.8.6: програми на зарядната (интеграция ev_charge) */
  _evHtml(p) {
    const S = this._hass.states, st = S['sensor.ev_charge_status'], A = st.attributes || {}, prog = (S['select.ev_charge_program'] || {}).state || A.program;
    const N = (k) => 'number.ev_charge_' + k, sv = (k) => { const o = S[N(k)]; return o ? fx(+o.state, k === 'limit_kw' ? 1 : 0, '') : '—'; };
    if (p.evEdit) return this._evForm(p.evEdit);
    if (p.evGear === 'limits') {
      return `<div class="evsub">Лимити – общи за всички програми</div><div class="note" style="margin:0 0 6px">Пазят предпазителите. Спазва се най-тесният от лимитите. Токът от мрежата се мери на живо – пази защитата пред инвертора.</div>`
        + ['limit_kw', 'limit_load_a', 'grid_max_a', 'reserve_w'].map((k) => this._ctrl(N(k))).join('') + `<button class="btn sec evback" data-ev="back">← Назад</button>`;
    }
    if (p.evGear) {
      return `<div class="evsub">„${esc(p.evGear)}“ – настройки</div>`
        + ['max_a', 'start_a', 'min_a', 'step_a', 'step_s', 'batt_low', 'batt_max_a', 'wake_retry_a', 'full_check_min', 'ac_step', 'ac_max'].map((k) => this._ctrl(N(k))).join('')
        + ['night_start', 'night_end'].map((k) => this._ctrl('time.ev_charge_' + k)).join('') + `<button class="btn sec evback" data-ev="back">← Назад</button>`;
    }
    const kw = A.car_w != null ? fx(A.car_w / 1000, 1, 'kW') : null;
    const det = [kw, A.limit_a ? A.limit_a + ' A' : null, A.session_kwh != null ? 'сесия ' + fx(A.session_kwh, 1, 'kWh') : null].filter(Boolean).join(' · ');
    const shed = (A.shed || []).length ? `<small>Отстъпили на колата: ${esc(A.shed.join(', '))}</small>` : '';
    const P = [['За утре', 'колата е с приоритет', true], ['Веднага', 'предстои', false], ['Нощно зареждане', 'предстои', false]];
    const progs = P.map(([n, sub, ok]) => `<div class="evp ${prog === n ? 'on' : ''} ${ok ? '' : 'dis'}"><button class="evsel" data-ev="prog" data-v="${esc(n)}" ${ok ? '' : 'disabled'}><span class="dot"></span><span class="pn">${esc(n)}</span><span class="ps">${esc(sub)}</span></button>${ok ? `<button class="ib" data-ev="gear" data-v="${esc(n)}" title="Настройки"><ha-icon icon="mdi:cog"></ha-icon></button>` : ''}</div>`).join('');
    const K = { switch: 'вкл./изкл.', climate: 'градуси', battery: 'плаващ ток' }, devs = A.devices || [];
    const list = devs.map((d, i) => `<div class="evdev"><span class="nr">${i + 1}</span><span class="dn">${esc(d.name)}<small>${K[d.kind] || d.kind}</small></span>
      <button class="ib" data-ev="up" data-v="${d.id}" ${i ? '' : 'disabled'} title="Нагоре"><ha-icon icon="mdi:arrow-up"></ha-icon></button><button class="ib" data-ev="down" data-v="${d.id}" ${i < devs.length - 1 ? '' : 'disabled'} title="Надолу"><ha-icon icon="mdi:arrow-down"></ha-icon></button>
      <button class="ib" data-ev="edit" data-v="${d.id}" ${d.kind === 'battery' ? 'disabled' : ''} title="Настройки"><ha-icon icon="mdi:cog"></ha-icon></button><button class="ib" data-ev="del" data-v="${d.id}" ${d.kind === 'battery' ? 'disabled' : ''} title="Премахни"><ha-icon icon="mdi:delete-outline"></ha-icon></button></div>`).join('');
    const log = (A.log || []).slice(-8).reverse().map((l) => `<div>${esc(l)}</div>`).join('');
    return `<div class="evst">${esc(st.state)}${det ? `<small>${esc(det)}</small>` : ''}${shed}</div>
      <div class="evh"><span>Програми</span><button class="evlim" data-ev="gear" data-v="limits"><ha-icon icon="mdi:cog"></ha-icon> Лимити: ${sv('limit_kw')} kW · ${sv('limit_load_a')} A · мрежа ${sv('grid_max_a')} A</button></div>${progs}
      <button class="btn evstop ${prog === 'СТОП' ? 'on' : ''}" data-ev="prog" data-v="СТОП">СТОП</button>
      <div class="evh"><span>Уреди, които отстъпват на колата</span></div>${list}
      <button class="btn sec evadd" data-ev="add">+ Добави уред</button>
      ${log ? `<details class="evlog"><summary>Дневник</summary>${log}</details>` : ''}`;
  }

  _evForm(f) {
    const S = this._hass.states;
    const skip = /xt_box|smaev|deye|ev_charge|_(x_fan|lights|health|power_save|8degc_heat|sleep|air|anti_direct_blow|light_sensor|auto_x_fan|auto_light|beeper|half_degree_via_add0_5)$/;
    const cand = Object.keys(S).filter((e) => e.startsWith(f.kind + '.') && !skip.test(e)).sort();
    const pw = Object.keys(S).filter((e) => e.startsWith('sensor.') && S[e].attributes.unit_of_measurement === 'W' && !/deye|smaev|xt_box|ev_charge/.test(e)).sort();
    return `<div class="evf"><div class="evsub">${f.id ? 'Настройки на уред' : 'Нов уред'}</div>
      <label for="evf_name">Име</label><input type="text" id="evf_name" value="${esc(f.name)}">
      <label for="evf_kind">Как се ограничава</label><select id="evf_kind" data-ev="kind"><option value="switch" ${f.kind === 'switch' ? 'selected' : ''}>Само вкл./изкл.</option><option value="climate" ${f.kind === 'climate' ? 'selected' : ''}>Климатик – градуси</option></select>
      <label>Обекти в HA</label><div class="chk">${cand.map((e) => `<label><input type="checkbox" class="evf_e" value="${e}" ${f.entities.includes(e) ? 'checked' : ''}>${esc(this._fn(e))}<small style="opacity:.6">${e}</small></label>`).join('') || '<div class="note">Няма подходящи обекти.</div>'}</div>
      ${f.kind === 'switch' ? `<label for="evf_pw">Сензор за мощност</label><select id="evf_pw"><option value="">– няма –</option>${pw.map((e) => `<option value="${e}" ${f.power === e ? 'selected' : ''}>${esc(this._fn(e))}</option>`).join('')}</select>` : '<div class="note">Пипат се само включени климатици, зададени над 15 °C. Накрая градусите се връщат.</div>'}
      <div class="cb"><button class="btn sec" data-ev="back">Откажи</button><button class="btn pri" data-ev="save">Запази</button></div></div>`;
  }

  async _evAct(b) {
    const p = this._pop, a = b.dataset.ev, v = b.dataset.v, h = this._hass, R = this._root;
    const devs = (h.states['sensor.ev_charge_status'].attributes.devices) || [], dv = devs.find((d) => d.id === v);
    const call = async (s, d, ok) => { try { await h.callService('ev_charge', s, d); p.msg = ok || ''; } catch (e) { p.msg = 'Грешка: ' + (e.message || e); } this._renderPop(); };
    if (a === 'prog') {
      const cur = (h.states['select.ev_charge_program'] || {}).state;
      const ex = v === 'СТОП' ? 'Спира зареждането веднага. Уредите и батерията се връщат както са били.'
        : 'Колата тръгва веднага и има приоритет. Ако мястото не стига, по реда в списъка отстъпват реотаните, бойлерът, зарядът на батерията и климатиците. Нощем (23:00–05:00) зарежда, а в 05:00 спира.';
      p.confirm = { label: 'Програма', from: cur, to: v, explain: ex, warn: '', svc: ['select', 'select_option', { entity_id: 'select.ev_charge_program', option: v }] };
      return this._renderPop();
    }
    if (a === 'gear') { p.evGear = v; p.msg = ''; return this._renderPop(); }
    if (a === 'back') { p.evGear = null; p.evEdit = null; p.msg = ''; return this._renderPop(); }
    if (a === 'up' || a === 'down') return call('device_move', { id: v, direction: a });
    if (a === 'del' && dv) { p.confirm = { label: 'Премахване на уред', from: dv.name, to: 'няма го в списъка', explain: 'Програмата повече няма да пипа този уред.', warn: '', svc: ['ev_charge', 'device_remove', { id: v }] }; return this._renderPop(); }
    if (a === 'edit' && dv) { p.evEdit = { id: v, kind: dv.kind, name: dv.name, entities: [...dv.entities], power: dv.power || '' }; p.msg = ''; return this._renderPop(); }
    if (a === 'add') { p.evEdit = { id: null, kind: 'switch', name: '', entities: [], power: '' }; p.msg = ''; return this._renderPop(); }
    if (a === 'kind') { p.evEdit.name = R.getElementById('evf_name').value; p.evEdit.kind = b.value; p.evEdit.entities = []; return this._renderPop(); }
    if (a === 'save') {
      const f = p.evEdit, name = R.getElementById('evf_name').value.trim(), ents = [...R.querySelectorAll('.evf_e:checked')].map((x) => x.value);
      const pwEl = R.getElementById('evf_pw'), power = pwEl && pwEl.value ? pwEl.value : null;
      if (!name || !ents.length) { p.msg = 'Трябва име и поне един обект.'; f.name = name; f.entities = ents; return this._renderPop(); }
      const data = { kind: f.kind, name, entities: ents }; if (f.kind === 'switch') data.power = power;
      p.evEdit = null;
      return call(f.id ? 'device_update' : 'device_add', f.id ? { id: f.id, ...data } : data, 'Записано: ' + name);
    }
  }

  _ctrl(e) {
    const o = this._hass.states[e]; if (!o) return '';
    const dom = e.split('.')[0], nm = esc(this._fn(e));
    if (dom === 'select' || dom === 'input_select') {
      return `<div class="ctl"><label>${nm}</label><select data-e="${e}">${(o.attributes.options || []).map((op) => `<option ${op === o.state ? 'selected' : ''}>${esc(op)}</option>`).join('')}</select></div>`;
    }
    if (dom === 'switch' || dom === 'input_boolean') {
      return `<div class="ctl"><label>${nm}</label><button class="tg ${o.state === 'on' ? 'on' : ''}" data-e="${e}">${o.state === 'on' ? 'ВКЛ' : o.state === 'off' ? 'ИЗКЛ' : esc(o.state)}</button></div>`;
    }
    if (dom === 'time') {
      return `<div class="ctl"><label>${nm}</label><span class="nb"><input type="time" id="in_${e.replace(/\W/g, '_')}" value="${esc(String(o.state).slice(0, 5))}" style="width:96px"><button class="btn sec" data-e="${e}">Запиши</button></span></div>`;
    }
    if (dom === 'number' || dom === 'input_number') {
      const a = o.attributes;
      return `<div class="ctl"><label>${nm}</label><span class="nb"><input type="number" id="in_${e.replace(/\W/g, '_')}" value="${esc(o.state)}" min="${a.min}" max="${a.max}" step="${a.step || 1}"><span class="u">${esc(a.unit_of_measurement || '')}</span><button class="btn sec" data-e="${e}">Запиши</button></span></div>`;
    }
    return '';
  }

  _explain(e) { const fn = this._fn(e); for (const [k, t] of EXPLAIN) if (e.includes(k) || fn.includes(k)) return t; return 'Изпраща промяна към устройството за: ' + this._fn(e) + '.'; }

  _ask(e, el) {
    const o = this._hass.states[e]; if (!o) return;
    const dom = e.split('.')[0]; let to, svc;
    if (dom === 'select' || dom === 'input_select') { to = el.value; if (to === o.state) return; svc = [dom, 'select_option', { entity_id: e, option: to }]; }
    else if (dom === 'switch' || dom === 'input_boolean') { const on = o.state === 'on'; to = on ? 'ИЗКЛ' : 'ВКЛ'; svc = [dom, on ? 'turn_off' : 'turn_on', { entity_id: e }]; }
    else if (dom === 'time') { const inp = this._root.getElementById('in_' + e.replace(/\W/g, '_')); to = inp.value; if (!to || to === String(o.state).slice(0, 5)) return; svc = [dom, 'set_value', { entity_id: e, time: to + ':00' }]; }
    else { const inp = this._root.getElementById('in_' + e.replace(/\W/g, '_')); to = inp.value; if (to === o.state) return; svc = [dom, 'set_value', { entity_id: e, value: Number(to) }]; }
    let warn = '';
    if (/prioritet/.test(e) && this._st(this._c.program.switch) === 'on') warn = '„Програма евтин ток“ е включена и може да върне предишната стойност при следващата си проверка (всяка минута).';
    if (/_discharge$/.test(e) && o.state === 'on') warn = 'Ако в момента няма мрежа, къщата ще остане без захранване!';
    const from = dom.includes('switch') || dom === 'input_boolean' ? (o.state === 'on' ? 'ВКЛ' : 'ИЗКЛ') : o.state;
    this._pop.confirm = { label: this._fn(e), from, to, explain: this._explain(e), warn, svc };
    this._renderPop();
  }

  async _doConfirm() {
    const p = this._pop, f = p.confirm; if (!f) return;
    p.confirm = null;
    try { await this._hass.callService(...f.svc); p.msg = `Изпратено: ${f.label} → ${f.to}`; }
    catch (err) { p.msg = 'Грешка: ' + (err.message || err); }
    this._renderPop();
    setTimeout(() => { if (this._pop === p && (p.gear || p.evGear) && !p.confirm) this._renderPop(); }, 2500);
  }

  _css() {
    return `
    :host{display:block}
    ha-card{overflow:hidden;padding:12px 12px 14px;position:relative}
    .hdr{display:flex;flex-wrap:wrap;align-items:center;gap:8px;justify-content:space-between;margin-bottom:2px}
    .ttl{font-size:1.25rem;font-weight:700;letter-spacing:.2px}
    .chips{display:flex;flex-wrap:wrap;gap:6px}
    .chip{font-size:.72rem;padding:3px 9px;border-radius:999px;cursor:pointer;color:var(--c);background:color-mix(in srgb,var(--c) 14%,transparent);border:1px solid color-mix(in srgb,var(--c) 40%,transparent);white-space:nowrap}
    .wrap{max-width:560px;margin:0 auto}
    .racks{display:grid;gap:8px;margin-top:4px}
    .rack{border:1.5px solid var(--divider-color,#8884);border-radius:10px;padding:5px;min-width:0}
    .rh{text-align:center;font-size:.72rem;margin-bottom:4px;line-height:1.2}.rh b{display:block;font-size:.8rem}.rh span{color:var(--secondary-text-color);font-weight:600}
    .mod{position:relative;height:22px;border:1.5px solid var(--mc,#9ca3af);border-radius:5px;margin-bottom:3px;overflow:hidden;font-size:.66rem;font-weight:700;display:flex;align-items:center;justify-content:space-between;padding:0 4px;cursor:pointer;box-shadow:0 0 6px color-mix(in srgb,var(--mc,#9ca3af) 35%,transparent)}
    .mod .mf{position:absolute;left:0;top:0;bottom:0;opacity:.3;transition:width 1s}
    .mod span{position:relative}.mod .mn{color:var(--secondary-text-color)}
    .mod.off{opacity:.45;box-shadow:none}.mod.empty{border-style:dashed;opacity:.5;box-shadow:none;justify-content:center}.mod.empty .mn,.mod.empty .mw{display:none}
    @media (max-width:420px){.mod .mw{display:none}}
    .stage{position:relative;width:100%;aspect-ratio:${VBW}/${VBH};container-type:inline-size}
    svg.lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
    .arc{fill:none;stroke:var(--divider-color,#8884);stroke-width:1.2;stroke-dasharray:3 5}
    circle.sun{fill:#fbbf24;filter:drop-shadow(0 0 6px #fbbf24);transition:cx 2s,cy 2s}
    circle.sun.night{fill:#94a3b8;filter:none;opacity:.5}
    .sunt{font-size:10px;fill:var(--secondary-text-color)}
    .track{fill:none;stroke:var(--divider-color,#8883);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;opacity:.55}
    .track.on{opacity:.9}
    .st{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:5 9;animation:efh 1s linear infinite;filter:drop-shadow(0 0 2.5px var(--glow))}
    .chev{fill:none;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
    @keyframes efh{to{stroke-dashoffset:-28}}
    .nodes{position:absolute;inset:0}
    .node{position:absolute;transform:translate(-50%,-50%) scale(var(--sc,1));cursor:pointer;-webkit-tap-highlight-color:transparent}
    .node.box,.node.inv{box-sizing:border-box;overflow:hidden}
    .node.box.pvm{flex-direction:column;align-items:stretch;width:62cqw;padding:1.6cqw 2.4cqw 1.8cqw;gap:1.2cqw}
    .pvm .pvh{display:flex;align-items:center;justify-content:center;gap:2.4cqw}
    .pvm .pvh .pvi{width:9cqw;height:7.6cqw}
    .pvm .pvhx{display:flex;flex-direction:column;align-items:flex-start;line-height:1.05}
    .pvm .pvh .nm{font-size:2.8cqw}
    .pvm .pvh .vl{font-size:5.76cqw;font-weight:800}
    .pvm .pvc{display:grid;border-top:1px solid color-mix(in srgb,var(--c,#22c55e) 30%,transparent);padding-top:1.2cqw}
    .pvm .pvcol{text-align:center;display:flex;flex-direction:column;align-items:center;gap:.3cqw;min-width:0}
    .pvm .pvcol+.pvcol{border-left:1px solid color-mix(in srgb,var(--c,#22c55e) 30%,transparent)}
    .pvm .pvcol .nm{font-size:2.6cqw}
    .pvm .pvcol .nm::before{content:'☀ ';color:#f59e0b}
    .pvm .pvcol .vl{font-size:3.87cqw}
    .pvm .pvcol .sb{font-size:2.4cqw;white-space:nowrap}
    .pvm .pvcol.idle{opacity:.5}
    .node.pvm.roof{display:flex;flex-direction:column;align-items:center;width:62cqw;gap:1cqw;padding:.6cqw 0 1cqw;color:var(--c,#22c55e);
      background:var(--card-background-color,#fff);border-radius:2.6cqw}
    .pvm.roof .roofsvg{width:100%;height:auto;display:block;overflow:visible}
    .pvm.roof .rfp{fill:url(#pvpat);stroke:var(--c,#22c55e);stroke-width:1.6;stroke-linejoin:round;transition:opacity .6s}
    .pvm.roof .rfp.idle{opacity:.45}
    .pvm.roof .pvc{width:100%;border:0;padding:0}
    .pvm.roof .pvcol+.pvcol{border-left:0}
    .pvm.roof .pvcol .nm{font-size:2.4cqw;white-space:nowrap}
    .pvm.roof .pvcol .nm::before{content:''}
    .pvm.roof .pvcol .vl{font-size:3.87cqw}
    .pvm.roof .pvtot{border:2px solid var(--c,#22c55e);border-radius:2.6cqw;padding:.6cqw 4cqw;background:var(--card-background-color,#fff);
      box-shadow:0 0 1.6cqw color-mix(in srgb,var(--c,#22c55e) 35%,transparent)}
    .pvm.roof .pvtot .vl{font-size:5.4cqw;font-weight:800}
    .node .rsz{display:none;position:absolute;right:.4cqw;bottom:.4cqw;width:3.6cqw;height:3.6cqw;border-radius:50%;z-index:6;
      background:var(--primary-color,#0ea5e9);border:.5cqw solid var(--card-background-color,#fff);cursor:nwse-resize;touch-action:none}
    .arranging .node .rsz{display:block}
    .arranging .node.sel{outline:2px solid var(--primary-color,#0ea5e9)}
    .node.has-bg .vl,.node.has-bg .nm,.node.has-bg .sb,.node.has-bg .iv-m,.node.has-bg .iv-t,.bigbat.has-bg .whd,.bigbat.has-bg .pct{text-shadow:0 0 3px var(--card-background-color,#fff),0 0 6px var(--card-background-color,#fff)}
    .arranging .node,.arranging .bat.mini,.arranging .bat.row{cursor:grab;touch-action:none;user-select:none;outline:1.5px dashed var(--primary-color,#0ea5e9);outline-offset:.6cqw}
    .arranging .bigbat.wide{outline-offset:1cqw}
    .arranging .node.dragging,.arranging .bat.mini.dragging,.arranging .bat.row.dragging{cursor:grabbing;z-index:5;outline-style:solid;box-shadow:0 1.5cqw 4cqw rgba(0,0,0,.25)}
    .arranging .lines .st,.arranging .lines .chev{opacity:.35}
    .arranging.snap .stage{background-image:linear-gradient(to right,rgba(14,165,233,.13) 1px,transparent 1px),linear-gradient(to bottom,rgba(14,165,233,.13) 1px,transparent 1px);
      background-size:${(1000 / VBW).toFixed(4)}% ${(1000 / VBH).toFixed(4)}%}
    .node.circ{width:14.5cqw;height:14.5cqw;border-radius:50%;display:flex;align-items:center;justify-content:center;
      background:var(--card-background-color,#fff);border:2px solid var(--c,#9ca3af);color:var(--c,#9ca3af);
      box-shadow:0 0 0 4px color-mix(in srgb,var(--c,#9ca3af) 12%,transparent),0 0 18px color-mix(in srgb,var(--c,#9ca3af) 30%,transparent);transition:box-shadow .4s,opacity .4s}
    .node.circ.small{width:10.5cqw;height:10.5cqw}
    .node.circ ha-icon{--mdc-icon-size:7cqw}
    .node.circ.small ha-icon{--mdc-icon-size:5.2cqw}
    .node[data-k=pv]{--c:${this._c.colors.pv}}
    .node.idle{box-shadow:none;opacity:.75}
    .node.box[data-k=ev] .bx .vl{order:-1}
    .node.box[data-k=ev].ev-off .bi{color:#9ca3af}
    .node.box[data-k=ev].ev-full .bi{color:#22c55e}
    .node.box[data-k=ev].ev-chg .bi{color:#ef4444;animation:evblink 1.2s ease-in-out infinite}
    @keyframes evblink{50%{opacity:.25}}
    @media (prefers-reduced-motion: reduce){.node.box[data-k=ev].ev-chg .bi{animation:none}}
    .node.ghost{border-style:dashed;opacity:.55}
    .node:hover{filter:brightness(1.08)}
    .node.box{border-radius:2.6cqw;background:var(--card-background-color,#fff);border:2px solid var(--c,#9ca3af);color:var(--c,#9ca3af);
      box-shadow:0 0 0 4px color-mix(in srgb,var(--c,#9ca3af) 12%,transparent),0 0 18px color-mix(in srgb,var(--c,#9ca3af) 28%,transparent);
      transition:box-shadow .4s,opacity .4s;display:flex;align-items:center;box-sizing:border-box;line-height:1.15;white-space:nowrap}
    .node.box.v{flex-direction:column;justify-content:center;width:24cqw;padding:1.4cqw 1cqw 1.5cqw;gap:.5cqw;text-align:center}
    .node.box.h{flex-direction:row;padding:1.4cqw 2.6cqw 1.4cqw 2cqw;gap:2cqw;text-align:left}
    .node.box .bi{display:flex;align-items:center;justify-content:center}
    .node.box .bi ha-icon{--mdc-icon-size:6.4cqw}
    .node.box .pvi{width:8.4cqw;height:7cqw}
    .node.box.h .pvi{width:10cqw;height:8.4cqw}
    .node.box.grid .pylon{width:5.6cqw;height:7.2cqw}
    .node.box .nm:empty,.node.box .sb:empty,.bigbat .bnm:empty,.bigbat #v_bank:empty{display:none}
    .node.box .bx{display:flex;flex-direction:column;align-items:inherit}
    .node.box.v.mid{width:20.5cqw}.node.box.v.mid .vl{font-size:3.5cqw}.node.box.v.mid .sb{font-size:2.3cqw}
    .node.box.v.many{width:15cqw;padding:1cqw .6cqw;border-radius:2cqw}.node.box.v.many .pvi{width:6cqw;height:5cqw}
    .node.box.v.many .nm{font-size:2.2cqw}.node.box.v.many .vl{font-size:2.8cqw}.node.box.v.many .sb{font-size:1.9cqw}
    .pylon{width:8.2cqw;height:9.5cqw}
    .lb{position:absolute;text-align:center;white-space:nowrap;line-height:1.15;color:var(--primary-text-color);pointer-events:none}
    .lb-below{top:calc(100% + 1.2cqw);left:50%;transform:translateX(-50%)}
    .lb-above{bottom:calc(100% + 1.2cqw);left:50%;transform:translateX(-50%)}
    .lb-right{left:calc(100% + 2cqw);top:50%;transform:translateY(-50%);text-align:left}
    .lb-left{right:calc(100% + 2cqw);top:50%;transform:translateY(-50%);text-align:right}
    .nm{font-size:2.9cqw;color:var(--secondary-text-color)}
    .vl{font-size:3.9cqw;font-weight:700;color:var(--c,var(--primary-text-color))}
    .sb{font-size:2.6cqw;color:var(--secondary-text-color)}
    .node.inv{width:25cqw;height:22cqw;border-radius:3cqw;display:flex;flex-direction:column;align-items:center;justify-content:center;
      background:var(--card-background-color,#fff);border:2px solid var(--c);color:var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 12%,transparent),0 0 20px color-mix(in srgb,var(--c) 30%,transparent)}
    .node.inv ha-icon{--mdc-icon-size:6cqw}
    .node.inv.fault{--c:#ef4444;animation:pulse 1s infinite}
    .iv-m{font-size:3.3cqw;font-weight:700;text-align:center;line-height:1.15;padding:0 1.5cqw}
    .iv-t{font-size:2.5cqw;color:var(--secondary-text-color);text-align:center;padding:0 1.5cqw}
    @keyframes pulse{50%{opacity:.5}}
    .node.bat{width:12.5cqw;height:20.5cqw;display:flex;flex-direction:column;align-items:center;--c:#9ca3af}
    .bat .cap{width:40%;height:1.6cqw;border-radius:1cqw 1cqw 0 0;background:var(--c)}
    .bat .cell{position:relative;flex:1;width:100%;border:2px solid var(--c);border-radius:2cqw;overflow:hidden;background:var(--card-background-color,#fff);
      box-shadow:0 0 14px color-mix(in srgb,var(--c) 35%,transparent)}
    .bat .fill{position:absolute;left:0;right:0;bottom:0;transition:height 1s,background-color 1s,clip-path 1s}
    .bat .fill.gradient{top:0;background:linear-gradient(to top,#ef4444 0%,#f97316 20%,#eab308 42%,#a3d635 68%,#22c55e 92%);opacity:.8}
    .bat .fill.solid{background-image:linear-gradient(to top,rgba(0,0,0,.06),rgba(255,255,255,.3));opacity:.85}
    .bat .bolt{position:absolute;top:0;left:calc(50% + 3.4cqw);width:4.2cqw;height:4.2cqw;transform:translateY(-55%);color:#f59e0b;display:none;z-index:2}
    .bat.chg .bolt{display:block;animation:pulse 1.4s infinite}
    .bat .segs{position:absolute;inset:.9cqw;display:flex;flex-direction:column-reverse;gap:.35cqw}
    .bat .segs i{flex:1;border-radius:.9cqw;background:color-mix(in srgb,var(--secondary-text-color,#888) 13%,transparent);transition:background .6s}
    .bat .segs[data-n="1"] i:nth-child(-n+1),.bat .segs[data-n="2"] i:nth-child(-n+2),.bat .segs[data-n="3"] i:nth-child(-n+3),
    .bat .segs[data-n="4"] i:nth-child(-n+4),.bat .segs[data-n="5"] i:nth-child(-n+5){background:linear-gradient(to top,var(--sc),var(--sc2));opacity:.62}
    .bat .segs i:nth-child(1){--sc:#ef4444;--sc2:#f97316}.bat .segs i:nth-child(2){--sc:#f97316;--sc2:#eab308}.bat .segs i:nth-child(3){--sc:#eab308;--sc2:#a3d635}
    .bat .segs i:nth-child(4){--sc:#a3d635;--sc2:#4ade80}.bat .segs i:nth-child(5){--sc:#4ade80;--sc2:#22c55e}
    .bat .flowfx{position:absolute;inset:0;opacity:0}
    .bat .flowfx.up,.bat .flowfx.down{opacity:.45;background:repeating-linear-gradient(180deg,transparent 0 2.2cqw,rgba(255,255,255,.75) 2.2cqw 3cqw);background-size:100% 5.2cqw}
    .bat .flowfx.up{animation:bup 1.1s linear infinite}
    .bat .flowfx.down{animation:bdn 1.1s linear infinite}
    @keyframes bup{from{background-position:0 5.2cqw}to{background-position:0 0}}
    @keyframes bdn{from{background-position:0 0}to{background-position:0 5.2cqw}}
    .bat .pct{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font-weight:800;font-size:3.4cqw;color:var(--primary-text-color);text-shadow:0 0 3px var(--card-background-color,#fff)}
    .bat .pct{text-shadow:0 0 2px var(--card-background-color,#fff),0 0 4px var(--card-background-color,#fff),0 0 6px var(--card-background-color,#fff)}
    .bat .pct .kwh{font-size:2.4cqw;font-weight:700;margin-top:.15cqw}
    .bat .lb .vl{font-size:3.2cqw}
    .node.box.v.auto{width:auto;min-width:24cqw;padding-left:2cqw;padding-right:2cqw}
    .node.box.v.eq{width:24cqw;height:22cqw;padding:1.2cqw 1cqw;overflow:hidden}
    .node.box.eq .vl{font-size:3.5cqw;line-height:1.1;white-space:normal}
    .node.box.eq .nm,.node.box.eq .sb{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .node.bigbat.wide{width:auto;min-width:62cqw;max-width:94cqw;height:auto;transform:translate(-50%,0) scale(var(--sc,1));transform-origin:50% 0}
    .bigbat.wide .cell{flex:none;display:flex;flex-direction:column;align-items:center;padding:1.4cqw 2.6cqw 2.4cqw}
    .bigbat.wide .fill.grad{opacity:.16}
    .bigbat .whd{position:relative;display:flex;align-items:center;justify-content:center;gap:1.6cqw 2.4cqw;flex-wrap:wrap;font-weight:700;margin-bottom:1.8cqw;
      text-shadow:0 0 2px var(--card-background-color,#fff),0 0 5px var(--card-background-color,#fff)}
    .bigbat.wide .bpc{font-size:6.4cqw}
    .minis{position:relative;display:flex;flex-wrap:wrap;justify-content:center;gap:2.6cqw 3cqw}
    .bat.mini{position:relative;display:flex;flex-direction:column;align-items:center;width:var(--mw,15cqw);--c:#9ca3af;cursor:pointer}
    .bat.mini .cell{flex:none;height:20cqw}
    .bat.mini .bolt{left:calc(50% + 2.6cqw)}
    .bat .mlb{text-align:center;line-height:1.15;margin-top:.8cqw;white-space:nowrap}
    .bat .mlb .nm{font-size:2.7cqw}.bat .mlb .vl{font-size:3cqw}
    .bigbat.single .bnm{font-size:2.6cqw}
    .bigbat.single .kwh{font-size:2.7cqw}
    .node.bigbat{width:25cqw;height:31cqw;display:flex;flex-direction:column;align-items:center;--c:#9ca3af}
    .bigbat .cap{width:40%;height:2.2cqw;border-radius:1.2cqw 1.2cqw 0 0;background:var(--c)}
    .bigbat .cell{position:relative;flex:1;width:100%;border:2.5px solid var(--c);border-radius:3cqw;overflow:hidden;background:var(--card-background-color,#fff);box-shadow:0 0 18px color-mix(in srgb,var(--c) 40%,transparent)}
    .bigbat .fill{position:absolute;left:0;right:0;bottom:0;transition:height 1s,background 1s;opacity:.85}
    .bigbat .flowfx{position:absolute;inset:0;opacity:0}
    .bigbat .flowfx.up,.bigbat .flowfx.down{opacity:.4;background:repeating-linear-gradient(180deg,transparent 0 2.2cqw,rgba(255,255,255,.75) 2.2cqw 3cqw);background-size:100% 5.2cqw}
    .bigbat .flowfx.up{animation:bup 1.1s linear infinite}.bigbat .flowfx.down{animation:bdn 1.1s linear infinite}
    .bigbat .pct{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3cqw;font-weight:700;color:var(--primary-text-color);text-shadow:0 0 3px var(--card-background-color,#fff);text-align:center;line-height:1.1}
    .bigbat .bpc{font-size:7.6cqw;font-weight:800;line-height:1}
    .bigbat .fill.grad{top:0;height:auto;background:linear-gradient(to top,#ef4444 0%,#f97316 20%,#eab308 42%,#a3d635 68%,#22c55e 92%);opacity:.8;transition:clip-path 1s}
    .bigbat .eta{font-size:2.6cqw;font-weight:700;color:var(--primary-text-color)}
    .bigbat .eta:empty{display:none}
    .bigbat .dots{display:flex;gap:1.1cqw;margin-top:.6cqw;flex-wrap:wrap;justify-content:center;max-width:80%}
    .bigbat .dots i{width:2.3cqw;height:2.3cqw;border-radius:50%;background:#cbd5e1;box-shadow:0 0 0 .4cqw var(--card-background-color,#fff)}
    .bigbat .dots i.on{background:#22c55e}
    .bigbat .kwh{font-size:2.9cqw}
    .bigbat #v_bank{background:var(--card-background-color,#fff);border-radius:999px;padding:.2cqw 2cqw;text-shadow:none}
    .bigbat .src{font-size:2.2cqw;font-weight:700;background:var(--card-background-color,#fff);border-radius:999px;padding:.2cqw 1.6cqw;text-shadow:none}
    .bigbat .bnm{font-size:2.3cqw;color:var(--secondary-text-color);font-weight:600}
    .bat.off{opacity:.45}
    .bat.empty{opacity:.5}
    .bat.empty .cell{border-style:dashed;box-shadow:none}
    .bat.empty .cap{opacity:.4}
    .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px}
    @media (max-width:520px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
    .tile{display:flex;gap:8px;align-items:center;padding:8px 10px;border-radius:12px;background:color-mix(in srgb,var(--primary-text-color) 5%,transparent)}
    .tile ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color)}
    .tl{font-size:.7rem;color:var(--secondary-text-color)}
    .tv{font-size:.92rem;font-weight:700}
    .ov{position:fixed;inset:0;z-index:999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(2px)}
    .dlg{width:min(460px,100%);max-height:88vh;overflow:auto;border-radius:18px;background:var(--card-background-color,#fff);color:var(--primary-text-color);box-shadow:0 12px 40px rgba(0,0,0,.35)}
    .dh{display:flex;align-items:center;gap:10px;padding:14px 12px 10px 16px;position:sticky;top:0;background:inherit;border-bottom:1px solid var(--divider-color,#8883)}
    .dt{flex:1;font-weight:700;font-size:1.05rem}
    .ib{border:0;background:transparent;color:var(--primary-text-color);width:40px;height:40px;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center}
    .ib:hover,.ib.act{background:color-mix(in srgb,var(--primary-color,#03a9f4) 18%,transparent);color:var(--primary-color,#03a9f4)}
    .db{padding:10px 16px 16px}
    .rows .r{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed var(--divider-color,#8883);font-size:.9rem}
    .rows .r span{color:var(--secondary-text-color)}
    .rows .r b{text-align:right}
    .cells{display:flex;gap:3px;align-items:flex-end;height:90px;margin-top:14px}
    .cl{flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
    .cb2{width:100%;background:#22c55e;border-radius:3px 3px 0 0;opacity:.8}
    .cl.mn .cb2{background:#3b82f6}.cl.mx .cb2{background:#ef4444}
    .cl span{font-size:9px;color:var(--secondary-text-color)}
    .cellcap{font-size:.75rem;color:var(--secondary-text-color);text-align:center;margin-top:4px}
    .note{margin-top:12px;font-size:.85rem;color:var(--secondary-text-color);line-height:1.4}
    .msg{margin-bottom:10px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,#22c55e 15%,transparent);font-size:.85rem}
    .ctl{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed var(--divider-color,#8883)}
    .ctl label{font-size:.88rem;flex:1}
    .ctl select,.ctl input{font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--divider-color,#8886);background:var(--card-background-color);color:var(--primary-text-color);max-width:180px}
    .ctl input{width:80px}
    .nb{display:flex;align-items:center;gap:6px}.u{font-size:.8rem;color:var(--secondary-text-color)}
    .tg{min-width:64px;padding:7px 10px;border-radius:999px;border:1px solid var(--divider-color,#8886);background:transparent;color:var(--secondary-text-color);font-weight:700;cursor:pointer}
    .tg.on{background:#22c55e;border-color:#22c55e;color:#fff}
    .btn{padding:8px 14px;border-radius:10px;border:0;font:inherit;font-weight:600;cursor:pointer}
    .btn.pri{background:var(--primary-color,#03a9f4);color:#fff}
    .btn.sec{background:color-mix(in srgb,var(--primary-text-color) 10%,transparent);color:var(--primary-text-color)}
    .confirm .cq{font-weight:700;font-size:1rem}
    .confirm .cv{margin:8px 0;font-size:1.05rem}
    .confirm .cx{font-size:.88rem;line-height:1.45;color:var(--secondary-text-color)}
    .confirm .cw{margin-top:10px;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,#f59e0b 18%,transparent);font-size:.85rem}
    .confirm .cb{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
    .evst{padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--primary-color,#03a9f4) 10%,transparent);font-size:.92rem;line-height:1.4}
    .evst small{display:block;color:var(--secondary-text-color);font-size:.78rem;margin-top:3px}
    .evh{margin:16px 0 6px;font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--secondary-text-color);display:flex;align-items:center;justify-content:space-between;gap:8px}
    .evlim{display:flex;align-items:center;gap:4px;border:1px solid var(--divider-color,#8886);background:transparent;color:var(--primary-text-color);border-radius:999px;padding:4px 10px;font:inherit;font-size:.78rem;text-transform:none;letter-spacing:0;cursor:pointer;--mdc-icon-size:16px}
    .evp{display:flex;align-items:center;gap:4px;border:1px solid var(--divider-color,#8883);border-radius:12px;margin-bottom:6px;padding-right:4px}
    .evp.on{border-color:var(--primary-color,#03a9f4);background:color-mix(in srgb,var(--primary-color,#03a9f4) 8%,transparent)}
    .evp.dis{opacity:.5}
    .evsel{flex:1;display:grid;grid-template-columns:14px 1fr;column-gap:10px;align-items:center;text-align:left;background:none;border:0;padding:10px 12px;font:inherit;color:inherit;cursor:pointer}
    .evsel[disabled]{cursor:default}
    .evsel .dot{width:12px;height:12px;box-sizing:border-box;border-radius:50%;border:2px solid var(--secondary-text-color);grid-row:span 2}
    .evp.on .dot{border-color:var(--primary-color,#03a9f4);background:var(--primary-color,#03a9f4)}
    .evsel .pn{font-weight:600}.evsel .ps{font-size:.78rem;color:var(--secondary-text-color)}
    .evstop{width:100%;margin-top:2px;background:#ef4444;color:#fff;letter-spacing:.08em}
    .evstop.on{box-shadow:0 0 0 3px color-mix(in srgb,#ef4444 35%,transparent)}
    .evdev{display:flex;align-items:center;padding:2px 0;border-bottom:1px dashed var(--divider-color,#8883)}
    .evdev .nr{width:22px;flex:none;font-weight:700;color:var(--secondary-text-color);text-align:center}
    .evdev .dn{flex:1;min-width:0;font-size:.9rem;padding-left:4px}.evdev .dn small{display:block;font-size:.75rem;color:var(--secondary-text-color)}
    .evdev .ib{width:34px;height:34px;flex:none;--mdc-icon-size:20px}
    .evdev .ib[disabled]{opacity:.2;cursor:default;background:transparent;color:var(--primary-text-color)}
    .evadd{margin-top:10px;width:100%}
    .evlog{margin-top:14px;font-size:.78rem;color:var(--secondary-text-color)}
    .evlog summary{cursor:pointer;font-weight:600}
    .evlog div{padding:2px 0;font-family:ui-monospace,monospace;font-size:.72rem}
    .evsub{font-weight:700;margin-bottom:6px}
    .evback{margin-top:12px}
    .evf label{display:block;font-size:.8rem;color:var(--secondary-text-color);margin:10px 0 4px}
    .evf input[type=text],.evf select{width:100%;box-sizing:border-box;font:inherit;padding:7px 9px;border-radius:8px;border:1px solid var(--divider-color,#8886);background:var(--card-background-color);color:var(--primary-text-color)}
    .evf .chk{max-height:220px;overflow:auto;border:1px solid var(--divider-color,#8883);border-radius:8px;padding:4px 8px}
    .evf .chk label{display:flex;flex-wrap:wrap;gap:0 8px;align-items:center;margin:5px 0;color:var(--primary-text-color);font-size:.85rem}
    .evf .chk small{flex-basis:100%;padding-left:24px;font-size:.7rem}
    .evf .cb{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
    .more{display:block;margin-top:14px;color:var(--primary-color,#03a9f4);text-decoration:none;font-weight:600}
    
    /* голяма батерия – шкаф с редове */
    .bigbat.cab .cell{align-items:stretch;padding:1.6cqw 2.6cqw 2.4cqw}
    .bigbat.cab .cap{align-self:flex-start;margin-left:2.6cqw;width:9cqw}
    .bigbat.cab .fill.grad{opacity:.08}
    .bigbat.cab .whd{justify-content:flex-start;padding-left:9cqw;margin-bottom:1.8cqw}
    .bigbat.cab .bpc{font-size:6.4cqw}
    .bigbat.cab .bus{position:absolute;left:calc(4.5cqw - 2.5px);top:0;bottom:calc(2.4cqw + 5.5cqw);width:1.2cqw;border-radius:0 0 1cqw 1cqw;
      background:color-mix(in srgb,var(--c) 35%,transparent);overflow:hidden}
    .bigbat.cab .bus .flowfx{position:absolute;inset:0;opacity:0;animation:none}
    .bigbat.cab .bus .flowfx.up,.bigbat.cab .bus .flowfx.down{opacity:1;background:repeating-linear-gradient(180deg,var(--c) 0 1.8cqw,transparent 1.8cqw 3.2cqw);background-size:100% 3.2cqw}
    .bigbat.cab .bus .flowfx.up{animation:busd .8s linear infinite}
    .bigbat.cab .bus .flowfx.down{animation:busu .8s linear infinite}
    @keyframes busd{from{background-position:0 0}to{background-position:0 3.2cqw}}
    @keyframes busu{from{background-position:0 3.2cqw}to{background-position:0 0}}
    .cab .rows{position:relative;display:flex;flex-direction:column;gap:1.6cqw}
    .bat.row{position:relative;display:block;padding-left:9cqw;height:11cqw;--c:#9ca3af;cursor:pointer}
    .bat.row .flowfx{position:absolute;inset:auto;left:calc(4.5cqw - 2.6cqw);width:7cqw;top:50%;height:1cqw;margin-top:-.5cqw;opacity:.7;border-radius:1cqw;animation:none;
      background:repeating-linear-gradient(90deg,#9ca3af 0 .6cqw,transparent .6cqw 1.4cqw)}
    .bat.row .flowfx.up,.bat.row .flowfx.down{opacity:1;height:1.3cqw;margin-top:-.65cqw;background:repeating-linear-gradient(90deg,var(--c) 0 1.4cqw,transparent 1.4cqw 2.4cqw);
      background-size:2.4cqw 100%;box-shadow:0 0 1.4cqw color-mix(in srgb,var(--c) 70%,transparent)}
    .bat.row .flowfx.up{animation:rin .7s linear infinite}
    .bat.row .flowfx.down{animation:rout .7s linear infinite}
    @keyframes rin{from{background-position:0 0}to{background-position:2.4cqw 0}}
    @keyframes rout{from{background-position:2.4cqw 0}to{background-position:0 0}}
    .bat.row .rr{min-width:0;line-height:1.15;text-align:right}
    .bat.row .rr b{display:block}
    .bat.row .rr small{display:block;font-size:2.3cqw;margin-top:.7cqw;color:var(--secondary-text-color);white-space:nowrap;font-variant-numeric:tabular-nums}
    .bigbat.cab .whd{display:grid;grid-template-columns:auto auto auto auto;justify-content:start;align-items:center;gap:0 4cqw;flex-wrap:nowrap}
    .bigbat .whd .two{display:flex;flex-direction:column;line-height:1.25;white-space:nowrap;font-variant-numeric:tabular-nums}
    .bigbat .whd .va{font-size:2.4cqw;font-weight:600;color:var(--secondary-text-color)}
    .bigbat .whd .eta2{font-size:2.9cqw;font-weight:700;gap:1.1cqw;justify-self:end;text-align:right}
    /* header columns follow the battery rows: name | bar | % | Ah */
    .bigbat.cab .whd{grid-template-columns:calc(2.2cqw + 1.5px + 14cqw) minmax(0,1fr) 7.5cqw 15.5cqw;column-gap:1.2cqw;padding-right:calc(2.2cqw + 1.5px)}
    .bigbat.cab .whd .bpc{margin-left:0;white-space:nowrap}
    .bigbat.cab .whd #v_bank{justify-self:center}
    .bigbat.cab .whd .va{grid-column:3}
    .bigbat.cab .whd .eta2{grid-column:4}
    .bigbat .whd .two span:empty{display:none}
    .bigbat.cab .whd #v_bank{font-size:4.4cqw;font-weight:800;white-space:nowrap}
    .bat.row .rbox{position:relative;height:100%;display:grid;grid-template-columns:14cqw minmax(0,1fr) 7.5cqw 15.5cqw;align-items:center;gap:1.2cqw;
      border:1.5px solid var(--c);border-radius:2.2cqw;padding:0 2.2cqw;background:var(--card-background-color,#fff);
      box-shadow:0 0 1.4cqw color-mix(in srgb,var(--c) 28%,transparent);color:var(--primary-text-color)}
    .bat.row .rn{min-width:0;line-height:1.15}
    .bat.row .rn b{display:block;font-size:3.1cqw;white-space:nowrap}
    .bat.row .rn small{display:block;font-size:2.4cqw;margin-top:.7cqw;color:var(--secondary-text-color);white-space:nowrap}
    .bat.row .rbar{position:relative;height:3cqw;border-radius:1.5cqw;overflow:hidden;background:color-mix(in srgb,var(--secondary-text-color) 18%,transparent)}
    .bat.row .rbar .fill{position:absolute;inset:0;height:auto;background:linear-gradient(90deg,#ef4444,#f97316 25%,#eab308 50%,#84cc16 75%,#22c55e);transition:clip-path 1s;opacity:1}
    .bat.row .rp{font-size:3.4cqw;text-align:left;font-variant-numeric:tabular-nums}
    .bat.row .rw{font-size:3cqw;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    .bat.row.off .rbox{border-style:dashed;box-shadow:none}
`;
  }
}
if (!customElements.get('energy-flow-hub-card')) customElements.define('energy-flow-hub-card', EnergyFlowHubCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'energy-flow-hub-card', name: 'Energy Flow Hub', description: 'Енергиен поток със солари, батерии, мрежа и кола' });
console.info('%c ENERGY-FLOW-HUB ' + EFH_VERSION, 'background:#22c55e;color:#fff;border-radius:4px;padding:2px 6px');
