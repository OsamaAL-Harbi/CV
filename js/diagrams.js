// Network topology and process (BPMN-style) diagrams for projects, drawn as inline SVG with no library
// (Mermaid and bpmn-js inject inline styles, which the site's Content-Security-Policy forbids, and weigh
// hundreds of KB). Used by the project dialog (js/modal.js) and by the static project pages
// (scripts/pages.mjs). Colours come from CSS classes (.dg-*, src/tailwind.css), so dark mode just works.
// No DOM: unit-tested under Node.
//
// Both diagrams are edited in admin as a few lines of text (project → «مخطط الشبكة» / «مسار العمل»):
//
//   Topology — a device per line:   id | type | label | command; command; …  | col,row (optional, col may be x.5)
//              a link per line:     id -- id | label        (types: router switch l3switch firewall server pc ap cloud printer)
//   Process  — a step per line:     id | type | label (AR) | label (EN)      (types: start task gateway end)
//              a flow per line:     id -> id | label (AR) | label (EN)       (no flow lines: steps follow in order)

export const NODE_TYPES = ['router', 'switch', 'l3switch', 'firewall', 'server', 'pc', 'ap', 'cloud', 'printer'];
export const STEP_TYPES = ['start', 'task', 'gateway', 'end'];

const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ID = /^[\w.-]{1,24}$/;
const lines = text => String(text || '').split(/\r?\n/).map((l, i) => ({ n: i + 1, l: l.trim() })).filter(x => x.l && !x.l.startsWith('#'));
const fail = (n, msg) => { throw new Error(`السطر ${n}: ${msg}`); };

// ─── Text ⇄ data ─────────────────────────────────────
export function parseTopology(text) {
    const nodes = [], links = [];
    for (const { n, l } of lines(text)) {
        const link = l.match(/^([\w.-]+)\s*(--|==)\s*([\w.-]+)\s*(?:\|\s*(.*))?$/);
        if (link) { links.push({ from: link[1], to: link[3], label: (link[4] || '').trim(), ...(link[2] === '==' ? { bundle: true } : {}) }); continue; }
        const [id, type, label = '', cli = '', pos = ''] = l.split('|').map(s => s.trim());
        if (!ID.test(id || '')) fail(n, `اسم الجهاز «${id}» يكون حروفاً إنجليزية وأرقاماً فقط، مثل R1 أو SW-1`);
        if (!NODE_TYPES.includes(type)) fail(n, `النوع «${type || ''}» غير معروف. الأنواع: ${NODE_TYPES.join(', ')}`);
        if (nodes.some(x => x.id === id)) fail(n, `الجهاز ${id} مكرر`);
        const node = { id, type, label, cli: cli.split(';').map(s => s.trim()).filter(Boolean) };
        const m = pos.match(/^(\d{1,2}(?:\.5)?)\s*,\s*(\d{1,2})$/);
        if (pos && !m) fail(n, 'الموضع يكتب عمود,صف مثل 1,0 (والعمود يقبل نصفاً مثل 1.5,0)');
        if (m) { node.col = Number(m[1]); node.row = Number(m[2]); }
        nodes.push(node);
    }
    const ids = new Set(nodes.map(x => x.id));
    links.forEach(k => { [k.from, k.to].forEach(id => { if (!ids.has(id)) throw new Error(`الرابط ${k.from} -- ${k.to}: لا يوجد جهاز باسم ${id}`); }); });
    return nodes.length ? { nodes, links } : null;
}

export function serializeTopology(topo) {
    if (!topo?.nodes?.length) return '';
    return [
        ...topo.nodes.map(x => [x.id, x.type, x.label || '', (x.cli || []).join('; '), Number.isFinite(x.col) ? `${x.col},${x.row}` : ''].join(' | ').replace(/( \| )+$/, '')),
        ...(topo.links || []).map(k => `${k.from} ${k.bundle ? '==' : '--'} ${k.to}${k.label ? ` | ${k.label}` : ''}`)
    ].join('\n');
}

