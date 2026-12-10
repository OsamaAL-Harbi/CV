// Standalone pages written at deploy (scripts/assemble-site.mjs): projects/<slug>.html, blog/<slug>.html and
// blog/index.html. Each is plain HTML in both languages (Arabic first, then English) with its own title,
// description, canonical URL, social-card tags and schema.org data, so every project and article can be found
// in search and shared on its own. No JavaScript; the site's stylesheet and fonts are reused.
import { projectPages, postPages, projectPath, postPath, BLOG_INDEX } from '../js/pages.js';
import { renderMarkdown, plainText, readingMinutes } from '../js/markdown.js';
import { POST_KINDS, postKind } from '../js/post-kinds.js';
import { DEFAULT_SCROLLBAR, isScrollbar } from '../js/scrollbar.js';
import { DEFAULT_CURSOR, cursorValues, isCursor } from '../js/cursor.js';
import { deriveTheme } from '../js/color.js';
import { processSteps, processSvg, topologySvg } from '../js/diagrams.js';
import { isEarned } from '../js/timeline-data.js';

const SITE_URL = 'https://osamaal-harbi.github.io/CV/';
const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ar = v => (v && typeof v === 'object' ? (v.ar || v.en || '') : String(v ?? ''));
const en = v => (v && typeof v === 'object' ? (v.en || v.ar || '') : String(v ?? ''));
const has = (v, lang) => Boolean(v && typeof v === 'object' ? v[lang] : v);
const https = v => (/^https:\/\/[^\s"<>]+$/.test(String(v || '')) ? String(v) : '');
const asset = v => (/^[\w\-./]+$/.test(String(v || '')) && !String(v).includes('..') ? String(v) : '');
// Meta descriptions: one line, no invisible direction marks (link previews show them as boxes)
const clip = (text, max = 160) => { const s = String(text).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };
const jsonLd = obj => JSON.stringify(obj, null, 2).replace(/</g, '\\u003c');
const dateText = (d, lang) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d || ''))) return '';
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
};

// Articles load one script of this site (js/copy-code.js: a Copy button on code blocks); every other page runs none
const cspFor = scripts => `default-src 'self'; script-src ${scripts ? "'self'" : "'none'"}; style-src 'self'; font-src 'self'; img-src 'self' data: https:; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; upgrade-insecure-requests`;

function page({ path, title, description, image, type = 'article', ld, body, scrollbar, cursor, script = '', lang = 'ar' }) {
    const url = new URL(path, SITE_URL).href;
    const img = image ? new URL(image, SITE_URL).href : new URL('assets/img/og-image.jpg', SITE_URL).href;
    const depth = '../'.repeat(path.split('/').length - 1);   // projects/x.html, blog/ → ../ ; hire.html → ''
    const isEn = lang === 'en';
    const home = `${depth}${isEn ? 'en.html' : ''}`;
    const nav = isEn
        ? `<a href="${home}#portfolio" class="hover:text-primary">Projects</a>
                <a href="${depth}${BLOG_INDEX}" class="hover:text-primary">Articles</a>
                <a href="${home}#contact" class="hover:text-primary">Contact</a>`
        : `<a href="${depth}#portfolio" class="hover:text-primary">المشاريع <span lang="en">· Projects</span></a>
                <a href="${depth}${BLOG_INDEX}" class="hover:text-primary">المقالات <span lang="en">· Articles</span></a>
                <a href="${depth}#contact" class="hover:text-primary">تواصل <span lang="en">· Contact</span></a>`;
    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'ar'}" dir="${isEn ? 'ltr' : 'rtl'}" data-scrollbar="${isScrollbar(scrollbar) ? scrollbar : DEFAULT_SCROLLBAR}" data-cursor="${isCursor(cursor) ? cursor : DEFAULT_CURSOR}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta http-equiv="Content-Security-Policy" content="${cspFor(script)}">
    <meta name="referrer" content="strict-origin-when-cross-origin">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta name="robots" content="index, follow">
    <link rel="canonical" href="${esc(url)}">
    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="Osama Al-Harbi">
    <meta property="og:locale" content="${isEn ? 'en_US' : 'ar_SA'}">
    <meta property="og:locale:alternate" content="${isEn ? 'ar_SA' : 'en_US'}">
    <meta property="og:url" content="${esc(url)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:image" content="${esc(img)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(description)}">
    <meta name="twitter:image" content="${esc(img)}">
    <meta name="theme-color" content="#2563eb">
    <link rel="icon" href="${depth}assets/icons/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="${depth}assets/icons/favicon-32.png" sizes="32x32" type="image/png">
    <link rel="apple-touch-icon" href="${depth}assets/icons/apple-touch-icon.png">
    <link rel="stylesheet" href="${depth}assets/css/tailwind.css">
    <link rel="stylesheet" href="${depth}assets/css/site-fonts.css">
    <link rel="stylesheet" href="${depth}assets/css/site-cursor.css">
    <script type="application/ld+json">
