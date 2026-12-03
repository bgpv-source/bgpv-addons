/* BGPV обща карта: инверторът в средата събира всички източници (слънце, мрежа, генератор, батерия),
 * под него са къщата и резервният изход, а най-долу на един ред са зарядните станции.
 * Уред на резервния изход получава линията си от резервния изход, никога през къщата.
 * Тип на картата: custom:bgpv-flow-card. Без настройки сама намира сензорите на контролера.
 *
 * Настройки (всички по желание):
 *   sun, grid, grid_on, generator, generator_on, house, backup: entity_id
 *   battery_power: entity_id (+ = разрежда), batteries: [{soc, name}]  — една или повече батерии
 *   grid_sign: 1 (+ = внос) или -1, battery_sign: 1 или -1
 *   chargers: [{power, soc, name, feed: house|backup}]
 *   today: {sun, house, import, export}
 */
(() => {
const VERSION = '0.1.0';
if (customElements.get('bgpv-flow-card')) return;

const W = 358;
const C = { sun: '#f5a524', grid: '#5b9cff', bat: '#3fbf7f', car: '#c49bff', gen: '#ff8a5c', txt: '#e8ecf1', dim: '#9aa6b2', line: '#4a5562', off: '#2c333c', node: '#232a32' };
const ICON = {
  sun: '<path d="M4 14 L6 6 H18 L20 14 Z"/><path d="M5 10 H19"/><path d="M10 6 L9.3 14"/><path d="M14 6 L14.7 14"/><path d="M12 14 V19"/><path d="M8 19 H16"/>',
  grid: '<path d="M12 3 L7 21"/><path d="M12 3 L17 21"/><path d="M6 8 H18"/><path d="M7.5 13 H16.5"/><path d="M8.5 8 L15.5 13"/><path d="M15.5 8 L8.5 13"/>',
  inv: '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="5" rx="1"/><path d="M9 16 H15"/>',
  gen: '<rect x="3" y="6" width="18" height="11" rx="2"/><path d="M6 6 V4 H10 V6"/><circle cx="7" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/><path d="M12.8 8.5 L10.5 12 H13.5 L11.2 15"/>',
  ups: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20 H15"/><path d="M12 16 V20"/><path d="M12.5 7 L10 10.5 H14 L11.5 14"/>',
  house: '<path d="M3 11 L12 4 L21 11"/><path d="M5 10 V20 H19 V10"/><path d="M10 20 V14 H14 V20"/>',
  car: '<rect x="4" y="3" width="10" height="18" rx="2"/><path d="M2 21 H16"/><path d="M9.8 7 L7.5 11 H10.5 L8.2 15"/><path d="M14 9 H16.5 Q18 9 18 10.5 V16 Q18 17.5 19.25 17.5 Q20.5 17.5 20.5 16 V8 L18.5 6"/>',
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fW = (w) => w == null || isNaN(w) ? '—' : Math.abs(w) < 1000 ? Math.round(Math.abs(w)) + ' W' : (Math.abs(w) / 1000).toFixed(1) + ' kW';

/* Права линия с ъгли, заоблени с r. */
function rpath(pts, r = 12) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i === pts.length - 1) { d += ` L${x} ${y}`; break; }
    const [px, py] = pts[i - 1], [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y), rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = x - (x - px) / l1 * rr, ay = y - (y - py) / l1 * rr, bx = x + (nx - x) / l2 * rr, by = y + (ny - y) / l2 * rr;
    d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
  }
  return d;
}

class BgpvFlowCard extends HTMLElement {
  setConfig(c) { this._cfg = c || {}; this._sig = null; }
  getCardSize() { return 8; }
  static getStubConfig() { return {}; }

  set hass(h) { this._hass = h; this._render(); }

  _has(id) { return !!(id && this._hass && this._hass.states[id]); }
  _num(id) { const s = id && this._hass.states[id]; if (!s) return null; const v = parseFloat(s.state); return isNaN(v) ? null : v; }
  _on(id) { const s = id && this._hass.states[id]; return s ? s.state === 'on' : null; }
  _pick(...ids) { return ids.find((i) => this._has(i)); }

