// Credential card: the «تحقق» button of a certificate opens it (Ctrl/⌘-click still goes straight to the link).
// It shows the certificate, issuer, date and credential ID (with a copy button), and a green "Verified" badge
// when the verification link is on a known issuing or credential platform, with that platform named. The
// official page itself opens from the card. Nothing is fetched: the check is the visitor opening that page.
import { state } from './state.js';
import { escapeHTML, safeUrl, showToast, track } from './utils.js';
import { t, ui } from './i18n.js';
import { openDialog, closeDialog } from './modal.js';
import { isEarned } from './timeline-data.js';

// Hosts of issuers and credential platforms whose pages show the holder's record
export const VERIFIERS = [
    ['coursera.org', 'Coursera'], ['credly.com', 'Credly'], ['futurex.sa', 'FutureX'], ['learn.microsoft.com', 'Microsoft Learn'],
    ['netacad.com', 'Cisco Networking Academy'], ['cisco.com', 'Cisco'], ['isc2.org', 'ISC2'], ['aws.amazon.com', 'AWS'],
    ['certmetrics.com', 'AWS Certification'], ['linkedin.com', 'LinkedIn Learning'], ['satr.sa', 'Satr'], ['tuwaiq.edu.sa', 'Tuwaiq Academy'],
    ['doroob.sa', 'Doroob'], ['hrdf.org.sa', 'HRDF'], ['sce.org.sa', 'Saudi Council of Engineers'], ['peoplecert.org', 'PeopleCert'],
    ['edx.org', 'edX'], ['udemy.com', 'Udemy'], ['google.com', 'Google'], ['comptia.org', 'CompTIA'], ['accredible.com', 'Accredible']
];

export function verifierOf(url) {
    let host;
    try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
    const hit = VERIFIERS.find(([domain]) => host === domain || host.endsWith(`.${domain}`));
    return hit ? { host, name: hit[1] } : { host, name: '' };
}

const credlyUrl = value => (/^https:\/\/(?:www\.)?credly\.com\/badges\/[\w-]+(?:\/[\w-]+)?\/?$/i.test(String(value || '').trim()) ? String(value).trim() : '');

export function openCredential(index) {
    const item = (state.appData.certificates || [])[index];
    const dialog = document.getElementById('cert-dialog');
    if (!item || !dialog) return;
    const earned = isEarned(item);
    const link = earned ? (safeUrl(item.url) || credlyUrl(item.badge)) : '';
    const by = link ? verifierOf(link) : null;
    const verified = Boolean(by?.name);

    document.getElementById('cert-dialog-title').textContent = t(item.name);
    const row = (label, value, ltr) => (value ? `<div class="flex justify-between gap-4 py-2 border-b border-gray-100 dark:border-gray-700"><dt class="text-gray-500 dark:text-gray-400">${escapeHTML(label)}</dt><dd class="font-bold text-end dark:text-white"${ltr ? ' dir="ltr"' : ''}>${escapeHTML(value)}</dd></div>` : '');
    document.getElementById('cert-dialog-body').innerHTML = `
        <p class="cert-seal ${verified ? 'cert-seal--ok' : link ? 'cert-seal--link' : 'cert-seal--none'}">
            <i class="fas ${verified ? 'fa-circle-check' : link ? 'fa-link' : 'fa-circle-info'}" aria-hidden="true"></i>
            <span>${escapeHTML(verified ? ui('cred_verified').replace('{by}', by.name) : link ? ui('cred_link') : ui('cred_none'))}</span>
        </p>
        <dl class="text-sm mt-4">
            ${row(ui('cred_issuer'), t(item.issuer))}
            ${row(ui('cred_date'), t(item.date))}
            ${row(ui('cred_id'), item.credential, true)}
            ${row(ui('cred_page'), by?.host, true)}
        </dl>
        ${item.credential ? `<button type="button" data-action="copy-credential" data-id="${escapeHTML(item.credential)}" class="mt-4 text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"><i class="fas fa-copy" aria-hidden="true"></i> ${escapeHTML(ui('cred_copy'))}</button>` : ''}`;
    const open = document.getElementById('cert-dialog-open');
    open.classList.toggle('hidden', !link);
    if (link) open.href = link;
    openDialog(dialog, {
        focus: dialog.querySelector('[data-action="close-cert"]'),
        restoreFocus: () => document.querySelector(`#certificates-container [data-index="${index}"] [data-action="verify-cert"]`)?.focus()
    });
    if (!state.isAdmin) track('view_credential', { certificate: item.name?.en || item.name?.ar || String(index) });
}

export function copyCredential(id) {
    navigator.clipboard?.writeText(id).then(() => showToast(ui('cred_copied'), 'success')).catch(() => {});
}

export const closeCredential = () => closeDialog(document.getElementById('cert-dialog'));
