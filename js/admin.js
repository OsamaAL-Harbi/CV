// Admin panel (loaded only after login): GitHub session, editors, drag & drop and saving.
// The token is kept in sessionStorage only and expires after SESSION_DURATION.
import { SESSION_KEYS, state } from './state.js';
import { local, session } from './storage.js';
import { escapeHTML, loadVendor, setDeepValue, showToast, skillLevel, youtubeId } from './utils.js';
import { NODE_TYPES, parseProcess, parseTopology, serializeProcess, serializeTopology } from './diagrams.js';
import { parseCliOutputs, serializeCliOutputs } from './cli-sim.js';
import { renderAll } from './render.js';
import { DRAFT_MAX_AGE, clearDraft, readDraft, writeDraft } from './drafts.js';
import { forgetKey, openToken, sealToken } from './token-vault.js';
import { ui } from './i18n.js';
import { closeDialog, openDialog } from './modal.js';
import { DEFAULT_THEME, PRESETS, applyTheme, harmonies, isHex, syncSiteTheme } from './color.js';
import { diffLines, diffStats, hunks, merge3 } from './diff.js';
import { syncSiteFonts } from './fonts.js';
import { syncSiteScrollbar } from './scrollbar.js';
import { syncSiteCursor } from './cursor.js';
import { syncSiteMotion } from './motion.js';

let githubInfo     = { token: '', repo: '' };

// The GitHub token lives at most 30 minutes in this tab, and 15 minutes without any click or key press end it sooner
const SESSION_DURATION   = 30 * 60 * 1000;
const IDLE_LIMIT         = 15 * 60 * 1000;

const REPO_PATTERN       = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
// A GitHub token is letters, digits and "_" only. Fine-grained tokens (github_pat_…) are recommended: they can be
// limited to this repository and to Contents, and must expire. Classic tokens (ghp_…) are accepted, with a warning.
const TOKEN_PATTERN      = /^[A-Za-z0-9_]{10,255}$/;
const isFineGrained      = token => token.startsWith('github_pat_');
// The admin panel never runs inside another site's frame (clickjacking); GitHub Pages cannot send frame-ancestors
const framed = () => { try { return window.top !== window.self; } catch { return true; } };

let sessionTimer         = null;

function readSession() {
    return {
        token:     session.get(SESSION_KEYS.token),
        repo:      session.get(SESSION_KEYS.repo),
        loginTime: Number(session.get(SESSION_KEYS.loginTime)) || 0
    };
}

const lastActive = () => Number(session.get(SESSION_KEYS.lastActive)) || Number(session.get(SESSION_KEYS.loginTime)) || 0;

function isSessionExpired(loginTime) {
    const now = Date.now();
    return !loginTime || now - loginTime > SESSION_DURATION || now - lastActive() > IDLE_LIMIT;
}

// Any click or key press counts as activity (written at most every 20 seconds)
let lastMark = 0;
function markActive() {
    const now = Date.now();
    if (!session.get(SESSION_KEYS.token) || now - lastMark < 20_000) return;
    lastMark = now;
    session.set(SESSION_KEYS.lastActive, String(now));
}
let activityWatched = false;
function watchActivity() {
    if (activityWatched) return;
    activityWatched = true;
    ['pointerdown', 'keydown'].forEach(type => document.addEventListener(type, markActive, { capture: true, passive: true }));
}

function clearSession() {
    Object.values(SESSION_KEYS).forEach(k => session.remove(k));
    forgetKey();                                   // the encrypted copy can no longer be opened
    githubInfo = { token: '', repo: '' };
    if (sessionTimer) { clearInterval(sessionTimer); sessionTimer = null; }
}

// Checked every 20 seconds: the 30-minute limit and the 15 idle minutes
function scheduleSessionExpiry() {
    if (sessionTimer) clearInterval(sessionTimer);
    watchActivity();
    sessionTimer = setInterval(() => { if (isSessionExpired(readSession().loginTime)) expireSession(); }, 20_000);
}

// Drops the token but keeps unsaved edits on the page: logging in again resumes where you were.
function expireSession() {
    clearSession();
    showToast('انتهت الجلسة — سجّل الدخول مجدداً للحفظ، تعديلاتك باقية / Session expired — log in again to save', 'error');
    if (state.isAdmin) openDialog(document.getElementById('admin-modal'));
}

export async function checkSession() {
    const { token: sealed, repo, loginTime } = readSession();
    if (!sealed) return;
    if (framed()) { clearSession(); return; }
    if (isSessionExpired(loginTime)) { expireSession(); return; }
    // The token is stored encrypted (js/token-vault.js); a copy that cannot be opened ends the session quietly
    const token = await openToken(sealed);
    if (!token || !TOKEN_PATTERN.test(token) || !REPO_PATTERN.test(repo || '')) { clearSession(); return; }
    githubInfo.repo  = repo;
    githubInfo.token = token;
    scheduleSessionExpiry();
    enableAdminMode();
}

function githubHeaders(token) {
    return {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28'
    };
}

// ── GitHub helpers shared with the lazily loaded admin tools (js/admin-tools.js) ──
export function ghApi(path, init = {}) {
    if (isSessionExpired(readSession().loginTime)) { expireSession(); return Promise.reject(new Error('انتهت الجلسة')); }
    return fetch(`https://api.github.com/repos/${githubInfo.repo}${path}`, {
        cache: 'no-store',      // the API answers with max-age=60; a cached sha would make the next write fail
        ...init,
        headers: { ...githubHeaders(githubInfo.token), ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers }
    });
}

// Creates or replaces a file in the repository (content already base64). Returns the API response.
export async function putRepoFile(path, base64, message) {
    const url = `/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
    let sha;
    const existing = await ghApi(url);
    if (existing.ok) sha = (await existing.json()).sha;
    else if (existing.status !== 404) throw new Error(`HTTP ${existing.status}`);
    return ghApi(url, { method: 'PUT', body: JSON.stringify({ message, content: base64, ...(sha ? { sha } : {}) }) });
}

// Line-by-line diff as HTML (− removed, + added; signs as well as colours)
export function diffHTML(before, after, { context = 3, maxLines = 400 } = {}) {
    const ops = diffLines(before, after);
    const { added, removed } = diffStats(ops);
    if (!added && !removed) return { html: '<p class="text-xs text-gray-500">لا توجد فروق.</p>', added, removed };
    const lines = hunks(ops, context);
    const rows = lines.slice(0, maxLines).map(o => {
        if (o.op === '…') return '<div class="px-2 text-gray-400 select-none">⋯</div>';
        const cls = o.op === '+' ? 'bg-green-50 text-green-900' : o.op === '-' ? 'bg-red-50 text-red-900 line-through decoration-red-300' : 'text-gray-600';
        const num = o.op === '-' ? o.a : o.b;
        return `<div class="flex ${cls}"><span class="w-10 shrink-0 text-end pe-2 text-gray-400 select-none">${num ?? ''}</span><span class="w-4 shrink-0 select-none font-bold">${o.op === ' ' ? '' : o.op}</span><span class="whitespace-pre-wrap break-all">${escapeHTML(o.text)}</span></div>`;
    }).join('');
    const more = lines.length > maxLines ? `<div class="px-2 text-gray-500">… و${lines.length - maxLines} سطراً آخر</div>` : '';
    return {
        added, removed,
        html: `<div class="diff font-mono text-[11px] leading-5 text-left max-h-[45vh] overflow-auto rounded-lg border border-gray-200" dir="ltr">${rows}${more}</div>`
    };
}

export async function authenticateAndEdit() {
    const repoInput  = document.getElementById('repo-input');
    const tokenInput = document.getElementById('token-input');
    const repo  = repoInput.value.trim();
    const token = tokenInput.value.trim();
    if (framed()) return showToast('لوحة المدير لا تعمل داخل إطار موقع آخر / The admin panel does not run inside a frame', 'error');
    if (!repo || !token) return showToast('يرجى إدخال البيانات كاملة', 'error');
    if (!REPO_PATTERN.test(repo)) return showToast('صيغة المستودع غير صحيحة (owner/repo)', 'error');
    if (!TOKEN_PATTERN.test(token)) {
        tokenInput.value = '';
        return showToast('صيغة الـ Token غير صحيحة / Invalid token format', 'error');
    }

    // Verify access before enabling admin mode, so a bad token fails here and not on save.
    try {
        const res = await fetch(`https://api.github.com/repos/${repo}`, { headers: githubHeaders(token) });
        if (!res.ok) throw new Error(String(res.status));
    } catch {
        return showToast('تعذّر الوصول للمستودع. تحقق من الـ Token / Could not access the repository', 'error');
    }

    tokenInput.value = '';
    const loginTime = Date.now();
    // Kept encrypted for this tab; without Web Crypto it stays in memory only (a reload asks to log in again)
    session.set(SESSION_KEYS.token, (await sealToken(token)) || 'memory-only');
    session.set(SESSION_KEYS.repo, repo);
    session.set(SESSION_KEYS.loginTime, String(loginTime));
    session.set(SESSION_KEYS.lastActive, String(loginTime));
    local.set('saved_repo', repo);   // repo name only, not secret
    githubInfo.repo = repo; githubInfo.token = token;
    scheduleSessionExpiry();
    closeDialog(document.getElementById('admin-modal'));
    enableAdminMode();
    showToast('تم تفعيل وضع المدير 🚀', 'success');
    if (!isFineGrained(token)) {
        setTimeout(() => showToast('⚠️ هذا Token كلاسيكي يفتح كل مستودعاتك؛ يُفضّل Fine-grained PAT مقيّد بهذا المستودع / Prefer a fine-grained PAT', 'info'), 800);
    }
}

function enableAdminMode() {
    const first = !state.isAdmin;
    if (first) window.addEventListener('beforeunload', warnUnsaved);
    state.isAdmin = true;
    document.body.classList.add('admin-mode');
    document.getElementById('admin-toolbar').classList.remove('hidden');
    if (state.dataLoaded) renderAll();
    if (first) { loadLatestFromGitHub().then(offerDraft); startDrafts(); }
}

