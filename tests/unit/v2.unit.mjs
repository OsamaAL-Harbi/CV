// Unit tests for the v2.0 modules: lexicon, job matcher, assistant, diagrams, Gemini proxy, CSP step, credentials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findTerms, normalize } from '../../js/lexicon.js';
import { matchJob } from '../../js/matcher.js';
import { answer, questionLang } from '../../js/assistant.js';
import { parseTopology, serializeTopology, parseProcess, serializeProcess, topologySvg, processSvg } from '../../js/diagrams.js';
import { handle, publicCv } from '../../worker/ai-proxy.js';
import { applyAssistantCsp } from '../../scripts/assemble-site.mjs';
import { sitePages } from '../../scripts/pages.mjs';

const DATA = JSON.parse(readFileSync(new URL('../../data.json', import.meta.url), 'utf8'));
const CV = {
    profile: { name: { ar: 'سارة أحمد', en: 'Sara Ahmed' }, email: 'sara@example.com', phone: '+966500000000', linkedin: 'https://www.linkedin.com/in/sara', location: { ar: 'الرياض', en: 'Riyadh' }, cv: 'cv/sara.pdf' },
    availability: { status: { ar: 'متاحة فوراً', en: 'Available now' }, cities: { ar: 'الرياض', en: 'Riyadh' } },
    experience: [{ role: { en: 'NOC Engineer', ar: 'مهندسة NOC' }, company: { en: 'Acme', ar: 'أكمي' }, period: { en: '2025' }, description: { en: 'Monitored the network with PRTG and fixed OSPF issues.' } },
                 { role: { en: 'Secret job' }, company: { en: 'Hidden Co' }, description: { en: 'BGP and Fortinet firewalls' }, hidden: true }],
    skills: [{ ar: 'الشبكات', en: 'Networking', category: 'hard' }, { en: 'VLANs', category: 'hard' }, { en: 'Teamwork', category: 'soft' }],
    certificates: [{ name: { en: 'Google IT Support' }, issuer: { en: 'Google' }, url: 'https://coursera.org/verify/X' },
                   { name: { en: 'Cisco CCNA' }, status: 'planned', date: { en: '2027' } }],
    projects: [{ title: { en: 'VLAN lab' }, desc: { en: 'Inter-VLAN routing with 802.1Q' }, technologies: ['Cisco Packet Tracer'] }],
    summary: {}, theme: { primary: '#123456' }, visibility: { sections: [] }
};

test('lexicon: whole words in English and Arabic, with Arabic prefixes and punctuation', () => {
    assert.deepEqual(findTerms('Experience with OSPF, VLANs and ServiceNow tickets.'), ['OSPF', 'VLAN', 'Ticketing systems']);
    assert.deepEqual(findTerms('خبرة في الشبكات، وإدارة التذاكر، والعمل بنظام الورديات'), ['Networking', 'Ticketing systems', 'Shift work']);
    assert.deepEqual(findTerms('excellent teams reporting to the manager'), []);          // generic words are not skills
    assert.deepEqual(findTerms('ospfv3 and javascripts'), []);                              // no partial words
    assert.deepEqual(findTerms('خبرة في OSPF وVLAN وBGP، ويفضل بـITIL والـCCNA'), ['OSPF', 'BGP', 'VLAN', 'CCNA', 'ITIL']);   // joined و / ب / ال
    assert.deepEqual(findTerms('سVLAN وxBGP'), []);                                      // any other letter is still part of the word
    assert.equal(normalize('أُسامة  إدارة'), 'اسامه اداره');
});

test('matcher: score covers the ad, credentials need an earned certificate, hidden items do not count', () => {
    const r = matchJob('NOC role: PRTG, OSPF, BGP, VLAN, CCNA, teamwork', CV);
    assert.deepEqual(r.matched.sort(), ['Network monitoring', 'OSPF', 'PRTG', 'Teamwork', 'VLAN'].sort());
    assert.deepEqual(r.learning, ['CCNA']);                 // planned certificate: half a point
    assert.deepEqual(r.gaps, ['BGP']);                      // only in a hidden experience
    assert.equal(r.score, Math.round(100 * 5.5 / 7));
    assert.ok(r.jaccard > 0 && r.jaccard < r.score);
    assert.equal(matchJob('Please send us your details', CV).wanted.length, 0);
    assert.equal(matchJob('', CV).score, 0);
});