${jsonLd(ld)}
    </script>${script ? `\n    <script src="${depth}${script}" defer></script>` : ''}
</head>
<body class="bg-gray-50 text-gray-800 font-sans min-h-screen flex flex-col">
    <header class="bg-white border-b border-gray-200">
        <nav class="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between gap-4 text-sm font-bold">
            <a href="${home || './'}" class="text-xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r from-primary to-secondary">OSAMA.</a>
            <span class="flex gap-4">
                ${nav}
            </span>
        </nav>
    </header>
    <main class="flex-1 w-full max-w-3xl mx-auto px-4 py-10 space-y-10">
${body}
    </main>
    <footer class="border-t border-gray-200 bg-white text-center text-xs text-gray-500 py-6">
        <a href="${home || './'}" class="font-bold text-primary hover:underline">osamaal-harbi.github.io/CV</a>
        <span class="mx-2" aria-hidden="true">·</span>
        <a href="${depth}privacy.html" class="hover:underline">${isEn ? 'Privacy policy' : 'سياسة الخصوصية <span lang="en">· Privacy</span>'}</a>
    </footer>
</body>
</html>
`;
}

const person = data => ({ '@type': 'Person', name: en(data?.profile?.name) || 'Osama Al-Harbi', alternateName: ar(data?.profile?.name) || undefined, url: SITE_URL });
const kindBadge = (item, lang) => {
    const kind = postKind(item);
    if (kind === 'article') return '';
    return `<span class="inline-flex items-center gap-1 text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded-full font-bold"><i class="fas ${POST_KINDS[kind].icon}" aria-hidden="true"></i>${esc(POST_KINDS[kind][lang])}</span>`;
};
const chips = list => (list || []).map(t => `<span class="text-xs px-3 py-1 bg-blue-50 text-blue-700 rounded-full font-bold" dir="ltr">${esc(t)}</span>`).join('');

// ─── Projects ───
// The project's diagrams (js/diagrams.js) as static SVG; each device's commands and the process steps as text
function diagramsBlock(item, lang, h) {
    const isAr = lang === 'ar';
    const parts = [];
    const topo = topologySvg(item.topology, { title: `${isAr ? 'مخطط الشبكة' : 'Network topology'}: ${(isAr ? ar : en)(item.title)}` });
    if (topo) {
        const cli = (item.topology.nodes || []).filter(n => n.cli?.length).map(n => `<details class="dg-cli"><summary class="text-sm font-bold cursor-pointer" dir="ltr">${esc(n.id)}${n.label && n.label !== n.id ? ` — ${esc(n.label)}` : ''}</summary><pre>${n.cli.map(c => `${esc(n.id)}# ${esc(c)}`).join('\n')}</pre></details>`).join('');
        parts.push(`<section><h${h} class="font-bold text-sm mb-2">${isAr ? 'مخطط الشبكة' : 'Network topology'}</h${h}><div class="dg-wrap" dir="ltr">${topo}</div>${cli ? `<p class="text-xs text-gray-500 mt-3">${isAr ? 'الأوامر المستخدمة على كل جهاز:' : 'Commands used on each device:'}</p>${cli}` : ''}</section>`);
    }
    const proc = processSvg(item.process, { lang, title: `${isAr ? 'مسار العمل' : 'Process flow'}: ${(isAr ? ar : en)(item.title)}` });
    if (proc) parts.push(`<section><h${h} class="font-bold text-sm mb-2">${isAr ? 'مسار العمل' : 'Process flow'}</h${h}><div class="dg-wrap">${proc}</div><ol class="sr-only">${processSteps(item.process, lang).map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>`);
    return parts.join('\n            ');
}

function projectBlock(item, lang) {
    const L = lang === 'ar'
        ? { tech: 'التقنيات المستخدمة', challenges: 'التحديات', results: 'النتائج والإنجازات', live: 'عرض مباشر', back: 'كل المشاريع' }
        : { tech: 'Technologies', challenges: 'Challenges', results: 'Results & achievements', live: 'Live demo', back: 'All projects' };
    const pick = lang === 'ar' ? ar : en;
    const text = v => esc(pick(v)).replace(/\n+/g, '<br>');
    const link = https(item.link), live = https(item.liveUrl);
    // Arabic block: title h1, sections h2; English block: title h2, sections h3 (headings never skip a level)
    const t = lang === 'ar' ? 1 : 2, h = t + 1;
    return `        <article lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 md:p-8 space-y-5">
            <h${t} class="text-3xl font-extrabold text-gray-900">${esc(pick(item.title))}</h${t}>
            ${item.desc ? `<p class="text-gray-600 leading-relaxed">${text(item.desc)}</p>` : ''}
            ${item.technologies?.length ? `<section><h${h} class="font-bold text-sm mb-3">${L.tech}</h${h}><div class="flex flex-wrap gap-2">${chips(item.technologies)}</div></section>` : ''}
            ${has(item.details?.challenges, lang) || has(item.details?.challenges, 'ar') ? `<section><h${h} class="font-bold text-sm mb-2">${L.challenges}</h${h}><p class="text-gray-600 text-sm leading-relaxed bg-yellow-50 p-3 rounded-xl border border-yellow-100">${text(item.details.challenges)}</p></section>` : ''}
            ${has(item.details?.results, lang) || has(item.details?.results, 'ar') ? `<section><h${h} class="font-bold text-sm mb-2">${L.results}</h${h}><p class="text-gray-600 text-sm leading-relaxed bg-green-50 p-3 rounded-xl border border-green-100">${text(item.details.results)}</p></section>` : ''}
            ${diagramsBlock(item, lang, h)}
            ${link || live ? `<p class="flex flex-wrap gap-3 pt-2">${link ? `<a href="${esc(link)}" rel="noopener noreferrer" class="px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-bold">GitHub</a>` : ''}${live ? `<a href="${esc(live)}" rel="noopener noreferrer" class="px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold">${L.live}</a>` : ''}</p>` : ''}
            <p><a href="../#portfolio" class="text-sm font-bold text-primary hover:underline">${L.back}</a></p>
        </article>`;
}

export function projectPage({ slug, item }, data) {
    const path = projectPath(slug);
    const image = asset(item.image);
    const body = [
        image ? `        <img src="../${esc(image)}" alt="${esc(ar(item.title))}" class="w-full aspect-video object-cover rounded-3xl border border-gray-200" width="1200" height="675">` : '',
        projectBlock(item, 'ar'),
        has(item.title, 'en') || has(item.desc, 'en') ? projectBlock(item, 'en') : ''
    ].filter(Boolean).join('\n');
    return page({
        path,
        title: `${ar(item.title)} | ${ar(data?.profile?.name) || 'أسامة الحربي'}`,
        description: clip(ar(item.desc) || en(item.desc) || ar(item.title)),
        image,
        ld: {
            '@context': 'https://schema.org',
            '@type': https(item.link) ? 'SoftwareSourceCode' : 'CreativeWork',
            name: en(item.title), alternateName: ar(item.title),
            description: en(item.desc) || ar(item.desc),
            url: new URL(path, SITE_URL).href,
            ...(https(item.link) ? { codeRepository: https(item.link) } : {}),
            ...(item.technologies?.length ? { keywords: item.technologies.join(', ') } : {}),
            ...(image ? { image: new URL(image, SITE_URL).href } : {}),
            author: person(data)
        },
        body,
        scrollbar: data?.scrollbar,
        cursor: data?.cursor
    });
}

// ─── Blog ───
function postBlock(item, lang) {
    const pick = lang === 'ar' ? ar : en;
    const date = dateText(item.date, lang);
    const minutes = readingMinutes(pick(item.body));
    const meta = [date, lang === 'ar' ? `${minutes} د قراءة` : `${minutes} min read`].filter(Boolean).join(' · ');
    return `        <article lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 md:p-8 space-y-4">
            <h${lang === 'ar' ? 1 : 2} class="text-3xl font-extrabold text-gray-900 leading-tight">${esc(pick(item.title))}</h${lang === 'ar' ? 1 : 2}>
            <p class="text-xs text-gray-500">${esc(meta)}</p>
            ${item.tags?.length || postKind(item) !== 'article' ? `<div class="flex flex-wrap gap-2">${kindBadge(item, lang)}${chips(item.tags)}</div>` : ''}
            <div class="readme">${renderMarkdown(pick(item.body), { assetBase: '../' })}</div>
            <p><a href="./" class="text-sm font-bold text-primary hover:underline">${lang === 'ar' ? 'كل المقالات' : 'All articles'}</a></p>
        </article>`;
}

export function postPage({ slug, item }, data) {
    const path = postPath(slug);
    const image = asset(item.image);
    const description = clip(ar(item.summary) || plainText(ar(item.body)) || ar(item.title));
    const body = [
        image ? `        <img src="../${esc(image)}" alt="${esc(ar(item.title))}" class="w-full aspect-video object-cover rounded-3xl border border-gray-200" width="1200" height="675">` : '',
        postBlock(item, 'ar'),
        has(item.title, 'en') && has(item.body, 'en') ? postBlock(item, 'en') : ''
    ].filter(Boolean).join('\n');
    return page({
        path,
        title: `${ar(item.title)} | ${ar(data?.profile?.name) || 'أسامة الحربي'}`,
        description,
        image,
        ld: {
            '@context': 'https://schema.org',
            '@type': 'BlogPosting',
            headline: ar(item.title),
            alternativeHeadline: en(item.title) !== ar(item.title) ? en(item.title) : undefined,
            description,
            ...(/^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? { datePublished: item.date } : {}),
            inLanguage: has(item.body, 'en') ? ['ar', 'en'] : 'ar',
            ...(item.tags?.length ? { keywords: item.tags.join(', ') } : {}),
            ...(image ? { image: new URL(image, SITE_URL).href } : {}),
            mainEntityOfPage: new URL(path, SITE_URL).href,
            author: person(data)
        },
        body,
        scrollbar: data?.scrollbar,
        cursor: data?.cursor,
        script: 'js/copy-code.js'
    });
}

export function blogIndex(data) {
    const posts = postPages(data);
    const card = ({ slug, item }) => `            <li class="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                <a href="${esc(`${slug}.html`)}" class="block space-y-2">
                    <h2 class="text-xl font-bold text-gray-900 hover:text-primary">${esc(ar(item.title))}</h2>
                    ${has(item.title, 'en') && en(item.title) !== ar(item.title) ? `<p class="text-sm font-bold text-gray-500" lang="en" dir="ltr">${esc(en(item.title))}</p>` : ''}
                    <p class="text-xs text-gray-500 flex flex-wrap items-center gap-2">${kindBadge(item, 'ar')}${esc(dateText(item.date, 'ar'))}</p>
                    <p class="text-sm text-gray-600 leading-relaxed">${esc(clip(ar(item.summary) || plainText(ar(item.body)), 220))}</p>
                </a>
            </li>`;
    return page({
        path: BLOG_INDEX,
        title: `المقالات | ${ar(data?.profile?.name) || 'أسامة الحربي'}`,
        description: 'مقالات تقنية في الشبكات والتحول الرقمي والدعم التقني — Articles on networking, digital transformation and IT support.',
        type: 'website',
        ld: {
            '@context': 'https://schema.org', '@type': 'Blog', name: 'المقالات — Articles',
            url: new URL(BLOG_INDEX, SITE_URL).href, author: person(data),
            blogPost: posts.map(({ slug, item }) => ({ '@type': 'BlogPosting', headline: ar(item.title), url: new URL(postPath(slug), SITE_URL).href, ...(item.date ? { datePublished: item.date } : {}) }))
        },
        body: `        <h1 class="text-4xl font-extrabold">المقالات <span class="text-gray-400 text-2xl" lang="en">Articles</span></h1>
        ${posts.length ? `<ul class="space-y-4">\n${posts.map(card).join('\n')}\n        </ul>` : '<p class="text-gray-500">لا توجد مقالات بعد.</p>'}`,
        scrollbar: data?.scrollbar,
        cursor: data?.cursor
    });
}

// ─── One-page profile for recruiters (hire.html, hire-en.html) ───
// The CV on one screen: who, availability, how to reach, then the evidence (highlights, skills, experience, three
// projects, earned certificates, education, languages). Only what the site shows publicly. Prints on one page.
export const HIRE_PATHS = { ar: 'hire.html', en: 'hire-en.html' };
const shownList = (data, key) => ((data?.visibility?.sections || []).includes(key) ? [] : (data?.[key] || []).filter(i => i && !i.hidden));
const digits = v => String(v || '').replace(/\D/g, '');

export function recruiterPage(data, lang) {
    const isEn = lang === 'en';
    const pick = isEn ? en : ar;
    const L = isEn
        ? { email: 'Email', whatsapp: 'WhatsApp', cv: 'Download CV (PDF)', ats: 'Plain-text CV', full: 'Full portfolio', other: 'العربية',
            summary: 'Summary', highlights: 'In numbers', skills: 'Key skills', exp: 'Experience', projects: 'Selected projects',
            certs: 'Certifications', verify: 'Verify', edu: 'Education', langs: 'Languages', available: 'Open to work', more: 'Project page' }
        : { email: 'البريد', whatsapp: 'واتساب', cv: 'تحميل السيرة (PDF)', ats: 'سيرة نصية (ATS)', full: 'الموقع الكامل', other: 'English',
            summary: 'نبذة', highlights: 'بالأرقام', skills: 'أبرز المهارات', exp: 'الخبرات', projects: 'مشاريع مختارة',
            certs: 'الشهادات', verify: 'تحقق', edu: 'التعليم', langs: 'اللغات', available: 'متاح للعمل', more: 'صفحة المشروع' };
    const p = data?.profile || {};
    const a = data?.availability || {};
    const name = pick(p.name) || (isEn ? 'Osama Al-Harbi' : 'أسامة الحربي');
    const image = asset(p.image);
    const cv = asset(p.cv) && /\.pdf$/i.test(p.cv) ? p.cv : '';
    const wa = digits(p.phone);
    const linkedin = https(p.linkedin);
    const btn = 'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold';
    const contact = [
        p.email ? `<a href="mailto:${esc(p.email)}" class="${btn} bg-primary text-white">${L.email} <span dir="ltr" class="font-normal">${esc(p.email)}</span></a>` : '',
        wa ? `<a href="https://wa.me/${wa}" rel="noopener noreferrer" class="${btn} bg-green-700 text-white">${L.whatsapp} <span dir="ltr" class="font-normal">+${wa}</span></a>` : '',
        linkedin ? `<a href="${esc(linkedin)}" rel="noopener noreferrer" class="${btn} bg-blue-700 text-white">LinkedIn</a>` : '',
        cv ? `<a href="${esc(cv)}" class="${btn} bg-gray-900 text-white" download>${L.cv}</a>` : '',
        `<a href="resume-ats.html" class="${btn} border border-gray-300">${L.ats}</a>`,
        `<a href="${isEn ? 'en.html' : './'}" class="${btn} border border-gray-300">${L.full}</a>`
    ].filter(Boolean).join('\n                ');
    const section = (title, inner) => (inner ? `        <section class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 space-y-3 break-inside-avoid">
            <h2 class="text-lg font-extrabold text-gray-900">${title}</h2>
${inner}
        </section>` : '');
    const summary = clip(pick(p.summary), 420);
    const highlights = shownList(data, 'highlights').slice(0, 4).map(h => `<li class="bg-gray-50 rounded-2xl p-3"><span class="block text-2xl font-black text-primary" dir="ltr">${esc(h.value)}</span><span class="text-xs text-gray-600">${esc(pick(h.label))}</span></li>`).join('');
    const skills = shownList(data, 'skills').filter(s => s.category !== 'soft').slice(0, 12).map(s => `<span class="text-xs px-3 py-1 bg-blue-50 text-blue-700 rounded-full font-bold">${esc(pick(s))}</span>`).join('');
    const exp = shownList(data, 'experience').slice(0, 3).map(x => `<li><p class="font-bold text-gray-900">${esc(pick(x.role))}</p><p class="text-sm text-gray-600">${esc(pick(x.company))}${pick(x.period) ? ` · ${esc(pick(x.period))}` : ''}</p></li>`).join('');
    const projects = projectPages(data).slice(0, 3).map(({ slug, item }) => `<li class="border-t border-gray-100 pt-3 first:border-0 first:pt-0"><a href="${esc(projectPath(slug))}" class="font-bold text-gray-900 hover:text-primary">${esc(pick(item.title))}</a>
                <p class="text-sm text-gray-600 mt-1">${esc(clip(pick(item.desc), 150))}</p>${item.technologies?.length ? `<div class="flex flex-wrap gap-1 mt-2">${chips(item.technologies.slice(0, 5))}</div>` : ''}</li>`).join('');
    const certs = shownList(data, 'certificates').filter(isEarned).slice(0, 6).map(c => `<li class="flex items-start justify-between gap-3"><span><span class="font-bold text-gray-900">${esc(pick(c.name))}</span>${pick(c.issuer) ? `<span class="block text-xs text-gray-500">${esc(pick(c.issuer))}${pick(c.date) ? ` · ${esc(pick(c.date))}` : ''}</span>` : ''}</span>${https(c.url) ? `<a href="${esc(https(c.url))}" rel="noopener noreferrer" class="shrink-0 text-xs font-bold text-primary hover:underline">${L.verify}</a>` : ''}</li>`).join('');
    const edu = shownList(data, 'education').slice(0, 1).map(x => `<p class="font-bold text-gray-900">${esc(pick(x.degree))}</p><p class="text-sm text-gray-600">${esc(pick(x.institution))}${pick(x.period) ? ` · ${esc(pick(x.period))}` : ''}</p>${pick(x.description) ? `<p class="text-sm text-gray-600">${esc(pick(x.description).split('\n')[0])}</p>` : ''}`).join('');
    const langs = shownList(data, 'languages').map(l => `<li><span class="font-bold">${esc(pick(l.name))}</span>${pick(l.level) ? ` — ${esc(pick(l.level))}` : ''}</li>`).join('');
    const availability = a.enabled ? [pick(a.status) || L.available, pick(a.roles), pick(a.types)].filter(Boolean) : [];
    const body = [
        `        <section class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 md:p-8 space-y-4">
            <div class="flex items-center gap-5">
                ${image ? `<img src="${esc(image)}" alt="${esc(name)}" width="96" height="96" class="w-24 h-24 rounded-2xl object-cover border border-gray-200">` : ''}
                <div class="min-w-0">
                    <h1 class="text-3xl font-extrabold text-gray-900">${esc(name)}</h1>
                    <p class="font-bold text-primary mt-1">${esc(pick(p.title))}</p>
                    ${pick(p.location) ? `<p class="text-sm text-gray-500 mt-1">${esc(pick(p.location))}</p>` : ''}
                </div>
            </div>
            ${availability.length ? `<p class="flex flex-wrap gap-2">${availability.map((t, i) => `<span class="text-xs px-3 py-1 rounded-full font-bold ${i === 0 ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}">${esc(t)}</span>`).join('')}</p>` : ''}
            <p class="flex flex-wrap gap-2 print:hidden">
                ${contact}
            </p>
            <p class="text-xs"><a href="${HIRE_PATHS[isEn ? 'ar' : 'en']}" lang="${isEn ? 'ar' : 'en'}" class="font-bold text-gray-500 hover:text-primary">${L.other}</a></p>
        </section>`,
        section(L.summary, summary ? `            <p class="text-gray-700 leading-relaxed">${esc(summary)}</p>` : ''),
        section(L.highlights, highlights ? `            <ul class="grid grid-cols-2 md:grid-cols-4 gap-3">${highlights}</ul>` : ''),
        section(L.skills, skills ? `            <div class="flex flex-wrap gap-2">${skills}</div>` : ''),
        section(L.exp, exp ? `            <ul class="space-y-3">${exp}</ul>` : ''),
        section(L.projects, projects ? `            <ul class="space-y-3">${projects}</ul>` : ''),
        section(L.certs, certs ? `            <ul class="space-y-3">${certs}</ul>` : ''),
        `        <div class="grid md:grid-cols-2 gap-6">
${section(L.edu, edu ? `            ${edu}` : '')}
${section(L.langs, langs ? `            <ul class="space-y-1 text-sm text-gray-700">${langs}</ul>` : '')}
        </div>`
    ].filter(Boolean).join('\n');
    return page({
        path: HIRE_PATHS[lang],
        lang,
        type: 'profile',
        title: `${name} — ${pick(p.title)}`,
        description: clip(`${pick(p.title)}. ${pick(p.location)}. ${summary}`),
        image,
        ld: { '@context': 'https://schema.org', '@type': 'ProfilePage', inLanguage: lang, url: new URL(HIRE_PATHS[lang], SITE_URL).href,
            mainEntity: { ...person(data), jobTitle: en(p.title), ...(p.email ? { email: `mailto:${p.email}` } : {}), ...(linkedin ? { sameAs: [linkedin] } : {}) } },
        body,
        scrollbar: data?.scrollbar,
        cursor: data?.cursor
    });
}

// ─── Privacy policy (privacy.html), Arabic then English ───
// What the site collects and keeps, written from what the code does (js/analytics.js, js/storage.js, js/chat.js).
export const PRIVACY_UPDATED = '2026-12-10';
export function privacyPage(data) {
    const p = data?.profile || {};
    const gemini = data?.assistant?.mode === 'gemini' && https(data?.assistant?.endpoint);
    const mail = p.email ? `<a href="mailto:${esc(p.email)}" class="text-primary font-bold" dir="ltr">${esc(p.email)}</a>` : '';
    const block = (lang, nameText, items) => `        <article lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" class="bg-white rounded-3xl border border-gray-200 shadow-sm p-6 md:p-8 space-y-5 text-gray-700 leading-relaxed">
${items.map(([h, body], i) => (i === 0 ? `            <h${lang === 'ar' ? 1 : 2} class="text-3xl font-extrabold text-gray-900">${h}</h${lang === 'ar' ? 1 : 2}>\n            <p class="text-sm text-gray-500">${body}</p>`
        : `            <section class="space-y-2"><h${lang === 'ar' ? 2 : 3} class="text-lg font-bold text-gray-900">${h}</h${lang === 'ar' ? 2 : 3}>${body}</section>`)).join('\n')}
        </article>`;
    const li = list => `<ul class="list-disc ps-6 space-y-1 text-sm">${list.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul>`;
    const arName = esc(ar(p.name) || 'أسامة الحربي'), enName = esc(en(p.name) || 'Osama Al-Harbi');
    const arBlock = block('ar', arName, [
        ['سياسة الخصوصية', `آخر تحديث: ${esc(dateText(PRIVACY_UPDATED, 'ar'))}`],
        ['من المسؤول عن البيانات', `<p class="text-sm">هذا الموقع الشخصي لـ ${arName}، وهو المسؤول عن أي بيانات تُجمع فيه. للتواصل بخصوص الخصوصية: ${mail}.</p>`],
        ['دون موافقتك', li([
            'لا يُحمَّل Google Analytics ولا Microsoft Clarity، ولا يُرسل أي بيان عن زيارتك لأي جهة تحليل.',
            'يُستضاف الموقع على GitHub Pages، وتُحمَّل بعض المكتبات من jsDelivr، وقد تحتفظ هاتان الخدمتان بعنوان IP في سجلاتهما التقنية كأي موقع على الإنترنت.',
            'الفيديو التعريفي لا يُحمَّل من YouTube إلا عند الضغط عليه، وبالوضع المحسَّن للخصوصية (youtube-nocookie).'
        ])],
        ['بموافقتك', li([
            '<b>Google Analytics 4</b>: الأقسام والصفحات التي تزورها، ونوع الجهاز والمتصفح، والدولة والمدينة التقريبية، ومصدر الزيارة، وأحداث مثل تحميل السيرة الذاتية أو الضغط على وسيلة تواصل. لا تُفعَّل أي ميزات إعلانية.',
            '<b>Microsoft Clarity</b>: خرائط النقر والتمرير وتسجيلات مجهولة للجلسة لتحسين تصميم الموقع، ويُخفي Clarity افتراضياً ما يُكتب في الحقول.',
            'تُحذف هذه البيانات تلقائياً وفق مدة الاحتفاظ المضبوطة في كل خدمة، ولا تُباع ولا تُشارك مع أي طرف آخر.'
        ])],
        ['ما يبقى في جهازك فقط', li([
            'تفضيلات العرض: اللغة والوضع الليلي واختيارك في نافذة الموافقة (localStorage).',
            'محادثة المساعد حتى إغلاق التبويب (sessionStorage).',
            '«مطابقة الوصف الوظيفي» و«أدوات الشبكات» تعمل داخل متصفحك، ولا يُرسل النص أو العناوين التي تكتبها إلى أي مكان.'
        ])],
        ['المساعد (المحادثة)', `<p class="text-sm">${gemini ? 'تُرسل أسئلتك إلى خادم وسيط يملكه صاحب الموقع (Cloudflare Worker) ثم إلى Google Gemini لصياغة الإجابة من بيانات السيرة المنشورة فقط. لا تكتب فيه معلومات شخصية.' : 'يجيب من بيانات الموقع داخل متصفحك، ولا تُرسل أسئلتك إلى أي جهة.'}</p>`],
        ['التواصل', '<p class="text-sm">أزرار البريد والواتساب تفتح التطبيق في جهازك مباشرة، والموقع لا يحفظ رسائلك.</p>'],
        ['حقوقك', `<p class="text-sm">وفق نظام حماية البيانات الشخصية في المملكة العربية السعودية، يمكنك سحب موافقتك في أي وقت من <a href="./?consent" class="text-primary font-bold">إعدادات الخصوصية</a> (أو الرابط أسفل كل صفحة)، وطلب الاطلاع على بياناتك أو حذفها بمراسلة ${mail || 'صاحب الموقع'}.</p>`]
    ]);
    const enBlock = block('en', enName, [
        ['Privacy policy', `Last updated: ${esc(dateText(PRIVACY_UPDATED, 'en'))}`],
        ['Who is responsible', `<p class="text-sm">This is the personal website of ${enName}, who is responsible for any data collected on it. Privacy questions: ${mail}.</p>`],
        ['Without your consent', li([
            'Google Analytics and Microsoft Clarity are not loaded, and nothing about your visit is sent to any analytics service.',
            'The site is hosted on GitHub Pages and some libraries load from jsDelivr; like any website, these services may keep your IP address in their technical logs.',
            'The intro video only loads from YouTube when you click it, in privacy-enhanced mode (youtube-nocookie).'
        ])],
        ['With your consent', li([
            '<b>Google Analytics 4</b>: the sections and pages you visit, device and browser type, approximate country and city, where the visit came from, and events such as downloading the CV or choosing a contact method. No advertising features are enabled.',
            '<b>Microsoft Clarity</b>: click and scroll heatmaps and anonymous session recordings to improve the design; Clarity masks what is typed in fields by default.',
            'This data is deleted automatically after each service’s configured retention period, and is never sold or shared with anyone else.'
        ])],
        ['Kept on your device only', li([
            'Display preferences: language, dark mode and your consent choice (localStorage).',
            'The assistant conversation, until the tab is closed (sessionStorage).',
            'The job matcher and the network tools run in your browser; the text and addresses you enter are not sent anywhere.'
        ])],
        ['The assistant (chat)', `<p class="text-sm">${gemini ? 'Your questions go to a proxy owned by the site owner (a Cloudflare Worker) and then to Google Gemini, which answers from the published CV only. Do not type personal information in it.' : 'It answers from the site’s data in your browser; your questions are not sent anywhere.'}</p>`],
        ['Contact', '<p class="text-sm">The email and WhatsApp buttons open the app on your device; the site does not store your messages.</p>'],
        ['Your rights', `<p class="text-sm">Under Saudi Arabia’s Personal Data Protection Law you can withdraw your consent at any time from <a href="en.html?consent" class="text-primary font-bold">Privacy settings</a> (also linked at the bottom of every page), and ask to see or delete your data by writing to ${mail || 'the site owner'}.</p>`]
    ]);
    return page({
        path: 'privacy.html',
        type: 'website',
        title: `سياسة الخصوصية | Privacy policy — ${ar(p.name) || 'أسامة الحربي'}`,
        description: 'ما يجمعه الموقع وما يبقى في جهازك وحقوقك — What this site collects, what stays on your device, and your rights.',
        ld: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'سياسة الخصوصية — Privacy policy', url: new URL('privacy.html', SITE_URL).href, dateModified: PRIVACY_UPDATED },
        body: `${arBlock}\n${enBlock}`,
        scrollbar: data?.scrollbar,
        cursor: data?.cursor
    });
}

// Every page as { path, html } for the deploy, plus the URLs for the sitemap
export function sitePages(data) {
    const projects = projectPages(data).map(p => ({ path: projectPath(p.slug), html: projectPage(p, data) }));
    const posts = postPages(data);
    const blog = posts.length ? [{ path: `${BLOG_INDEX}index.html`, url: BLOG_INDEX, html: blogIndex(data) },
        ...posts.map(p => ({ path: postPath(p.slug), html: postPage(p, data), lastmod: p.item.date }))] : [];
    const profile = [
        { path: HIRE_PATHS.ar, html: recruiterPage(data, 'ar') },
        { path: HIRE_PATHS.en, html: recruiterPage(data, 'en') },
        { path: 'privacy.html', html: privacyPage(data), lastmod: PRIVACY_UPDATED }
    ];
    return [...projects, ...blog, ...profile].map(p => ({ ...p, url: new URL(p.url || p.path, SITE_URL).href }));
}

// Adds the pages to sitemap.xml (before </urlset>)
export function addToSitemap(xml, pages, date) {
    const entries = pages.map(p => `  <url>
    <loc>${esc(p.url)}</loc>
    <lastmod>${/^\d{4}-\d{2}-\d{2}$/.test(String(p.lastmod || '')) ? p.lastmod : date}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`).join('\n');
    return entries ? xml.replace('</urlset>', `${entries}\n</urlset>`) : xml;
}

export const fontsCss = stack => `:root { --font-stack: ${stack}; }\n`;

// The mouse cursor for these pages (they run no JavaScript): the chosen style in the owner's colours
export function cursorCss(data) {
    const style = isCursor(data?.cursor) ? data.cursor : DEFAULT_CURSOR;
    if (style === 'classic') return '/* system cursor */\n';
    const { light, dark } = deriveTheme(data?.theme || {});
    const vars = c => { const v = cursorValues(style, c); return `--cursor-arrow: ${v.arrow}; --cursor-hand: ${v.hand};`; };
    return `:root { ${vars(light)} }\n.dark { ${vars(dark)} }\n`;
}