// ─── Drafts (js/drafts.js): unsaved edits kept in this browser every few seconds ───
let lastDraft = '';
function startDrafts() {
    const keep = () => {
        if (!state.isAdmin || state.lastSavedSnapshot === null) return;
        const text = JSON.stringify(state.appData);
        if (text === lastDraft) return;
        lastDraft = text;
        if (text !== state.lastSavedSnapshot) writeDraft({ data: state.appData, base: state.lastSavedSnapshot, at: Date.now() });
        else clearDraft();
    };
    setInterval(keep, 5000);
    window.addEventListener('pagehide', keep);
}

// A draft from an earlier session: restore it on top of the version it was made from, so saving merges it with
// anything that changed on GitHub since (merge3 in saveToGitHub)
async function offerDraft() {
    const draft = await readDraft();
    if (!draft?.data || typeof draft.base !== 'string') return;
    if (Date.now() - draft.at > DRAFT_MAX_AGE) { clearDraft(); return; }
    if (JSON.stringify(draft.data) === JSON.stringify(state.appData) || JSON.stringify(draft.data) === draft.base) return;
    const when = new Intl.DateTimeFormat(state.currentLang === 'ar' ? 'ar-u-nu-latn' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(draft.at);
    try { await loadVendor('swal'); } catch { return; }
    const answer = await Swal.fire({
        icon: 'question', text: ui('draft_found').replace('{when}', when),
        showDenyButton: true, confirmButtonText: ui('draft_restore'), denyButtonText: ui('draft_discard')
    });
    if (answer.isConfirmed) {
        state.appData = draft.data;
        state.lastSavedSnapshot = draft.base;
        syncSiteTheme(state.appData.theme); syncSiteFonts(state.appData.fonts); syncSiteScrollbar(state.appData.scrollbar); syncSiteMotion(state.appData.motion); syncSiteCursor(state.appData.cursor);
        renderAll();
        showToast(ui('draft_restored'), 'success');
    } else if (answer.isDenied) {
        clearDraft();
    }
}

// The site's data.json can be a few minutes old right after a deploy (GitHub Pages caches it). Editing from
// that copy and saving used to undo the newer change (e.g. a photo saved a minute earlier). The editor now
// starts from the file as it is on GitHub; saving also merges (see saveToGitHub).
async function loadLatestFromGitHub() {
    try {
        const res = await ghApi('/contents/data.json');
        if (!res.ok) return;
        const remote = JSON.parse(fromBase64Utf8((await res.json()).content));
        const text = JSON.stringify(remote);
        if (text === state.lastSavedSnapshot) return;
        if (hasUnsavedChanges()) return;             // a resumed session keeps its edits; the save will merge
        state.appData = remote;
        state.lastSavedSnapshot = text;
        syncSiteTheme(remote.theme);
        syncSiteFonts(remote.fonts);
        syncSiteScrollbar(remote.scrollbar);
        syncSiteMotion(remote.motion);
        syncSiteCursor(remote.cursor);
        renderAll();
        showToast('حُمّلت أحدث نسخة من البيانات من GitHub', 'info');
    } catch { /* offline or no access yet: the save still merges */ }
}

const hasUnsavedChanges = () => state.lastSavedSnapshot !== null && JSON.stringify(state.appData) !== state.lastSavedSnapshot;

// Closing the tab, reloading or logging out with unsaved edits asks first.
function warnUnsaved(e) {
    if (!hasUnsavedChanges()) return;
    e.preventDefault();
    e.returnValue = '';
}

export function logout() {
    clearSession();
    location.reload();
}

// btoa() only accepts Latin-1, so encode the UTF-8 bytes first (and the reverse for reading).
export function toBase64Utf8(text) {
    let binary = '';
    new TextEncoder().encode(text).forEach(byte => { binary += String.fromCharCode(byte); });
    return btoa(binary);
}

export function fromBase64Utf8(b64) {
    const binary = atob(String(b64).replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(binary, ch => ch.charCodeAt(0)));
}

const SECTION_NAMES = {
    profile: 'الملف الشخصي', experience: 'الخبرات', education: 'التعليم', volunteer: 'التطوع', skills: 'المهارات',
    projects: 'المشاريع', certificates: 'الشهادات', workshops: 'ورش العمل', languages: 'اللغات',
    github: 'GitHub', monitor: 'المراقبة', theme: 'ألوان الموقع', analytics: 'الإحصائيات',
    visibility: 'الأقسام المخفية', availability: 'متاح للعمل', seo: 'SEO', monitorAlerts: 'تنبيهات المراقبة', fonts: 'الخطوط', testimonials: 'التوصيات', posts: 'المقالات', scrollbar: 'شريط التمرير', motion: 'الحركة والتأثيرات', cursor: 'مؤشر الفأرة', skillsStyle: 'عرض المهارات', cvVersions: 'نسخ السيرة الذاتية', highlights: 'إنجازات بالأرقام', readiness: 'جاهزيتي للعمل'
};

// Which sections differ from the last loaded/saved version, e.g. ["الخبرات (+1)", "الملف الشخصي"].
export function describeChanges(before, after) {
    const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])];
    return keys.filter(k => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k])).map(k => {
        const name = SECTION_NAMES[k] || k;
        if (Array.isArray(before?.[k]) && Array.isArray(after?.[k])) {
            const diff = after[k].length - before[k].length;
            if (diff) return `${name} (${diff > 0 ? '+' : ''}${diff})`;
        }
        return name;
    });
}

let saving = false;

export async function saveToGitHub() {
    if (isSessionExpired(readSession().loginTime)) { expireSession(); return; }
    if (saving) return;                                   // a second click would PUT with a stale sha
    const before  = state.lastSavedSnapshot ? JSON.parse(state.lastSavedSnapshot) : {};
    const changes = describeChanges(before, state.appData);
    if (!changes.length) { showToast('لا توجد تعديلات للحفظ / Nothing to save', 'info'); return; }

    const btn      = document.querySelector('#admin-toolbar [data-action="save"]');
    const origHTML = btn.innerHTML;
    saving = true;
    btn.disabled = true;
    btn.innerHTML  = '<i class="fas fa-spinner fa-spin"></i>';
    try {
        const url    = `https://api.github.com/repos/${githubInfo.repo}/contents/data.json`;
        // no-store: the API answers with max-age=60, and a cached sha makes the next save fail (409)
        const getRes = await fetch(url, { headers: githubHeaders(githubInfo.token), cache: 'no-store' });
        if (!getRes.ok) throw new Error('فشل الاتصال. تحقق من الـ Token.');
        const fileData = await getRes.json();

        await loadVendor('swal');
        let remoteChanged = false, remoteText = '', conflicts = [];
        try {
            const remote = JSON.parse(fromBase64Utf8(fileData.content));
            remoteChanged = JSON.stringify(remote) !== state.lastSavedSnapshot;
            remoteText = JSON.stringify(remote, null, 2);
            // Newer changes on GitHub are kept: only what was edited here is applied on top of them
            if (remoteChanged && state.lastSavedSnapshot) {
                const result = merge3(JSON.parse(state.lastSavedSnapshot), state.appData, remote);
                state.appData = result.merged;
                conflicts = result.conflicts;
            }
        } catch { remoteChanged = true; }
        const json = JSON.stringify(state.appData, null, 2) + '\n';
        // Preview: exactly what changes in the file on GitHub, line by line
        const diff = diffHTML(remoteText, json.trimEnd());
        const answer = await Swal.fire({
            title: 'حفظ التعديلات في GitHub؟',
            width: '820px',
            html: `<div class="text-right" dir="rtl"><p class="text-sm mb-2">الأقسام المعدّلة:</p>
                   <ul class="text-sm font-bold list-disc ps-6">${changes.map(c => `<li>${escapeHTML(c)}</li>`).join('')}</ul>
                   ${remoteChanged ? `<p class="mt-4 p-3 rounded-lg bg-amber-50 text-amber-800 text-sm">ℹ️ تغيّر ملف data.json في GitHub منذ تحميل الصفحة، فدُمجت تعديلاتك مع النسخة الأحدث دون أن يضيع شيء منها${conflicts.length ? `. عُدّل نفس الحقل في المكانين، واعتُمدت قيمتك هنا في: <span dir="ltr" class="font-mono">${conflicts.map(escapeHTML).join(', ')}</span>` : ''}.</p>` : ''}
                   <details class="mt-4" open><summary class="cursor-pointer text-sm font-bold mb-2">معاينة الفرق سطراً بسطر
                       <span class="font-mono text-xs" dir="ltr"><span class="text-green-700">+${diff.added}</span> <span class="text-red-600">−${diff.removed}</span></span></summary>
                       ${diff.html}</details></div>`,
            icon: conflicts.length ? 'warning' : 'question',
            showCancelButton: true,
            confirmButtonText: 'حفظ',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: conflicts.length ? '#d97706' : '#2563eb'
        });
        if (!answer.isConfirmed) return;

        const putRes = await fetch(url, {
            method: 'PUT',
            headers: { ...githubHeaders(githubInfo.token), 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: `Update data.json via admin panel (${changes.join(', ')})`, content: toBase64Utf8(json), sha: fileData.sha })
        });
        if (putRes.status === 409) throw new Error('تعارض: الملف تغيّر أثناء الحفظ، أعد المحاولة');
        if (!putRes.ok) throw new Error('فشل الحفظ في GitHub');
        state.lastSavedSnapshot = JSON.stringify(state.appData);
        clearDraft();
        if (remoteChanged) { syncSiteTheme(state.appData.theme); syncSiteFonts(state.appData.fonts); syncSiteScrollbar(state.appData.scrollbar); syncSiteMotion(state.appData.motion); syncSiteCursor(state.appData.cursor); renderAll(); }   // show what came from GitHub too
        showToast('تم الحفظ في GitHub ✅ يظهر على الموقع خلال دقيقة تقريباً', 'success');
    } catch (e) {
        showToast('خطأ: ' + e.message, 'error');
    } finally {
        saving = false;
        btn.disabled = false;
        btn.innerHTML = origHTML;
    }
}

// Reverts unsaved edits to the last version loaded from or saved to GitHub (memory only).
export async function restoreBackup() {
    if (!state.lastSavedSnapshot) { showToast('لا توجد نسخة احتياطية', 'error'); return; }
    if (!hasUnsavedChanges()) { showToast('لا توجد تعديلات غير محفوظة', 'info'); return; }
    await loadVendor('swal');
    const { isConfirmed } = await Swal.fire({
        title: 'التراجع عن كل التعديلات غير المحفوظة؟', icon: 'warning',
        showCancelButton: true, confirmButtonText: 'نعم، تراجع', cancelButtonText: 'إلغاء', confirmButtonColor: '#d33'
    });
    if (!isConfirmed) return;
    state.appData = JSON.parse(state.lastSavedSnapshot);
    renderAll();
    showToast('تم التراجع إلى آخر نسخة محفوظة ✅', 'success');
}

