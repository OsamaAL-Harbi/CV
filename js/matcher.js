// Job description matcher: which skills a job ad asks for, and which of them this CV (data.json) shows.
// Runs entirely in the browser; the pasted text is never sent anywhere. No DOM: unit-tested under Node.
//
// Skills are found with the reference lexicon (js/lexicon.js) in the ad and in the CV.
// - score: the share of the ad's skills the CV covers (a skill only met by a certificate still being studied
//   counts half). This is the number shown: it answers "how much of this job do I cover?".
// - jaccard: |ad ∩ CV| / |ad ∪ CV|, the textbook similarity of the two skill sets. Shown next to it, but it
//   drops whenever the CV has more skills than the ad asks for, so it is not used as the headline.
import { CREDENTIALS, findTerms, GROUPS, groupOf } from './lexicon.js';
import { isEarned } from './timeline-data.js';

export const MAX_JOB_TEXT = 12000;

const text = v => (v && typeof v === 'object' && !Array.isArray(v) ? [v.ar, v.en].filter(Boolean).join('\n') : Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const shown = (data, key) => ((data?.visibility?.sections || []).includes(key) ? [] : (data?.[key] || []).filter(i => i && !i.hidden));

// What the visitor can see on the site, as blocks of text: shown evidence, earned certificates, certificates in progress
export function cvText(data) {
    const p = data?.profile || {};
    const have = [p.title, p.summary, data?.availability?.note];
    shown(data, 'experience').forEach(x => have.push(x.role, x.description));
    shown(data, 'education').forEach(x => have.push(x.degree, x.description));
    shown(data, 'skills').forEach(x => have.push(x.ar, x.en));
    shown(data, 'projects').forEach(x => have.push(x.title, x.desc, x.technologies, x.details?.challenges, x.details?.results));
    shown(data, 'volunteer').forEach(x => have.push(x.role, x.description));
    shown(data, 'workshops').forEach(x => have.push(x.name));
    shown(data, 'languages').forEach(x => have.push(x.name));
    shown(data, 'readiness').forEach(x => have.push(x.title, x.evidence));
    shown(data, 'posts').filter(x => x.kind === 'lab' || x.kind === 'project').forEach(x => have.push(x.title, x.summary, x.tags));
    const certs = shown(data, 'certificates');
    certs.filter(isEarned).forEach(c => have.push(c.name, c.issuer));
    return {
        have: have.map(text).filter(Boolean).join('\n'),
        earned: certs.filter(isEarned).map(c => `${text(c.name)}\n${text(c.issuer)}`).join('\n'),
        learning: certs.filter(c => !isEarned(c)).map(c => text(c.name)).join('\n')
    };
}

const GROUP_ORDER = Object.keys(GROUPS);
const byGroup = (a, b) => GROUP_ORDER.indexOf(groupOf(a)) - GROUP_ORDER.indexOf(groupOf(b));

export function matchJob(jobText, data) {
    const wanted = findTerms(String(jobText || '').slice(0, MAX_JOB_TEXT));
    const cv = cvText(data);
    // "Preparing for CCNA" in a summary is not a CCNA: credentials count only from earned certificates
    const earned = new Set(findTerms(cv.earned));
    const have = new Set(findTerms(cv.have).filter(t => !CREDENTIALS.has(t) || earned.has(t)));
    const studying = new Set(findTerms(cv.learning));

    const matched  = wanted.filter(t => have.has(t)).sort(byGroup);
    const learning = wanted.filter(t => !have.has(t) && studying.has(t)).sort(byGroup);
    const gaps     = wanted.filter(t => !have.has(t) && !studying.has(t)).sort(byGroup);
    const union    = new Set([...wanted, ...have]);

    const score   = wanted.length ? Math.round(100 * (matched.length + learning.length / 2) / wanted.length) : 0;
    const jaccard = union.size ? Math.round(100 * matched.length / union.size) : 0;
    const level   = score >= 75 ? 'strong' : score >= 50 ? 'good' : score >= 25 ? 'partial' : 'low';
    return { wanted, matched, learning, gaps, score, jaccard, level, cvSkills: have.size };
}