export function parseProcess(text) {
    const steps = [], flows = [];
    for (const { n, l } of lines(text)) {
        const flow = l.match(/^([\w.-]+)\s*->\s*([\w.-]+)\s*(?:\|\s*(.*))?$/);
        if (flow) {
            const [ar = '', en = ''] = (flow[3] || '').split('|').map(s => s.trim());
            flows.push({ from: flow[1], to: flow[2], ...(ar || en ? { label: { ar, en } } : {}) });
            continue;
        }
        const [id, type, ar = '', en = ''] = l.split('|').map(s => s.trim());
        if (!ID.test(id || '')) fail(n, `اسم الخطوة «${id}» يكون حروفاً إنجليزية وأرقاماً فقط، مثل s1`);
        if (!STEP_TYPES.includes(type)) fail(n, `النوع «${type || ''}» غير معروف. الأنواع: ${STEP_TYPES.join(', ')}`);
        if (steps.some(x => x.id === id)) fail(n, `الخطوة ${id} مكررة`);
        steps.push({ id, type, label: { ar, en } });
    }
    const ids = new Set(steps.map(x => x.id));
    flows.forEach(f => { [f.from, f.to].forEach(id => { if (!ids.has(id)) throw new Error(`المسار ${f.from} -> ${f.to}: لا توجد خطوة باسم ${id}`); }); });
    return steps.length ? { steps, ...(flows.length ? { flows } : {}) } : null;
}

export function serializeProcess(proc) {
    if (!proc?.steps?.length) return '';
    return [
        ...proc.steps.map(s => [s.id, s.type, s.label?.ar || '', s.label?.en || ''].join(' | ').replace(/( \| )+$/, '')),
        ...(proc.flows || []).map(f => `${f.from} -> ${f.to}${f.label?.ar || f.label?.en ? ` | ${f.label?.ar || ''} | ${f.label?.en || ''}` : ''}`)
    ].join('\n');
}

// ─── Drawing ─────────────────────────────────────────
// Splits a label into lines of about `max` characters (whole words), at most `rows` lines
function wrap(text, max = 16, rows = 3) {
    const out = [];
    let line = '';
    for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
        if (line && (line + ' ' + word).length > max) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
    }
    if (line) out.push(line);
    if (out.length > rows) { out.length = rows; out[rows - 1] = `${out[rows - 1].slice(0, max - 1)}…`; }
    return out;
}
const tspans = (parts, x, y, lh = 14) => parts.map((p, i) => `<tspan x="${x}" y="${(y + (i - (parts.length - 1) / 2) * lh).toFixed(1)}">${esc(p)}</tspan>`).join('');

// Device glyphs, centred on 0,0, about 52×36
const GLYPH = {
    router:   '<ellipse cx="0" cy="0" rx="24" ry="16" class="dg-shape"/><path d="M-12 -4h10l-3-3M12 4H2l3 3M-4 8l-3 3M4 -8l3-3" class="dg-glyph"/>',
    switch:   '<rect x="-26" y="-14" width="52" height="28" rx="5" class="dg-shape"/><path d="M-14 -5h24l-4-3M14 5h-24l4 3" class="dg-glyph"/>',
    l3switch: '<rect x="-26" y="-16" width="52" height="32" rx="5" class="dg-shape"/><path d="M-14 -6h24l-4-3M14 6h-24l4 3" class="dg-glyph"/><text x="0" y="3" class="dg-mini">L3</text>',
    firewall: '<rect x="-24" y="-16" width="48" height="32" rx="3" class="dg-shape"/><path d="M-24 -5h48M-24 6h48M-8 -16v11M8 -5v11M-8 6v10M16 -16v11M-16 -5v11" class="dg-glyph"/>',
    server:   '<rect x="-16" y="-20" width="32" height="40" rx="3" class="dg-shape"/><path d="M-10 -10h20M-10 0h20M-10 10h20" class="dg-glyph"/>',
    pc:       '<rect x="-22" y="-18" width="44" height="28" rx="3" class="dg-shape"/><path d="M-8 18h16M0 10v8" class="dg-glyph"/>',
    printer:  '<rect x="-22" y="-8" width="44" height="22" rx="3" class="dg-shape"/><path d="M-12 -8v-10h24v10M-12 8h24" class="dg-glyph"/>',
    ap:       '<rect x="-18" y="2" width="36" height="14" rx="4" class="dg-shape"/><path d="M-12 -4a17 17 0 0 1 24 0M-7 0a9 9 0 0 1 14 0" class="dg-glyph"/>',
    cloud:    '<path d="M-20 12a10 10 0 0 1 0-20a14 14 0 0 1 26-4a11 11 0 0 1 14 12a8 8 0 0 1-2 12z" class="dg-shape"/>'
};

