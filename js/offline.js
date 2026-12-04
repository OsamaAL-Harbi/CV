// Offline helpers for the page side of sw.js:
// - a bar while the connection is down ("you are browsing a saved copy"), and a toast when it is back;
// - "content-updated" messages from the worker (a newer data.json than the saved copy just shown);
// - keeping the CV files for offline downloads (the worker reads the list from data.json: profile.cv and
//   cvVersions, PDFs in this repo).
import { showToast } from './utils.js';
import { ui } from './i18n.js';

const localPdf = v => (/^(?!\/\/)(?!https?:)[\w./-]+\.pdf$/i.test(String(v || '')) && !String(v).includes('..') ? String(v) : '');

export function cvFiles(data) {
    return [...new Set([data?.profile?.cv, ...(data?.cvVersions || []).map(v => v?.file)].map(localPdf).filter(Boolean))];
}

export async function cacheCvFiles(data) {
    if (!('serviceWorker' in navigator)) return;
    if (!cvFiles(data).length) return;
    try {
        const reg = await navigator.serviceWorker.ready;
        reg.active?.postMessage({ action: 'cache-docs' });
    } catch { /* no worker (private mode, file://): nothing to keep */ }
}

function showBar(offline) {
    const bar = document.getElementById('offline-banner');
    if (!bar) return;
    bar.classList.toggle('hidden', !offline);
    if (offline) bar.querySelector('[data-offline-text]').textContent = ui('offline_banner');
}

export function setupOffline({ onContentUpdated } = {}) {
    if (navigator.onLine === false) showBar(true);
    window.addEventListener('offline', () => showBar(true));
    window.addEventListener('online', () => { showBar(false); showToast(ui('online_again'), 'success'); });
    window.addEventListener('langchange', () => { if (navigator.onLine === false) showBar(true); });
    navigator.serviceWorker?.addEventListener('message', e => {
        if (e.data?.type === 'content-updated') onContentUpdated?.(e.data.path);
    });
}
