// The terminal under a lab diagram (js/cli-sim.js does the work): loaded the first time a device is opened.
// Output is written with textContent only; ↑/↓ recall earlier commands, Tab completes a unique command.
import { state } from './state.js';
import { track } from './utils.js';
import { ui } from './i18n.js';
import { deviceCommands, runCli } from './cli-sim.js';

const MAX_LINES = 400;
let current = null;            // { node, outputs }
const history = [];
let back = 0;                  // position in history while pressing ↑/↓

const $ = id => document.getElementById(id);

function print(text, cls = '') {
    const screen = $('cli-screen');
    if (!screen) return;
    const line = document.createElement('div');
    if (cls) line.className = cls;
    if (cls === 'dg-term__note') line.dir = 'auto';   // the hints are in the page language, Arabic included
    line.textContent = text;
    screen.appendChild(line);
    while (screen.childElementCount > MAX_LINES) screen.firstElementChild.remove();
    screen.scrollTop = screen.scrollHeight;
}

let bound = false;
export function openTerminal(node, outputs) {
    current = { node, outputs };
    if (!bound) {
        bound = true;
        $('cli-input')?.addEventListener('keydown', terminalKey);   // Enter is handled in js/actions.js (submit)
    }
    $('cli-prompt').textContent = `${node.id}#`;
    const screen = $('cli-screen');
    screen.replaceChildren();
    print(`${node.id}${node.label && node.label !== node.id ? ` — ${node.label}` : ''}`, 'dg-term__note');
    print(ui('cli_hint'), 'dg-term__note');
    back = 0;
}

export function runTerminal() {
    const input = $('cli-input');
    if (!current || !input) return;
    const typed = input.value;
    input.value = '';
    if (!typed.trim()) return;
    history.push(typed);
    back = 0;
    print(`${current.node.id}# ${typed.trim()}`, 'dg-term__cmd');
    const res = runCli(typed, current.node, current.outputs);
    if (res.clear) { $('cli-screen').replaceChildren(); return; }
    res.lines.forEach(l => print(l));
    if (res.message) print(ui(res.message.key), 'dg-term__note');
    if (!state.isAdmin && res.command) track('cli_command', { device: current.node.id, command: res.command });
}

export function terminalKey(e) {
    const input = e.target;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (!history.length) return;
        e.preventDefault();
        back = Math.max(0, Math.min(history.length, back + (e.key === 'ArrowUp' ? 1 : -1)));
        input.value = back ? history[history.length - back] : '';
    } else if (e.key === 'Tab' && current && input.value.trim()) {
        const typed = input.value.trim().toLowerCase();
        const hits = deviceCommands(current.node, current.outputs).filter(c => c.toLowerCase().startsWith(typed));
        if (hits.length === 1) { e.preventDefault(); input.value = hits[0]; }
    }
}
