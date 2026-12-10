// Sprint 2: evidence for skills, cover letter, tailored CV ordering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evidenceItems, evidenceForSkill, evidenceForTerms } from '../../js/evidence.js';
import { coverLetter } from '../../js/cover-letter.js';
import { matchJob } from '../../js/matcher.js';

const DATA = JSON.parse(readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
const CV = {
    profile: { name: { ar: 'سارة أحمد', en: 'Sara Ahmed' }, title: { ar: 'مهندسة شبكات', en: 'Network Engineer' }, location: { ar: 'الرياض', en: 'Riyadh' }, email: 'sara@example.com', phone: '+966500000000' },
    availability: { enabled: true, status: { ar: 'متاحة فوراً', en: 'Available now' }, types: { ar: 'دوام كامل', en: 'Full-time' } },
    experience: [{ role: { en: 'NOC Engineer', ar: 'مهندسة NOC' }, company: { en: 'Ops - Acme', ar: 'العمليات - أكمي' }, description: { en: 'Monitored the network with PRTG and fixed OSPF issues.' } },
                 { role: { en: 'Secret job' }, company: { en: 'Hidden Co' }, description: { en: 'BGP and Fortinet firewalls' }, hidden: true }],
    projects: [{ title: { en: 'VLAN lab', ar: 'مختبر VLAN' }, desc: { en: 'Inter-VLAN routing with 802.1Q' }, technologies: ['Cisco Packet Tracer'] }],
    certificates: [{ name: { en: 'ITIL 4 Foundation' }, issuer: { en: 'PeopleCert' } }, { name: { en: 'Cisco CCNA' }, status: 'in-progress', progress: 40 }],
    skills: [{ ar: 'المراقبة', en: 'Network monitoring (PRTG)', category: 'hard' }, { en: 'Teamwork', category: 'soft' }]
};

test('evidence: visible items with their terms; hidden items and certificates still being studied do not count', () => {
    const items = evidenceItems(CV);
    assert.deepEqual(items.map(i => i.kind), ['experience', 'project', 'cert']);
    assert.ok(items[0].terms.has('PRTG') && items[0].terms.has('OSPF'));
    assert.deepEqual(evidenceForTerms(['BGP'], CV), []);                    // only in the hidden job
    assert.deepEqual(evidenceForTerms(['CCNA'], CV), []);                   // in progress, not evidence
    assert.deepEqual(evidenceForSkill(CV.skills[0], CV).map(e => e.kind), ['experience']);
    assert.deepEqual(evidenceForSkill(CV.skills[1], CV), []);
    const ospf = DATA.skills.find(s => /OSPF/.test(s.en));
    assert.ok(evidenceForSkill(ospf, DATA).some(e => e.kind === 'project'));
});

test('cover letter: skills grouped under the item that proves them, learning, gaps, availability and contact', () => {
    const r = matchJob('NOC role: PRTG, OSPF, VLAN, BGP, CCNA, ITIL', CV);
    const ar = coverLetter(r, CV, 'ar');
    assert.match(ar, /^السلام عليكم/);
    assert.match(ar, /• مهندسة NOC \(أكمي\): OSPF، Network monitoring، PRTG\n/);   // company after " - "
    assert.match(ar, /• مختبر VLAN: VLAN/);
    assert.match(ar, /وأدرس حالياً: CCNA\./);
    assert.match(ar, /مهاراتي في BGP/);
    assert.match(ar, /متاحة فوراً · دوام كامل\./);
    assert.match(ar, /sara@example\.com · \+966500000000/);
    assert.doesNotMatch(ar, /\n\n\n/);
    const en = coverLetter(r, CV, 'en');
    assert.match(en, /^Dear Hiring Manager,/);
    assert.match(en, /I am currently studying CCNA\./);
    assert.ok(!en.includes('Hidden Co'));
    const none = coverLetter(matchJob('Requirements: BGP', CV), CV, 'en');
    assert.doesNotMatch(none, /My CV covers/);                               // nothing matched: no list
});