const SCHEMAS = {
    skills: [
        { key: 'ar',       label: 'اسم المهارة (عربي)',   simple: true },
        { key: 'en',       label: 'Skill Name (English)', simple: true },
        { key: 'level',    label: 'المستوى % (0-100)',    simple: true, number: true },
        { key: 'category', label: 'النوع / Type',         simple: true, options: { hard: 'تقنية / Technical', soft: 'شخصية / Soft' } }
    ],
    experience: [
        { key: 'role',        label: 'المسمى الوظيفي / Role' },
        { key: 'company',     label: 'الشركة / Company' },
        { key: 'period',      label: 'الفترة / Period' },
        { key: 'description', label: 'الوصف / Description', type: 'textarea' }
    ],
    education: [
        { key: 'degree',      label: 'الدرجة العلمية / Degree' },
        { key: 'institution', label: 'المؤسسة / Institution' },
        { key: 'period',      label: 'التاريخ / Date' },
        { key: 'description', label: 'الوصف / Description', type: 'textarea' }
    ],
    volunteer: [
        { key: 'role',         label: 'الدور / Role' },
        { key: 'organization', label: 'المنظمة / Organization' },
        { key: 'period',       label: 'الفترة / Period' },
        { key: 'hours',        label: 'عدد الساعات / Hours', simple: true },
        { key: 'description',  label: 'الوصف / Description', type: 'textarea' }
    ],
    projects: [
        { key: 'title',               label: 'العنوان / Title' },
        { key: 'desc',                label: 'الوصف / Description', type: 'textarea' },
        { key: 'technologies',        label: 'التقنيات / Technologies (مفصولة بفاصلة)', simple: true, array: true },
        { key: 'link',                label: 'رابط GitHub',    simple: true },
        { key: 'liveUrl',             label: 'رابط Live Demo', simple: true },
        { key: 'details_challenges',  label: 'التحديات / Challenges', type: 'textarea', nested: 'details', subkey: 'challenges' },
        { key: 'details_results',     label: 'النتائج / Results',     type: 'textarea', nested: 'details', subkey: 'results'    }
    ],
    certificates: [
        { key: 'name',       label: 'اسم الشهادة / Name' },
        { key: 'issuer',     label: 'الجهة المانحة / Issuer' },
        { key: 'credential', label: 'Credential ID', simple: true },
        { key: 'url',        label: 'رابط التحقق / Verification URL (https://)', simple: true },
        { key: 'date',       label: 'التاريخ / Date (أو الموعد المتوقع / or target date)', simple: true },
        { key: 'badge',      label: 'شارة Credly (اختياري) — https://www.credly.com/badges/…', simple: true },
        { key: 'status',     label: 'الحالة / Status', simple: true, options: { '': 'حاصل عليها / Earned', 'in-progress': 'قيد الدراسة / In progress', planned: 'مخطط لها / Planned' } },
        { key: 'progress',   label: 'نسبة الإنجاز % (للشهادة قيد الدراسة) / Progress', simple: true, number: true },
        { key: 'image',      label: 'صورة الشهادة (اختياري)', simple: true, upload: 'certificate' }
    ],
    workshops: [
        { key: 'name',      label: 'اسم الورشة / Name' },
        { key: 'organizer', label: 'الجهة المنظمة / Organizer' },
        { key: 'date',      label: 'التاريخ / Date' }
    ],
    languages: [
        { key: 'name',  label: 'اللغة / Language' },
        { key: 'level', label: 'المستوى / Level' }
    ],
    testimonials: [
        { key: 'name', label: 'الاسم / Name' },
        { key: 'role', label: 'المنصب والجهة / Role & organization' },
        { key: 'text', label: 'نص التوصية / Recommendation', type: 'textarea' },
        { key: 'link', label: 'رابط LinkedIn (https://)', simple: true }
    ],
    highlights: [
        { key: 'value', label: 'الرقم / Number (مثل 5 أو 30+)', simple: true },
        { key: 'label', label: 'الوصف / Label' }
    ],
    readiness: [
        { key: 'title',    label: 'المهارة أو المتطلب / Requirement' },
        { key: 'evidence', label: 'الدليل / Evidence', type: 'textarea' },
        { key: 'link',     label: 'رابط الدليل (اختياري): صفحة مشروع مثل projects/…html أو قسم مثل #resume أو رابط https', simple: true }
    ],
    posts: [
        { key: 'kind',    label: 'النوع / Type — مختبر أو حالة أو مشروع يبدأ بقالب جاهز', simple: true,
          options: { '': 'مقال / Article', lab: 'مختبر عملي / Hands-on lab', case: 'حالة دعم فني / Support case', project: 'مشروع تحول رقمي / Transformation project' } },
        { key: 'title',   label: 'العنوان / Title' },
        { key: 'summary', label: 'ملخص قصير / Summary', type: 'textarea' },
        { key: 'body',    label: 'نص المقال / Article', type: 'textarea', tall: true,
          hint: 'Markdown: ## عنوان فرعي، - قائمة، **عريض**، *مائل*، `كود`، [نص](https://رابط)، ![وصف](images/…) صورة، > اقتباس، ``` كتلة كود ```', imageInsert: true },
        { key: 'date',    label: 'التاريخ (YYYY-MM-DD)', simple: true, placeholder: () => new Date().toISOString().slice(0, 10) },
        { key: 'tags',    label: 'الوسوم / Tags', simple: true, array: true },
        { key: 'slug',    label: 'رابط المقال (اختياري، إنجليزي) — blog/<slug>.html', simple: true },
        { key: 'image',   label: 'صورة الغلاف (اختياري)', simple: true, upload: 'project' }
    ]
};

