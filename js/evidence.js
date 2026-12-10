// Evidence: which visible items of the CV (experience, projects, earned certificates, volunteering, education,
// lab posts) mention a skill. Skills are matched through the reference lexicon (js/lexicon.js), so "دعم الشبكات"
// finds an experience that says "network support". Used by the skills section (js/skill-evidence.js), the
// cover letter and the tailored CV. No DOM: unit-tested under Node.
import { findTerms } from './lexicon.js';
import { isEarned } from './timeline-data.js';

const text = v => (v && typeof v === 'object' && !Array.isArray(v) ? [v.ar, v.en].filter(Boolean).join('\n') : Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const shown = (data, key) => ((data?.visibility?.sections || []).includes(key) ? [] : (data?.[key] || []).map((item, index) => ({ item, index })).filter(({ item }) => item && !item.hidden));

// Every visible item with the lexicon terms it mentions, in the order a recruiter would look for proof
export function evidenceItems(data) {
    const out = [];
    const add = (kind, index, title, sub, parts) => {
        const terms = new Set(findTerms(parts.map(text).join('\n')));
        if (terms.size) out.push({ kind, index, title, sub, terms });
    };
    shown(data, 'experience').forEach(({ item, index }) => add('experience', index, item.role, item.company, [item.role, item.description]));
    shown(data, 'projects').forEach(({ item, index }) => add('project', index, item.title, null, [item.title, item.desc, item.technologies, item.details?.challenges, item.details?.results]));
    shown(data, 'certificates').filter(({ item }) => isEarned(item)).forEach(({ item, index }) => add('cert', index, item.name, item.issuer, [item.name, item.issuer]));
    shown(data, 'volunteer').forEach(({ item, index }) => add('volunteer', index, item.role, item.organization || item.org, [item.role, item.description]));
    shown(data, 'posts').filter(({ item }) => item.kind === 'lab' || item.kind === 'project').forEach(({ item, index }) => add('post', index, item.title, null, [item.title, item.summary, item.tags]));
    shown(data, 'education').forEach(({ item, index }) => add('education', index, item.degree, item.institution, [item.degree, item.description]));
    return out;
}

// The items that prove any of the given terms (lexicon names), each once, strongest kinds first
export function evidenceForTerms(terms, data, items = evidenceItems(data)) {
    const wanted = new Set(terms);
    return wanted.size ? items.filter(e => [...e.terms].some(t => wanted.has(t))) : [];
}

// The evidence for a skill as written in the skills list ({ ar, en })
export function evidenceForSkill(skill, data, items) {
    return evidenceForTerms(findTerms(text({ ar: skill?.ar, en: skill?.en })), data, items);
}