const CELL_W = 160, CELL_H = 150, PAD = 40;

// Rows from the links when positions are not given: breadth-first from the first device
function layout(topo) {
    const nodes = topo.nodes.map(n => ({ ...n }));
    if (!nodes.every(n => Number.isFinite(n.col) && Number.isFinite(n.row))) {
        const byId = Object.fromEntries(nodes.map(n => [n.id, n]));
        const next = id => (topo.links || []).flatMap(k => (k.from === id ? [k.to] : k.to === id ? [k.from] : []));
        const rows = [];
        const seen = new Set();
        for (const start of nodes) {
            if (seen.has(start.id)) continue;
            let layer = [start.id];
            seen.add(start.id);
            let depth = rows.length ? rows.length : 0;
            while (layer.length) {
                (rows[depth] ||= []).push(...layer);
                const nextLayer = [];
                layer.forEach(id => next(id).forEach(n => { if (!seen.has(n)) { seen.add(n); nextLayer.push(n); } }));
                layer = nextLayer;
                depth++;
            }
        }
        const widest = Math.max(...rows.map(r => r.length));
        rows.forEach((ids, row) => ids.forEach((id, i) => { byId[id].row = row; byId[id].col = (widest - ids.length) / 2 + i; }));
    }
    return nodes;
}

export function topologySvg(topo, { title = '' } = {}) {
    if (!topo?.nodes?.length) return '';
    const nodes = layout(topo);
    const cols = Math.max(...nodes.map(n => n.col)) + 1, rows = Math.max(...nodes.map(n => n.row)) + 1;
    const W = Math.round(cols * CELL_W + PAD), H = Math.round(rows * CELL_H + PAD / 2);
    const at = Object.fromEntries(nodes.map(n => [n.id, { x: PAD / 2 + n.col * CELL_W + CELL_W / 2, y: PAD / 2 + n.row * CELL_H + 34 }]));
    const pairs = {};
    const links = (topo.links || []).map(k => {
        const a = at[k.from], b = at[k.to];
        const key = [k.from, k.to].sort().join('|');
        const i = (pairs[key] = (pairs[key] ?? -1) + 1);
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const off = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7 : 0;           // parallel links side by side
        const ox = -(b.y - a.y) / len * off, oy = (b.x - a.x) / len * off;
        const line = `<line x1="${(a.x + ox).toFixed(1)}" y1="${(a.y + oy).toFixed(1)}" x2="${(b.x + ox).toFixed(1)}" y2="${(b.y + oy).toFixed(1)}" class="dg-link${k.bundle ? ' dg-link--bundle' : ''}"/>`;
        const mx = (a.x + b.x) / 2 + ox, my = (a.y + b.y) / 2 + oy;
        // Beside a vertical link, above any other, at the free middle of the link
        const upright = Math.abs(b.x - a.x) < Math.abs(b.y - a.y) / 3;
        const label = k.label ? `<text x="${(mx + (upright ? 8 : 0)).toFixed(1)}" y="${(my + (upright ? 4 : -6)).toFixed(1)}" class="dg-link-label${upright ? ' dg-link-label--side' : ''}">${esc(k.label)}</text>` : '';
        return line + label;
    }).join('');
    const devices = nodes.map(n => {
        const { x, y } = at[n.id];
        const sub = String(n.label || '').replace(new RegExp(`^${n.id.replace(/[\\^$.*+?()[\]{}|\/-]/g, '\\$&')}\\s*[·:—-]\\s*`), '');   // "R1 · Core" → "Core" under the name R1
        const name = wrap(sub, 18, 2);
        return `<g class="dg-node${n.cli?.length ? ' dg-node--cli' : ''}" data-node="${esc(n.id)}"${n.cli?.length ? ` tabindex="0" role="button" aria-label="${esc(`${n.label || n.id}: CLI`)}"` : ''} transform="translate(${x} ${y})">
            <title>${esc(n.label || n.id)}</title><rect x="-46" y="-26" width="92" height="${n.label && n.label !== n.id ? 96 : 72}" class="dg-hit"/>${GLYPH[n.type] || GLYPH.pc}
            <text x="0" y="38" class="dg-name">${esc(n.id)}</text>${sub && sub !== n.id ? `<text class="dg-sub">${tspans(name, 0, 58, 12)}</text>` : ''}
        </g>`;
    }).join('');
    return `<svg class="dg dg-topology" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" direction="ltr" xmlns="http://www.w3.org/2000/svg">${links}${devices}</svg>`;
}

