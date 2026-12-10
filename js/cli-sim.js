// A small Cisco IOS terminal for the lab diagrams: the visitor picks a device and types its commands, and sees
// the output the owner pasted from the real lab (Packet Tracer, GNS3…). Nothing is simulated or invented: a
// command with no saved output says so. IOS abbreviations work (sh ip ro → show ip route). No DOM: unit-tested.
//
// Saved outputs (data.json → projects[].cliOutputs) are written in admin as the lab printed them:
//   R1# show ip route
//   <output lines>
//   R2# show ip ospf neighbor
//   <output lines>

export const MAX_OUTPUTS = 30000;        // characters per project
const HEADER = /^([A-Za-z][\w.-]{0,30})#\s*(\S.{0,119})$/;
const norm = cmd => String(cmd).trim().replace(/\s+/g, ' ').toLowerCase();

export function parseCliOutputs(text) {
    const src = String(text || '').replace(/\r\n?/g, '\n');
    if (!src.trim()) return null;
    if (src.length > MAX_OUTPUTS) throw new Error(`النص أطول من ${MAX_OUTPUTS} حرف`);
    const out = {};
    let current = null;
    src.split('\n').forEach((line, i) => {
        const m = line.match(HEADER);
        if (m) {
            current = { device: m[1], command: m[2].trim().replace(/\s+/g, ' ') };
            out[current.device] ||= {};
            out[current.device][current.command] = [];
        } else if (current) {
            out[current.device][current.command].push(line.replace(/\s+$/, ''));
        } else if (line.trim()) {
            throw new Error(`السطر ${i + 1}: ابدأ بسطر الأمر مثل «R1# show ip route» ثم المخرجات تحته`);
        }
    });
    for (const device of Object.values(out)) {
        for (const [cmd, lines] of Object.entries(device)) {
            while (lines.length && !lines.at(-1).trim()) lines.pop();
            device[cmd] = lines.join('\n');
        }
    }
    return out;
}

export function serializeCliOutputs(outputs) {
    if (!outputs) return '';
    return Object.entries(outputs).flatMap(([device, cmds]) => Object.entries(cmds).map(([cmd, text]) => `${device}# ${cmd}\n${text}`)).join('\n');
}

// The commands a device answers to: the ones listed on the diagram, then the ones with saved output
export function deviceCommands(node, outputs) {
    const saved = Object.keys(outputs?.[node?.id] || {});
    const seen = new Set();
    return [...(node?.cli || []), ...saved].filter(c => { const k = norm(c); if (seen.has(k)) return false; seen.add(k); return true; });
}

// "sh ip ro" → "show ip route": every word a prefix of the command's word, same number of words
export function resolveCommand(input, commands) {
    const words = norm(input).split(' ');
    const exact = commands.find(c => norm(c) === words.join(' '));
    if (exact) return { command: exact };
    const hits = commands.filter(c => {
        const parts = norm(c).split(' ');
        return parts.length === words.length && parts.every((p, i) => p.startsWith(words[i]));
    });
    if (hits.length === 1) return { command: hits[0] };
    return hits.length ? { ambiguous: hits } : {};
}

// One command typed at the prompt → { lines, clear } ; messages are { key, ... } for the page's language
export function runCli(input, node, outputs) {
    const text = norm(input);
    if (!text) return { lines: [] };
    if (text === 'clear' || text === 'cls') return { lines: [], clear: true };
    const commands = deviceCommands(node, outputs);
    if (text === '?' || text === 'help') return { lines: commands.length ? commands : [], message: commands.length ? null : { key: 'cli_none' } };
    const { command, ambiguous } = resolveCommand(text, commands);
    if (ambiguous) return { lines: [`% Ambiguous command: "${input.trim()}"`, ...ambiguous.map(c => `  ${c}`)] };
    if (!command) return { lines: [`% Invalid input detected: "${input.trim()}"`], message: { key: 'cli_unknown' } };
    const saved = Object.entries(outputs?.[node.id] || {}).find(([c]) => norm(c) === norm(command));
    return saved ? { command, lines: saved[1] ? saved[1].split('\n') : [] } : { command, lines: [], message: { key: 'cli_no_output' } };
}
