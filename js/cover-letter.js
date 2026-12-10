// A suggested cover letter for a job ad, built from the match result (js/matcher.js) and the CV: each matching
// skill with the item that proves it (js/evidence.js), what is being learned, what is still to develop, the
// availability and the contact. Plain text in the page's language, to copy and edit. No DOM: unit-tested.
import { evidenceForTerms, evidenceItems } from './evidence.js';

const SITE_URL = 'https://osamaal-harbi.github.io/CV/';
const pick = (v, lang) => (v && typeof v === 'object' ? (v[lang] || v.ar || v.en || '') : String(v ?? '')).trim();
const ORDER = ['experience', 'project', 'cert', 'volunteer', 'post', 'education'];

// The strongest proof of one skill: experience first, then a project, then a certificate…
function proof(term, data, items, lang) {
    const found = evidenceForTerms([term], data, items).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))[0];
    if (!found) return '';
    const title = pick(found.title, lang);
    const sub = found.kind === 'experience' ? pick(found.sub, lang).split(' - ').pop() : '';
    return sub ? `${title} (${sub})` : title;
}

const join = (list, lang) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(lang === 'ar' ? '، ' : ', ')}${lang === 'ar' ? ' و' : ' and '}${list.at(-1)}`);

export function coverLetter(result, data, lang = 'ar') {
    const p = data?.profile || {};
    const a = data?.availability || {};
    const items = evidenceItems(data);
    const name = pick(p.name, lang);
    // One line per proving item, with the skills it proves: "• Networking Trainee (…): OSPF, VLAN, PRTG"
    const groups = new Map();
    result.matched.forEach(term => {
        const by = proof(term, data, items, lang);
        groups.set(by, [...(groups.get(by) || []), term]);
    });
    const lines = [...groups].slice(0, 5).map(([by, terms]) => (by ? `• ${by}: ${terms.join(lang === 'ar' ? '، ' : ', ')}` : `• ${terms.join(lang === 'ar' ? '، ' : ', ')}`));
    const contact = [p.email, p.phone].filter(Boolean).join(' · ');
    const avail = a.enabled ? [pick(a.status, lang), pick(a.types, lang)].filter(Boolean).join(' · ') : '';
    if (lang === 'ar') {
        return [
            'السلام عليكم ورحمة الله وبركاته،',
            '',
            `أتقدم لهذه الوظيفة، وأنا ${name}، ${pick(p.title, lang)}${pick(p.location, lang) ? `، ${pick(p.location, lang)}` : ''}.`,
            '',
            lines.length ? `يتوفر لدي ${result.matched.length} من المهارات التي يطلبها الإعلان، ومنها:` : '',
            ...lines,
            '',
            result.learning.length ? `وأدرس حالياً: ${join(result.learning, lang)}.` : '',
            result.gaps.length ? `وأحرص على تطوير مهاراتي في ${join(result.gaps.slice(0, 4), lang)}، وأتعلم بسرعة كما يظهر في مختبراتي المنشورة.` : '',
            '',
            `${avail ? `${avail}. ` : ''}يسعدني ترتيب مقابلة في الوقت المناسب لكم.`,
            '',
            'مع خالص التحية،',
            name,
            contact,
            SITE_URL
        ].filter(l => l !== null).reduce((out, l) => (l === '' && out.at(-1) === '' ? out : [...out, l]), []).join('\n').trim();
    }
    return [
        'Dear Hiring Manager,',
        '',
        `I am applying for this position. I am ${name}, ${pick(p.title, lang)}${pick(p.location, lang) ? `, based in ${pick(p.location, lang)}` : ''}.`,
        '',
        lines.length ? `My CV covers ${result.matched.length} of the skills in your ad, including:` : '',
        ...lines,
        '',
        result.learning.length ? `I am currently studying ${join(result.learning, lang)}.` : '',
        result.gaps.length ? `I am keen to build my skills in ${join(result.gaps.slice(0, 4), lang)}, and I learn quickly, as my published labs show.` : '',
        '',
        `${avail ? `${avail}. ` : ''}I would be glad to arrange an interview at your convenience.`,
        '',
        'Kind regards,',
        name,
        contact,
        SITE_URL
    ].filter(l => l !== null).reduce((out, l) => (l === '' && out.at(-1) === '' ? out : [...out, l]), []).join('\n').trim();
}
