// Render engine: builds every section from data.json (all values escaped).
import { state } from './state.js';
import { escapeHTML, imageSrc, safeAssetUrl, safeUrl, showToast, skillLevel, skillStep, skillStyle, youtubeId } from './utils.js';
import { t, ui } from './i18n.js';
import { postPages, postPath } from './pages.js';
import { readingMinutes, plainText } from './markdown.js';
import { POST_KINDS, postKind } from './post-kinds.js';
import { renderTimeline } from './timeline.js';
import { isEarned } from './timeline-data.js';

let twInterval     = null;

const WC = {
    experience:   'relative group mb-8',
    education:    'relative group mb-6',
    volunteer:    'relative group mb-6',
    projects:     'tilt relative group bg-white dark:bg-cardBg rounded-2xl border border-gray-200 dark:border-gray-700 flex flex-col h-full shadow-sm',
    certificates: 'relative group flex items-center gap-4 bg-white dark:bg-cardBg p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition',
    workshops:    'relative group bg-white dark:bg-cardBg p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition',
    languages:    'relative group flex items-center gap-3 bg-white dark:bg-cardBg px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition',
    testimonials: 'relative group flex flex-col gap-4 bg-white dark:bg-cardBg p-6 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition',
    highlights:   'relative group bg-white dark:bg-cardBg rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-sm text-center',
    readiness:    'relative group flex gap-3 bg-white dark:bg-cardBg p-4 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm',
    posts:        'relative group flex flex-col bg-white dark:bg-cardBg p-6 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition'
};

const SKILL_TAB_ON  = 'px-4 py-1.5 text-xs font-bold rounded-full bg-primary text-white transition';
const SKILL_TAB_OFF = 'px-4 py-1.5 text-xs font-bold rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 transition';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Hidden items (item.hidden) and sections (data.json → visibility.sections) are skipped for visitors;
// the admin still sees them, dimmed and labelled, to switch them back on.
const isShown = item => state.isAdmin || !item?.hidden;
const shownOnly = list => (list || []).filter(item => !item?.hidden);

function applySectionVisibility() {
    const off = new Set(state.appData.visibility?.sections || []);
    document.querySelectorAll('[data-section]').forEach(el => {
        const hidden = off.has(el.dataset.section);
        el.classList.toggle('section-off', hidden && !state.isAdmin);
        el.classList.toggle('section-off-admin', hidden && state.isAdmin);
    });
}

export function renderAll() {
    applySectionVisibility();
    renderProfile();
    renderAvailability();
    renderRecruiterLink();
    renderStats();
    renderSection('experience',   state.appData.experience   || [], renderExperienceItem,  WC.experience);
    renderSection('education',    state.appData.education    || [], renderEducationItem,   WC.education);
    renderSection('volunteer',    state.appData.volunteer    || [], renderVolunteerItem,   WC.volunteer);
    setSkillTab(state.activeSkillTab);
    renderSection('certificates', state.appData.certificates || [], renderCertItem,        WC.certificates);
    renderCertFilters();
    renderSection('workshops',    state.appData.workshops    || [], renderWorkshopItem,    WC.workshops);
    renderSection('languages',    state.appData.languages    || [], renderLanguageItem,    WC.languages);
    renderSection('testimonials', state.appData.testimonials || [], renderTestimonialItem, WC.testimonials);
    renderSection('highlights',   state.appData.highlights   || [], renderHighlightItem,   WC.highlights);
    renderSection('readiness',    state.appData.readiness    || [], renderReadinessItem,   WC.readiness);
    renderPosts();
    renderVerifiedCount();
    renderTimeline();
    hideEmptyForVisitors(['testimonials', 'posts', 'highlights', 'readiness']);
    // Projects: filters first, then filtered grid
    renderProjectFilters();
    renderFilteredProjects();
    updatePrintHeader();
    if (state.isAdmin) import('./admin.js').then(m => m.enableSorting()).catch(() => showToast('تعذّر تحميل أداة الترتيب', 'error'));
    setTimeout(() => window.AOS?.refresh(), 50);
}

// ─── Formatting helpers ───────────────────────────────
const MONTHS_EN = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const MONTHS_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

// Plain-string dates such as "January 2025" are shown with Arabic month names in the Arabic UI.
export function localDate(value) {
    const text = t(value);
    if (state.currentLang !== 'ar') return text;
    return text.replace(/\b([A-Za-z]+)(\s+\d{4})\b/g, (match, month, year) => {
        const i = MONTHS_EN.indexOf(month.toLowerCase());
        return i === -1 ? match : MONTHS_AR[i] + year;
    });
}

// Multi-line descriptions (blank-line separated in data.json) become a bullet list.
function renderDescription(value) {
    const lines = t(value).split(/\n+/).map(s => s.trim()).filter(Boolean);
    if (lines.length === 0) return '';
    if (lines.length === 1) return `<p class="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">${escapeHTML(lines[0])}</p>`;
    return `<ul class="list-disc ps-5 space-y-1.5 text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
        ${lines.map(line => `<li>${escapeHTML(line)}</li>`).join('')}
    </ul>`;
}

function periodBadge(value, extraClass = 'mb-3') {
    const text = localDate(value);
    return text ? `<span class="inline-block bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded text-xs ${extraClass} font-bold">${escapeHTML(text)}</span>` : '';
}