// Checks the editor cannot leave to the deploy: a post needs a title and text, links must be https
function validateItem(type, obj) {
    if (type === 'posts') {
        if (!obj.title.ar && !obj.title.en) return 'اكتب عنوان المقال';
        if (!obj.body.ar && !obj.body.en) return 'اكتب نص المقال';
        if (obj.date && !/^\d{4}-\d{2}-\d{2}$/.test(obj.date)) return 'التاريخ بالصيغة YYYY-MM-DD، مثل 2026-10-11';
        if (obj.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(obj.slug)) return 'رابط المقال: حروف إنجليزية صغيرة وأرقام وشرطات فقط';
    }
    if (type === 'highlights') {
        if (!String(obj.value || '').trim()) return 'اكتب الرقم (مثل 5 أو 30+)';
        if (String(obj.value).length > 8) return 'الرقم قصير: 8 خانات على الأكثر (مثل 30+ أو 96)';
        if (!obj.label.ar && !obj.label.en) return 'اكتب وصف الرقم';
    }
    if (type === 'readiness') {
        if (!obj.title.ar && !obj.title.en) return 'اكتب المهارة أو المتطلب';
        const link = String(obj.link || '').trim();
        if (link && !/^#[\w-]+$/.test(link) && !/^[\w-]+(?:\/[\w-]+)*\.html(?:#[\w-]+)?$/.test(link) && !/^https:\/\/[^\s"<>]+$/.test(link)) {
            return 'رابط الدليل: صفحة في الموقع (projects/…html) أو قسم (#resume) أو رابط https';
        }
    }
    if (type === 'testimonials') {
        if (!obj.name.ar && !obj.name.en) return 'اكتب اسم صاحب التوصية';
        if (!obj.text.ar && !obj.text.en) return 'اكتب نص التوصية';
        if (obj.link && !/^https:\/\//.test(obj.link)) return 'رابط LinkedIn يجب أن يبدأ بـ https://';
    }
    return '';
}

// Admin preview of a post as the visitor will read it (its own page appears after the next deploy)
export async function previewPost(index) {
    const post = (state.appData.posts || [])[index];
    if (!post) return;
    await loadVendor('swal');
    const { renderMarkdown } = await import('./markdown.js');
    const block = (lang) => `<article dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}" class="text-start space-y-3">
        <h2 class="text-2xl font-extrabold">${escapeHTML(post.title?.[lang] || '')}</h2>
        <div class="readme">${renderMarkdown(post.body?.[lang] || '')}</div></article>`;
    await Swal.fire({
        title: 'معاينة المقال', width: '900px', showCloseButton: true, confirmButtonText: 'إغلاق',
        html: `<div class="space-y-8 max-h-[65vh] overflow-y-auto px-1">${post.body?.ar ? block('ar') : ''}${post.body?.en ? `<hr>${block('en')}` : ''}</div>`
    });
}

// Blog editor extras: a new lab / support case / project starts from its template, and «إدراج صورة» uploads an image
// and puts ![](path) where the cursor was (the dialog closes for the upload and reopens with everything typed)
function setupPostEditor(popup, collect, reopen) {
    const kind = popup.querySelector('#swal-kind');
    const body = lang => popup.querySelector(`#swal-body-${lang}`);
    kind?.addEventListener('change', async () => {
        const { POST_TEMPLATES } = await import('./post-kinds.js');
        const isTemplate = text => !text.trim() || Object.values(POST_TEMPLATES).some(t => t.ar === text || t.en === text);
        for (const lang of ['ar', 'en']) {
            const el = body(lang);
            if (el && isTemplate(el.value)) el.value = POST_TEMPLATES[kind.value]?.[lang] || '';
        }
    });
    let target = { lang: 'ar', at: null };
    for (const lang of ['ar', 'en']) {
        const el = body(lang);
        const remember = () => { target = { lang, at: el.selectionStart }; };
        el?.addEventListener('focus', remember);
        el?.addEventListener('keyup', remember);
        el?.addEventListener('click', remember);
    }
    popup.querySelector('#swal-body-image')?.addEventListener('click', async () => {
        const typed = collect();
        Swal.close();
        const tools = await import('./admin-tools.js');
        const path = await tools.uploadImage(tools.IMAGE_PRESETS.certificate, `images/posts/${tools.slug(typed.title?.en || typed.title?.ar || 'post')}`);
        if (path) {
            const text = typed.body?.[target.lang] || '';
            const at = target.at ?? text.length;
            const snippet = `\n![${target.lang === 'ar' ? 'وصف الصورة' : 'Image description'}](${path})\n`;
            typed.body = { ...typed.body, [target.lang]: text.slice(0, at) + snippet + text.slice(at) };
        }
        reopen(typed);
    });
}

// draft: values typed before an image upload interrupted the dialog (it reopens with them)
async function manageItem(type, index = null, draft = null) {
    if (!state.isAdmin) return;
    const isEdit = index !== null;
    const saved  = isEdit ? (state.appData[type] || [])[index] : {};
    const item   = draft ? { ...saved, ...draft } : saved;
    const schema = SCHEMAS[type];
    if (!schema) return;
    await loadVendor('swal');

    // Helper: get value supporting nested objects (e.g. details.challenges)
    const getVal = (obj, f, lang) => {
        let src = obj;
        if (f.nested) src = obj[f.nested] || {};
        const k = f.subkey || f.key;
        if (!src[k]) return '';
        if (typeof src[k] === 'object') return src[k][lang] || '';
        return String(src[k]);
    };
    const getSimple = (obj, f) => {
        let src = obj;
        if (f.nested) src = obj[f.nested] || {};
        const k = f.subkey || f.key;
        const v = src[k];
        if (Array.isArray(v)) return v.join(', ');
        return v ?? '';
    };

    const html = schema.map(f => {
        // Simple field (string / array)
        if (f.options) {
            const current = isEdit ? getSimple(item, f) : (type === 'skills' ? state.activeSkillTab : '');
            return `<div class="mb-3">
                <label class="block text-xs mb-1 text-gray-500 text-right" for="swal-${f.key}">${f.label}</label>
                <select id="swal-${f.key}" class="swal2-select m-0 w-full">
                    ${Object.entries(f.options).map(([v, label]) => `<option value="${v}"${v === current ? ' selected' : ''}>${label}</option>`).join('')}
                </select>
            </div>`;
        }
        if (f.simple) {
            const val = isEdit || draft ? getSimple(item, f) : (f.placeholder ? f.placeholder() : '');
            const hint = f.array ? ' <span class="text-gray-400 text-xs">(مفصولة بفاصلة)</span>' : '';
            return `<div class="mb-3">
                <label class="block text-xs mb-1 text-gray-500 text-right" for="swal-${f.key}">${f.label}${hint}</label>
                <div class="flex gap-2"><input id="swal-${f.key}" class="swal2-input m-0 w-full" value="${escapeHTML(val)}" dir="ltr">
                ${f.upload ? `<button type="button" id="swal-${f.key}-upload" class="px-3 rounded-lg bg-blue-600 text-white text-xs font-bold whitespace-nowrap">رفع صورة</button>` : ''}</div>
            </div>`;
        }
        const valAr = getVal(item, f, 'ar');
        const valEn = getVal(item, f, 'en');
        if (f.type === 'textarea') {
            const h = f.tall ? 'h-72 font-mono text-xs' : 'h-24';
            return `${f.hint ? `<p class="text-[11px] text-gray-500 text-right mb-1">${escapeHTML(f.hint)}</p>` : ''}${f.imageInsert ? `<button type="button" id="swal-${f.key}-image" class="mb-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">🖼️ إدراج صورة في النص (مخطط شبكة، لقطة شاشة…)</button>` : ''}<div class="grid grid-cols-2 gap-2 mb-3">
                <div><label class="block text-xs mb-1 text-gray-500 text-right">${f.label} (AR)</label>
                <textarea id="swal-${f.key}-ar" class="swal2-textarea m-0 w-full ${h} text-right" dir="rtl">${escapeHTML(valAr)}</textarea></div>
                <div><label class="block text-xs mb-1 text-gray-500 text-left">${f.label} (EN)</label>
                <textarea id="swal-${f.key}-en" class="swal2-textarea m-0 w-full ${h} text-left" dir="ltr">${escapeHTML(valEn)}</textarea></div>
            </div>`;
        }
        return `<div class="grid grid-cols-2 gap-2 mb-3">
            <div><label class="block text-xs mb-1 text-gray-500 text-right">${f.label} (AR)</label>
            <input id="swal-${f.key}-ar" class="swal2-input m-0 w-full text-right" value="${escapeHTML(valAr)}" dir="rtl"></div>
            <div><label class="block text-xs mb-1 text-gray-500 text-left">${f.label} (EN)</label>
            <input id="swal-${f.key}-en" class="swal2-input m-0 w-full text-left" value="${escapeHTML(valEn)}" dir="ltr"></div>
        </div>`;
    }).join('');

    const collect = () => {
            const obj = {};
            schema.forEach(f => {
                const inputId = `swal-${f.key}`;
                if (f.simple) {
                    let raw = document.getElementById(inputId)?.value ?? '';
                    // Array fields: split by comma and trim
                    const val = f.array
                        ? raw.split(',').map(x => x.trim()).filter(Boolean)
                        : (f.number ? skillLevel({ level: raw }) : raw);
                    if (f.nested) {
                        if (!obj[f.nested]) obj[f.nested] = {};
                        obj[f.nested][f.subkey || f.key] = val;
                    } else {
                        obj[f.key] = val;
                    }
                } else {
                    const val = {
                        ar: document.getElementById(`${inputId}-ar`)?.value ?? '',
                        en: document.getElementById(`${inputId}-en`)?.value ?? ''
                    };
                    if (f.nested) {
                        if (!obj[f.nested]) obj[f.nested] = {};
                        obj[f.nested][f.subkey || f.key] = val;
                    } else {
                        obj[f.key] = val;
                    }
                }
            });
            return obj;
    };

    const { value } = await Swal.fire({
        title: isEdit ? 'تعديل البيانات' : 'إضافة جديدة',
        html: `<div class="text-right" dir="rtl">${html}</div>`,
        width: type === 'posts' ? '960px' : '700px', confirmButtonText: 'حفظ التغييرات',
        showCancelButton: true, cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => {
            schema.filter(f => f.upload).forEach(f => {
                popup.querySelector(`#swal-${f.key}-upload`)?.addEventListener('click', async () => {
                    const typed = collect();
                    Swal.close();
                    const tools = await import('./admin-tools.js');
                    const title = typed.name?.en || typed.name?.ar || typed.title?.en || type;
                    const path = await tools.uploadImage(tools.IMAGE_PRESETS[f.upload], `images/${type}/${tools.slug(title)}`);
                    manageItem(type, index, { ...typed, ...(path ? { [f.key]: path } : {}) });
                });
            });
            if (type === 'posts') setupPostEditor(popup, collect, typed => manageItem(type, index, typed));
        },
        preConfirm: () => {
            const obj = collect();
            const problem = validateItem(type, obj);
            if (problem) { Swal.showValidationMessage(problem); return false; }
            return obj;
        }
    });

    if (value) {
        if (!state.appData[type]) state.appData[type] = [];
        // Merge: fields the editor does not show (added by hand in data.json) are kept
        if (isEdit) state.appData[type][index] = { ...saved, ...value }; else state.appData[type].push(value);
        if (type === 'skills' && value.category !== state.activeSkillTab) state.activeSkillTab = value.category;
        renderAll();
        showToast(isEdit ? 'تم التعديل ✅' : 'تمت الإضافة ✅', 'success');
    }
}

export function addItem(type)         { return type === 'projects' ? manageProjectItem() : manageItem(type); }

export function editItem(type, index) { return type === 'projects' ? manageProjectItem(index) : manageItem(type, index); }

// ── Dedicated project editor (handles technologies array + nested details) ──
async function manageProjectItem(index = null, draft = null) {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    const isEdit = index !== null;
    const saved  = isEdit ? (state.appData.projects || [])[index] : {};
    const item   = draft ? { ...saved, ...draft } : saved;

    // Helper: one language of a bilingual string. A missing translation stays empty (the site falls back to the
    // other language by itself); copying Arabic into the English field would save it as if it were English.
    const bv = (obj, lang) => {
        if (!obj) return '';
        if (typeof obj === 'object') return obj[lang] || '';
        return lang === 'ar' ? String(obj) : '';
    };

    const techVal   = Array.isArray(item.technologies) ? item.technologies.join(', ') : (item.technologies || '');
    const challAr   = bv(item.details?.challenges, 'ar');
    const challEn   = bv(item.details?.challenges, 'en');
    const resultsAr = bv(item.details?.results,    'ar');
    const resultsEn = bv(item.details?.results,    'en');

    // validate = false while an image upload interrupts the dialog (an untitled draft is fine then)
    const collectProject = validate => {
            const titleAr = document.getElementById('pj-title-ar')?.value.trim();
            const titleEn = document.getElementById('pj-title-en')?.value.trim();
            if (validate && !titleAr && !titleEn) {
                Swal.showValidationMessage(state.currentLang === 'ar' ? 'يرجى إدخال عنوان المشروع' : 'Please enter a project title');
                return false;
            }
            // Diagrams: a typing mistake blocks saving with the line number; while uploading an image it is kept as it was
            const diagram = (id, parse, before) => {
                try { return parse(document.getElementById(id)?.value || '') || undefined; } catch (err) {
                    if (validate) { Swal.showValidationMessage(`${{ 'pj-topology': 'مخطط الشبكة', 'pj-process': 'مسار العمل', 'pj-cli-out': 'مخرجات الأوامر' }[id]} — ${err.message}`); throw err; }
                    return before;
                }
            };
            let topology, process, cliOutputs;
            try {
                topology = diagram('pj-topology', parseTopology, item.topology);
                process = diagram('pj-process', parseProcess, item.process);
                cliOutputs = diagram('pj-cli-out', parseCliOutputs, item.cliOutputs);
            } catch { return false; }
            const rawTech = document.getElementById('pj-tech')?.value || '';
            const techs   = rawTech.split(',').map(t => t.trim()).filter(Boolean);
            return {
                title: { ar: titleAr, en: titleEn },
                desc: {
                    ar: document.getElementById('pj-desc-ar')?.value.trim() || '',
                    en: document.getElementById('pj-desc-en')?.value.trim() || ''
                },
                technologies: techs,
                link:    document.getElementById('pj-link')?.value.trim() || '#',
                liveUrl: document.getElementById('pj-live')?.value.trim() || '',
                image:   document.getElementById('pj-image')?.value.trim() || '',
                topology, process, cliOutputs,
                details: {
                    challenges: {
                        ar: document.getElementById('pj-chal-ar')?.value.trim() || '',
                        en: document.getElementById('pj-chal-en')?.value.trim() || ''
                    },
                    results: {
                        ar: document.getElementById('pj-res-ar')?.value.trim() || '',
                        en: document.getElementById('pj-res-en')?.value.trim() || ''
                    }
                }
            };
    };

    const { value } = await Swal.fire({
        title: isEdit
            ? (state.currentLang === 'ar' ? 'تعديل المشروع' : 'Edit Project')
            : (state.currentLang === 'ar' ? 'إضافة مشروع جديد' : 'Add New Project'),
        html: `<div class="text-right space-y-3" dir="rtl">

          <!-- Title -->
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">عنوان المشروع (AR)</label>
              <input id="pj-title-ar" class="swal2-input m-0 w-full text-right" value="${escapeHTML(bv(item.title,'ar'))}" dir="rtl" placeholder="اسم المشروع بالعربي">
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Project Title (EN)</label>
              <input id="pj-title-en" class="swal2-input m-0 w-full text-left" value="${escapeHTML(bv(item.title,'en'))}" dir="ltr" placeholder="Project name in English">
            </div>
          </div>

          <!-- Description -->
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">وصف المشروع (AR)</label>
              <textarea id="pj-desc-ar" class="swal2-textarea m-0 w-full h-20 text-right" dir="rtl" placeholder="وصف مختصر...">${escapeHTML(bv(item.desc,'ar'))}</textarea>
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Description (EN)</label>
              <textarea id="pj-desc-en" class="swal2-textarea m-0 w-full h-20 text-left" dir="ltr" placeholder="Short description...">${escapeHTML(bv(item.desc,'en'))}</textarea>
            </div>
          </div>

          <!-- Technologies -->
          <div>
            <label class="block text-xs mb-1 text-gray-500">
              التقنيات المستخدمة / Technologies
              <span class="text-gray-400 mr-1">(مفصولة بفاصلة — e.g. SQL, HTML5, CSS3)</span>
            </label>
            <input id="pj-tech" class="swal2-input m-0 w-full" value="${escapeHTML(techVal)}" dir="ltr" placeholder="SQL, MySQL, HTML5, CSS3, JavaScript">
          </div>

          <!-- Challenges -->
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">التحديات (AR)</label>
              <textarea id="pj-chal-ar" class="swal2-textarea m-0 w-full h-20 text-right" dir="rtl" placeholder="التحديات التي واجهتها...">${escapeHTML(challAr)}</textarea>
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Challenges (EN)</label>
              <textarea id="pj-chal-en" class="swal2-textarea m-0 w-full h-20 text-left" dir="ltr" placeholder="Challenges faced...">${escapeHTML(challEn)}</textarea>
            </div>
          </div>

          <!-- Results -->
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">النتائج والإنجازات (AR)</label>
              <textarea id="pj-res-ar" class="swal2-textarea m-0 w-full h-20 text-right" dir="rtl" placeholder="النتائج والإنجازات...">${escapeHTML(resultsAr)}</textarea>
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Results & Achievements (EN)</label>
              <textarea id="pj-res-en" class="swal2-textarea m-0 w-full h-20 text-left" dir="ltr" placeholder="Results achieved...">${escapeHTML(resultsEn)}</textarea>
            </div>
          </div>

          <!-- Image (16:9, cropped and saved as WebP) -->
          <div>
            <label class="block text-xs mb-1 text-gray-500" for="pj-image">صورة المشروع (اختياري)</label>
            <div class="flex gap-2"><input id="pj-image" class="swal2-input m-0 w-full" value="${escapeHTML(item.image || '')}" dir="ltr" placeholder="images/projects/…webp">
            <button type="button" id="pj-image-upload" class="px-3 rounded-lg bg-blue-600 text-white text-xs font-bold whitespace-nowrap">رفع صورة</button></div>
          </div>

          <!-- Links -->
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500">رابط GitHub</label>
              <input id="pj-link" class="swal2-input m-0 w-full" value="${escapeHTML(item.link || '')}" dir="ltr" placeholder="https://github.com/...">
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500">رابط Live Demo</label>
              <input id="pj-live" class="swal2-input m-0 w-full" value="${escapeHTML(item.liveUrl || '')}" dir="ltr" placeholder="https://...">
            </div>
          </div>

          <!-- Diagrams (js/diagrams.js): a few lines of text each, drawn on the project dialog and page -->
          <details class="rounded-xl border border-gray-200 p-3" ${item.topology || item.process ? 'open' : ''}>
            <summary class="text-sm font-bold cursor-pointer">مخطط الشبكة ومسار العمل (اختياري)</summary>
            <label class="block text-xs mt-3 mb-1 text-gray-500" for="pj-topology">مخطط الشبكة — جهاز في كل سطر: <span dir="ltr" class="font-mono">id | type | label | cmd; cmd | col,row</span> ورابط في كل سطر: <span dir="ltr" class="font-mono">R1 -- SW1 | label</span> (<span dir="ltr" class="font-mono">==</span> لرابط مجمّع). الأنواع: <span dir="ltr" class="font-mono">${NODE_TYPES.join(' ')}</span></label>
            <textarea id="pj-topology" class="swal2-textarea m-0 w-full h-40 font-mono text-xs text-left" dir="ltr" placeholder="R1 | router | R1 · Core | show ip route; show ip ospf neighbor\nSW1 | switch | SW1 | show vlan brief\nR1 -- SW1 | 802.1Q trunk">${escapeHTML(serializeTopology(item.topology))}</textarea>
            <label class="block text-xs mt-3 mb-1 text-gray-500" for="pj-process">مسار العمل — خطوة في كل سطر: <span dir="ltr" class="font-mono">id | start/task/gateway/end | عربي | English</span> ومسار اختياري: <span dir="ltr" class="font-mono">s5 -> s4 | لا | No</span> (دون مسارات تتتابع الخطوات بالترتيب)</label>
            <textarea id="pj-process" class="swal2-textarea m-0 w-full h-32 font-mono text-xs text-left" dir="ltr" placeholder="s1 | start | تنبيه | Alert\ns2 | task | فتح تذكرة | Open a ticket\ns3 | end | إغلاق | Closed">${escapeHTML(serializeProcess(item.process))}</textarea>
            <label class="block text-xs mt-3 mb-1 text-gray-500" for="pj-cli-out">مخرجات الأوامر للطرفية — الصق من مختبرك الحقيقي (Packet Tracer…): سطر الأمر <span dir="ltr" class="font-mono">R1# show ip route</span> ثم مخرجاته تحته، وهكذا لكل أمر. الأمر بلا مخرجات يظهر للزائر «لم تُحفظ مخرجاته بعد».</label>
            <textarea id="pj-cli-out" class="swal2-textarea m-0 w-full h-40 font-mono text-xs text-left" dir="ltr" placeholder="R1# show ip route\nCodes: L - local, C - connected, S - static, O - OSPF\n...">${escapeHTML(serializeCliOutputs(item.cliOutputs))}</textarea>
          </details>

        </div>`,
        width: '760px',
        confirmButtonText: isEdit ? 'حفظ التغييرات' : 'إضافة المشروع',
        showCancelButton: true,
        cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => popup.querySelector('#pj-image-upload').addEventListener('click', async () => {
            const typed = collectProject(false);
            Swal.close();
            const tools = await import('./admin-tools.js');
            const path = await tools.uploadImage(tools.IMAGE_PRESETS.project, `images/projects/${tools.slug(typed.title?.en || typed.title?.ar)}`);
            manageProjectItem(index, { ...typed, ...(path ? { image: path } : {}) });
        }),
        preConfirm: () => collectProject(true)
    });

    if (value) {
        if (!state.appData.projects) state.appData.projects = [];
        if (isEdit) state.appData.projects[index] = { ...saved, ...value };
        else        state.appData.projects.push(value);
        renderAll();
        showToast(isEdit ? 'تم تعديل المشروع ✅' : 'تمت إضافة المشروع ✅', 'success');
    }
}

// ── Profile editor ─────────────────────────────────────────────────────────
export async function manageProfile() {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    const p = state.appData.profile || {};
    const v = (k) => p[k] || '';
    const vb = (k, lang) => (typeof p[k] === 'object' ? p[k][lang] : p[k]) || '';

    const { value } = await Swal.fire({
        title: state.currentLang === 'ar' ? 'تعديل الملف الشخصي' : 'Edit Profile',
        html: `<div class="text-right space-y-3" dir="rtl">

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">الاسم (AR)</label>
              <input id="pf-name-ar" class="swal2-input m-0 w-full text-right" value="${escapeHTML(vb('name','ar'))}" dir="rtl">
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Name (EN)</label>
              <input id="pf-name-en" class="swal2-input m-0 w-full text-left" value="${escapeHTML(vb('name','en'))}" dir="ltr">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">المسمى الوظيفي (AR)</label>
              <input id="pf-title-ar" class="swal2-input m-0 w-full text-right" value="${escapeHTML(vb('title','ar'))}" dir="rtl">
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Title (EN)</label>
              <input id="pf-title-en" class="swal2-input m-0 w-full text-left" value="${escapeHTML(vb('title','en'))}" dir="ltr">
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">النبذة (AR)</label>
              <textarea id="pf-summary-ar" class="swal2-textarea m-0 w-full h-20 text-right" dir="rtl">${escapeHTML(vb('summary','ar'))}</textarea>
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Summary (EN)</label>
              <textarea id="pf-summary-en" class="swal2-textarea m-0 w-full h-20 text-left" dir="ltr">${escapeHTML(vb('summary','en'))}</textarea>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-right">الموقع (AR)</label>
              <input id="pf-location-ar" class="swal2-input m-0 w-full text-right" value="${escapeHTML(vb('location','ar'))}" dir="rtl">
            </div>
            <div>
              <label class="block text-xs mb-1 text-gray-500 text-left">Location (EN)</label>
              <input id="pf-location-en" class="swal2-input m-0 w-full text-left" value="${escapeHTML(vb('location','en'))}" dir="ltr">
            </div>
          </div>

          <div>
            <label class="block text-xs mb-1 text-gray-500">البريد الإلكتروني / Email</label>
            <input id="pf-email" class="swal2-input m-0 w-full" value="${escapeHTML(v('email'))}" dir="ltr" type="email">
          </div>
          <div>
            <label class="block text-xs mb-1 text-gray-500">رقم الجوال / Phone</label>
            <input id="pf-phone" class="swal2-input m-0 w-full" value="${escapeHTML(v('phone'))}" dir="ltr">
          </div>
          <div>
            <label class="block text-xs mb-1 text-gray-500">رابط LinkedIn</label>
            <input id="pf-linkedin" class="swal2-input m-0 w-full" value="${escapeHTML(v('linkedin'))}" dir="ltr" placeholder="https://www.linkedin.com/in/osama-alharbi-it/">
          </div>
          <div>
            <label class="block text-xs mb-1 text-gray-500">رابط GitHub</label>
            <input id="pf-github" class="swal2-input m-0 w-full" value="${escapeHTML(v('github'))}" dir="ltr" placeholder="https://github.com/...">
          </div>
          <div>
            <label class="block text-xs mb-1 text-gray-500" for="pf-video">فيديو تعريفي (اختياري) — رابط YouTube، ويُفضَّل «غير مدرج» (Unlisted) ومدته دقيقة إلى دقيقة ونصف</label>
            <input id="pf-video" class="swal2-input m-0 w-full" value="${escapeHTML(v('video'))}" dir="ltr" placeholder="https://youtu.be/...">
          </div>
          <div class="p-3 rounded-xl border border-gray-200 space-y-2">
            <label class="block text-xs text-gray-500" for="pf-cv">السيرة الذاتية (PDF) — مسار في الموقع أو رابط https</label>
            <input id="pf-cv" class="swal2-input m-0 w-full" value="${escapeHTML(v('cv'))}" dir="ltr" placeholder="cv/Osama_Alharbi.pdf">
            <div class="flex flex-wrap gap-2">
              <button type="button" id="pf-cv-upload" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">⬆️ رفع PDF من جهازي</button>
              <button type="button" id="pf-cv-drive" class="px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold">رابط Google Drive</button>
              <input type="file" id="pf-cv-file" accept="application/pdf,.pdf" class="hidden">
            </div>
            <p id="pf-cv-status" class="text-xs text-gray-500" role="status"></p>
          </div>

        </div>`,
        width: '740px',
        confirmButtonText: 'حفظ التغييرات',
        showCancelButton: true,
        cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => setupCvField(popup),
        preConfirm: () => {
            const cv = normalizeCvLink(document.getElementById('pf-cv').value);
            if (cv === null) {
                Swal.showValidationMessage('رابط السيرة الذاتية غير صالح: مسار داخل الموقع (مثل cv/file.pdf) أو رابط يبدأ بـ https://');
                return false;
            }
            const video = document.getElementById('pf-video').value.trim();
            if (video && !youtubeId(video)) {
                Swal.showValidationMessage('رابط الفيديو غير صالح: الصق رابط فيديو YouTube (مثل https://youtu.be/… أو https://www.youtube.com/watch?v=…)');
                return false;
            }
            return profileFields(cv);
        }
    });

    if (value) {
        state.appData.profile = { ...p, ...value };   // keeps image, nationality and any other field
        renderAll();
        showToast(state.currentLang === 'ar' ? 'تم تحديث الملف الشخصي ✅' : 'Profile updated ✅', 'success');
    }
}

function profileFields(cv) {
    return {
        name:     { ar: document.getElementById('pf-name-ar').value,     en: document.getElementById('pf-name-en').value },
        title:    { ar: document.getElementById('pf-title-ar').value,    en: document.getElementById('pf-title-en').value },
        summary:  { ar: document.getElementById('pf-summary-ar').value,  en: document.getElementById('pf-summary-en').value },
        location: { ar: document.getElementById('pf-location-ar').value, en: document.getElementById('pf-location-en').value },
        email:    document.getElementById('pf-email').value,
        phone:    document.getElementById('pf-phone').value,
        linkedin: document.getElementById('pf-linkedin').value,
        github:   document.getElementById('pf-github').value,
        video:    document.getElementById('pf-video').value.trim(),
        cv
    };
}

// ── CV: upload a PDF into the repository (cv/…), or use a Google Drive / https link ──
const CV_MAX_BYTES = 10 * 1024 * 1024;

// Drive "view" / "open" links → direct download link; site paths and https links pass; anything else → null.
export function normalizeCvLink(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    const drive = raw.match(/^https:\/\/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/);
    if (drive) return `https://drive.google.com/uc?export=download&id=${drive[1]}`;
    if (/^https:\/\/[^\s]+$/i.test(raw)) return raw;
    if (/^[\w\-./]+$/.test(raw) && !raw.startsWith('/') && !raw.includes('..')) return raw;
    return null;
}

// "سيرتي الذاتية 2026.pdf" → "cv/CV_2026.pdf"; keeps Latin letters, digits, dot, dash and underscore.
export function cvPathFor(fileName) {
    const base = String(fileName || '').replace(/\.pdf$/i, '').normalize('NFKD').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^[_.-]+|[_.-]+$/g, '');
    return `cv/${/[A-Za-z0-9]/.test(base) ? base.slice(0, 60) : 'CV'}.pdf`;
}

