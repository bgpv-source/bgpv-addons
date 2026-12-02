/* BGPV уреди: списък с уредите, програмата на всеки и правата на клиента.
 * Данните идват от модула „BGPV програми“ в контролера (bgpv_programi/list|set|edit|detect),
 * който сам проверява кой какво може. Тип на картата: custom:bgpv-devices-card */
(() => {
const VERSION = '0.1.0';
if (customElements.get('bgpv-devices-card')) return;
const I = {
  car: '<path d="M5 16h14M6 16l1.5-5h9L18 16M4 16v3h3v-2h10v2h3v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  ac: '<rect x="3" y="5" width="18" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 16c0 2 2 2 2 4M12 16c0 2 2 2 2 4M17 16c0 2-2 2-2 4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  boil: '<rect x="7" y="3" width="10" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 9c-2 2.5-2 4 0 5 2-1 2-2.5 0-5z" fill="currentColor"/>',
  plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  lamp: '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9V16h7v-2.1A6 6 0 0012 3z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  vac: '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  gen: '<rect x="3" y="7" width="18" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 9l-2 4h3l-2 4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  bat: '<rect x="4" y="6" width="15" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M21 10v4M7 9h6v6H7z" fill="currentColor"/>',
};
const COL = { battery: '#06b6d4', ev: '#8b5cf6', climate: '#38bdf8', boiler: '#f97316', vacuum: '#a3e635', plug: '#22c55e', fridge: '#22c55e', light: '#facc15', generator: '#a16207' };
const RIGHTS = [['hide', 'Скрит'], ['view', 'Само вижда'], ['control', 'Управлява']];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fW = (w) => w == null ? '' : Math.abs(w) < 1000 ? Math.round(w) + ' W' : (w / 1000).toFixed(1) + ' kW';

class BgpvDevicesCard extends HTMLElement {
  setConfig(c) { this._cfg = c || {}; }
  getCardSize() { return 6; }
  static getStubConfig() { return {}; }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) { this._init(); this._load(); }
  }
  connectedCallback() { if (this._hass && !this._t) this._timer(); }
  disconnectedCallback() { clearInterval(this._t); this._t = null; }
  _timer() { clearInterval(this._t); this._t = setInterval(() => { if (!document.hidden) this._load(); }, 5000); }
  _init() {
    this._open = null; this._busy = false; this._msg = '';
    const r = this.shadowRoot || this.attachShadow({ mode: 'open' });
    r.innerHTML = `<style>
      :host{display:block}
      ha-card{display:block;padding:6px 0 8px;overflow:hidden}
      .hd{display:flex;align-items:center;justify-content:space-between;padding:10px 16px 6px}
      .hd b{font-size:16px;color:var(--primary-text-color)}.hd span{font-size:12px;color:var(--secondary-text-color)}
      .guard{margin:4px 12px 6px;padding:8px 12px;border-radius:10px;background:rgba(239,68,68,.15);color:#fca5a5;font-size:13px}
      .row{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:10px;align-items:center;padding:9px 14px;cursor:pointer;border-top:1px solid var(--divider-color,#2a2e34)}
      .row.open{background:rgba(127,127,127,.08)}
      .ico{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;background:rgba(127,127,127,.16);color:var(--c)}
      .ico svg{width:22px;height:22px}
      .n{font-weight:600;font-size:15px;color:var(--primary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .s{font-size:13px;color:var(--secondary-text-color);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .p{text-align:right;font-size:14px;font-weight:600;white-space:nowrap;color:var(--primary-text-color)}
      .p small{display:block;font-weight:400;font-size:12px;color:#a78bfa}.row.ro .p small{color:var(--secondary-text-color)}
      .det{padding:4px 14px 14px 64px;display:grid;gap:7px}
      .lbl{font-size:13px;font-weight:600;color:var(--secondary-text-color);margin-top:4px}
      .prog{display:grid;grid-template-columns:20px minmax(0,1fr);gap:10px;padding:10px 12px;border:1.5px solid var(--divider-color,#3a3f46);border-radius:12px;background:transparent;text-align:left;font:inherit;color:var(--primary-text-color);cursor:pointer}
      .prog[aria-pressed=true]{border-color:#c8371e;background:rgba(200,55,30,.10)}
      .prog[disabled]{cursor:default;opacity:.7}
      .r{width:16px;height:16px;border-radius:50%;border:2px solid var(--secondary-text-color);margin-top:2px;box-sizing:border-box}
      .prog[aria-pressed=true] .r{border:5px solid #c8371e}
      .prog b{display:block;font-size:14px}.prog span{font-size:13px;color:var(--secondary-text-color)}
      .rights{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
      .rights button,.btn{font:inherit;font-size:13px;padding:9px 6px;border-radius:10px;border:1.5px solid var(--divider-color,#3a3f46);background:transparent;color:var(--primary-text-color);cursor:pointer;min-height:40px}
      .rights button[aria-pressed=true]{background:var(--primary-text-color);color:var(--card-background-color,#1a1d22);border-color:var(--primary-text-color)}
      .btn{display:block;margin:10px 14px 4px;width:calc(100% - 28px);border-style:dashed;color:var(--secondary-text-color)}
      .msg{font-size:13px;color:var(--secondary-text-color);padding:0 14px}.msg.err{color:#f87171}
    </style><ha-card><div id="b"></div></ha-card>`;
    this._b = r.getElementById('b');
    this._b.addEventListener('click', (e) => this._click(e));
    this._timer();
  }
  async _load() {
    try {
      this._d = await this._hass.callWS({ type: 'bgpv_programi/list' });
      this._err = '';
    } catch (e) { this._err = e.code === 'unknown_command' ? 'Модулът „BGPV програми“ още не е зареден.' : 'Няма връзка с контролера.'; }
    if (!this._busy) this._render();
  }
  _render() {
    const d = this._d;
    if (!d) { this._b.innerHTML = `<div class="hd"><b>${esc(this._cfg.title || 'Уреди')}</b></div><p class="msg">${esc(this._err || 'Зареждане…')}</p>`; return; }
    const admin = d.admin;
    let h = `<div class="hd"><b>${esc(this._cfg.title || (admin ? 'Всички уреди' : 'Моите уреди'))}</b><span>${esc(d.clock)}</span></div>`;
    if (d.guard) h += `<div class="guard">⚠ Пазач: ${esc(d.guard)}</div>`;
    if (this._err) h += `<p class="msg err">${esc(this._err)}</p>`;
    for (const x of d.devices) {
      const pr = x.programs.find((p) => p.id === x.program);
      const ro = !x.can_set;
      const open = this._open === x.id;
      h += `<div class="row${open ? ' open' : ''}${ro ? ' ro' : ''}" data-id="${esc(x.id)}">
        <div class="ico" style="--c:${COL[x.kind] || '#9aa0a6'}"><svg viewBox="0 0 24 24">${I[x.icon] || I.plug}</svg></div>
        <div><div class="n">${esc(x.name)}${admin && x.right === 'hide' ? ' · скрит' : ''}</div><div class="s">${esc(x.status)}</div></div>
        <div class="p">${esc(fW(x.power))}<small>${esc(pr ? pr.name : '')}${ro && !admin ? ' 🔒' : ''}</small></div></div>`;
      if (open) {
        h += `<div class="det"><div class="lbl">Програма${x.can_set ? '' : x.locked ? ' (заключена)' : ' (само вижда)'}</div>`;
        for (const p of x.programs)
          h += `<button class="prog" data-dev="${esc(x.id)}" data-p="${esc(p.id)}" aria-pressed="${p.id === x.program}" ${x.can_set ? '' : 'disabled'}><span class="r"></span><span><b>${esc(p.name)}</b>${p.text ? `<span>${esc(p.text)}</span>` : ''}</span></button>`;
        if (admin) {
          h += `<div class="lbl">Какво прави клиентът с този уред</div><div class="rights">${RIGHTS.map(([k, n]) => `<button data-dev="${esc(x.id)}" data-r="${k}" aria-pressed="${k === x.right}">${n}</button>`).join('')}</div>`;
        }
        if (this._msg) h += `<p class="msg${this._msgErr ? ' err' : ''}" style="padding:0">${esc(this._msg)}</p>`;
        h += '</div>';
      }
    }
    if (admin) h += `<button class="btn" data-detect="1">+ Търси нови уреди</button>`;
    if (admin && this._msg && !this._open) h += `<p class="msg">${esc(this._msg)}</p>`;
    this._b.innerHTML = h;
  }
  async _do(cmd, ok) {
    this._busy = true; this._msg = ''; this._msgErr = false;
    try { await this._hass.callWS(cmd); this._msg = ok || ''; }
    catch (e) { this._msg = e.message || String(e); this._msgErr = true; }
    this._busy = false;
    await this._load();
  }
  _click(e) {
    const p = e.target.closest('.prog'), r = e.target.closest('[data-r]'), row = e.target.closest('.row');
    if (p && !p.disabled) { this._do({ type: 'bgpv_programi/set', device: p.dataset.dev, program: p.dataset.p }); return; }
    if (r) { this._do({ type: 'bgpv_programi/edit', device: r.dataset.dev, right: r.dataset.r }); return; }
    if (e.target.closest('[data-detect]')) {
      this._busy = true;
      this._hass.callWS({ type: 'bgpv_programi/detect' }).then((x) => { this._msg = x.new.length ? `Добавени: ${x.new.length}` : 'Няма нови уреди.'; })
        .catch((er) => { this._msg = er.message; }).finally(() => { this._busy = false; this._load(); });
      return;
    }
    if (row) { this._open = this._open === row.dataset.id ? null : row.dataset.id; this._msg = ''; this._render(); }
  }
}
customElements.define('bgpv-devices-card', BgpvDevicesCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'bgpv-devices-card', name: 'BGPV уреди', description: 'Уредите, програмата на всеки и правата на клиента' });
console.info('BGPV уреди ' + VERSION);
})();
