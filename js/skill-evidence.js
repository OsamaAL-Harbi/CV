// Skills with their evidence: each skill in the skills section gets an «الأدلة (n)» button that lists the
// experience, projects and certificates mentioning it (js/evidence.js). Loaded when the browser is idle after
// the skills are drawn, so the lexicon never delays the first paint. Not shown in admin mode (sorting).
import { state } from './state.js';
import { escapeHTML, track } from './utils.js';
import { t, ui } from './i18n.js';
import { openDialog } from './modal.js';
import { evidenceForSkill, evidenceItems } from './evidence.js';

const ICON = { experience: 'fa-briefcase', project: 'fa-diagram-project', cert: 'fa-award', volunteer: 'fa-hand-holding-heart', education: 'fa-graduation-cap', post: 'fa-flask' };
let cache = null;   // evidence items of the current data

function items() {
    if (!cache || cache.data !== state.appData) cache = { data: state.appData, items: evidenceItems(state.appData) };
    return cache.items;
}

export function decorateSkills() {
    if (state.isAdmin) return;
    const skills = state.appData.skills || [];
    document.querySelectorAll('#skills-container .skill-item[data-real-index]').forEach(row => {
        if (row.querySelector('.skill-ev')) return;
        const skill = skills[Number(row.dataset.realIndex)];
        const count = skill ? evidenceForSkill(skill, state.appData, items()).length : 0;
        if (!count) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'skill-ev print-hide';
        btn.dataset.action = 'skill-evidence';
        btn.dataset.index = row.dataset.realIndex;
        btn.setAttribute('aria-haspopup', 'dialog');
        btn.setAttribute('aria-label', `${ui('aria_evidence')}: ${t(skill)}`);
        btn.textContent = ui('ev_count').replace('{n}', count);
        // In the bar and level styles the name is the first span; tags are one span
        const label = row.matches('span') ? row : row.querySelector('span.text-sm');
        (label || row).insertAdjacentElement(label === row ? 'beforeend' : 'afterend', btn);
    });
}

const href = e => (e.kind === 'project' ? null : e.kind === 'post' ? '#portfolio' : '#resume');

export function openSkillEvidence(index) {
    const skill = (state.appData.skills || [])[index];
    const dialog = document.getElementById('evidence-dialog');
    if (!skill || !dialog) return;
    const list = evidenceForSkill(skill, state.appData, items());
    document.getElementById('evidence-title').textContent = ui('ev_title').replace('{skill}', t(skill));
    document.getElementById('evidence-list').innerHTML = list.map(e => `
        <li class="flex items-start gap-3 py-3 border-b border-gray-100 dark:border-gray-700 last:border-0">
            <i class="fas ${ICON[e.kind]} text-primary mt-1 w-4 text-center" aria-hidden="true"></i>
            <div class="flex-1 min-w-0">
                <p class="text-[11px] font-bold text-gray-500 dark:text-gray-400">${escapeHTML(ui(`ev_kind_${e.kind}`))}</p>
                <p class="font-bold text-sm dark:text-white">${escapeHTML(t(e.title))}</p>
                ${e.sub ? `<p class="text-xs text-gray-500 dark:text-gray-400">${escapeHTML(t(e.sub))}</p>` : ''}
            </div>
            ${e.kind === 'project'
                ? `<button type="button" data-action="evidence-project" data-index="${e.index}" class="shrink-0 text-xs font-bold text-primary hover:underline">${escapeHTML(ui('ev_open'))}</button>`
                : `<a href="${href(e)}" data-action="evidence-go" class="shrink-0 text-xs font-bold text-primary hover:underline">${escapeHTML(ui('ev_open'))}</a>`}
        </li>`).join('');
    openDialog(dialog, {
        focus: dialog.querySelector('[data-action="close-evidence"]'),
        restoreFocus: () => document.querySelector(`#skills-container .skill-ev[data-index="${index}"]`)?.focus()
    });
    if (!state.isAdmin) track('skill_evidence', { skill: skill.en || skill.ar || String(index) });
}

window.addEventListener('langchange', () => { cache = null; });
