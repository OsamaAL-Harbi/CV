// Portfolio assistant, local engine: answers visitors' questions about the CV from data.json only, in the
// language of the question. No network, no key, no model: questions are matched to intents (contact,
// availability, certificates, …) and to skills in the reference lexicon, and the answer quotes the CV's own
// entries. When nothing in the CV answers, it says so instead of guessing.
// The chat widget (js/chat.js) uses it directly, or as the fallback of the optional Gemini proxy.
// No DOM: unit-tested under Node.
import { findTerms, normalize, CREDENTIALS } from './lexicon.js';
import { isEarned } from './timeline-data.js';

const L = (v, lang) => (v && typeof v === 'object' ? (v[lang] || v.ar || v.en || '') : String(v ?? '')).trim();
const both = v => (v && typeof v === 'object' && !Array.isArray(v) ? [v.ar, v.en].filter(Boolean).join('\n') : Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const shown = (data, key) => ((data?.visibility?.sections || []).includes(key) ? [] : (data?.[key] || []).filter(i => i && !i.hidden));
const https = v => (/^https:\/\/[^\s"<>]+$/.test(String(v || '')) ? String(v) : '');
const local = v => (/^(?!\/\/)[\w./-]+\.pdf$/i.test(String(v || '')) ? String(v) : '');
const first = (text, max = 220) => { const s = String(text || '').split(/\n+/)[0].trim(); return s.length > max ? `${s.slice(0, max - 1)}…` : s; };

export const questionLang = q => (/[ء-ي]/.test(String(q)) ? 'ar' : 'en');

const T = {
    ar: {
        hello: n => `أهلاً! أنا مساعد يجيب عن أسئلتك حول سيرة ${n} الذاتية من بيانات الموقع نفسه. اسألني عن الخبرات أو الشهادات أو المهارات أو التواصل.`,
        contact: 'للتواصل:', email: 'البريد', phone: 'الجوال', linkedin: 'LinkedIn',
        available: 'حالة التوفّر:', roles: 'المسارات', cities: 'المدن', types: 'نوع العمل', location: 'المكان:',
        cv: 'السيرة الذاتية:', cvPdf: 'تحميل السيرة (PDF)', cvAts: 'نسخة نصية لأنظمة التوظيف (ATS)',
        certs: 'الشهادات:', studying: 'قيد الدراسة أو مخطط لها:', exp: 'الخبرات:', edu: 'التعليم:', projects: 'المشاريع والمختبرات:',
        skills: 'أبرز المهارات التقنية:', soft: 'مهارات شخصية:', langs: 'اللغات:',
        yes: term => `نعم، تذكر السيرة ${term}:`, learning: term => `${term} قيد التعلّم حالياً:`,
        no: term => `لا تذكر السيرة خبرة موثقة في ${term}. للتأكد يمكنك التواصل مباشرة.`,
        unknown: 'لم أجد إجابة لهذا في بيانات السيرة، ولا أجيب بما ليس فيها. جرّب السؤال عن الخبرات أو الشهادات أو المهارات أو المشاريع، أو تواصل مباشرة:',
        more: 'المزيد في الموقع', suggest: ['ما أبرز خبراته؟', 'ما الشهادات التي يحملها؟', 'هل يعرف OSPF؟', 'هل هو متاح للعمل؟', 'كيف أتواصل معه؟']
    },
    en: {
        hello: n => `Hi! I answer questions about ${n}'s CV from this site's own data. Ask me about experience, certifications, skills or how to get in touch.`,
        contact: 'Contact:', email: 'Email', phone: 'Phone', linkedin: 'LinkedIn',
        available: 'Availability:', roles: 'Roles', cities: 'Locations', types: 'Work type', location: 'Location:',
        cv: 'CV:', cvPdf: 'Download the CV (PDF)', cvAts: 'Plain-text version for applicant tracking systems',
        certs: 'Certifications:', studying: 'In progress or planned:', exp: 'Experience:', edu: 'Education:', projects: 'Projects and labs:',
        skills: 'Main technical skills:', soft: 'Soft skills:', langs: 'Languages:',
        yes: term => `Yes, the CV shows ${term}:`, learning: term => `${term} is being learned right now:`,
        no: term => `The CV does not show documented experience with ${term}. You can ask directly to be sure.`,
        unknown: "I couldn't find an answer to that in the CV, and I only answer from it. Try asking about experience, certifications, skills or projects, or get in touch:",
        more: 'More on the site', suggest: ['What is his experience?', 'Which certifications does he hold?', 'Does he know OSPF?', 'Is he available?', 'How can I contact him?']
    }
};

// Intents, matched on the normalized question (js/lexicon.js normalize: no hamza forms, ة → ه, ى → ي)
const INTENTS = [
    ['hello',     /^(hi|hello|hey|salam|مرحبا|اهلا|السلام عليكم|هلا|صباح الخير|مساء الخير)(?:$|[\s!?.,،؟])/],
    ['contact',   /contact|reach|e-?mail|phone|call him|whatsapp|linkedin|تواصل|اتصال|ايميل|بريد|جوال|هاتف|رقم|واتس|اكلمه/],
    ['available', /availab|start|notice period|join|hire|hiring|open to work|relocat|متاح|متوفر|يبدا|الانضمام|توظيف|يباشر|ينتقل|الانتقال/],
    ['location',  /where|location|city|based|live|اين|وين|مدينه|يسكن|مقيم|منطقه/],
    ['cv',        /\b(cv|resume|résumé|pdf)\b|السيره|سيرته|السي في/],
    ['certs',     /certif|cert\b|credential|course|شهاد|دوره|دورات|اعتماد/],
    ['exp',       /experience|worked|work history|job|employ|intern|company|خبر|عمل في|اشتغل|شركه|وظيف|تدريب|تمهير/],
    ['edu',       /educat|degree|universit|college|gpa|study|studied|graduat|تعليم|جامع|بكالوريوس|المعدل|تخصص|درس|تخرج/],
    ['projects',  /project|lab\b|labs|portfolio|مشروع|مشاريع|مختبر|اعمال/],
    ['langs',     /language|english|arabic|لغه|لغات|الانجليزي|انجليزي/],
    ['skills',    /skill|good at|strength|stack|tools|مهار|يجيد|نقاط القوه|ادوات/]
];

// Each CV entry once, with the text it is searched in and a line to quote
function evidence(data, lang) {
    const out = [];
    shown(data, 'experience').forEach(x => out.push({ kind: 'exp', search: both([x.role, x.company, x.description].map(both).join('\n')), line: `${L(x.role, lang)} — ${L(x.company, lang)}${L(x.period, lang) ? ` (${L(x.period, lang)})` : ''}`, href: '#resume' }));
    shown(data, 'projects').forEach(x => out.push({ kind: 'projects', search: [both(x.title), both(x.desc), both(x.technologies), both(x.details?.challenges), both(x.details?.results)].join('\n'), line: `${L(x.title, lang)}: ${first(L(x.desc, lang), 160)}`, href: '#portfolio' }));
    shown(data, 'certificates').filter(isEarned).forEach(c => out.push({ kind: 'certs', search: `${both(c.name)}\n${both(c.issuer)}`, line: `${L(c.name, lang)}${L(c.issuer, lang) ? ` — ${L(c.issuer, lang)}` : ''}`, href: https(c.url) || '#resume' }));
    shown(data, 'readiness').forEach(x => out.push({ kind: 'readiness', search: `${both(x.title)}\n${both(x.evidence)}`, line: `${L(x.title, lang)}: ${first(L(x.evidence, lang), 160)}`, href: '#resume' }));
    shown(data, 'education').forEach(x => out.push({ kind: 'edu', search: `${both(x.degree)}\n${both(x.description)}`, line: `${L(x.degree, lang)} — ${L(x.institution, lang)}`, href: '#resume' }));
    shown(data, 'skills').forEach(s => out.push({ kind: 'skills', search: both(s), line: L(s, lang), href: '#resume' }));
    shown(data, 'volunteer').forEach(x => out.push({ kind: 'volunteer', search: `${both(x.role)}\n${both(x.description)}`, line: `${L(x.role, lang)} — ${L(x.organization, lang)}`, href: '#resume' }));
    return out;
}

const bullets = lines => lines.filter(Boolean).map(l => `• ${l}`).join('\n');

function contactBlock(p, t) {
    const lines = [p.email && `${t.email}: ${p.email}`, p.phone && `${t.phone}: ${p.phone}`];
    const links = [https(p.linkedin) && { label: t.linkedin, href: https(p.linkedin) }, p.email && { label: t.email, href: `mailto:${p.email}` }, { label: t.more, href: '#contact' }].filter(Boolean);
    return { text: `${t.contact}\n${bullets(lines)}`, links };
}

// Answers one question. Returns { text, links: [{ label, href }], lang }.
export function answer(question, data, lang = questionLang(question)) {
    const t = T[lang] || T.en;
    const p = data?.profile || {};
    const name = L(p.name, lang).split(/\s+/)[0] || (lang === 'ar' ? 'صاحب الموقع' : 'the owner');
    const q = normalize(question).trim();
    const reply = (text, links = []) => ({ text, links, lang });
    if (!q) return reply(t.hello(name));

    const intent = INTENTS.find(([, re]) => re.test(q))?.[0];
    const terms = findTerms(question).filter(term => !['Communication', 'Arabic & English'].includes(term) || !intent);
    const facts = evidence(data, lang);

    // A named skill or tool wins over a broad intent ("does he know OSPF?" is about OSPF, not "skills")
    if (terms.length && !['contact', 'available', 'location', 'cv'].includes(intent)) {
        const studying = shown(data, 'certificates').filter(c => !isEarned(c));
        const earnedText = shown(data, 'certificates').filter(isEarned).map(c => both(c.name)).join('\n');
        const parts = [], links = [];
        for (const term of terms.slice(0, 3)) {
            const credentialOnly = CREDENTIALS.has(term);
            const hits = facts.filter(f => findTerms(f.search).includes(term) && (!credentialOnly || f.kind === 'certs'));
            const ok = credentialOnly ? findTerms(earnedText).includes(term) : hits.length > 0;
            const learning = studying.filter(c => findTerms(both(c.name)).includes(term));
            if (ok) {
                const order = ['exp', 'projects', 'certs', 'readiness', 'edu', 'volunteer', 'skills'];
                const best = hits.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, 3);
                parts.push(`${t.yes(term)}\n${bullets(best.map(f => f.line))}`);
                best.forEach(f => { if (/^https:/.test(f.href)) links.push({ label: first(f.line, 40), href: f.href }); });
            } else if (learning.length) {
                parts.push(`${t.learning(term)}\n${bullets(learning.map(c => `${L(c.name, lang)}${L(c.date, lang) ? ` (${L(c.date, lang)})` : ''}`))}`);
            } else parts.push(t.no(term));
        }
        return reply(parts.join('\n\n'), links.slice(0, 3));
    }

    const ac = data?.availability || {};
    switch (intent) {
        case 'hello': return reply(t.hello(name));
        case 'contact': { const c = contactBlock(p, t); return reply(c.text, c.links); }
        case 'available':
            return reply(`${t.available} ${L(ac.status, lang) || '—'}\n${bullets([L(ac.roles, lang) && `${t.roles}: ${L(ac.roles, lang)}`, L(ac.cities, lang) && `${t.cities}: ${L(ac.cities, lang)}`, L(ac.types, lang) && `${t.types}: ${L(ac.types, lang)}`])}`, [{ label: t.more, href: '#contact' }]);
        case 'location': return reply(`${t.location} ${L(p.location, lang) || '—'}${L(ac.cities, lang) ? `\n${t.cities}: ${L(ac.cities, lang)}` : ''}`);
        case 'cv': {
            const links = [local(p.cv) && { label: t.cvPdf, href: local(p.cv) }, { label: t.cvAts, href: 'resume-ats.html' }].filter(Boolean);
            return reply(t.cv, links);
        }
        case 'certs': {
            const certs = shown(data, 'certificates');
            const earned = certs.filter(isEarned).map(c => `${L(c.name, lang)}${L(c.issuer, lang) ? ` — ${L(c.issuer, lang)}` : ''}`);
            const later = certs.filter(c => !isEarned(c)).map(c => L(c.name, lang));
            return reply(`${t.certs}\n${bullets(earned)}${later.length ? `\n\n${t.studying}\n${bullets(later)}` : ''}`, [{ label: t.more, href: '#resume' }]);
        }
        case 'exp': return reply(`${t.exp}\n${bullets(facts.filter(f => f.kind === 'exp').map(f => f.line))}`, [{ label: t.more, href: '#resume' }]);
        case 'edu': {
            const lines = shown(data, 'education').map(x => `${L(x.degree, lang)} — ${L(x.institution, lang)}${L(x.period, lang) ? ` (${L(x.period, lang)})` : ''}${first(L(x.description, lang), 120) ? `\n  ${first(L(x.description, lang), 120)}` : ''}`);
            return reply(`${t.edu}\n${bullets(lines)}`, [{ label: t.more, href: '#resume' }]);
        }
        case 'projects': return reply(`${t.projects}\n${bullets(facts.filter(f => f.kind === 'projects').map(f => f.line))}`, [{ label: t.more, href: '#portfolio' }]);
        case 'langs': return reply(`${t.langs}\n${bullets(shown(data, 'languages').map(l => `${L(l.name, lang)}${L(l.level, lang) ? `: ${L(l.level, lang)}` : ''}`))}`);
        case 'skills': {
            const skills = shown(data, 'skills');
            const hard = skills.filter(s => s.category !== 'soft').slice(0, 10).map(s => L(s, lang));
            const soft = skills.filter(s => s.category === 'soft').slice(0, 5).map(s => L(s, lang));
            return reply(`${t.skills}\n${bullets(hard)}${soft.length ? `\n\n${t.soft} ${soft.join(lang === 'ar' ? '، ' : ', ')}` : ''}`, [{ label: t.more, href: '#resume' }]);
        }
        default: {
            const c = contactBlock(p, t);
            return reply(`${t.unknown}\n${bullets([p.email && `${t.email}: ${p.email}`])}`, c.links);
        }
    }
}

export const suggestions = lang => (T[lang] || T.en).suggest;
export const greeting = (data, lang) => T[lang].hello(L(data?.profile?.name, lang).split(/\s+/)[0] || '');