test('matcher on the real data.json: a networking ad matches well', () => {
    const r = matchJob('NOC Engineer: Cisco, OSPF, VLAN, PRTG, ITIL incident management, Linux', DATA);
    assert.ok(r.score >= 75, `score ${r.score}`);
});

test('assistant: answers from the CV only, in the language of the question', () => {
    assert.equal(questionLang('هل تعرف OSPF؟'), 'ar');
    assert.equal(questionLang('Does she know OSPF?'), 'en');
    const ospf = answer('Does she know OSPF?', CV);
    assert.match(ospf.text, /^Yes, the CV shows OSPF/);
    assert.match(ospf.text, /NOC Engineer — Acme/);
    assert.match(answer('Does she know BGP?', CV).text, /does not show documented experience with BGP/);   // hidden entry ignored
    assert.match(answer('هل لديها CCNA؟', CV).text, /CCNA قيد التعلّم/);
    const contact = answer('كيف أتواصل معها؟', CV);
    assert.match(contact.text, /sara@example\.com/);
    assert.ok(contact.links.some(l => l.href === 'https://www.linkedin.com/in/sara'));
    assert.deepEqual(answer('Can I download the CV?', CV).links.map(l => l.href), ['cv/sara.pdf', 'resume-ats.html']);
    assert.match(answer('What is her favourite food?', CV).text, /only answer from it/);
    assert.match(answer('مرحبا', CV).text, /سارة/);
});

test('diagrams: text round-trips, mistakes name the line', () => {
    const topoText = 'R1 | router | R1 · Core | show ip route; show ip ospf neighbor | 1.5,0\nSW1 | switch | Access\nR1 -- SW1 | 802.1Q trunk\nSW1 == R1';
    const topo = parseTopology(topoText);
    assert.equal(topo.nodes[0].col, 1.5);
    assert.deepEqual(topo.nodes[0].cli, ['show ip route', 'show ip ospf neighbor']);
    assert.equal(topo.links[1].bundle, true);
    assert.deepEqual(parseTopology(serializeTopology(topo)), topo);
    assert.throws(() => parseTopology('R1 | toaster'), /السطر 1: النوع «toaster» غير معروف/);
    assert.throws(() => parseTopology('R1 | router\nR1 -- R9'), /لا يوجد جهاز باسم R9/);
    assert.equal(parseTopology('  \n# comment'), null);

    const proc = parseProcess('s1 | start | بداية | Start\ns2 | gateway | تم؟ | Done?\ns3 | end | نهاية | End\ns2 -> s1 | لا | No\ns2 -> s3 | نعم | Yes\ns1 -> s2');
    assert.deepEqual(parseProcess(serializeProcess(proc)), proc);
    assert.throws(() => parseProcess('s1 | task | a | b\ns1 | end | c | d'), /الخطوة s1 مكررة/);
});

test('diagrams: SVG escapes labels and has no inline style (CSP)', () => {
    const svg = topologySvg(parseTopology('R1 | router | <img src=x onerror=alert(1)> | show run\nPC | pc\nR1 -- PC | "trunk"'), { title: 'T' });
    assert.ok(!svg.includes('<img'));
    assert.ok(svg.includes('&lt;img'));
    assert.ok(!/style=/.test(svg));
    assert.match(svg, /data-node="R1"[^>]*tabindex="0"/);          // a device with commands is a button
    assert.doesNotMatch(svg, /data-node="PC"[^>]*tabindex/);
    const p = processSvg(parseProcess('a | start | أ | A\nb | end | ب | B'), { lang: 'en' });
    assert.ok(p.includes('marker-end="url(#dg-arrow-en)"') && !/style=/.test(p));
    assert.equal(topologySvg(null), '');
});

