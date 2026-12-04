// Chat widget: "Ask about my CV". Loaded the first time the chat button is used.
// Answers come from the local engine (js/assistant.js, data.json only). When the owner set an assistant
// endpoint in admin (data.json → assistant.endpoint, their own Gemini proxy: worker/ai-proxy.js), questions go
// there first and the local engine answers if it fails. The conversation lives in sessionStorage only: it is
// gone when the tab is closed, and nothing is stored on a server by this site.
import { state } from './state.js';
import { session } from './storage.js';
import { escapeHTML, track } from './utils.js';
import { ui } from './i18n.js';
import { answer, greeting, questionLang, suggestions } from './assistant.js';

const KEY = 'chat_log';
const MAX_LOG = 30;
const REMOTE_TIMEOUT = 15000;
let ready = false;
let busy = false;

const $ = id => document.getElementById(id);
const log = () => session.getJSON(KEY, []);
const saveLog = items => session.setJSON(KEY, items.slice(-MAX_LOG));
export const remoteEndpoint = data => {
    const url = String(data?.assistant?.endpoint || '');
    return data?.assistant?.mode === 'gemini' && /^https:\/\/[^\s"<>]+$/.test(url) ? url : '';
};

// Links the bot may show: this site's pages and sections, a PDF in the repo, mailto: and https
const safeHref = href => (/^(#[\w-]*|[\w./-]+\.(pdf|html)|mailto:[^\s"<>]+|https:\/\/[^\s"<>]+)$/i.test(String(href || '')) ? href : '');

function bubble(item) {
    const mine = item.role === 'user';
    const links = (item.links || []).map(l => ({ ...l, href: safeHref(l.href) })).filter(l => l.href).map(l => {
        const external = /^https:/.test(l.href);
        const pdf = /\.pdf$/i.test(l.href);
        return `<a href="${escapeHTML(l.href)}" class="chat-link"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}${pdf ? ' download' : ''}${l.href.startsWith('#') ? ' data-chat-nav' : ''}>${escapeHTML(l.label)}</a>`;
    }).join('');
    return `<li class="chat-msg ${mine ? 'chat-msg--me' : 'chat-msg--bot'}" dir="auto">
        <p>${escapeHTML(item.text).replace(/\n/g, '<br>')}</p>${links ? `<div class="chat-links">${links}</div>` : ''}</li>`;
}

function render() {
    const items = log();
    const shown = items.length ? items : [{ role: 'bot', text: greeting(state.appData, state.currentLang) }];
    $('chat-log').innerHTML = shown.map(bubble).join('');
    $('chat-log').scrollTop = $('chat-log').scrollHeight;
    $('chat-suggest').innerHTML = items.length ? '' : suggestions(state.currentLang)
        .map(s => `<button type="button" class="chat-suggestion" data-chat-ask="${escapeHTML(s)}">${escapeHTML(s)}</button>`).join('');
    $('chat-mode').textContent = ui(remoteEndpoint(state.appData) ? 'chat_mode_ai' : 'chat_mode_local');
}

// The owner's proxy: POST { messages, lang } → { reply }. Any failure falls back to the local answer.
async function askRemote(endpoint, question, lang) {
    const history = log().slice(-10).map(m => ({ role: m.role === 'user' ? 'user' : 'model', text: m.text }));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), REMOTE_TIMEOUT);
    try {
        const res = await fetch(endpoint, {
            method: 'POST', signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'strict-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lang, messages: [...history, { role: 'user', text: question }] })
        });
        const body = res.ok ? await res.json() : null;
        const reply = typeof body?.reply === 'string' ? body.reply.trim().slice(0, 4000) : '';
        return reply || null;
    } catch { return null; } finally { clearTimeout(timer); }
}

export async function ask(question) {
    const q = String(question || '').trim().slice(0, 300);
    if (!q || busy) return;
    busy = true;
    const items = log();
    items.push({ role: 'user', text: q });
    saveLog(items);
    render();
    $('chat-log').insertAdjacentHTML('beforeend', `<li class="chat-msg chat-msg--bot chat-typing" aria-label="${escapeHTML(ui('chat_typing'))}"><span></span><span></span><span></span></li>`);

    const lang = questionLang(q);
    const endpoint = remoteEndpoint(state.appData);
    let reply = null;
    if (endpoint && navigator.onLine !== false) {
        const text = await askRemote(endpoint, q, lang);
        if (text) reply = { text, links: [] };
    }
    if (!reply) reply = answer(q, state.appData, lang);
    items.push({ role: 'bot', text: reply.text, links: reply.links || [] });
    saveLog(items);
    busy = false;
    render();
    if (!state.isAdmin) track('assistant_question', { mode: endpoint ? 'ai' : 'local', lang });
}

export function resetChat() {
    session.remove(KEY);
    render();
    $('chat-input')?.focus();
}

function setup() {
    ready = true;
    $('chat-form').addEventListener('submit', e => {
        e.preventDefault();
        const input = $('chat-input');
        const q = input.value;
        input.value = '';
        ask(q);
    });
    $('chat-panel').addEventListener('click', e => {
        const s = e.target.closest('[data-chat-ask]');
        if (s) { ask(s.dataset.chatAsk); return; }
        if (e.target.closest('[data-chat-nav]') && matchMedia('(max-width: 639px)').matches) toggleChat(false);
    });
    $('chat-panel').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); toggleChat(false); } });
    window.addEventListener('langchange', () => { if (!$('chat-panel').classList.contains('hidden')) render(); });
}

export function toggleChat(force) {
    const panel = $('chat-panel');
    if (!panel) return;
    if (!ready) setup();
    const open = force ?? panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !open);
    $('chat-toggle').setAttribute('aria-expanded', String(open));
    if (open) { render(); $('chat-input').focus(); } else $('chat-toggle').focus();
}
