// IPv4 subnet and VLSM calculator (the "Network tools" section). Pure functions, no DOM: unit-tested under Node.
// Errors are thrown as Error objects whose .code is a key of the UI strings (js/strings.js → net_err_*).

const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });

export function ipToInt(text) {
    const parts = String(text).trim().split('.');
    if (parts.length !== 4 || !parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255)) throw fail('net_err_ip');
    return parts.reduce((n, p) => n * 256 + Number(p), 0);
}

export const intToIp = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const maskOf = prefix => (prefix === 0 ? 0 : (0xFFFFFFFF << (32 - prefix)) >>> 0);
const binary = n => intToIp(n).split('.').map(o => Number(o).toString(2).padStart(8, '0')).join('.');

// "255.255.255.192" → 26; a mask with holes (255.0.255.0) is refused
function prefixOfMask(text) {
    const m = ipToInt(text);
    const prefix = 32 - Math.log2((~m >>> 0) + 1);
    if (!Number.isInteger(prefix)) throw fail('net_err_mask');
    return prefix;
}

// "192.168.1.10/26", "192.168.1.10 /26", "192.168.1.10 255.255.255.192", "192.168.1.10/255.255.255.192"
export function parseCidr(text) {
    const m = String(text || '').trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\s*(?:\/\s*|\s+)(\d{1,2}|\d{1,3}(?:\.\d{1,3}){3})$/);
    if (!m) throw fail('net_err_format');
    const ip = ipToInt(m[1]);
    const prefix = m[2].includes('.') ? prefixOfMask(m[2]) : Number(m[2]);
    if (prefix > 32) throw fail('net_err_prefix');
    return { ip, prefix };
}

function ipClass(ip) {
    const first = ip >>> 24;
    return first < 128 ? 'A' : first < 192 ? 'B' : first < 224 ? 'C' : first < 240 ? 'D' : 'E';
}

const inRange = (ip, base, prefix) => ((ip & maskOf(prefix)) >>> 0) === base;
function scope(ip) {
    if (inRange(ip, ipToInt('10.0.0.0'), 8) || inRange(ip, ipToInt('172.16.0.0'), 12) || inRange(ip, ipToInt('192.168.0.0'), 16)) return 'private';
    if (inRange(ip, ipToInt('127.0.0.0'), 8)) return 'loopback';
    if (inRange(ip, ipToInt('169.254.0.0'), 16)) return 'link-local';
    if (inRange(ip, ipToInt('100.64.0.0'), 10)) return 'cgnat';
    if ((ip >>> 28) === 14) return 'multicast';
    return 'public';
}

export function subnetInfo(text) {
    const { ip, prefix } = parseCidr(text);
    const mask = maskOf(prefix);
    const network = (ip & mask) >>> 0;
    const size = 2 ** (32 - prefix);
    const broadcast = network + size - 1;
    // /31 (point-to-point, RFC 3021) and /32 (one host) have no network or broadcast address to reserve
    const usable = prefix >= 31 ? size : size - 2;
    const first = prefix >= 31 ? network : network + 1;
    const last = prefix >= 31 ? broadcast : broadcast - 1;
    return {
        ip: intToIp(ip), prefix, cidr: `${intToIp(network)}/${prefix}`,
        mask: intToIp(mask), wildcard: intToIp(~mask >>> 0), maskBinary: binary(mask),
        network: intToIp(network), broadcast: prefix >= 31 ? null : intToIp(broadcast),
        first: intToIp(first), last: intToIp(last), total: size, usable,
        cls: ipClass(ip), scope: scope(ip)
    };
}

// The smallest prefix that holds `hosts` usable addresses, keeping the network and broadcast addresses
// (a 2-host WAN link gets the usual /30, as in CCNA; /31 point-to-point can still be checked in the calculator)
export function prefixForHosts(hosts) {
    if (!Number.isInteger(hosts) || hosts < 1 || hosts > 2 ** 31) throw fail('net_err_hosts');
    return 32 - Math.ceil(Math.log2(hosts + 2));
}

// Lines of "name: hosts" (or "name hosts", or just a number), at most 64
export function parseNeeds(text) {
    const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw fail('net_err_needs');
    if (lines.length > 64) throw fail('net_err_many');
    return lines.map((line, i) => {
        const m = line.match(/^(?:(.{1,40}?)\s*[:،,\s]\s*)?(\d{1,8})$/);
        if (!m) throw fail('net_err_line', { line: i + 1 });
        return { name: (m[1] || '').trim() || `LAN ${i + 1}`, hosts: Number(m[2]) };
    });
}

// Largest subnet first, each one starting where the previous ended (aligned to its own size)
export function vlsm(baseText, needsText) {
    const base = subnetInfo(baseText);
    const start = ipToInt(base.network);
    const end = start + base.total;            // first address after the block
    const needs = parseNeeds(needsText).map((n, i) => ({ ...n, order: i })).sort((a, b) => b.hosts - a.hosts || a.order - b.order);
    let next = start;
    const subnets = needs.map(n => {
        const prefix = prefixForHosts(n.hosts);
        const size = 2 ** (32 - prefix);
        const network = Math.ceil(next / size) * size;
        if (prefix < base.prefix || network + size > end) throw fail('net_err_space', { name: n.name });
        next = network + size;
        const info = subnetInfo(`${intToIp(network)}/${prefix}`);
        return { name: n.name, hosts: n.hosts, ...info, spare: info.usable - n.hosts };
    });
    const used = next - start;
    return { base, subnets, used, free: base.total - used };
}