export function processSvg(proc, { lang = 'ar', title = '' } = {}) {
    if (!proc?.steps?.length) return '';
    const label = v => (v?.[lang] || v?.ar || v?.en || '');
    const steps = proc.steps;
    const flows = proc.flows?.length ? proc.flows : steps.slice(1).map((s, i) => ({ from: steps[i].id, to: s.id }));
    const STEP = 150, Y = 110, H = 230;
    const W = steps.length * STEP + 20;
    const rtl = lang === 'ar';
    const col = Object.fromEntries(steps.map((s, i) => [s.id, i]));
    const X = i => { const x = 10 + i * STEP + STEP / 2; return rtl ? W - x : x; };
    const half = s => (s.type === 'task' ? 58 : s.type === 'gateway' ? 26 : 18);

    const arrows = flows.map(f => {
        const a = steps[col[f.from]], b = steps[col[f.to]];
        const ia = col[f.from], ib = col[f.to];
        const dir = (X(ib) > X(ia)) ? 1 : -1;
        let d, lx, ly;
        if (ib === ia + 1) {                                                     // next step: straight line
            const x1 = X(ia) + dir * half(a), x2 = X(ib) - dir * (half(b) + 2);
            d = `M${x1} ${Y}H${x2}`; lx = (x1 + x2) / 2; ly = Y - 8;
        } else {                                                                  // forward skip above, loop back below
            const back = ib < ia;
            const yy = back ? Y + 78 : Y - 78;
            const y1 = back ? Y + (a.type === 'task' ? 28 : half(a)) : Y - (a.type === 'task' ? 28 : half(a));
            const y2 = back ? Y + (b.type === 'task' ? 30 : half(b) + 2) : Y - (b.type === 'task' ? 30 : half(b) + 2);
            d = `M${X(ia)} ${y1}V${yy}H${X(ib)}V${y2}`; lx = (X(ia) + X(ib)) / 2; ly = yy + (back ? 14 : -6);
        }
        const text = label(f.label);
        return `<path d="${d}" class="dg-flow" marker-end="url(#dg-arrow-${lang})"/>${text ? `<text x="${lx}" y="${ly}" class="dg-flow-label">${esc(text)}</text>` : ''}`;
    }).join('');

    const shapes = steps.map((s, i) => {
        const x = X(i), name = wrap(label(s.label), 15, 3);
        const text = `<text class="dg-step-text">${tspans(name, x, Y + 4, 14)}</text>`;
        if (s.type === 'start' || s.type === 'end') {
            return `<g class="dg-step dg-step--${s.type}"><circle cx="${x}" cy="${Y}" r="18" class="dg-event"/><text class="dg-step-text">${tspans(name, x, Y + 44, 13)}</text></g>`;
        }
        if (s.type === 'gateway') {
            return `<g class="dg-step dg-step--gateway"><path d="M${x} ${Y - 26}L${x + 26} ${Y}L${x} ${Y + 26}L${x - 26} ${Y}Z" class="dg-gateway"/><path d="M${x - 8} ${Y - 8}l16 16M${x + 8} ${Y - 8}l-16 16" class="dg-glyph"/><text class="dg-step-text">${tspans(name, x, Y - 52, 13)}</text></g>`;
        }
        return `<g class="dg-step dg-step--task"><rect x="${x - 58}" y="${Y - 28}" width="116" height="56" rx="10" class="dg-task"/>${text}</g>`;
    }).join('');

    return `<svg class="dg dg-process" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}" xmlns="http://www.w3.org/2000/svg"${rtl ? ' direction="rtl"' : ''}>
        <defs><marker id="dg-arrow-${lang}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="dg-arrowhead"/></marker></defs>${arrows}${shapes}</svg>`;
}

// The process as an ordered list, for screen readers and for pages without the drawing
export function processSteps(proc, lang = 'ar') {
    return (proc?.steps || []).map(s => s.label?.[lang] || s.label?.ar || s.label?.en || '').filter(Boolean);
}