// ─── Profile ──────────────────────────────────────────
function renderProfile() {
    const p = state.appData.profile;
    if (!p) return;

    updateText('profile.name',    t(p.name));
    updateText('profile.summary', t(p.summary));

    const fallback = 'assets/img/avatar.svg';
    const imgEl = document.getElementById('profile-img');
    if (imgEl) {
        imgEl.onerror = () => { imgEl.onerror = null; imgEl.src = fallback; };
        const src = imageSrc(p.image, state.previewImages) || fallback;
        if (imgEl.getAttribute('src') !== src) imgEl.src = src;
        imgEl.alt = t(p.name);
    }

    typeWriter(t(p.title), 'typewriter');
    renderIntroVideo(p);

    const locEl = document.getElementById('profile-location');
    if (locEl) locEl.textContent = t(p.location);

    const emailDisplay = document.getElementById('contact-email-display');
    if (emailDisplay) emailDisplay.textContent = p.email || '';
    const locDisplay = document.getElementById('contact-location-display');
    if (locDisplay) locDisplay.textContent = t(p.location);

    renderWhatsApp(p);

    // CV download buttons follow profile.cv (the static href is the fallback)
    // A CV hosted elsewhere (e.g. Google Drive) opens in a new tab; a file on this site downloads.
    const cv = safeAssetUrl(p.cv);
    if (cv) document.querySelectorAll('[data-cv-link]').forEach(a => {
        a.href = cv;
        const external = /^https:/i.test(cv);
        if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; a.removeAttribute('download'); }
        else { a.removeAttribute('target'); a.removeAttribute('rel'); a.setAttribute('download', ''); }
    });
    renderCvVersions();
}

// One CV per career track (IT support, networking, digital transformation…) plus the plain ATS page
function renderCvVersions() {
    const box = document.getElementById('cv-versions');
    const list = document.getElementById('cv-versions-list');
    if (!box || !list) return;
    const versions = (state.appData.cvVersions || []).map(v => ({ label: t(v.label), url: safeAssetUrl(v.file) })).filter(v => v.label && v.url);
    box.classList.toggle('hidden', !versions.length);
    const chip = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-cardBg font-bold text-gray-700 dark:text-gray-200 hover:border-primary transition';
    list.innerHTML = versions.map(v => {
        const external = /^https:/i.test(v.url);
        return `<a href="${escapeHTML(v.url)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : 'download'} data-track="cv_version_download" class="${chip}"><i class="fas fa-file-pdf text-red-700 dark:text-red-400" aria-hidden="true"></i>${escapeHTML(v.label)}</a>`;
    }).join('') + `<a href="resume-ats.html" data-track="cv_ats" class="${chip}"><i class="fas fa-align-left" aria-hidden="true"></i>${escapeHTML(ui('cv_ats'))}</a>`;
}