export function readAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}

export async function uploadCv(file, status) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (!isPdf || String.fromCharCode(...head) !== '%PDF-') { status('❌ الملف ليس PDF'); return null; }
    if (file.size > CV_MAX_BYTES) { status('❌ الحجم أكبر من 10 MB'); return null; }

    const path = cvPathFor(file.name);
    status(`⏳ جاري الرفع إلى ${path}…`);
    // An existing file with the same name is replaced
    const res = await putRepoFile(path, await readAsBase64(file), `Upload CV (${path}) via admin panel`);
    if (!res.ok) { status(`❌ فشل الرفع (HTTP ${res.status})`); return null; }
    status(`✅ تم رفع الملف إلى ${path} — اضغط «حفظ التغييرات» ثم «حفظ» في شريط المدير ليُربط بأزرار التحميل.`);
    return path;
}

function setupCvField(popup) {
    const input  = popup.querySelector('#pf-cv');
    const file   = popup.querySelector('#pf-cv-file');
    const status = text => { popup.querySelector('#pf-cv-status').textContent = text; };
    popup.querySelector('#pf-cv-upload').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
        const chosen = file.files?.[0];
        file.value = '';
        if (!chosen) return;
        const confirmBtn = Swal.getConfirmButton();
        confirmBtn.disabled = true;
        try {
            const path = await uploadCv(chosen, status);
            if (path) input.value = path;
        } catch {
            status('❌ حدث خطأ أثناء الرفع');
        } finally { confirmBtn.disabled = false; }
    });
    popup.querySelector('#pf-cv-drive').addEventListener('click', () => {
        status('الصق رابط المشاركة من Google Drive في الحقل أعلاه (اجعل المشاركة: «أي شخص لديه الرابط»)، وسيُحوَّل تلقائياً إلى رابط تحميل مباشر.');
        input.value = '';
        input.placeholder = 'https://drive.google.com/file/d/…/view?usp=sharing';
        input.focus();
    });
    input.addEventListener('change', () => {
        const normal = normalizeCvLink(input.value);
        if (normal && normal !== input.value.trim()) { input.value = normal; status('✅ حُوِّل رابط Google Drive إلى رابط تحميل مباشر.'); }
    });
}

