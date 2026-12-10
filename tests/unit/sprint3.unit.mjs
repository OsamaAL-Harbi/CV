// Sprint 3: lab terminal (saved outputs, IOS abbreviations), speculation rules allowed by hash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseCliOutputs, serializeCliOutputs, resolveCommand, runCli, deviceCommands } from '../../js/cli-sim.js';
import { applySpeculationRules, SPECULATION_RULES } from '../../scripts/assemble-site.mjs';

const OUT = `R1# show ip route
Codes: C - connected, O - OSPF
O    10.0.2.0/24 [110/2] via 10.0.12.2

R1# show ip ospf neighbor
Neighbor ID     Pri   State
2.2.2.2           1   FULL/DR
SW1# show vlan brief
10   SALES   active`;
const R1 = { id: 'R1', label: 'Core', cli: ['show ip route', 'show ip ospf neighbor', 'show ip protocols'] };

test('saved outputs: parsed per device and command, round-trip, mistakes name the line', () => {
    const o = parseCliOutputs(OUT);
    assert.deepEqual(Object.keys(o), ['R1', 'SW1']);
    assert.equal(o.R1['show ip route'], 'Codes: C - connected, O - OSPF\nO    10.0.2.0/24 [110/2] via 10.0.12.2');   // trailing blank line dropped
    assert.deepEqual(parseCliOutputs(serializeCliOutputs(o)), o);
    assert.equal(parseCliOutputs('  \n'), null);
    assert.throws(() => parseCliOutputs('output before any command'), /السطر 1/);
    assert.throws(() => parseCliOutputs(`R1# show run\n${'x'.repeat(30001)}`), /أطول/);
});

test('terminal: abbreviations, ?, unknown, ambiguous, no saved output, clear', () => {
    const o = parseCliOutputs(OUT);
    assert.deepEqual(deviceCommands(R1, o), ['show ip route', 'show ip ospf neighbor', 'show ip protocols']);
    assert.equal(resolveCommand('sh ip ro', R1.cli).command, 'show ip route');
    assert.equal(resolveCommand('SHOW  IP   ROUTE', R1.cli).command, 'show ip route');
    assert.deepEqual(resolveCommand('sh ip p', [...R1.cli, 'show ip pim']).ambiguous, ['show ip protocols', 'show ip pim']);
    assert.match(runCli('sh ip ro', R1, o).lines.join('\n'), /via 10\.0\.12\.2/);
    assert.deepEqual(runCli('?', R1, o).lines, R1.cli);
    const none = runCli('sh ip prot', R1, o);
    assert.deepEqual([none.command, none.lines, none.message.key], ['show ip protocols', [], 'cli_no_output']);
    const bad = runCli('reload', R1, o);
    assert.equal(bad.message.key, 'cli_unknown');
    assert.match(bad.lines[0], /% Invalid input/);
    assert.equal(runCli('clear', R1, o).clear, true);
    assert.deepEqual(runCli('?', { id: 'PC1' }, null).message.key, 'cli_none');
    assert.match(runCli('show vlan brief', { id: 'SW1', cli: [] }, o).lines[0], /SALES/);   // saved output alone is enough
});

test('speculation rules: inline JSON allowed by exactly its hash, added once', () => {
    const html = `<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://cdn.example/; style-src 'self'">\n</head>`;
    const out = applySpeculationRules(html);
    const hash = createHash('sha256').update(SPECULATION_RULES).digest('base64');
    assert.ok(out.includes(`script-src 'self' 'sha256-${hash}' https://cdn.example/`));
    assert.ok(out.includes(`<script type="speculationrules">${SPECULATION_RULES}</script>`));
    assert.equal(applySpeculationRules(out), out);
    assert.deepEqual(JSON.parse(SPECULATION_RULES).prefetch[0].where.or.map(r => r.href_matches).slice(0, 2), ['projects/*', 'blog/*']);
});

test('setDeepValue: edits existing paths, never reaches a prototype (CodeQL js/prototype-pollution-utility)', async () => {
    const { setDeepValue } = await import('../../js/utils.js');
    const data = { profile: { name: { ar: 'أ' } } };
    setDeepValue(data, 'profile.name.ar', 'ب');
    setDeepValue(data, '__proto__.polluted', 1);
    setDeepValue(data, 'profile.constructor.prototype.polluted', 1);
    setDeepValue(data, 'missing.key', 1);
    assert.deepEqual(data, { profile: { name: { ar: 'ب' } } });
    assert.equal({}.polluted, undefined);
});