// ─── WhatsApp (wa.me link from profile.phone, with a greeting in the visitor's language) ───
export function whatsAppUrl(profile, lang) {
    const digits = String(profile?.phone || '').replace(/\D/g, '');
    if (digits.length < 8) return '';
    const first = (profile.name?.[lang] || profile.name?.en || '').trim().split(/\s+/)[0] || '';
    const text  = lang === 'ar'
        ? `مرحباً ${first}، اطّلعت على موقعك الشخصي وأودّ التواصل معك.`
        : `Hello ${first}, I visited your portfolio and would like to get in touch.`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

// +966537820694 → +966 53 782 0694 (other numbers are shown as stored)
function formatPhone(phone) {
    const m = String(phone || '').replace(/[\s-]/g, '').match(/^\+966(5\d)(\d{3})(\d{4})$/);
    return m ? `+966 ${m[1]} ${m[2]} ${m[3]}` : String(phone || '');
}

function renderWhatsApp(p) {
    const card = document.getElementById('contact-whatsapp');
    if (!card) return;
    const url = whatsAppUrl(p, state.currentLang);
    card.classList.toggle('hidden', !url);
    if (!url) return;
    card.href = url;
    card.setAttribute('aria-label', `WhatsApp: ${formatPhone(p.phone)}`);
    const num = document.getElementById('contact-whatsapp-number');
    if (num) num.textContent = formatPhone(p.phone);
}

// One-page profile for recruiters (hire.html / hire-en.html, written at deploy) in the page's language
function renderRecruiterLink() {
    const link = document.getElementById('recruiter-page');
    if (link) link.setAttribute('href', state.currentLang === 'en' ? 'hire-en.html' : 'hire.html');
}

// ─── "Open to work" badge ─────────────────────────────
function renderAvailability() {
    const badge = document.getElementById('availability-badge');
    if (!badge) return;
    const a = state.appData.availability;
    badge.classList.toggle('hidden', !a?.enabled);
    if (!a?.enabled) return;
    document.getElementById('availability-status').textContent = t(a.status) || ui('open_to_work');
    document.getElementById('availability-details').textContent = [t(a.roles), t(a.cities), t(a.types)].filter(Boolean).join(' · ');
    // Optional booking page (Calendly, Google Calendar appointment schedule…): https links only
    const book = document.getElementById('availability-book');
    const url = safeUrl(a.booking);
    if (book) {
        book.classList.toggle('hidden', !url);
        book.href = url || '#';
    }
}

// Intro video: a YouTube thumbnail until it is clicked (no YouTube request, cookie or script before that)
function renderIntroVideo(p) {
    const box = document.getElementById('intro-video');
    if (!box) return;
    const id = youtubeId(p.video);
    box.classList.toggle('hidden', !id);
    if (!id || box.dataset.videoId === id) return;
    box.dataset.videoId = id;
    document.getElementById('intro-video-thumb').src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function playIntroVideo() {
    const box = document.getElementById('intro-video');
    const id = box?.dataset.videoId;
    if (!id || !/^[\w-]{11}$/.test(id)) return;
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&hl=${state.currentLang}`;
    frame.title = ui('video_title');
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.className = 'absolute inset-0 w-full h-full';
    document.getElementById('intro-video-play')?.replaceWith(frame);
    frame.focus();
}

// ─── Home stats (computed from data.json instead of hard-coded numbers) ───
export function computeStats(data) {
    const years = (data.education || [])
        .filter(e => !e.hidden)
        .flatMap(e => [e.period?.en, e.period?.ar, typeof e.period === 'string' ? e.period : ''])
        .flatMap(text => String(text || '').match(/\b(?:19|20)\d{2}\b/g) || [])
        .map(Number);
    return {
        certificates:   shownOnly(data.certificates).filter(isEarned).length,
        volunteerHours: shownOnly(data.volunteer).reduce((sum, v) => sum + (Number.parseInt(v.hours, 10) || 0), 0),
        projects:       shownOnly(data.projects).length,
        graduationYear: years.length ? Math.max(...years) : 0
    };
}

function renderStats() {
    const stats = computeStats(state.appData);
    document.querySelectorAll('.stat-number[data-stat]').forEach(el => {
        const value = stats[el.dataset.stat] ?? 0;
        el.dataset.target = String(value);
        el.closest('.stat-card')?.classList.toggle('hidden', value === 0);
        // "1 Project", not "1 Projects"
        const label = el.closest('.stat-card')?.querySelector('[data-lang^="stat_certs"], [data-lang^="stat_projects"]');
        if (label) {
            const key = label.dataset.lang.replace(/_one$/, '') + (value === 1 ? '_one' : '');
            if (key !== label.dataset.lang) { label.dataset.lang = key; label.textContent = ui(key); }
        }
        // The real number is in the page right away; it counts up from 0 when scrolled into view
        if (!el.dataset.counting) el.textContent = String(value);
    });
}

// ─── Generic section renderer ─────────────────────────
function renderSection(type, data, contentFn, wrapperClass) {
    const container = document.getElementById(`${type}-container`);
    if (!container) return;
    const hasTimeline = ['experience','education','volunteer'].includes(type);
    container.innerHTML = data.map((item, i) => (isShown(item) ? `
        <div class="${wrapperClass} sortable-item${item.hidden ? ' item-hidden' : ''}" data-index="${i}">
            ${renderAdminButtons(type, i, item)}
            ${hasTimeline ? `<div class="absolute -right-[39px] ltr:-left-[39px] ltr:right-auto top-1 w-4 h-4 bg-primary rounded-full border-4 border-white dark:border-darkBg z-10 group-hover:scale-125 transition" aria-hidden="true"></div>` : ''}
            ${contentFn(item, i)}
        </div>
    ` : '')).join('');
}

// ─── Item renderers ───────────────────────────────────
function renderExperienceItem(item) {
    return `
        <h3 class="text-xl font-bold dark:text-white hover:text-primary transition">${escapeHTML(t(item.role))}</h3>
        <p class="text-primary font-medium text-sm mb-2">${escapeHTML(t(item.company))}</p>
        ${periodBadge(item.period)}
        ${renderDescription(item.description)}`;
}

function renderEducationItem(item) {
    return `
        <h3 class="text-xl font-bold dark:text-white hover:text-blue-600 transition">${escapeHTML(t(item.degree))}</h3>
        <p class="text-blue-600 dark:text-blue-400 font-medium text-sm mb-2">${escapeHTML(t(item.institution))}</p>
        ${periodBadge(item.period)}
        ${renderDescription(item.description)}`;
}

function renderVolunteerItem(item) {
    const hours = Number.parseInt(item.hours, 10);
    const badges = [
        periodBadge(item.period, ''),
        hours > 0 ? `<span class="inline-block bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 px-3 py-1 rounded text-xs font-bold">${hours} ${state.currentLang === 'ar' ? 'ساعة' : 'hrs'}</span>` : ''
    ].filter(Boolean).join('');
    return `
        <h3 class="text-xl font-bold dark:text-white hover:text-orange-600 transition">${escapeHTML(t(item.role))}</h3>
        <p class="text-orange-700 dark:text-orange-400 font-medium text-sm mb-2">${escapeHTML(t(item.organization))}</p>
        ${badges ? `<div class="flex flex-wrap gap-2 mb-3">${badges}</div>` : ''}
        ${renderDescription(item.description)}`;
}

// A Credly badge page (https://www.credly.com/badges/<id>); anything else is ignored
const credlyUrl = value => (/^https:\/\/(?:www\.)?credly\.com\/badges\/[\w-]+(?:\/[\w-]+)?\/?$/i.test(String(value || '').trim()) ? String(value).trim() : '');

function renderCertItem(item, index) {
    const earned = isEarned(item);
    const badge = earned ? credlyUrl(item.badge) : '';
    const verify = earned ? (safeUrl(item.url) || badge) : '';
    const date   = localDate(item.date);
    // Learning plan: how far a certificate in progress is (0–100, set in admin)
    const progress = !earned && item.status === 'in-progress' ? Math.round(Math.min(100, Math.max(0, Number(item.progress) || 0))) : 0;
    const status = earned ? '' : `<span class="cert-status inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${item.status === 'planned'
        ? 'bg-gray-100 text-gray-700 border border-gray-300 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-600'
        : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-900/30 dark:text-amber-200 dark:border-amber-800'}"><i class="fas ${item.status === 'planned' ? 'fa-flag' : 'fa-hourglass-half'}" aria-hidden="true"></i>${escapeHTML(ui(item.status === 'planned' ? 'cert_planned' : 'cert_in_progress'))}</span>`;
    const image  = imageSrc(item.image, state.previewImages);
    return `
        ${image
            ? `<a href="${escapeHTML(safeAssetUrl(item.image))}" target="_blank" rel="noopener" class="flex-shrink-0 print-hide" aria-label="${escapeHTML(`${state.currentLang === 'ar' ? 'صورة الشهادة' : 'Certificate image'}: ${t(item.name)}`)}">
                   <img src="${escapeHTML(image)}" alt="" width="56" height="56" loading="lazy" decoding="async" class="w-14 h-14 object-cover rounded-lg border border-gray-200 dark:border-gray-700"></a>`
            : `<div class="text-2xl ${verify ? 'text-green-600 dark:text-green-400' : earned ? 'text-secondary' : 'text-gray-400'} flex-shrink-0" aria-hidden="true"><i class="fas ${verify ? 'fa-award' : earned ? 'fa-certificate' : 'fa-book-open'}"></i></div>`}
        <div class="flex-1 min-w-0">
            <h3 class="font-bold text-sm dark:text-white flex flex-wrap items-center gap-x-2 gap-y-1">${escapeHTML(t(item.name))}
                ${status}${verify ? `<span class="cert-verified inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800"><i class="fas fa-check-circle" aria-hidden="true"></i>${escapeHTML(ui('cert_verified'))}</span>` : ''}</h3>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${escapeHTML(t(item.issuer))}${item.credential ? ` · <span dir="ltr" class="font-mono">${escapeHTML(item.credential)}</span>` : ''}</p>
            ${date ? `<p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">${earned ? '' : `${escapeHTML(ui('cert_target'))}: `}${escapeHTML(date)}</p>` : ''}
            ${progress ? `<div class="cert-progress mt-2 flex items-center gap-2"><progress max="100" value="${progress}" aria-label="${escapeHTML(`${ui('cert_progress')}: ${t(item.name)}`)}"></progress><span class="text-[11px] font-bold text-amber-800 dark:text-amber-200" dir="ltr">${progress}%</span></div>` : ''}
        </div>
        ${verify ? `<a href="${escapeHTML(verify)}" target="_blank" rel="noopener noreferrer" data-action="verify-cert" data-index="${index}" aria-haspopup="dialog"
                      class="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 text-xs font-bold text-primary hover:bg-primary hover:text-white transition print-hide"
                      aria-label="${escapeHTML(`${ui('cert_verify')}: ${t(item.name)}`)}">
                      <i class="fas fa-shield-alt" aria-hidden="true"></i><span>${escapeHTML(ui('cert_verify'))}</span></a>`
            : earned && item.credential ? `<button type="button" data-action="verify-cert" data-index="${index}" aria-haspopup="dialog"
                      class="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition print-hide"
                      aria-label="${escapeHTML(`${ui('cred_details')}: ${t(item.name)}`)}"><i class="fas fa-id-card" aria-hidden="true"></i><span>${escapeHTML(ui('cred_details'))}</span></button>` : ''}
        ${badge && badge !== verify ? `<a href="${escapeHTML(badge)}" target="_blank" rel="noopener noreferrer"
                      class="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-300 text-xs font-bold text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-900/20 transition print-hide"
                      aria-label="${escapeHTML(`${ui('cert_credly')}: ${t(item.name)}`)}"><i class="fas fa-medal" aria-hidden="true"></i><span>Credly</span></a>` : ''}`;
}

// ─── Certificate filter: all / verified / earned / in progress (shown when it narrows something) ───
let certFilter = 'all';
const CERT_FILTERS = ['all', 'verified', 'earned', 'learning'];
const certVerified = c => isEarned(c) && Boolean(safeUrl(c.url) || credlyUrl(c.badge));
const certMatches = (c, f) => f === 'all' || (f === 'verified' ? certVerified(c) : f === 'earned' ? isEarned(c) : !isEarned(c));

function renderCertFilters() {
    const box = document.getElementById('cert-filters');
    if (!box) return;
    const certs = shownOnly(state.appData.certificates);
    const count = f => certs.filter(c => certMatches(c, f)).length;
    const filters = CERT_FILTERS.filter(f => f === 'all' || (count(f) && count(f) < certs.length));
    const show = !state.isAdmin && certs.length >= 4 && filters.length > 1;
    if (!filters.includes(certFilter)) certFilter = 'all';
    box.classList.toggle('hidden', !show);
    box.innerHTML = show ? filters.map(f => `<button type="button" data-action="cert-filter" data-filter="${f}" aria-pressed="${f === certFilter}"
        class="cert-filter px-3 py-1 rounded-full text-xs font-bold border transition">${escapeHTML(ui(`cert_filter_${f}`))} <span class="opacity-70" dir="ltr">${count(f)}</span></button>`).join('') : '';
    const list = state.appData.certificates || [];
    document.querySelectorAll('#certificates-container > [data-index]').forEach(el => {
        el.classList.toggle('hidden', show && !certMatches(list[Number(el.dataset.index)] || {}, certFilter));
    });
}

export function setCertFilter(filter) {
    certFilter = CERT_FILTERS.includes(filter) ? filter : 'all';
    renderCertFilters();
}

// "3 verified" next to the Certificates heading (certificates with a verification link)
function renderVerifiedCount() {
    const el = document.getElementById('certs-verified');
    if (!el) return;
    const n = shownOnly(state.appData.certificates).filter(c => isEarned(c) && (safeUrl(c.url) || credlyUrl(c.badge))).length;
    el.classList.toggle('hidden', n === 0);
    el.textContent = `${n} ${ui('certs_verified')}`;
}

function renderHighlightItem(item) {
    return `
        <p class="text-3xl font-extrabold text-primary" dir="ltr">${escapeHTML(String(item.value ?? ''))}</p>
        <p class="text-xs text-gray-600 dark:text-gray-300 font-medium mt-1 leading-snug">${escapeHTML(t(item.label))}</p>`;
}

// Evidence links: https, a page of this site (projects/x.html) or a section (#resume)
const evidenceLink = value => {
    const v = String(value || '').trim();
    if (/^#[\w-]+$/.test(v) || (/^[\w-]+(?:\/[\w-]+)*\.html(?:#[\w-]+)?$/.test(v))) return v;
    return safeUrl(v);
};

function renderReadinessItem(item) {
    const link = evidenceLink(item.link);
    const external = /^https:/i.test(link);
    return `
        <span class="mt-0.5 w-7 h-7 rounded-full bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 flex items-center justify-center shrink-0" aria-hidden="true"><i class="fas fa-check text-xs"></i></span>
        <div class="min-w-0">
            <h3 class="font-bold text-sm dark:text-white">${escapeHTML(t(item.title))}</h3>
            <p class="text-xs text-gray-600 dark:text-gray-300 mt-1 leading-relaxed">${escapeHTML(t(item.evidence))}</p>
            ${link ? `<a href="${escapeHTML(link)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''} class="inline-flex items-center gap-1 mt-2 text-xs font-bold text-primary hover:underline"><i class="fas fa-arrow-left ltr:hidden" aria-hidden="true"></i>${escapeHTML(ui('readiness_evidence'))}<i class="fas fa-arrow-right rtl:hidden" aria-hidden="true"></i></a>` : ''}
        </div>`;
}

function renderTestimonialItem(item) {
    const link = safeUrl(item.link);
    return `
        <i class="fas fa-quote-right text-3xl text-pink-200 dark:text-pink-900" aria-hidden="true"></i>
        <blockquote class="text-gray-700 dark:text-gray-300 text-sm leading-relaxed flex-1" dir="auto">${escapeHTML(t(item.text))}</blockquote>
        <footer class="border-t border-gray-100 dark:border-gray-700 pt-3">
            <p class="font-bold text-sm dark:text-white">${escapeHTML(t(item.name))}</p>
            ${t(item.role) ? `<p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">${escapeHTML(t(item.role))}</p>` : ''}
            ${link ? `<a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline mt-1 print-hide"><i class="fab fa-linkedin" aria-hidden="true"></i>${escapeHTML(ui('testimonial_profile'))}</a>` : ''}
        </footer>`;
}

// Blog cards, newest first; each links to the article's own page (blog/<slug>.html, written at deploy).
// The admin also sees hidden posts and gets a preview, since a new post has no page until it is published.
function renderPosts() {
    const container = document.getElementById('posts-container');
    if (!container) return;
    const visible = new Map(postPages(state.appData).map(p => [p.index, p.slug]));
    const all = (state.appData.posts || []).map((item, index) => ({ item, index }))
        .filter(({ item }) => isShown(item))
        .sort((a, b) => String(b.item.date || '').localeCompare(String(a.item.date || '')) || a.index - b.index);
    // Filter chips (articles, labs, support cases, projects) once there is more than one kind
    const kinds = Object.keys(POST_KINDS).filter(k => all.some(({ item }) => postKind(item) === k));
    if (!kinds.includes(state.postFilter)) state.postFilter = 'all';
    const filters = document.getElementById('posts-filters');
    if (filters) {
        filters.classList.toggle('hidden', kinds.length < 2);
        const chip = (key, label) => `<button type="button" data-action="post-filter" data-filter="${key}" aria-pressed="${state.postFilter === key}"
            class="px-3 py-1 text-xs font-bold rounded-full transition ${state.postFilter === key ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}">${escapeHTML(label)}</button>`;
        filters.innerHTML = chip('all', ui('filter_all')) + kinds.map(k => chip(k, POST_KINDS[k][state.currentLang])).join('');
    }
    const list = state.postFilter === 'all' ? all : all.filter(({ item }) => postKind(item) === state.postFilter);
    const fmt = new Intl.DateTimeFormat(state.currentLang === 'ar' ? 'ar-u-nu-latn' : 'en', { dateStyle: 'medium', timeZone: 'UTC' });
    container.innerHTML = list.map(({ item, index }) => {
        const slug = visible.get(index);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? fmt.format(new Date(`${item.date}T00:00:00Z`)) : '';
        const summary = t(item.summary) || plainText(t(item.body)).slice(0, 200);
        const meta = [date, `${readingMinutes(t(item.body))} ${ui('blog_minutes')}`].filter(Boolean).join(' · ');
        return `
        <article class="${WC.posts}${item.hidden ? ' item-hidden' : ''}" data-index="${index}">
            ${renderAdminButtons('posts', index, item)}
            <p class="text-xs text-gray-500 dark:text-gray-400 mb-2 flex flex-wrap items-center gap-2">${postKind(item) !== 'article' ? `<span class="post-kind inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-bold"><i class="fas ${POST_KINDS[postKind(item)].icon}" aria-hidden="true"></i>${escapeHTML(POST_KINDS[postKind(item)][state.currentLang])}</span>` : ''}<span>${escapeHTML(meta)}</span></p>
            <h3 class="text-lg font-bold dark:text-white mb-2 leading-snug" dir="auto">${slug ? `<a href="${escapeHTML(postPath(slug))}" class="hover:text-primary">${escapeHTML(t(item.title))}</a>` : escapeHTML(t(item.title))}</h3>
            <p class="text-sm text-gray-600 dark:text-gray-400 leading-relaxed flex-1" dir="auto">${escapeHTML(summary)}</p>
            ${(item.tags || []).length ? `<div class="flex flex-wrap gap-1.5 mt-3">${item.tags.map(tag => `<span class="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-bold">${escapeHTML(tag)}</span>`).join('')}</div>` : ''}
            <div class="flex gap-3 mt-4">
                ${slug ? `<a href="${escapeHTML(postPath(slug))}" class="text-sm font-bold text-primary hover:underline">${escapeHTML(ui('blog_read'))}</a>` : ''}
                ${state.isAdmin ? `<button type="button" data-action="preview-post" data-index="${index}" class="admin-element text-sm font-bold text-gray-500 hover:underline">معاينة</button>` : ''}
            </div>
        </article>`;
    }).join('');
}

// Sections that only make sense with content (recommendations, blog) are hidden from visitors while empty
function hideEmptyForVisitors(types) {
    const section = { testimonials: 'testimonials', posts: 'blog', highlights: 'highlights', readiness: 'readiness' };
    for (const type of types) {
        const empty = !shownOnly(state.appData[type]).length;
        document.querySelector(`[data-section="${section[type]}"]`)?.classList.toggle('hidden', empty && !state.isAdmin);
    }
}

function renderWorkshopItem(item) {
    const date = localDate(item.date);
    return `
        <div class="flex items-start gap-3">
            <div class="text-yellow-500 mt-1 flex-shrink-0" aria-hidden="true"><i class="fas fa-chalkboard-teacher"></i></div>
            <div>
                <h3 class="font-bold text-sm dark:text-white">${escapeHTML(t(item.name))}</h3>
                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${escapeHTML(t(item.organizer))}</p>
                ${date ? `<p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">${escapeHTML(date)}</p>` : ''}
            </div>
        </div>`;
}

function renderLanguageItem(item) {
    return `
        <i class="fas fa-language text-teal-500 text-lg flex-shrink-0" aria-hidden="true"></i>
        <div>
            <p class="font-bold text-sm dark:text-white">${escapeHTML(t(item.name))}</p>
            <p class="text-xs text-gray-500 dark:text-gray-400">${escapeHTML(t(item.level))}</p>
        </div>`;
}

// ─── Project Card ─────────────────────────────────────
function renderProjectItem(item, realIdx) {
    const liveUrl = safeUrl(item.liveUrl);
    const hasLive = liveUrl !== '';
    const title   = t(item.title);

    return `
        <div class="h-48 bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-900
                    flex items-center justify-center relative overflow-hidden rounded-t-2xl cursor-pointer
                    focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/60"
             data-action="open-project" data-index="${realIdx}" role="button" tabindex="0"
             aria-haspopup="dialog" aria-label="${escapeHTML(`${ui('btn_details')}: ${title}`)}">
            ${imageSrc(item.image, state.previewImages)
                ? `<img src="${escapeHTML(imageSrc(item.image, state.previewImages))}" alt="" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-500">`
                : '<i class="fas fa-laptop-code text-5xl text-gray-300 dark:text-gray-700 group-hover:scale-110 transition duration-500" aria-hidden="true"></i>'}
            <div class="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition duration-300 backdrop-blur-sm">
                <span class="px-4 py-2 bg-white text-gray-900 rounded-full font-bold text-sm transform translate-y-4 group-hover:translate-y-0 transition duration-300 shadow-xl">
                    ${escapeHTML(ui('btn_details'))}
                </span>
                ${hasLive ? `<a href="${escapeHTML(liveUrl)}" target="_blank" rel="noopener noreferrer"
                    class="px-4 py-2 bg-green-600 text-white rounded-full font-bold text-sm transform translate-y-4 group-hover:translate-y-0 transition duration-500 shadow-xl">
                    ${escapeHTML(ui('btn_live'))}</a>` : ''}
            </div>
            ${hasLive ? `<span class="absolute top-3 left-3 ltr:right-3 ltr:left-auto bg-green-600 text-white text-xs px-2 py-1 rounded-full font-bold pointer-events-none">${escapeHTML(ui('badge_live'))}</span>` : ''}
        </div>
        <div class="p-5 flex-grow flex flex-col">
            <h2 class="text-base font-bold mb-2 dark:text-white">${escapeHTML(title)}</h2>
            <p class="text-gray-500 dark:text-gray-400 text-sm leading-relaxed flex-grow">${escapeHTML(t(item.desc))}</p>
            ${item.technologies?.length ? `
                <div class="flex flex-wrap gap-1.5 mt-3">
                    ${item.technologies.map(tech =>
                        `<span class="text-xs px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded font-bold" dir="ltr">${escapeHTML(tech)}</span>`
                    ).join('')}
                </div>` : ''}
        </div>`;
}

// ─── Print header ──────────────────────────────────────
function updatePrintHeader() {
    const p = state.appData.profile;
    if (!p) return;
    const nameEl = document.getElementById('print-name');
    if (nameEl) nameEl.textContent = t(p.name);
    const titleEl = document.getElementById('print-title');
    if (titleEl) titleEl.textContent = t(p.title);
    const contactEl = document.getElementById('print-contact');
    if (contactEl) contactEl.textContent = [p.email, p.phone, t(p.location)].filter(Boolean).join(' · ');
    // A printed CV cannot be clicked: spell the profile URLs out.
    const linksEl = document.getElementById('print-links');
    if (linksEl) linksEl.textContent = [p.linkedin, p.github].map(safeUrl).filter(Boolean)
        .map(u => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')).join(' · ');
}

function renderProjectFilters() {
    const container = document.getElementById('project-filters');
    if (!container) return;

    // Collect all unique techs across all projects
    const techSet = new Set();
    const projects = (state.appData.projects || []).filter(isShown);
    projects.forEach(p => (p.technologies || []).forEach(tech => techSet.add(tech)));

    // One project (or no technologies) — a filter bar would only offer "All" plus its own tags.
    if (techSet.size === 0 || projects.length < 2) {
        container.innerHTML = '';
        state.activeFilter = 'all';
        return;
    }
    if (state.activeFilter !== 'all' && !techSet.has(state.activeFilter)) state.activeFilter = 'all';

    const techs = [{ key: 'all', label: ui('filter_all') }, ...Array.from(techSet).map(tech => ({ key: tech, label: tech }))];

    container.innerHTML = techs.map(({ key, label }) => {
        const active = state.activeFilter === key;
        return `
        <button type="button" data-action="set-filter" data-filter="${escapeHTML(key)}" aria-pressed="${active}"
                class="filter-btn px-3 py-1.5 text-xs font-bold rounded-full border border-gray-200 dark:border-gray-700 transition hover:border-primary hover:text-primary ${active ? 'active bg-primary text-white border-primary' : 'bg-white dark:bg-cardBg text-gray-600 dark:text-gray-300'}">
            ${escapeHTML(label)}
        </button>`;
    }).join('');
}

export function setProjectFilter(tech) {
    state.activeFilter = tech;
    renderProjectFilters();
    renderFilteredProjects();
}

// FIX: use original array index for modal so openProjectModal gets correct item
export function renderFilteredProjects() {
    const container  = document.getElementById('projects-container');
    if (!container) return;
    const allProjects = state.appData.projects || [];
    const filtered    = allProjects.map((item, i) => ({ item, realIdx: i }))
        .filter(({ item }) => isShown(item))
        .filter(({ item }) => state.activeFilter === 'all' || (item.technologies || []).includes(state.activeFilter));

    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center py-16 text-gray-500">
                <i class="fas fa-search text-4xl mb-4 block opacity-30" aria-hidden="true"></i>
                <p class="font-medium">${state.currentLang === 'ar' ? 'لا توجد مشاريع بهذه التقنية' : 'No projects found for this technology'}</p>
                <button type="button" data-action="set-filter" data-filter="all" class="mt-4 text-primary text-sm font-bold hover:underline">${escapeHTML(ui('filter_all'))}</button>
            </div>`;
        return;
    }

    container.innerHTML = filtered.map(({ item, realIdx }) => `
        <div class="${WC.projects} sortable-item${item.hidden ? ' item-hidden' : ''}" data-index="${realIdx}">
            ${renderAdminButtons('projects', realIdx, item)}
            ${renderProjectItem(item, realIdx)}
        </div>
    `).join('');
}

export function setSkillTab(tab) {
    state.activeSkillTab = tab === 'soft' ? 'soft' : 'hard';
    ['hard', 'soft'].forEach(name => {
        const btn = document.getElementById(`tab-${name}`);
        if (!btn) return;
        const on = name === state.activeSkillTab;
        btn.className = on ? SKILL_TAB_ON : SKILL_TAB_OFF;
        btn.setAttribute('aria-pressed', String(on));
    });
    renderSkills(state.activeSkillTab);
}

function skillRow(skill, allSkills, barColor, style = 'bars') {
    const realIdx = allSkills.indexOf(skill);
    const level   = skillLevel(skill);
    const name    = t(skill);
    if (style === 'tags') {
        return `
        <span class="skill-item relative group sortable-item inline-flex items-center px-3 py-1.5 rounded-full text-sm font-bold bg-white dark:bg-cardBg border border-gray-200 dark:border-gray-700 dark:text-white${skill.hidden ? ' item-hidden' : ''}" data-real-index="${realIdx}">
            ${renderAdminButtons('skills', realIdx, skill)}${escapeHTML(name)}
        </span>`;
    }
    if (style === 'levels') {
        const step = skillStep(level);
        const dots = [1, 2, 3, 4].map(i => `<span class="w-2.5 h-2.5 rounded-full ${i <= step ? barColor : 'bg-gray-200 dark:bg-gray-700'}"></span>`).join('');
        return `
        <div class="skill-item relative group sortable-item flex items-center justify-between gap-3 py-1${skill.hidden ? ' item-hidden' : ''}" data-real-index="${realIdx}">
            ${renderAdminButtons('skills', realIdx, skill)}
            <span class="text-sm font-bold dark:text-white">${escapeHTML(name)}</span>
            <span class="flex items-center gap-2 shrink-0">
                <span class="text-xs font-bold text-gray-600 dark:text-gray-300">${escapeHTML(ui(`skill_step_${step}`))}</span>
                <span class="flex gap-1" aria-hidden="true">${dots}</span>
            </span>
        </div>`;
    }
    return `
        <div class="skill-item relative group sortable-item${skill.hidden ? ' item-hidden' : ''}" data-real-index="${realIdx}">
            ${renderAdminButtons('skills', realIdx, skill)}
            <div class="flex justify-between items-center mb-1">
                <span class="text-sm font-bold dark:text-white">${escapeHTML(name)}</span>
                <span class="text-xs font-bold text-gray-500 dark:text-gray-400" aria-hidden="true">${level}%</span>
            </div>
            <div class="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden"
                 role="progressbar" aria-valuenow="${level}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHTML(name)}">
                <div class="skill-bar-fill h-2.5 rounded-full ${barColor}" data-level="${level}"></div>
            </div>
        </div>`;
}

const BAR_COLOR = {
    hard: 'bg-gradient-to-r from-primary to-blue-400',
    soft: 'bg-gradient-to-r from-secondary to-pink-400'
};

// tab = 'hard' | 'soft' on screen; 'all' for print and the PDF export, which have no tabs.
export function renderSkills(tab = 'hard', { instant = false } = {}) {
    const container = document.getElementById('skills-container');
    if (!container) return;
    const allSkills = state.appData.skills || [];
    const style = skillStyle(state.appData);
    container.dataset.skillsStyle = style;
    container.classList.toggle('space-y-3', style !== 'tags');
    container.classList.toggle('flex', style === 'tags');
    container.classList.toggle('flex-wrap', style === 'tags');
    container.classList.toggle('gap-2', style === 'tags');
    if (tab === 'all') {
        container.innerHTML = ['hard', 'soft'].map(cat => {
            const rows = allSkills.filter(s => s.category === cat && isShown(s)).map(s => skillRow(s, allSkills, BAR_COLOR[cat], style)).join('');
            return rows ? `<h3 class="w-full text-sm font-bold text-gray-500 dark:text-gray-400 pt-2">${escapeHTML(ui(`skills_${cat}`))}</h3>${rows}` : '';
        }).join('');
    } else {
        container.innerHTML = allSkills.filter(s => s.category === tab && isShown(s)).map(s => skillRow(s, allSkills, BAR_COLOR[tab], style)).join('');
    }
    if (instant || prefersReducedMotion()) animateSkillBars();
    else setTimeout(animateSkillBars, 80);
    scheduleSkillEvidence();
}

// «الأدلة (n)» on each skill (js/skill-evidence.js + the lexicon), added when the skills list comes into view:
// nothing is computed on the home page, so the first load stays as light as before
let skillsObserver = null;
function scheduleSkillEvidence() {
    if (state.isAdmin) return;
    const container = document.getElementById('skills-container');
    const run = () => import('./skill-evidence.js').then(m => m.decorateSkills()).catch(() => {});
    if (!container || !('IntersectionObserver' in window)) { setTimeout(run, 800); return; }
    skillsObserver?.disconnect();
    skillsObserver = new IntersectionObserver(entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        skillsObserver.disconnect();
        if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 1000 });
        else run();
    });
    skillsObserver.observe(container);
}