export async function deleteItem(type, index) {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    const result = await Swal.fire({
        title: 'هل أنت متأكد؟', text: 'لن تتمكن من التراجع!', icon: 'warning',
        showCancelButton: true, confirmButtonColor: '#d33',
        confirmButtonText: 'نعم، احذف', cancelButtonText: 'تراجع'
    });
    if (result.isConfirmed) { state.appData[type].splice(index, 1); renderAll(); showToast('تم الحذف', 'success'); }
}

export async function editImage(key) {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    const result = await Swal.fire({
        title: 'تغيير الصورة الشخصية',
        input: 'url',
        inputLabel: 'رابط صورة https:// — أو ارفع صورة من جهازك وستُقص وتُصغَّر تلقائياً (WebP)',
        inputPlaceholder: 'https://...',
        showDenyButton: true, showCancelButton: true,
        confirmButtonText: 'استخدام الرابط', denyButtonText: 'رفع من جهازي', cancelButtonText: 'إلغاء'
    });
    if (result.isDenied) return openTool('uploadProfilePhoto');
    if (result.value) { setDeepValue(state.appData, key, result.value); renderAll(); }
}

// Hidden items stay in data.json but are not shown to visitors (eye button on each card)
export function toggleHidden(type, index) {
    if (!state.isAdmin) return;
    const item = state.appData[type]?.[index];
    if (!item) return;
    if (item.hidden) delete item.hidden; else item.hidden = true;
    renderAll();
    showToast(item.hidden ? 'أُخفي العنصر عن الزوار — اضغط «حفظ» لنشره' : 'أصبح العنصر ظاهراً — اضغط «حفظ» لنشره', 'info');
}

// Tools in js/admin-tools.js, downloaded the first time one of them is used
const openTool = (name, ...args) => import('./admin-tools.js').then(m => m[name](...args));
export const openHistory   = () => openTool('openHistory');
export const openChecker   = () => openTool('openChecker');
export const openTools     = () => openTool('openTools');

function reorderSection(type, oldIdx, newIdx) {
    const moved = state.appData[type].splice(oldIdx, 1)[0];
    state.appData[type].splice(newIdx, 0, moved);
    renderAll();
}

// Writes the visible items (identified by their real indices, in their new on-screen
// order) back into the same array slots they occupied. Works for filtered views.
function applyVisualOrder(type, newOrder) {
    const arr   = state.appData[type] || [];
    const slots = [...newOrder].sort((x, y) => x - y);
    const items = newOrder.map(i => arr[i]);
    slots.forEach((slot, k) => { arr[slot] = items[k]; });
    renderAll();
}

function makeSortable(el, onEnd) {
    if (!el || Sortable.get(el)) return;   // renderAll() runs often; never stack instances
    new Sortable(el, { animation: 150, handle: '.drag-handle', ghostClass: 'opacity-40', onEnd });
}

