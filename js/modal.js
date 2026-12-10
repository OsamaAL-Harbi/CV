// Dialogs (project details, command palette, admin login): open/close, focus trap and focus restore,
// plus the project modal content.
import { state } from './state.js';
import { escapeHTML, imageSrc, safeUrl, showToast, track } from './utils.js';
import { t, ui } from './i18n.js';
import { projectPages, projectPath } from './pages.js';
import { toggleMobileMenu } from './router.js';


const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const openDialogs = [];   // stack: the last one is on top

const visible = el => el.offsetParent !== null || el === document.activeElement;

// opts.focus: element to focus first; opts.restoreFocus(): where focus goes on close when the
// opener no longer exists (e.g. a re-rendered card); opts.onClose(): cleanup.
export function openDialog(el, opts = {}) {
    if (!el || openDialogs.some(d => d.el === el)) return;
    openDialogs.push({ el, opener: document.activeElement, ...opts });
    el.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    (opts.focus || [...el.querySelectorAll(FOCUSABLE)].find(visible))?.focus();
}

export function closeDialog(el) {
    if (!el) return;
    el.classList.add('hidden');
    const i = openDialogs.findIndex(d => d.el === el);
    if (i === -1) return;
    const [dialog] = openDialogs.splice(i, 1);
    if (!openDialogs.length) document.body.style.overflow = '';
    dialog.onClose?.();
    if (dialog.opener?.isConnected && dialog.opener !== document.body) dialog.opener.focus();
    else dialog.restoreFocus?.();
}

export const isDialogOpen = el => openDialogs.some(d => d.el === el);