function animateSkillBars() {
    document.querySelectorAll('.skill-bar-fill').forEach(bar => {
        bar.style.setProperty('--target-width', `${bar.dataset.level || 0}%`);
        bar.classList.add('animate');
    });
}

function renderAdminButtons(type, index, item = {}) {
    if (!state.isAdmin) return '';
    const hidden = !!item.hidden;
    return `
        ${hidden ? '<span class="admin-element absolute top-2 left-2 ltr:right-2 ltr:left-auto z-30 px-2 py-0.5 rounded-full bg-gray-800 text-white text-[10px] font-bold items-center gap-1"><i class="fas fa-eye-slash"></i> مخفي</span>' : ''}
        <div class="admin-element absolute top-2 right-2 ltr:left-2 ltr:right-auto z-30
                    gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex items-center">
            <span class="drag-handle bg-white dark:bg-gray-700 text-gray-500 w-7 h-7 rounded-lg shadow
                         flex items-center justify-center hover:bg-gray-100 cursor-move border border-gray-200 dark:border-gray-600">
                <i class="fas fa-grip-vertical text-[10px]"></i>
            </span>
            <button type="button" data-action="toggle-hidden" data-type="${type}" data-index="${index}" aria-pressed="${hidden}"
                    aria-label="${hidden ? 'إظهار للزوار / Show' : 'إخفاء عن الزوار / Hide'}" title="${hidden ? 'إظهار للزوار' : 'إخفاء عن الزوار'}"
                    class="bg-gray-700 text-white w-7 h-7 rounded-lg shadow flex items-center justify-center hover:bg-gray-800 hover:scale-110 transition">
                <i class="fas ${hidden ? 'fa-eye' : 'fa-eye-slash'} text-[10px]"></i>
            </button>
            <button type="button" data-action="edit-item" data-type="${type}" data-index="${index}" aria-label="Edit"
                    class="bg-blue-500 text-white w-7 h-7 rounded-lg shadow flex items-center justify-center hover:bg-blue-600 hover:scale-110 transition">
                <i class="fas fa-pen text-[10px]"></i>
            </button>
            <button type="button" data-action="delete-item" data-type="${type}" data-index="${index}" aria-label="Delete"
                    class="bg-red-500 text-white w-7 h-7 rounded-lg shadow flex items-center justify-center hover:bg-red-600 hover:scale-110 transition">
                <i class="fas fa-trash text-[10px]"></i>
            </button>
        </div>`;
}

