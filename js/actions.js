// UI actions: one delegated listener dispatches data-action attributes (no inline handlers, CSP-safe).
import { state } from './state.js';
import { showToast, track } from './utils.js';
import { toggleLanguage, ui } from './i18n.js';
import { local } from './storage.js';
import { toggleMobileMenu } from './router.js';
import { playIntroVideo, setCertFilter, setPostFilter, setProjectFilter, setSkillTab } from './render.js';
import { goToTimelineItem, setTimelineFilter } from './timeline.js';
import { closeDialog, closeProjectModal, copyNodeCli, openProjectModal, shareProject } from './modal.js';
import { closeCmdPalette, contactAction, copySummary, shareSummaryWhatsApp, downloadQrPng, downloadVCard, filterCmd, openCmdPalette, runCommand, sendMailto, shareProfile, triggerPrint, updateCharCounter } from './ui.js';

// Admin code is only downloaded when an admin action is used.
const admin = (name, ...args) => import('./admin.js').then(m => m[name](...args));

// Analytics consent (js/analytics.js loads nothing until it is "granted"; privacy.html explains it)
function setConsent(value) {
    local.set('analytics_consent', value);
    document.getElementById('consent-bar')?.classList.add('hidden');
    if (value === 'granted') window.dispatchEvent(new Event('analytics-consent'));
    else {
        // Already loaded in this tab after an earlier "Accept": stop storing and remove Clarity's cookies
        try { window.gtag?.('consent', 'update', { analytics_storage: 'denied' }); window.clarity?.('consent', false); } catch { /* not loaded */ }
    }
    showToast(ui('consent_saved'), 'success');
}
function openConsent() {
    const bar = document.getElementById('consent-bar');
    bar?.classList.remove('hidden');
    bar?.querySelector('[data-action="consent-accept"]')?.focus();
}
function copyRecruiterLink() {
    const href = document.getElementById('recruiter-page')?.href;
    if (href) navigator.clipboard?.writeText(href).then(() => showToast(ui('recruiter_copied'), 'success')).catch(() => {});
}

// The skip link moves focus to the content without touching the address: #main is not a page of the router
function skipToContent(el, e) {
    e.preventDefault();
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
    main?.scrollIntoView({ block: 'start' });
}