function trapFocus(e) {
    const top = openDialogs[openDialogs.length - 1];
    if (!top) return;
    const items = [...top.el.querySelectorAll(FOCUSABLE)].filter(visible);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (!top.el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export function openProjectModal(index) {
    const item = (state.appData.projects || [])[index];
    if (!item) return;
    const modal = document.getElementById('project-modal');

    // Counted in Google Analytics (admin → Statistics), not on this device
    if (!isDialogOpen(modal) && !state.isAdmin) track('view_project', { project: item.title?.en || item.title?.ar || String(index) });
    modal.dataset.index = String(index);

    const ar = state.currentLang === 'ar';
    document.getElementById('modal-title').textContent = t(item.title);
    const image = document.getElementById('modal-image');
    const src = imageSrc(item.image, state.previewImages);
    image.classList.toggle('hidden', !src);
    if (src) { image.src = src; image.alt = t(item.title); } else image.removeAttribute('src');
    document.getElementById('modal-desc').textContent  = t(item.desc);

    const techContainer = document.getElementById('modal-technologies');
    const techSection   = document.getElementById('modal-tech-section');
    if (techContainer) {
        techContainer.innerHTML = (item.technologies || []).map(tech =>
            `<span class="text-xs px-3 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded-full font-bold" dir="ltr">${escapeHTML(tech)}</span>`
        ).join('');
    }
    if (techSection) techSection.style.display = item.technologies?.length ? 'block' : 'none';

    document.getElementById('modal-tech-label').textContent       = ar ? 'التقنيات المستخدمة' : 'Technologies Used';
    document.getElementById('modal-challenges-label').textContent = ar ? 'التحديات'           : 'Challenges';
    document.getElementById('modal-results-label').textContent    = ar ? 'النتائج والإنجازات' : 'Results & Achievements';
    document.getElementById('modal-link-label').textContent       = 'GitHub';
    document.getElementById('modal-live-label').textContent       = ar ? 'عرض مباشر' : 'Live Demo';

    // Empty blocks are hidden instead of showing an empty coloured box
    [['challenges', item.details?.challenges], ['results', item.details?.results]].forEach(([name, value]) => {
        const text = t(value);
        document.getElementById(`modal-${name}`).textContent = text;
        document.getElementById(`modal-${name}-block`).style.display = text ? 'block' : 'none';
    });

    renderDiagrams(item);

    const githubLink = document.getElementById('modal-github-link');
    const link = safeUrl(item.link);
    if (link) { githubLink.href = link; githubLink.style.display = 'inline-flex'; }
    else githubLink.style.display = 'none';

    const liveLink = document.getElementById('modal-live-link');
    const live = safeUrl(item.liveUrl);
    if (live) { liveLink.href = live; liveLink.style.display = 'inline-flex'; }
    else liveLink.style.display = 'none';
    // The project's own page (projects/<slug>.html, written at deploy; hidden projects have none)
    const page = projectPages(state.appData).find(p => p.index === index);
    const pageLink = document.getElementById('modal-page-link');
    if (page) { pageLink.href = projectPath(page.slug); pageLink.style.display = 'inline-flex'; }
    else pageLink.style.display = 'none';
    document.getElementById('modal-page-label').textContent = ui('project_page');
    document.getElementById('modal-actions').style.display = 'flex';   // Share is always there

    openDialog(modal, {
        focus: modal.querySelector('[data-action="close-project-modal"]'),
        restoreFocus: () => document.querySelector(`#projects-container [data-action="open-project"][data-index="${index}"]`)?.focus()
    });
}

// Topology and process of the project (js/diagrams.js, loaded the first time a project has one);
// a device with commands opens them below the drawing
async function renderDiagrams(item) {
    const modal = document.getElementById('project-modal');
    const index = modal.dataset.index;
    const topoBlock = document.getElementById('modal-topology-block');
    const procBlock = document.getElementById('modal-process-block');
    document.getElementById('modal-cli').classList.add('hidden');
    topoBlock.classList.add('hidden');
    procBlock.classList.add('hidden');
    if (!item.topology && !item.process) return;
    const { processSteps, processSvg, topologySvg } = await import('./diagrams.js');
    if (modal.dataset.index !== index) return;                    // another project was opened meanwhile
    const ar = state.currentLang === 'ar';
    const topo = document.getElementById('modal-topology');
    const topoSvg = topologySvg(item.topology, { title: `${ar ? 'مخطط الشبكة' : 'Network topology'}: ${t(item.title)}` });
    topo.innerHTML = topoSvg;
    topo.dataset.index = index;
    topoBlock.classList.toggle('hidden', !topoSvg);
    const procSvg = processSvg(item.process, { lang: state.currentLang, title: `${ar ? 'مسار العمل' : 'Process'}: ${t(item.title)}` });
    document.getElementById('modal-process').innerHTML = procSvg;
    document.getElementById('modal-process-steps').innerHTML = processSteps(item.process, state.currentLang).map(s => `<li>${escapeHTML(s)}</li>`).join('');
    procBlock.classList.toggle('hidden', !procSvg);
}

export function showNodeCli(node) {
    const item = (state.appData.projects || [])[Number(document.getElementById('project-modal').dataset.index)];
    const device = item?.topology?.nodes?.find(n => n.id === node.dataset.node);
    if (!device?.cli?.length) return;
    document.querySelectorAll('#modal-topology .dg-node').forEach(n => n.classList.toggle('is-active', n === node));
    document.getElementById('modal-cli-title').textContent = `${device.id}${device.label && device.label !== device.id ? ` — ${device.label}` : ''}`;
    document.getElementById('modal-cli-code').textContent = device.cli.map(c => `${device.id}# ${c}`).join('\n');
    document.getElementById('modal-cli').classList.remove('hidden');
    // The terminal (js/cli-term.js): the commands with the output saved from the real lab
    import('./cli-term.js').then(m => m.openTerminal(device, item.cliOutputs)).catch(() => {});
}

// Shares the project's own page (projects/<slug>.html), or the site when it has none
export async function shareProject() {
    const index = Number(document.getElementById('project-modal').dataset.index);
    const item = (state.appData.projects || [])[index];
    if (!item) return;
    const page = projectPages(state.appData).find(p => p.index === index);
    const url = new URL(page ? projectPath(page.slug) : '#portfolio', location.href).href;
    if (!state.isAdmin) track('share_project', { project: item.title?.en || item.title?.ar || String(index) });
    if (navigator.share) {
        try { await navigator.share({ title: t(item.title), text: t(item.desc).slice(0, 140), url }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
    }
    navigator.clipboard?.writeText(url).then(() => showToast(ui('share_copied'), 'success')).catch(() => {});
}

export function copyNodeCli() {
    const text = document.getElementById('modal-cli-code').textContent.replace(/^[\w.-]+# /gm, '');
    navigator.clipboard?.writeText(text).then(() => showToast(ui('dg_copied'), 'success')).catch(() => {});
}

export function setupDiagrams() {
    const box = document.getElementById('modal-topology');
    if (!box) return;
    box.addEventListener('click', e => { const n = e.target.closest('.dg-node--cli'); if (n) showNodeCli(n); });
    box.addEventListener('keydown', e => {
        const n = e.target.closest('.dg-node--cli');
        if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showNodeCli(n); }
    });
}

export function closeProjectModal() {
    closeDialog(document.getElementById('project-modal'));
}

export function setupModal() {
    setupDiagrams();
    document.addEventListener('keydown', e => {
        if (e.key === 'Tab') trapFocus(e);
        if (e.key !== 'Escape') return;
        if (document.querySelector('.swal2-container')) return;      // SweetAlert2 handles its own Escape
        const top = openDialogs[openDialogs.length - 1];
        if (top) { e.preventDefault(); closeDialog(top.el); return; }
        const menu = document.getElementById('mobile-menu');
        if (menu?.classList.contains('open')) toggleMobileMenu();
    });
}