function updateText(key, value) {
    const el = document.querySelector(`[data-path="${key}"]`);
    if (!el) return;
    // The deploy already wrote this text into the page; rewriting the same text would repaint the largest
    // element (the summary) and push Largest Contentful Paint to the moment the app finished loading
    if (el.textContent !== value || value.includes('\n')) el.innerText = value;
    if (state.isAdmin) {
        el.contentEditable = 'true';
        el.classList.add('editable-active');
        el.onblur = () => {
            const parts = key.split('.');
            let obj = state.appData;
            for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
            const last = parts[parts.length - 1];
            if (obj[last] && typeof obj[last] === 'object') obj[last][state.currentLang] = el.innerText;
            else obj[last] = el.innerText;
        };
    }
}

function typeWriter(text, elementId) {
    const el = document.getElementById(elementId);
    if (!el) return;
    if (twInterval) { clearInterval(twInterval); twInterval = null; }
    // Screen readers get the whole title at once (the animated copy is aria-hidden).
    const srEl = document.getElementById(`${elementId}-sr`);
    if (srEl) srEl.textContent = text;
    if (prefersReducedMotion()) { el.textContent = text; return; }
    el.textContent = '';
    const chars = Array.from(text);       // whole code points, so emoji/Arabic marks are never split
    let i = 0;
    if (!chars.length) return;
    twInterval = setInterval(() => {
        el.textContent += chars[i];
        if (++i >= chars.length) { clearInterval(twInterval); twInterval = null; }
    }, 90);
}

export function setSmartGreeting() {
    const hour = new Date().getHours();
    const msgs = {
        ar: { m:'صباح الخير ☀️', a:'مساء الخير 🌤️', e:'مساء النور 🌙' },
        en: { m:'Good Morning ☀️', a:'Good Afternoon 🌤️', e:'Good Evening 🌙' }
    };
    const key = hour < 12 ? 'm' : (hour < 18 ? 'a' : 'e');
    const el  = document.getElementById('smart-greeting');
    if (el) el.innerText = (msgs[state.currentLang] || msgs.ar)[key];
}

export function setPostFilter(filter) {
    state.postFilter = filter;
    renderPosts();
}