const ACTIONS = {
    'skip-to-content':       skipToContent,
    'play-intro':            () => playIntroVideo(),
    'post-filter':           el => setPostFilter(el.dataset.filter),
    'cert-filter':           el => setCertFilter(el.dataset.filter),
    'match-job':             () => import('./job-match.js').then(m => m.analyzeJob()),
    'clear-job':             () => import('./job-match.js').then(m => m.clearJob()),
    'cover-letter':          () => import('./job-match.js').then(m => m.showCoverLetter()),
    'copy-cover':            () => import('./job-match.js').then(m => m.copyCoverLetter()),
    'tailored-cv':           () => import('./job-match.js').then(m => m.printTailoredCv()),
    'skill-evidence':        el => import('./skill-evidence.js').then(m => m.openSkillEvidence(Number(el.dataset.index))),
    'close-evidence':        () => closeDialog(document.getElementById('evidence-dialog')),
    'evidence-backdrop':     (el, e) => { if (e.target === el) closeDialog(el); },
    'evidence-go':           () => closeDialog(document.getElementById('evidence-dialog')),
    'evidence-project':      el => { closeDialog(document.getElementById('evidence-dialog')); location.hash = 'portfolio'; setTimeout(() => openProjectModal(Number(el.dataset.index)), 50); },
    'toggle-chat':           () => import('./chat.js').then(m => m.toggleChat()),
    'chat-reset':            () => import('./chat.js').then(m => m.resetChat()),
    'consent-accept':        () => setConsent('granted'),
    'consent-decline':       () => setConsent('denied'),
    'consent-open':          () => openConsent(),
    'copy-recruiter-link':   () => copyRecruiterLink(),
    'copy-summary':          () => copySummary(),
    'share-summary':         () => shareSummaryWhatsApp(),
    'toggle-language':       () => toggleLanguage(),
    'toggle-menu':           () => toggleMobileMenu(),
    'share':                 () => shareProfile(),
    'print':                 () => triggerPrint(),
    'scroll-top':            () => window.scrollTo({ top: 0, behavior: 'smooth' }),
    'send-mail':             () => sendMailto(),
    'contact':               el => contactAction(el.dataset.contact),
    'set-skill-tab':         el => setSkillTab(el.dataset.tab),
    'set-filter':            el => setProjectFilter(el.dataset.filter),
    'timeline-filter':       el => setTimelineFilter(el.dataset.filter),
    'timeline-go':           el => goToTimelineItem(el.dataset.type, el.dataset.index),
    'open-project':          el => openProjectModal(Number(el.dataset.index)),
    // Ctrl/⌘/Shift-click and middle-click keep opening the verification page directly
    'verify-cert':           (el, e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return; e.preventDefault(); return import('./credential.js').then(m => m.openCredential(Number(el.dataset.index))); },
    'copy-credential':       el => import('./credential.js').then(m => m.copyCredential(el.dataset.id)),
    'close-cert':            () => import('./credential.js').then(m => m.closeCredential()),
    'cert-backdrop':         (el, e) => { if (e.target === el) return import('./credential.js').then(m => m.closeCredential()); },
    'close-project-modal':   () => closeProjectModal(),
    'copy-cli':              () => copyNodeCli(),
    'share-project':         () => shareProject(),
    'project-modal-backdrop': (el, e) => { if (e.target === el) closeProjectModal(); },
    'run-command':           el => runCommand(Number(el.dataset.index)),
    'open-cmd':              () => openCmdPalette(),
    'cmd-backdrop':          (el, e) => { if (e.target === el) closeCmdPalette(); },
    'download-vcard':        () => downloadVCard(),
    'download-qr-png':       () => downloadQrPng(),
    'close-case':            () => import('./github.js').then(m => m.closeCaseStudy()),
    'case-backdrop':         (el, e) => { if (e.target === el) return import('./github.js').then(m => m.closeCaseStudy()); },
    'manage-github':         () => admin('manageGithub'),
    'manage-theme':          () => admin('manageTheme'),
    'open-history':          () => admin('openHistory'),
    'open-checker':          () => admin('openChecker'),
    'open-tools':            () => admin('openTools'),
    'toggle-hidden':         el => admin('toggleHidden', el.dataset.type, Number(el.dataset.index)),
    'preview-post':          el => admin('previewPost', Number(el.dataset.index)),
    'manage-monitor':        () => admin('manageMonitor'),
    'retry-load':            () => location.reload(),
    'close-admin-modal':     () => closeDialog(document.getElementById('admin-modal')),
    'admin-backdrop':        (el, e) => { if (e.target === el) closeDialog(el); },
    'login':                 () => admin('authenticateAndEdit'),
    'logout':                () => admin('logout'),
    'save':                  () => admin('saveToGitHub'),
    'analytics':             () => import('./stats.js').then(m => m.openStatistics()),
    'restore-backup':        () => admin('restoreBackup'),
    'manage-profile':        () => admin('manageProfile'),
    'edit-image':            el => admin('editImage', el.dataset.path),
    'add-item':              el => admin('addItem', el.dataset.type),
    'edit-item':             el => admin('editItem', el.dataset.type, Number(el.dataset.index)),
    'delete-item':           el => admin('deleteItem', el.dataset.type, Number(el.dataset.index))
};

// Links and buttons carrying data-track="<event>" are counted in Google Analytics (not the owner's own clicks)
function trackClick(e) {
    const el = e.target.closest('[data-track]');
    if (el && !state.isAdmin) track(el.dataset.track, { link_url: el.getAttribute('href') || undefined });
}

function runAction(e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    // A real link inside an action area (e.g. "Live Demo" on a project card) keeps its own behaviour.
    const link = e.target.closest('a[href]');
    if (link && link !== el && el.contains(link)) return;
    const action = ACTIONS[el.dataset.action];
    if (!action) return;
    Promise.resolve()
        .then(() => action(el, e))
        .catch(() => showToast(state.currentLang === 'ar' ? 'حدث خطأ، حاول مجدداً' : 'Something went wrong, please retry', 'error'));
}

export function setupActions() {
    document.addEventListener('click', runAction);
    document.addEventListener('click', trackClick);
    // Keyboard support for non-button elements acting as buttons
    document.addEventListener('keydown', e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        const el = e.target.closest('[data-action][role="button"]');
        if (!el || el !== e.target) return;
        e.preventDefault();
        runAction(e);
    });
    // Network tools forms (Enter or the button): calculated by js/net-tools.js, loaded on first use
    document.addEventListener('submit', e => {
        // The lab terminal: js/cli-term.js was requested when the device was opened, so this runs after it is ready
        if (e.target.id === 'cli-form') { e.preventDefault(); import('./cli-term.js').then(m => m.runTerminal()); return; }
        const form = e.target.closest('[data-net-form]');
        if (!form) return;
        e.preventDefault();
        import('./net-tools.js').then(m => m.runTool(form.dataset.netForm));
    });
    document.getElementById('contact-message')?.addEventListener('input', e => updateCharCounter(e.target));
    document.getElementById('cmd-input')?.addEventListener('input', e => filterCmd(e.target.value));
    // Enter in the login fields submits, like a form would
    ['repo-input', 'token-input'].forEach(id => document.getElementById(id)?.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); document.querySelector('[data-action="login"]')?.click(); }
    }));
}