function initSortable() {
    ['experience','education','volunteer','certificates','workshops','languages','testimonials','highlights','readiness'].forEach(type => {
        makeSortable(document.getElementById(`${type}-container`), evt => reorderSection(type, evt.oldIndex, evt.newIndex));
    });

    // Projects and skills can be filtered, so read the real indices from the DOM after the move
    const projEl = document.getElementById('projects-container');
    makeSortable(projEl, () => applyVisualOrder('projects',
        [...projEl.querySelectorAll('.sortable-item')].map(item => Number(item.dataset.index))));

    const skillsEl = document.getElementById('skills-container');
    makeSortable(skillsEl, () => applyVisualOrder('skills',
        [...skillsEl.querySelectorAll('.sortable-item')].map(item => Number(item.dataset.realIndex))));
}

// ── GitHub page: pick the public repositories shown on the site, and what else to show ──
const MAX_FEATURED = 12;

function githubLogin() {
    return state.appData.github?.user
        || String(state.appData.profile?.github || '').match(/^https:\/\/github\.com\/([A-Za-z0-9-]+)\/?$/)?.[1] || '';
}

export async function manageGithub() {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    const login = githubLogin();
    if (!login) { showToast('أضف رابط GitHub في الملف الشخصي أولاً', 'error'); return; }
    let repos;
    try {
        const res = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&type=owner&sort=pushed`,
            { headers: githubHeaders(githubInfo.token), cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        repos = await res.json();
    } catch {
        showToast('تعذّر جلب المستودعات من GitHub', 'error');
        return;
    }
    const current = { repos: [], calendar: true, activity: true, languages: true, ...(state.appData.github || {}) };
    const byName  = new Map(repos.map(r => [r.name.toLowerCase(), r]));
    let selected  = current.repos.filter(n => byName.has(String(n).toLowerCase())).map(n => byName.get(n.toLowerCase()).name);
    let query     = '';

    const row = (r, idx) => {
        const on = idx !== -1;
        const badges = [
            r.fork && '<span class="px-1.5 rounded bg-gray-200 text-gray-700 text-[10px]">fork</span>',
            r.archived && '<span class="px-1.5 rounded bg-amber-100 text-amber-800 text-[10px]">archived</span>',
            r.language && `<span class="text-gray-500 text-[11px]">${escapeHTML(r.language)}</span>`,
            `<span class="text-gray-500 text-[11px]">★ ${Number(r.stargazers_count) || 0}</span>`,
            `<span class="text-gray-400 text-[11px]">${escapeHTML(String(r.pushed_at || '').slice(0, 10))}</span>`
        ].filter(Boolean).join(' ');
        return `
        <li class="flex items-center gap-3 p-2.5 rounded-xl border ${on ? 'border-blue-300 bg-blue-50' : 'border-gray-200'}" dir="ltr">
            <input type="checkbox" class="w-4 h-4" data-gh-toggle="${escapeHTML(r.name)}" ${on ? 'checked' : ''} aria-label="${escapeHTML(r.name)}">
            <div class="flex-1 min-w-0 text-left">
                <p class="font-bold text-sm truncate">${on ? `<span class="text-blue-600">${idx + 1}.</span> ` : ''}${escapeHTML(r.name)}</p>
                <p class="text-xs text-gray-500 truncate">${escapeHTML(r.description || '—')}</p>
                <p class="flex flex-wrap gap-2 mt-0.5">${badges}</p>
            </div>
            ${on ? `<div class="flex flex-col gap-0.5">
                <button type="button" class="px-2 rounded bg-gray-100 hover:bg-gray-200 text-xs" data-gh-move="${escapeHTML(r.name)}" data-dir="-1" aria-label="Move up">▲</button>
                <button type="button" class="px-2 rounded bg-gray-100 hover:bg-gray-200 text-xs" data-gh-move="${escapeHTML(r.name)}" data-dir="1" aria-label="Move down">▼</button>
            </div>` : ''}
        </li>`;
    };

    const renderList = () => {
        const list = document.getElementById('gh-list');
        if (!list) return;
        const q = query.toLowerCase();
        const chosen = selected.map(n => byName.get(n.toLowerCase()));
        const rest   = repos.filter(r => !selected.includes(r.name));
        list.innerHTML = [...chosen, ...rest]
            .filter(r => !q || `${r.name} ${r.description || ''}`.toLowerCase().includes(q))
            .map(r => row(r, selected.indexOf(r.name))).join('') || '<li class="text-sm text-gray-500 p-3">لا توجد نتائج</li>';
        document.getElementById('gh-count').textContent = `${selected.length} / ${MAX_FEATURED}`;
    };

    const toggle = (id, label, on) => `
        <label class="flex items-center gap-2 text-sm"><input type="checkbox" id="${id}" class="w-4 h-4" ${on ? 'checked' : ''}> ${label}</label>`;

    const { value } = await Swal.fire({
        title: 'GitHub — المستودعات المعروضة',
        width: '760px',
        html: `<div class="text-right space-y-4" dir="rtl">
            <p class="text-xs leading-relaxed p-3 rounded-xl bg-blue-50 text-blue-900">
                تظهر هنا مستودعاتك <b>العامة</b> فقط. اختر ما تريد عرضه ورتّبه بالأسهم، ثم اضغط «حفظ» في شريط المدير.
                تُحدَّث بيانات GitHub على الموقع خلال دقائق بعد الحفظ، ثم تلقائياً كل 12 ساعة.
                لعرض مشروع خاص اجعله عاماً من إعدادات المستودع بعد التأكد من خلوّه من أي مفاتيح أو كلمات سر.
            </p>
            <div class="flex flex-wrap gap-4">
                ${toggle('gh-calendar', 'جدول المساهمات', current.calendar !== false)}
                ${toggle('gh-languages', 'اللغات', current.languages !== false)}
                ${toggle('gh-activity', 'آخر النشاطات', current.activity !== false)}
            </div>
            <div class="flex items-center gap-2">
                <input id="gh-search" class="swal2-input m-0 flex-1" placeholder="بحث / Search" dir="auto" autocomplete="off">
                <span id="gh-count" class="text-xs font-bold text-gray-500 whitespace-nowrap" dir="ltr"></span>
            </div>
            <ul id="gh-list" class="space-y-2 max-h-[45vh] overflow-y-auto"></ul>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'تطبيق',
        cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => {
            renderList();
            popup.querySelector('#gh-search').addEventListener('input', e => { query = e.target.value.trim(); renderList(); });
            popup.querySelector('#gh-list').addEventListener('click', e => {
                const move = e.target.closest('[data-gh-move]');
                if (move) {
                    const i = selected.indexOf(move.dataset.ghMove), j = i + Number(move.dataset.dir);
                    if (i !== -1 && j >= 0 && j < selected.length) { [selected[i], selected[j]] = [selected[j], selected[i]]; renderList(); }
                    return;
                }
                const box = e.target.closest('[data-gh-toggle]');
                if (!box) return;
                const name = box.dataset.ghToggle;
                if (box.checked) {
                    if (selected.length >= MAX_FEATURED) { box.checked = false; Swal.showValidationMessage(`الحد الأقصى ${MAX_FEATURED} مستودعاً`); return; }
                    selected = [...selected, name];
                } else selected = selected.filter(n => n !== name);
                Swal.resetValidationMessage();
                renderList();
            });
        },
        preConfirm: () => ({
            user: login,
            repos: [...selected],
            calendar: document.getElementById('gh-calendar').checked,
            languages: document.getElementById('gh-languages').checked,
            activity: document.getElementById('gh-activity').checked
        })
    });
    if (!value) return;
    state.appData.github = { ...(state.appData.github || {}), ...value };
    showToast('تم التطبيق — اضغط «حفظ» لنشره ✅', 'success');
}