test('project pages include the diagrams and each device\'s commands', () => {
    const page = sitePages(DATA).find(p => p.path === 'projects/vlan-stp-etherchannel-lab.html');
    assert.ok(page.html.includes('class="dg dg-topology"'));
    assert.ok(page.html.includes('SW1# show etherchannel summary'));
    assert.doesNotMatch(page.html, /content="[^"]*[\u200e\u200f]/);   // no direction marks in meta descriptions
});

test('assistant CSP: only the owner\'s https proxy origin is added, only in Gemini mode', () => {
    const html = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; connect-src \'self\' https://api.github.com; img-src \'self\'">';
    const out = applyAssistantCsp(html, { assistant: { mode: 'gemini', endpoint: 'https://cv.example.workers.dev/chat' } });
    assert.match(out, /connect-src 'self' https:\/\/api\.github\.com https:\/\/cv\.example\.workers\.dev; img-src/);
    assert.equal(applyAssistantCsp(out, { assistant: { mode: 'gemini', endpoint: 'https://cv.example.workers.dev/' } }), out);   // once
    assert.equal(applyAssistantCsp(html, { assistant: { mode: 'local', endpoint: 'https://cv.example.workers.dev' } }), html);
    assert.equal(applyAssistantCsp(html, { assistant: { mode: 'gemini', endpoint: 'http://cv.example.com' } }), html);
    assert.equal(applyAssistantCsp(html, { assistant: { mode: 'gemini', endpoint: "https://x.dev; script-src *" } }), html);
    assert.equal(applyAssistantCsp(html, {}), html);
});

test('Gemini proxy: origin check, key from env only, CV context without hidden or display data', async () => {
    const calls = [];
    const fakeFetch = async (url, opts = {}) => {
        calls.push({ url, opts });
        if (String(url).endsWith('data.json')) return new Response(JSON.stringify(CV));
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Sara worked as a NOC Engineer.' }] } }] }));
    };
    const req = (body, origin = 'https://osamaal-harbi.github.io', method = 'POST') => new Request('https://w.example/', {
        method, headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {})
    });
    const env = { GEMINI_API_KEY: 'test-key' };
    assert.equal((await handle(req({}, 'https://evil.example'), env, fakeFetch)).status, 403);
    assert.equal((await handle(req(null, undefined, 'OPTIONS'), env, fakeFetch)).status, 204);
    assert.equal((await handle(req({ messages: [{ role: 'user', text: 'hi' }] }), {}, fakeFetch)).status, 503);   // no key configured
    assert.equal((await handle(req({ messages: [] }), env, fakeFetch)).status, 400);

    const res = await handle(req({ lang: 'en', messages: [{ role: 'user', text: 'Experience?' }] }), env, fakeFetch);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://osamaal-harbi.github.io');
    assert.deepEqual(await res.json(), { reply: 'Sara worked as a NOC Engineer.' });
    const gemini = calls.find(c => String(c.url).includes('generativelanguage.googleapis.com'));
    assert.equal(gemini.opts.headers['x-goog-api-key'], 'test-key');
    assert.ok(!String(gemini.url).includes('test-key'));                         // never in the URL
    const sent = JSON.parse(gemini.opts.body);
    const context = sent.systemInstruction.parts[0].text;
    assert.ok(context.includes('أنت مساعد ذكي مخصص للسيرة الذاتية لأسامة الحربي'));
    assert.ok(context.includes('NOC Engineer') && !context.includes('Hidden Co') && !context.includes('#123456'));
    assert.deepEqual(sent.contents, [{ role: 'user', parts: [{ text: 'Experience?' }] }]);
    assert.deepEqual(Object.keys(publicCv(CV)).sort(), ['availability', 'certificates', 'experience', 'profile', 'projects', 'skills']);
    assert.equal(publicCv(CV).profile.cv, undefined);
});
