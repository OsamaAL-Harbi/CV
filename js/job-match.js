// "Do I fit your job?" on the resume page: a recruiter pastes a job ad and sees the match score, the skills
// the CV shows, those still being studied and the gaps. The analysis (js/matcher.js) runs in the browser;
// only the score is counted in analytics, never the text.
import { state } from './state.js';
import { escapeHTML, showToast, track } from './utils.js';
import { ui } from './i18n.js';

const RING = 2 * Math.PI * 52;      // circumference of the score ring (r = 52)
let last = null;                     // the last result, redrawn when the language changes

const chip = (name, kind) => {
    const icon = { have: 'fa-check', learning: 'fa-hourglass-half', gap: 'fa-plus' }[kind];
    return `<li class="match-chip match-chip--${kind}" dir="ltr"><i class="fas ${icon}" aria-hidden="true"></i>${escapeHTML(name)}</li>`;
};

const list = (title, names, kind) => (names.length ? `
    <div>
        <h3 class="text-sm font-bold mb-2 dark:text-white">${escapeHTML(title)} <span class="text-gray-500 dark:text-gray-400 font-normal">(${names.length})</span></h3>
        <ul class="flex flex-wrap gap-1.5">${names.map(n => chip(n, kind)).join('')}</ul>
    </div>` : '');

function draw(result) {
    const box = document.getElementById('job-result');
    if (!box) return;
    if (!result.wanted.length) {
        box.innerHTML = `<p class="text-sm text-amber-700 dark:text-amber-300"><i class="fas fa-info-circle" aria-hidden="true"></i> ${escapeHTML(ui('matcher_none'))}</p>`;
        box.classList.remove('hidden');
        return;
    }
    box.innerHTML = `
        <div class="flex flex-col sm:flex-row items-center gap-6">
            <div class="match-ring match-ring--${result.level}" role="img" aria-label="${escapeHTML(`${ui('matcher_score')}: ${result.score}%`)}">
                <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
                    <circle class="match-ring__track" cx="60" cy="60" r="52"></circle>
                    <circle class="match-ring__value" cx="60" cy="60" r="52" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${RING.toFixed(1)}" transform="rotate(-90 60 60)"></circle>
                </svg>
                <span class="match-ring__label" dir="ltr">${result.score}%</span>
            </div>
            <div class="text-center sm:text-start">
                <p class="text-lg font-bold dark:text-white">${escapeHTML(ui(`matcher_level_${result.level}`))}</p>
                <p class="text-sm text-gray-600 dark:text-gray-300 mt-1">${escapeHTML(ui('matcher_counts').replace('{have}', result.matched.length + result.learning.length).replace('{all}', result.wanted.length))}</p>
                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${escapeHTML(ui('matcher_jaccard'))}: <span dir="ltr">${result.jaccard}%</span></p>
            </div>
        </div>
        <div class="grid gap-4 mt-6">
            ${list(ui('matcher_have'), result.matched, 'have')}
            ${list(ui('matcher_learning'), result.learning, 'learning')}
            ${list(ui('matcher_gaps'), result.gaps, 'gap')}
        </div>`;
    box.classList.remove('hidden');
    // Fill the ring after it is on screen, so the transition runs (or jumps, with reduced motion)
    const value = box.querySelector('.match-ring__value');
    requestAnimationFrame(() => requestAnimationFrame(() => value?.setAttribute('stroke-dashoffset', (RING * (1 - result.score / 100)).toFixed(1))));
}

export async function analyzeJob() {
    const text = document.getElementById('job-text')?.value.trim() || '';
    if (text.length < 20) { showToast(ui('matcher_short'), 'error'); document.getElementById('job-text')?.focus(); return; }
    const { matchJob } = await import('./matcher.js');
    last = matchJob(text, state.appData);
    draw(last);
    if (!state.isAdmin) track('job_match', { score: last.score, skills: last.wanted.length });
}

export function clearJob() {
    last = null;
    const input = document.getElementById('job-text');
    if (input) { input.value = ''; input.focus(); }
    document.getElementById('job-result')?.classList.add('hidden');
}

window.addEventListener('langchange', () => { if (last) draw(last); });
