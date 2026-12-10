// "Network tools" section: subnet calculator and VLSM planner (js/subnet.js), loaded on first use.
// Everything is calculated in the browser; nothing is sent or stored.
import { subnetInfo, vlsm } from './subnet.js';
import { escapeHTML, track } from './utils.js';
import { ui } from './i18n.js';
import { state } from './state.js';

const fill = (key, values = {}) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), ui(key));
const num = n => Number(n).toLocaleString(state.currentLang === 'ar' ? 'ar-u-nu-latn' : 'en');
const ip = v => `<span dir="ltr" class="font-mono">${escapeHTML(v)}</span>`;
const errorHtml = err => `<p class="text-sm font-bold text-red-600 dark:text-red-400" role="alert">${escapeHTML(err?.code ? fill(err.code, { line: err.line, name: err.name }) : String(err))}</p>`;

const last = {};   // the last inputs, to redraw the results in the other language

function subnetHtml(r) {
    const rows = [
        ['net_network', ip(r.cidr)],
        ['net_broadcast', r.broadcast ? ip(r.broadcast) : escapeHTML(ui(r.prefix === 32 ? 'net_host' : 'net_p2p'))],
        ['net_range', `<span dir="ltr" class="font-mono">${escapeHTML(r.first)} – ${escapeHTML(r.last)}</span>`],
        ['net_usable', num(r.usable)],
        ['net_total', num(r.total)],
        ['net_mask', `${ip(r.mask)} <span class="text-gray-400" dir="ltr">/${r.prefix}</span>`],
        ['net_wildcard', ip(r.wildcard)],
        ['net_binary', `<span dir="ltr" class="font-mono text-[11px]">${r.maskBinary.split('.').map(escapeHTML).join('.<wbr>')}</span>`],
        ['net_class', escapeHTML(r.cls)],
        ['net_scope', escapeHTML(ui(`net_scope_${r.scope}`))]
    ];
    return `<dl class="net-result">${rows.map(([k, v]) => `<div><dt>${escapeHTML(ui(k))}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

function vlsmHtml(r) {
    const head = ['net_col_name', 'net_col_hosts', 'net_col_subnet', 'net_col_range', 'net_col_spare'].map(k => `<th scope="col">${escapeHTML(ui(k))}</th>`).join('');
    const rows = r.subnets.map(s => `<tr><th scope="row">${escapeHTML(s.name)}</th><td>${num(s.hosts)}</td><td>${ip(s.cidr)}<br><span class="text-[11px] text-gray-500" dir="ltr">${escapeHTML(s.mask)}</span></td><td>${ip(s.first)}<br>${ip(s.last)}</td><td>${num(s.spare)}</td></tr>`).join('');
    return `<div class="overflow-x-auto"><table class="net-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>
        <p class="text-xs text-gray-500 dark:text-gray-400 mt-3">${escapeHTML(fill('net_vlsm_summary', { used: num(r.used), total: num(r.base.total), free: num(r.free) }))}</p>`;
}

function show(kind) {
    const out = document.getElementById(`${kind}-result`);
    if (!out || last[kind] === undefined) return;
    try {
        out.innerHTML = kind === 'subnet' ? subnetHtml(subnetInfo(last.subnet)) : vlsmHtml(vlsm(last.vlsm.base, last.vlsm.needs));
    } catch (err) {
        out.innerHTML = errorHtml(err);
    }
    out.classList.remove('hidden');
}

export function runTool(kind) {
    if (kind === 'subnet') last.subnet = document.getElementById('subnet-input').value;
    else if (kind === 'vlsm') last.vlsm = { base: document.getElementById('vlsm-base').value, needs: document.getElementById('vlsm-needs').value };
    else return;
    show(kind);
    if (!state.isAdmin) track('net_tool', { tool: kind });
}

window.addEventListener('langchange', () => { show('subnet'); show('vlsm'); });
