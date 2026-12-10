// A CV tailored to the pasted job ad, printed (or saved as PDF) from the job matcher: the fit summary first,
// the skills the ad asks for before the others, the experience and projects that mention them first, then the
// earned certificates and education. Built from the visible CV only; the page itself is not changed.
import { state } from './state.js';
import { escapeHTML, safeUrl, track } from './utils.js';
import { ui } from './i18n.js';
import { findTerms } from './lexicon.js';
import { isEarned } from './timeline-data.js';

const text = v => (v && typeof v === 'object' && !Array.isArray(v) ? [v.ar, v.en].filter(Boolean).join('\n') : Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const shown = (data, key) => ((data?.visibility?.sections || []).includes(key) ? [] : (data?.[key] || []).filter(i => i && !i.hidden));

// Items ordered by how many of the ad's skills they mention (stable for ties)
function byRelevance(list, wanted, parts) {
    return list.map((item, i) => ({ item, i, hits: findTerms(parts(item).map(text).join('\n')).filter(term => wanted.has(term)).length }))
        .sort((a, b) => b.hits - a.hits || a.i - b.i);
}

export function tailoredHtml(result, data, lang) {
    const pick = v => (v && typeof v === 'object' ? (v[lang] || v.ar || v.en || '') : String(v ?? ''));
    const wanted = new Set(result.wanted);
    const p = data.profile || {};
    const contact = [pick(p.location), p.email, p.phone, safeUrl(p.linkedin)].filter(Boolean).map(escapeHTML).join(' · ');
    const have = [...result.matched, ...result.learning];
    const summary = ui('tailored_summary').replace('{have}', have.length).replace('{all}', result.wanted.length).replace('{list}', result.matched.join(', ') || '—');
    const skills = byRelevance(shown(data, 'skills').filter(s => s.category !== 'soft'), wanted, s => [s.ar, s.en]).map(({ item, hits }) => `<li${hits ? ' class="tcv-hit"' : ''}>${escapeHTML(pick(item))}</li>`).join('');
    const exp = byRelevance(shown(data, 'experience'), wanted, x => [x.role, x.description]).map(({ item }) => `
        <article><h3>${escapeHTML(pick(item.role))}</h3><p class="tcv-meta">${escapeHTML([pick(item.company), pick(item.period)].filter(Boolean).join(' · '))}</p>
        ${pick(item.description) ? `<ul>${pick(item.description).split('\n').map(s => s.replace(/^[-•·]\s*/, '').trim()).filter(Boolean).map(s => `<li>${escapeHTML(s)}</li>`).join('')}</ul>` : ''}</article>`).join('');
    const projects = byRelevance(shown(data, 'projects'), wanted, x => [x.title, x.desc, x.technologies]).filter(r => r.hits).slice(0, 4).map(({ item }) => `
        <article><h3>${escapeHTML(pick(item.title))}</h3>${item.technologies?.length ? `<p class="tcv-meta" dir="ltr">${escapeHTML(item.technologies.join(', '))}</p>` : ''}<p>${escapeHTML(pick(item.desc))}</p></article>`).join('');
    const certs = shown(data, 'certificates').filter(isEarned).map(c => `<li>${escapeHTML(pick(c.name))}${pick(c.issuer) ? ` — ${escapeHTML(pick(c.issuer))}` : ''}${pick(c.date) ? ` (${escapeHTML(pick(c.date))})` : ''}</li>`).join('');
    const edu = shown(data, 'education').map(x => `<li>${escapeHTML(pick(x.degree))} — ${escapeHTML(pick(x.institution))}${pick(x.period) ? ` (${escapeHTML(pick(x.period))})` : ''}</li>`).join('');
    const section = (key, inner) => (inner ? `<section><h2>${escapeHTML(ui(key))}</h2>${inner}</section>` : '');
    return `<div lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
        <header><h1>${escapeHTML(pick(p.name))}</h1><p class="tcv-title">${escapeHTML(pick(p.title))}</p><p class="tcv-meta">${contact}</p></header>
        ${section('tailored_fit', `<p>${escapeHTML(summary)}</p>${result.learning.length ? `<p>${escapeHTML(ui('tailored_learning'))}: ${escapeHTML(result.learning.join(', '))}</p>` : ''}`)}
        ${section('tailored_skills', skills ? `<ul class="tcv-skills">${skills}</ul>` : '')}
        ${section('tailored_exp', exp)}
        ${section('tailored_projects', projects)}
        ${section('tailored_certs', certs ? `<ul>${certs}</ul>` : '')}
        ${section('tailored_edu', edu ? `<ul>${edu}</ul>` : '')}
    </div>`;
}

export function printTailored(result) {
    let box = document.getElementById('tailored-cv');
    if (!box) {
        box = document.createElement('div');
        box.id = 'tailored-cv';
        document.body.appendChild(box);
    }
    box.innerHTML = tailoredHtml(result, state.appData, state.currentLang);
    const root = document.documentElement;
    root.classList.add('print-tailored');
    const done = () => { root.classList.remove('print-tailored'); box.innerHTML = ''; };
    window.addEventListener('afterprint', done, { once: true });
    if (!state.isAdmin) track('tailored_cv', { score: result.score });
    window.print();
}