// ── Theme page: brand colours, previewed live, with automatic contrast fixes ──
export async function manageTheme() {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    let current = { ...DEFAULT_THEME, ...(state.appData.theme || {}) };

    const swatch = (hex, attrs, title) =>
        `<button type="button" ${attrs} title="${escapeHTML(title)}" aria-label="${escapeHTML(title)}"
                 class="w-9 h-9 rounded-full border-2 border-white shadow ring-1 ring-gray-300 hover:scale-110 transition" data-swatch="${hex}"></button>`;

    const render = () => {
        const d = applyTheme(current);                         // live preview on the page behind the dialog
        document.getElementById('th-primary').value = current.primary;
        document.getElementById('th-secondary').value = current.secondary;
        document.getElementById('th-primary-hex').value = current.primary;
        document.getElementById('th-secondary-hex').value = current.secondary;
        document.getElementById('th-harmony').innerHTML = harmonies(current.primary)
            .map(h => `<div class="flex flex-col items-center gap-1">${swatch(h.hex, `data-th-secondary="${h.hex}"`, h.label)}<span class="text-[10px] text-gray-500">${h.label}</span></div>`).join('');
        const adjusted = [
            d.light.primary !== d.chosen.primary && `الأساسي في الوضع الفاتح: <b dir="ltr">${d.chosen.primary} → ${d.light.primary}</b>`,
            d.dark.primary !== d.chosen.primary && `الأساسي في الوضع الداكن: <b dir="ltr">${d.chosen.primary} → ${d.dark.primary}</b>`,
            d.light.secondary !== d.chosen.secondary && `الثانوي في الوضع الفاتح: <b dir="ltr">${d.chosen.secondary} → ${d.light.secondary}</b>`,
            d.dark.secondary !== d.chosen.secondary && `الثانوي في الوضع الداكن: <b dir="ltr">${d.chosen.secondary} → ${d.dark.secondary}</b>`
        ].filter(Boolean);
        document.getElementById('th-adjusted').innerHTML = adjusted.length
            ? `<p class="font-bold mb-1">عُدّلت الإضاءة تلقائياً لتحقيق التباين (نفس الدرجة اللونية):</p><ul class="list-disc ps-5">${adjusted.map(a => `<li>${a}</li>`).join('')}</ul>`
            : '<p>✅ الألوان المختارة تحقق التباين كما هي.</p>';
        document.getElementById('th-report').innerHTML = d.report.map(r => `
            <li class="flex items-center justify-between gap-3 py-1.5 border-b border-gray-100">
                <span>${escapeHTML(r.label)}</span>
                <span class="font-mono text-xs" dir="ltr">${r.ratio.toFixed(2)}:1 <span class="${r.pass ? 'text-green-700' : 'text-red-600'} font-bold">${r.pass ? `✓ ≥ ${r.min}` : `✗ < ${r.min}`}</span></span>
            </li>`).join('');
        const preview = document.getElementById('th-preview');
        preview.querySelector('[data-p="btn"]').style.background = d.light.primary;
        preview.querySelector('[data-p="text"]').style.color = d.light.primary;
        preview.querySelector('[data-p="grad"]').style.backgroundImage = `linear-gradient(90deg, ${d.light.primary}, ${d.light.secondary})`;
        preview.querySelector('[data-p="dbtn"]').style.background = d.dark.primary;
        preview.querySelector('[data-p="dtext"]').style.color = d.dark.primary;
        preview.querySelector('[data-p="dgrad"]').style.backgroundImage = `linear-gradient(90deg, ${d.dark.primary}, ${d.dark.secondary})`;
    };

    const result = await Swal.fire({
        title: 'ألوان الموقع',
        width: '760px',
        html: `<div class="text-right space-y-4" dir="rtl">
            <p class="text-xs leading-relaxed p-3 rounded-xl bg-blue-50 text-blue-900">
                اختر لوناً أساسياً (الأزرار والروابط والعناوين) ولوناً ثانوياً (التدرّجات والأيقونات). يُعدَّل كل لون تلقائياً للوضعين
                الفاتح والداكن ليبقى مقروءاً وفق معيار WCAG AA، والتغيير يظهر على الصفحة مباشرة للمعاينة.
            </p>
            <div>
                <p class="text-xs font-bold text-gray-500 mb-2">ألوان جاهزة متناسقة</p>
                <div class="flex flex-wrap gap-2">${PRESETS.map((p, i) => `
                    <button type="button" data-th-preset="${i}" class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-gray-200 hover:border-gray-400 text-xs">
                        <span class="w-4 h-4 rounded-full" data-swatch="${p.primary}"></span><span class="w-4 h-4 rounded-full -ms-2.5 ring-2 ring-white" data-swatch="${p.secondary}"></span>${escapeHTML(p.name)}
                    </button>`).join('')}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-4">
                <label class="block"><span class="text-xs font-bold text-gray-500">اللون الأساسي</span>
                    <span class="flex items-center gap-2 mt-1"><input type="color" id="th-primary" class="w-12 h-10 rounded cursor-pointer"><input id="th-primary-hex" class="swal2-input m-0 flex-1 font-mono" dir="ltr" maxlength="7" aria-label="Primary hex"></span></label>
                <label class="block"><span class="text-xs font-bold text-gray-500">اللون الثانوي</span>
                    <span class="flex items-center gap-2 mt-1"><input type="color" id="th-secondary" class="w-12 h-10 rounded cursor-pointer"><input id="th-secondary-hex" class="swal2-input m-0 flex-1 font-mono" dir="ltr" maxlength="7" aria-label="Secondary hex"></span></label>
            </div>
            <div>
                <p class="text-xs font-bold text-gray-500 mb-2">ألوان ثانوية متناسقة مع الأساسي</p>
                <div id="th-harmony" class="flex gap-4"></div>
            </div>
            <div id="th-preview" class="grid grid-cols-2 gap-3 text-sm">
                <div class="p-4 rounded-xl border border-gray-200 bg-gray-50 space-y-2"><p class="text-[11px] text-gray-500">الوضع الفاتح</p>
                    <span data-p="btn" class="inline-block px-3 py-1.5 rounded-lg text-white font-bold">زر</span> <b data-p="text">رابط ملوّن</b>
                    <div data-p="grad" class="h-2 rounded-full"></div></div>
                <div data-p="dark" class="p-4 rounded-xl border border-gray-700 space-y-2 text-gray-100"><p class="text-[11px] text-gray-400">الوضع الداكن</p>
                    <span data-p="dbtn" class="inline-block px-3 py-1.5 rounded-lg text-white font-bold">زر</span> <b data-p="dtext">رابط ملوّن</b>
                    <div data-p="dgrad" class="h-2 rounded-full"></div></div>
            </div>
            <div id="th-adjusted" class="text-xs p-3 rounded-xl bg-gray-50 leading-relaxed"></div>
            <div><p class="text-xs font-bold text-gray-500 mb-1">تقرير التباين</p><ul id="th-report" class="text-xs"></ul></div>
        </div>`,
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'تطبيق',
        denyButtonText: 'الألوان الافتراضية',
        cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => {
            popup.querySelector('[data-p="dark"]').style.background = '#0b1120';    // CSSOM: the CSP forbids style=""
            const paintSwatches = () => popup.querySelectorAll('[data-swatch]').forEach(el => { el.style.background = el.dataset.swatch; });
            const set = (key, hex) => { if (isHex(hex)) { current[key] = hex.toLowerCase(); render(); paintSwatches(); } };
            render();
            paintSwatches();
            ['primary', 'secondary'].forEach(key => {
                popup.querySelector(`#th-${key}`).addEventListener('input', e => set(key, e.target.value));
                popup.querySelector(`#th-${key}-hex`).addEventListener('change', e => {
                    const v = e.target.value.trim();
                    set(key, v.startsWith('#') ? v : `#${v}`);
                    e.target.value = current[key];
                });
            });
            popup.addEventListener('click', e => {
                const preset = e.target.closest('[data-th-preset]');
                if (preset) { const p = PRESETS[Number(preset.dataset.thPreset)]; current = { primary: p.primary, secondary: p.secondary }; render(); paintSwatches(); return; }
                const sec = e.target.closest('[data-th-secondary]');
                if (sec) set('secondary', sec.dataset.thSecondary);
            });
        },
        preConfirm: () => ({ ...current })
    });

    if (result.isConfirmed) {
        const isDefault = result.value.primary === DEFAULT_THEME.primary && result.value.secondary === DEFAULT_THEME.secondary;
        if (isDefault) delete state.appData.theme; else state.appData.theme = result.value;
        showToast('تم تطبيق الألوان — اضغط «حفظ» لنشرها ✅', 'success');
    } else if (result.isDenied) {
        delete state.appData.theme;
        showToast('عادت الألوان الافتراضية — اضغط «حفظ» لنشرها', 'info');
    }
    syncSiteTheme(state.appData.theme);                   // "cancel" restores the colours from before
    renderAll();
}

// ── Monitoring page: the sites checked every 12 hours ──
const MAX_MONITOR = 10;

export async function manageMonitor() {
    if (!state.isAdmin) return;
    await loadVendor('swal');
    let rows = (state.appData.monitor || []).map(m => ({ name: m.name || '', url: m.url || '' }));
    if (!rows.length) rows = [{ name: 'Portfolio (GitHub Pages)', url: 'https://osamaal-harbi.github.io/CV/' }];

    const render = () => {
        const list = document.getElementById('mon-list');
        list.innerHTML = rows.map((r, i) => `
            <li class="grid grid-cols-[1fr_2fr_auto] gap-2 items-center" dir="ltr">
                <input class="swal2-input m-0" data-mon-name="${i}" value="${escapeHTML(r.name)}" placeholder="Name" dir="auto">
                <input class="swal2-input m-0" data-mon-url="${i}" value="${escapeHTML(r.url)}" placeholder="https://…" type="url">
                <button type="button" class="px-3 py-2 rounded-lg bg-red-50 text-red-600 text-sm" data-mon-remove="${i}" aria-label="Remove">✕</button>
            </li>`).join('');
        document.getElementById('mon-add').disabled = rows.length >= MAX_MONITOR;
    };
    const sync = () => document.querySelectorAll('[data-mon-name]').forEach(el => {
        const i = Number(el.dataset.monName);
        rows[i] = { name: el.value.trim(), url: document.querySelector(`[data-mon-url="${i}"]`).value.trim() };
    });

    const { value } = await Swal.fire({
        title: 'مراقبة الأنظمة',
        width: '720px',
        html: `<div class="text-right space-y-4" dir="rtl">
            <p class="text-xs leading-relaxed p-3 rounded-xl bg-green-50 text-green-900">
                تُفحص هذه المواقع كل 12 ساعة من خوادم GitHub، وتظهر حالتها وزمن استجابتها ونسبة التوفر لآخر 30 يوماً
                في قسم «مراقبة الأنظمة» بصفحة الأعمال. روابط <b>https://</b> فقط، وبحد أقصى ${MAX_MONITOR}.
            </p>
            <ul id="mon-list" class="space-y-2"></ul>
            <button type="button" id="mon-add" class="px-4 py-2 rounded-lg bg-green-100 text-green-800 text-sm font-bold">+ إضافة موقع</button>
            <label class="flex items-start gap-2 text-sm p-3 rounded-xl border border-gray-200">
                <input type="checkbox" id="mon-alerts" class="w-4 h-4 mt-0.5" ${state.appData.monitorAlerts === false ? '' : 'checked'}>
                <span><b>تنبيه بالبريد عند توقف موقع</b><br><span class="text-xs text-gray-500">يفتح سير النشر Issue في المستودع يذكرك (@)، فيرسل GitHub رسالة إلى بريدك، ويُغلق تلقائياً عند عودة الموقع.</span></span>
            </label>
        </div>`,
        showCancelButton: true,
        confirmButtonText: 'تطبيق',
        cancelButtonText: 'إلغاء',
        focusConfirm: false,
        didOpen: popup => {
            render();
            popup.querySelector('#mon-add').addEventListener('click', () => { sync(); rows.push({ name: '', url: '' }); render(); });
            popup.querySelector('#mon-list').addEventListener('click', e => {
                const rm = e.target.closest('[data-mon-remove]');
                if (!rm) return;
                sync();
                rows.splice(Number(rm.dataset.monRemove), 1);
                render();
            });
        },
        preConfirm: () => {
            sync();
            const clean = rows.filter(r => r.url);
            const bad = clean.find(r => !/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(r.url));
            if (bad) { Swal.showValidationMessage(`رابط غير صالح (يجب أن يبدأ بـ https://): ${escapeHTML(bad.url)}`); return false; }
            const sites = clean.slice(0, MAX_MONITOR).map(r => {
                let name = r.name;
                if (!name) { try { name = new URL(r.url).hostname; } catch { name = r.url; } }
                return { name, url: r.url };
            });
            return { sites, alerts: document.getElementById('mon-alerts').checked };
        }
    });
    if (!value) return;
    state.appData.monitor = value.sites;
    if (value.alerts) delete state.appData.monitorAlerts; else state.appData.monitorAlerts = false;
    showToast('تم التطبيق — اضغط «حفظ» لنشره ✅', 'success');
}

export async function enableSorting() {
    await loadVendor('sortable');
    initSortable();
}