  /* Какво има на този контролер: от настройките, иначе сама. */
  _setup() {
    const c = this._cfg, S = this._hass.states;
    const find = (re) => Object.keys(S).filter((k) => re.test(k));
    const chargers = c.chargers || find(/^sensor\..*charging_station_power$/).map((p, i) => ({ power: p, soc: this._pick('sensor.kola_battery'), name: 'Зарядна ' + (i + 1), feed: 'house' }));
    const batSoc = c.batteries || (this._pick('sensor.deye_battery', 'sensor.jk_bms_soc_percent') ? [{ soc: this._pick('sensor.deye_battery', 'sensor.jk_bms_soc_percent') }] : []);
    return {
      sun: c.sun || this._pick('sensor.deye_pv_power'),
      grid: c.grid || this._pick('sensor.deye_grid_power'),
      grid_on: c.grid_on || this._pick('binary_sensor.deye_grid'),
      gen: c.generator || this._pick('sensor.generator_power'),
      gen_on: c.generator_on || this._pick('binary_sensor.generator_running'),
      batP: c.battery_power || this._pick('sensor.deye_battery_power'),
      bats: batSoc,
      house: c.house || this._pick('sensor.deye_load_power'),
      backup: c.backup || null,
      gs: c.grid_sign || 1, bs: c.battery_sign || 1,
      chargers: chargers.filter((x) => this._has(x.power)).map((x, i) => ({ ...x, name: x.name || 'Зарядна ' + (i + 1), feed: x.feed === 'backup' ? 'backup' : 'house' })),
      today: c.today || { sun: this._pick('sensor.deye_today_production'), house: this._pick('sensor.deye_today_load_consumption'), import: this._pick('sensor.deye_today_energy_import'), export: this._pick('sensor.deye_today_energy_export') },
    };
  }

