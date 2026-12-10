// Sprint 1: subnet / VLSM calculator, recruiter one-page profile, privacy policy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { subnetInfo, vlsm, parseNeeds, prefixForHosts } from '../../js/subnet.js';
import { recruiterPage, privacyPage, sitePages } from '../../scripts/pages.mjs';

const DATA = JSON.parse(readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
const code = fn => { try { fn(); } catch (e) { return e.code; } return null; };

test('subnet: a /26 host, a mask written in dotted form, /31 and /32', () => {
    const r = subnetInfo('192.168.10.77/26');
    assert.deepEqual([r.cidr, r.broadcast, r.first, r.last, r.usable, r.total, r.mask, r.wildcard, r.cls, r.scope],
        ['192.168.10.64/26', '192.168.10.127', '192.168.10.65', '192.168.10.126', 62, 64, '255.255.255.192', '0.0.0.63', 'C', 'private']);
    assert.equal(subnetInfo('10.1.1.1 255.255.255.252').cidr, '10.1.1.0/30');
    assert.equal(subnetInfo('172.20.0.9/255.240.0.0').cidr, '172.16.0.0/12');
    const p2p = subnetInfo('10.0.0.1/31');
    assert.deepEqual([p2p.broadcast, p2p.first, p2p.last, p2p.usable], [null, '10.0.0.0', '10.0.0.1', 2]);
    assert.equal(subnetInfo('8.8.8.8/32').usable, 1);
    assert.equal(subnetInfo('8.8.8.8/32').scope, 'public');
    assert.equal(subnetInfo('100.64.3.4/10').scope, 'cgnat');
    assert.equal(subnetInfo('0.0.0.0/0').total, 2 ** 32);
});

test('subnet: wrong input says what is wrong', () => {
    assert.equal(code(() => subnetInfo('300.1.1.1/24')), 'net_err_ip');
    assert.equal(code(() => subnetInfo('1.1.1.1/33')), 'net_err_prefix');
    assert.equal(code(() => subnetInfo('1.1.1.1 255.0.255.0')), 'net_err_mask');
    assert.equal(code(() => subnetInfo('192.168.1.1')), 'net_err_format');
    assert.equal(code(() => subnetInfo('<b>1.1.1.1/24')), 'net_err_format');
});

test('VLSM: largest first, aligned, /30 for a 2-host link; out of space names the subnet', () => {
    const r = vlsm('192.168.1.0/24', 'Sales: 50\nHR 20\nIT,10\nWAN: 2');
    assert.deepEqual(r.subnets.map(s => [s.name, s.cidr, s.spare]), [['Sales', '192.168.1.0/26', 12], ['HR', '192.168.1.64/27', 10], ['IT', '192.168.1.96/28', 4], ['WAN', '192.168.1.112/30', 0]]);
    assert.equal(r.free, 256 - 116);
    assert.equal(prefixForHosts(2), 30);
    assert.equal(prefixForHosts(254), 24);
    assert.deepEqual(parseNeeds('100\nفرع الرياض: 30').map(n => n.name), ['LAN 1', 'فرع الرياض']);
    const err = (() => { try { vlsm('10.0.0.0/28', 'A: 5\nB: 20'); } catch (e) { return e; } })();
    assert.deepEqual([err.code, err.name], ['net_err_space', 'B']);
    assert.equal(code(() => vlsm('10.0.0.0/24', 'A: lots')), 'net_err_line');
    assert.equal(code(() => vlsm('10.0.0.0/24', '')), 'net_err_needs');
});

test('recruiter page: both languages, contact, earned certificates only, no script, hidden items left out', () => {
    const arPage = recruiterPage(DATA, 'ar'), enPage = recruiterPage(DATA, 'en');
    assert.match(arPage, /<html lang="ar" dir="rtl"/);
    assert.match(enPage, /<html lang="en" dir="ltr"/);
    assert.match(arPage, /href="mailto:/);
    assert.match(arPage, /href="https:\/\/wa\.me\/966\d+"/);
    assert.match(enPage, /href="hire\.html" lang="ar"/);
    assert.match(enPage, /href="en\.html#portfolio"/);
    assert.match(arPage, /script-src 'none'/);
    assert.ok(!/AWS Certified Cloud Practitioner \(exam\)/.test(enPage));        // in progress: not listed
    const data = structuredClone(DATA);
    data.experience[0].hidden = true;
    data.visibility = { sections: ['certificates'] };
    const page = recruiterPage(data, 'en');
    assert.ok(!page.includes(DATA.experience[0].role.en));
    assert.ok(!page.includes('Certifications'));
});

test('privacy page: names the owner, both languages, the assistant line follows its mode; listed in the site pages', () => {
    const html = privacyPage(DATA);
    assert.ok(html.includes(DATA.profile.email));
    assert.match(html, /<article lang="ar"[\s\S]*<article lang="en"/);
    assert.match(html, /href="\.\/\?consent"/);
    assert.match(html, /ولا تُرسل أسئلتك إلى أي جهة/);
    assert.match(privacyPage({ ...DATA, assistant: { mode: 'gemini', endpoint: 'https://x.workers.dev' } }), /Google Gemini/);
    const paths = sitePages(DATA).map(p => p.path);
    assert.ok(['hire.html', 'hire-en.html', 'privacy.html'].every(p => paths.includes(p)));
    assert.match(sitePages(DATA).find(p => p.path === 'projects/vlan-stp-etherchannel-lab.html').html, /href="\.\.\/privacy\.html"/);
});