  _render() {
    if (!this._hass) return;
    const s = this._setup();
    const v = {
      sun: this._num(s.sun), grid: this._num(s.grid) == null ? null : this._num(s.grid) * s.gs, gridOn: this._on(s.grid_on),
      gen: this._num(s.gen), genOn: this._on(s.gen_on), bat: this._num(s.batP) == null ? null : this._num(s.batP) * s.bs,
      house: this._num(s.house), backup: this._num(s.backup),
    };
    if (s.chargers.some((x) => x.feed === 'backup') && !s.backup) s.backup = '_';
    const cars = s.chargers.map((x) => ({ ...x, p: this._num(x.power), soc: this._num(x.soc) }));
    if (s.backup === '_') v.backup = cars.filter((x) => x.feed === 'backup').reduce((a, x) => a + (x.p || 0), 0);
    const socs = s.bats.map((b) => this._num(b.soc)).filter((x) => x != null);
    const soc = socs.length ? socs.reduce((a, b) => a + b, 0) / socs.length : null;

    /* --- линиите и посоката на тока --- */
    const L = [];
    const flow = (key, pts, color, p, rev) => L.push({ key, d: rpath(pts), color, p, rev });
    if (s.sun) flow('sun', [[88, 44], [128, 44], [128, 116], [147, 116]], C.sun, v.sun, false);
    if (s.grid) flow('grid', [[270, 44], [230, 44], [230, 116], [211, 116]], C.grid, v.gridOn === false ? 0 : v.grid, v.grid < 0);
    if (s.batP || s.bats.length) flow('bat', [[147, 140], [128, 140], [128, 180], [116, 180]], C.bat, v.bat, v.bat > 0);
    if (s.gen) flow('gen', [[270, 204], [246, 204], [246, 140], [211, 140]], C.gen, v.genOn === false ? 0 : v.gen, false);
    flow('house', [[179, 160], [179, 300]], C.txt, v.house, false);
    if (s.backup) flow('ups', [[211, 154], [228, 154], [228, 324], [270, 324]], C.txt, v.backup, false);
    const hc = cars.filter((x) => x.feed === 'house'), bc = cars.filter((x) => x.feed === 'backup'), all = [...hc, ...bc];
    const step = W / Math.max(1, all.length), ns = Math.min(56, step - 14);
    all.forEach((x, i) => { x.cx = Math.round(step * (i + 0.5)); });
    hc.forEach((x, i) => flow('c' + i, [[165, 380], [165, 410], [x.cx, 410], [x.cx, 440]], C.car, x.p, false));
    bc.forEach((x, i) => flow('b' + i, [[326, 324], [350, 324], [350, 420], [x.cx, 420], [x.cx, 440]], C.car, x.p, false));
    const H = all.length ? 560 : 400;

    const live = (p) => p != null && Math.abs(p) >= 20;
    const dur = (p) => Math.max(0.8, 3.2 - Math.abs(p) / 1000 * 0.35).toFixed(1);
    const sig = JSON.stringify([H, L.map((l) => [l.key, live(l.p), l.rev, live(l.p) && dur(l.p)]), s.bats.length, v.gridOn, all.length, !!s.backup, !!s.gen]);

    if (sig !== this._sig) {
      this._sig = sig;
      const ico = (x, y, sz, k, col, sw = 1.7) => `<svg x="${x}" y="${y}" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
      const node = (x, y, sz, k, col, id, extra = '') => `<g class="n" data-e="${id || ''}"><rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="16" fill="${C.node}" ${extra}/>${ico(x + (sz - 30) / 2, y + (sz - 30) / 2, 30, k, col)}</g>`;
      const lab = (cx, y, idv, name, nameCol = C.dim) => `<text x="${cx}" y="${y}" text-anchor="middle" class="v" id="${idv}"></text><text x="${cx}" y="${y + 18}" text-anchor="middle" class="m" fill="${nameCol}" id="${idv}_n">${esc(name)}</text>`;
      let g = '';
      g += `<g fill="none" stroke-width="2" stroke-dasharray="6 5">` + L.map((l) => `<path d="${l.d}" stroke="${live(l.p) ? C.line : C.off}"/>`).join('') + `</g>`;
      g += L.filter((l) => live(l.p)).map((l) => `<circle r="5" fill="${l.color}"><animateMotion dur="${dur(l.p)}s" repeatCount="indefinite" path="${l.d}"${l.rev ? ' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : ''}/></circle>`).join('');
      if (s.grid && v.gridOn != null) g += v.gridOn
        ? `<circle cx="230" cy="80" r="10" fill="#1f9d55"/><path d="M224.5 80 L228.5 84 L235.5 76.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<circle cx="230" cy="80" r="10" fill="#c0392b"/><path d="M226 76 L234 84 M234 76 L226 84" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`;
      if (s.sun) g += node(32, 16, 56, 'sun', C.sun, s.sun) + lab(60, 94, 'sun', 'Слънце');
      if (s.grid) g += node(270, 16, 56, 'grid', C.grid, s.grid) + lab(298, 94, 'grid', 'Мрежа');
      g += `<text x="179" y="87" text-anchor="middle" class="m" fill="${C.dim}">Инвертор</text><g class="n"><rect x="148" y="97" width="62" height="62" rx="16" fill="${C.node}" stroke="${C.grid}" stroke-width="2"/>${ico(164, 113, 30, 'inv', C.txt)}</g>`;
      if (s.batP || s.bats.length) {
        const rows = s.bats.length > 1 ? s.bats.length : 0, bh = 82 + rows * 18 + (rows ? 6 : 0);
        g += `<g class="n" data-e="${s.batP || ''}"><rect x="12" y="150" width="104" height="${bh}" rx="16" fill="${C.node}"/>`
          + `<svg x="22" y="162" width="22" height="12" viewBox="0 0 30 16" fill="none"><rect x="1" y="1" width="25" height="14" rx="3" stroke="${C.bat}" stroke-width="2"/><rect id="bfill" x="4" y="4" width="15" height="8" rx="1" fill="${C.bat}"/><rect x="27" y="5" width="2.5" height="6" rx="1" fill="${C.bat}"/></svg>`
          + `<text x="50" y="175" class="big" fill="${C.bat}" id="soc"></text><text x="22" y="200" class="v" id="bat"></text><text x="22" y="219" class="m" fill="${C.dim}" id="bat_n"></text>`;
        for (let i = 0; i < rows; i++) {
          const y = 236 + i * 18;
          g += `<text x="22" y="${y + 4}" class="s" fill="${C.dim}">${esc(s.bats[i].name || 'Б' + (i + 1))}</text><rect x="42" y="${y - 3}" width="36" height="6" rx="3" fill="#2f3740"/><rect id="br${i}" x="42" y="${y - 3}" width="0" height="6" rx="3" fill="${C.bat}"/><text x="106" y="${y + 4}" text-anchor="end" class="s" fill="${C.txt}" id="bt${i}"></text>`;
        }
        g += `</g>`;
      }
      if (s.gen) g += node(270, 176, 56, 'gen', C.gen, s.gen) + lab(298, 254, 'gen', 'Генератор');
      g += `<g class="n" data-e="${s.house || ''}"><rect x="138" y="301" width="82" height="78" rx="18" fill="#262e37" stroke="${C.txt}" stroke-width="2"/>${ico(166, 310, 26, 'house', C.txt, 1.8)}<text x="179" y="353" text-anchor="middle" class="v" id="house"></text><text x="179" y="370" text-anchor="middle" class="s" fill="${C.dim}">Къща</text></g>`;
      if (s.backup) g += node(270, 296, 56, 'ups', C.txt, s.backup === '_' ? '' : s.backup) + lab(291, 374, 'ups', 'Резервен изход');
      all.forEach((x, i) => {
        g += `<g class="n" data-e="${x.power}"><rect x="${x.cx - ns / 2}" y="440" width="${ns}" height="${ns}" rx="16" fill="${C.node}"/>${ico(x.cx - 15, 440 + ns / 2 - 15, 30, 'car', C.car)}</g>`
          + `<text x="${x.cx}" y="${440 + ns + 20}" text-anchor="middle" class="v" id="cp${i}"></text><text x="${x.cx}" y="${440 + ns + 38}" text-anchor="middle" class="m" fill="${C.dim}">${esc(x.name)}</text><text x="${x.cx}" y="${440 + ns + 55}" text-anchor="middle" class="m" fill="${C.car}" id="cs${i}"></text>`;
      });
      const r = this.shadowRoot || this.attachShadow({ mode: 'open' });
      r.innerHTML = `<style>
        :host{display:block}
        ha-card{display:block;background:#1a1f25;border-radius:16px;overflow:hidden;color:${C.txt};font-family:Inter,system-ui,sans-serif}
        svg.k{display:block;width:100%;height:auto}
        .v{font-size:15px;font-weight:700;fill:${C.txt}} .m{font-size:13px} .s{font-size:12px} .big{font-size:20px;font-weight:700}
        .n[data-e]:not([data-e=""]){cursor:pointer}
        .t{padding:12px 16px 14px;border-top:1px solid #262c33;display:grid;gap:8px;font-size:14px}
        .t div{display:flex;justify-content:space-between}.t span{color:#c3ccd5}.t b{font-weight:600}
      </style><ha-card><svg class="k" viewBox="0 0 ${W} ${H}">${g}</svg><div class="t" id="today"></div></ha-card>`;
      r.querySelectorAll('.n[data-e]').forEach((el) => el.addEventListener('click', () => {
        const e = el.getAttribute('data-e'); if (!e) return;
        this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: e }, bubbles: true, composed: true }));
      }));
    }

    /* --- числата: сменят се на място, без да спира движението --- */
    const R = this.shadowRoot, set = (id, t, fill) => { const e = R.getElementById(id); if (e) { e.textContent = t; if (fill) e.setAttribute('fill', fill); } };
    set('sun', fW(v.sun));
    set('grid', fW(v.grid));
    set('grid_n', v.gridOn === false ? 'Няма ток' : v.grid < -20 ? 'Мрежа · износ' : 'Мрежа · внос', v.gridOn === false ? '#ff8a80' : '#4cd98a');
    set('gen', v.genOn === false || !live(v.gen) ? 'изключен' : fW(v.gen), v.genOn === false || !live(v.gen) ? C.dim : C.txt);
    set('soc', soc == null ? '—' : Math.round(soc) + '%');
    set('bat', v.bat == null ? '—' : (v.bat > 20 ? '−' : v.bat < -20 ? '+' : '') + fW(v.bat));
    set('bat_n', v.bat > 20 ? 'разрежда' : v.bat < -20 ? 'зарежда' : 'покой');
    const bf = R.getElementById('bfill'); if (bf && soc != null) bf.setAttribute('width', Math.max(1, 19 * soc / 100).toFixed(1));
    s.bats.forEach((b, i) => { const x = this._num(b.soc), e = R.getElementById('br' + i); if (e && x != null) e.setAttribute('width', (36 * x / 100).toFixed(1)); set('bt' + i, x == null ? '—' : Math.round(x) + '%'); });
    set('house', fW(v.house));
    set('ups', fW(v.backup));
    all.forEach((x, i) => { set('cp' + i, fW(x.p)); set('cs' + i, x.soc == null ? '' : Math.round(x.soc) + ' %'); });
    const t = s.today, kwh = (id) => { const x = this._num(id); return x == null ? null : x.toFixed(1) + ' kWh'; }, rows = [];
    if (kwh(t.sun)) rows.push(['Днес слънце', kwh(t.sun)]);
    if (kwh(t.house)) rows.push(['Днес къщата', kwh(t.house)]);
    if (kwh(t.import) || kwh(t.export)) rows.push(['Днес мрежа внос / износ', `${(this._num(t.import) ?? 0).toFixed(1)} / ${(this._num(t.export) ?? 0).toFixed(1)} kWh`]);
    const td = R.getElementById('today');
    if (td) { td.style.display = rows.length ? '' : 'none'; td.innerHTML = rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join(''); }
  }
}
customElements.define('bgpv-flow-card', BgpvFlowCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'bgpv-flow-card', name: 'BGPV обща карта', description: 'Инверторът събира източниците; къща, резервен изход и зарядни долу.' });
console.info('%c BGPV-FLOW-CARD %c ' + VERSION, 'background:#5b9cff;color:#fff', '');
})();
