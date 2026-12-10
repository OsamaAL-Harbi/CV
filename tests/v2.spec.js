import { readFileSync } from 'node:fs';
import { test, expect, openSite } from './fixtures.js';

// The real data.json without the owner's display settings, which change whenever they are edited in the admin panel
const DATA = (({ visibility, fonts, scrollbar, motion, cursor, skillsStyle, cvVersions, assistant, ...rest }) => rest)(JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')));
const clone = () => structuredClone(DATA);
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64');
const serve = (page, data) => page.context().route('**/data.json*', route => route.fulfill({ json: data }));
const projectIndex = (data, en) => data.projects.findIndex(p => p.title.en.startsWith(en));

const CV = () => {
    const data = clone();
    data.certificates = [
        { name: { ar: 'شهادة جوجل', en: 'Google IT Support' }, issuer: { ar: 'Google', en: 'Google' }, credential: 'ABC123', url: 'https://coursera.org/verify/professional-cert/ABC123', date: { ar: '2025', en: '2025' } },
        { name: { ar: 'عضوية', en: 'Membership' }, issuer: { ar: 'الهيئة', en: 'Council' }, credential: '1310001' },
        { name: { ar: 'موقع آخر', en: 'Other site' }, issuer: { en: 'Somewhere' }, url: 'https://example.org/cert/1' },
        { name: { ar: 'CCNA', en: 'Cisco CCNA' }, status: 'planned' }
    ];
    return data;
};

test.describe('job matcher', () => {
    test('scores a pasted ad in the browser and lists matched, learning and missing skills', async ({ page, consoleErrors }) => {
        await serve(page, CV());
        const sent = [];
        page.on('request', r => { if (r.method() !== 'GET' || /BGP/.test(r.url())) sent.push(r.url()); });
        await page.goto('./?lang=en#resume');
        await page.locator('[data-action="match-job"]').click();                 // empty: asks for the text
        await expect(page.locator('#job-result')).toBeHidden();
        await page.locator('#job-text').fill('NOC Engineer. Requirements: Cisco CCNA, OSPF, VLAN, BGP, PRTG monitoring, ITIL incident management.');
        await page.locator('[data-action="match-job"]').click();
        const result = page.locator('#job-result');
        await expect(result).toBeVisible();
        await expect(result.locator('.match-ring__label')).toHaveText(/^\d{1,3}%$/);
        await expect(result.locator('.match-chip--have')).toContainText(['OSPF']);
        await expect(result.locator('.match-chip--learning')).toHaveText(['CCNA']);
        await expect(result.locator('.match-chip--gap')).toContainText(['BGP']);
        await expect(result).toContainText('Jaccard');
        await page.locator('#lang-btn').click();                                 // redrawn in Arabic
        await expect(result).toContainText('مهارات للتطوير');
        await page.locator('[data-action="clear-job"]').click();
        await expect(result).toBeHidden();
        await expect(page.locator('#job-text')).toHaveValue('');
        expect(sent).toEqual([]);                                                // the ad never left the page
        expect(consoleErrors).toEqual([]);
    });

    test('an ad with no known skills says so', async ({ page }) => {
        await serve(page, CV());
        await page.goto('./?lang=ar#resume');
        await page.locator('#job-text').fill('نبحث عن شخص متحمس يحب العمل ولديه رغبة في التعلم المستمر');
        await page.locator('[data-action="match-job"]').click();
        await expect(page.locator('#job-result')).toContainText('لم أجد في النص مهارات تقنية');
    });
});

test.describe('portfolio assistant', () => {
    test('answers from the CV, keeps the conversation for the tab, and resets', async ({ page, consoleErrors }) => {
        await serve(page, CV());
        await openSite(page);
        await page.locator('#chat-toggle').click();
        const panel = page.locator('#chat-panel');
        await expect(panel).toBeVisible();
        await expect(page.locator('#chat-toggle')).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#chat-input')).toBeFocused();
        await expect(page.locator('#chat-mode')).toHaveText('يجيب من بيانات الموقع فقط');
        await page.locator('#chat-suggest [data-chat-ask]').filter({ hasText: 'OSPF' }).click();
        await expect(page.locator('.chat-msg--bot').last()).toContainText('نعم، تذكر السيرة OSPF');
        await page.locator('#chat-input').fill('How can I contact him?');
        await page.locator('#chat-input').press('Enter');
        const last = page.locator('.chat-msg--bot').last();
        await expect(last).toContainText('Contact:');
        await expect(last.locator('a[href^="mailto:"]')).toHaveCount(1);
        expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('chat_log')).length)).toBe(4);

        await page.reload();
        await page.locator('#chat-toggle').click();
        await expect(page.locator('.chat-msg')).toHaveCount(4);                   // same tab: still there
        await page.locator('#chat-input').press('Escape');
        await expect(panel).toBeHidden();
        await expect(page.locator('#chat-toggle')).toBeFocused();
        await page.locator('#chat-toggle').click();
        await page.locator('[data-action="chat-reset"]').click();
        await expect(page.locator('.chat-msg')).toHaveCount(1);                   // the greeting only
        await expect(page.locator('#chat-suggest button').first()).toBeVisible();
        expect(consoleErrors).toEqual([]);
    });

    test('with a Gemini proxy set, a failing proxy falls back to the local answer', async ({ page }) => {
        const data = CV();
        data.assistant = { mode: 'gemini', endpoint: 'https://cv-assistant.example.workers.dev' };
        await serve(page, data);
        let asked = null;
        await page.route('https://cv-assistant.example.workers.dev/**', route => { asked = route.request().postDataJSON(); return route.fulfill({ status: 500, body: '' }); });
        await page.goto('./?lang=en');
        await page.locator('#chat-toggle').click();
        await expect(page.locator('#chat-mode')).toContainText('Gemini');
        await page.locator('#chat-input').fill('Is he available?');
        await page.locator('#chat-input').press('Enter');
        await expect(page.locator('.chat-msg--bot').last()).toContainText('Availability:');
        // Either the page's CSP blocked the call (the deploy adds the proxy to connect-src) or it reached the stub
        if (asked) expect(asked.messages.at(-1)).toEqual({ role: 'user', text: 'Is he available?' });
    });

    test('the button can be hidden from admin like any section', async ({ page }) => {
        const data = CV();
        data.visibility = { sections: ['assistant', 'matcher'] };
        await serve(page, data);
        await openSite(page);
        await expect(page.locator('#chat-toggle')).toBeHidden();
        await page.evaluate(() => { location.hash = 'resume'; });
        await expect(page.locator('[data-section="matcher"]')).toBeHidden();
    });
});

test.describe('project diagrams', () => {
    test('topology with each device\'s commands, by mouse and keyboard; process flow', async ({ page, consoleErrors }) => {
        const data = clone();
        await serve(page, data);
        await page.goto('./?lang=en#portfolio');
        await page.evaluate(i => import('./js/modal.js').then(m => m.openProjectModal(i)), projectIndex(data, 'VLAN, STP'));
        const block = page.locator('#modal-topology-block');
        await expect(block).toBeVisible();
        await expect(block.locator('svg.dg-topology')).toHaveAttribute('role', 'img');
        await expect(block.locator('.dg-node')).toHaveCount(7);
        await block.locator('.dg-node[data-node="SW1"]').click();
        await expect(page.locator('#modal-cli')).toBeVisible();
        await expect(page.locator('#modal-cli-code')).toContainText('SW1# show etherchannel summary');
        await block.locator('.dg-node[data-node="R1"]').focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#modal-cli-title')).toContainText('R1');
        await expect(page.locator('#modal-process-block')).toBeHidden();         // this lab has no process
        await page.keyboard.press('Escape');

        await page.evaluate(i => import('./js/modal.js').then(m => m.openProjectModal(i)), projectIndex(data, 'Network Monitoring'));
        await expect(page.locator('#modal-topology-block')).toBeHidden();
        await expect(page.locator('#modal-process svg.dg-process .dg-step')).toHaveCount(7);
        await expect(page.locator('#modal-process-steps li').first()).toHaveText('PRTG alert');
        expect(consoleErrors).toEqual([]);
    });

    test('admin edits the topology as text; a mistake names the line and blocks saving', async ({ page }) => {
        const data = clone();
        await serve(page, data);
        await page.route('https://api.github.com/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname.endsWith('/contents/data.json')) return route.fulfill({ json: { sha: 'abc', content: b64(data) } });
            return route.fulfill({ json: { full_name: 'OsamaAL-Harbi/CV' } });
        });
        await openSite(page, 'portfolio');
        for (let i = 0; i < 3; i++) await page.locator('#secret-trigger').click();
        await page.locator('#token-input').fill('github_pat_TEST_ONLY');
        await page.locator('[data-action="login"]').click();
        await expect(page.locator('#admin-toolbar')).toBeVisible();
        const i = projectIndex(data, 'OSPF Failover');
        await page.locator(`#projects-container [data-index="${i}"] [data-action="edit-item"]`).first().click();
        const topo = page.locator('#pj-topology');
        await expect(topo).toHaveValue(/R1 \| router \| R1 · Site 1 \| show ip route/);
        await topo.fill('R1 | router | Core | show ip route\nSW9 | toaster');
        await page.locator('.swal2-confirm').click();
        await expect(page.locator('.swal2-validation-message')).toContainText('السطر 2');
        await topo.fill('R1 | router | Core | show ip route\nSW1 | switch | Access\nR1 -- SW1 | trunk');
        await page.locator('#pj-process').fill('');
        await page.locator('.swal2-confirm').click();
        await expect(page.locator('.swal2-popup')).toBeHidden();
        const saved = await page.evaluate(async n => (await import('./js/state.js')).state.appData.projects[n], i);
        expect(saved.topology.nodes.map(n => n.id)).toEqual(['R1', 'SW1']);
        expect(saved.process).toBeUndefined();
    });
});

test.describe('credential card', () => {
    test('a known platform gets the green badge; ID can be copied; Ctrl-click keeps the direct link', async ({ page, browserName, consoleErrors }) => {
        await serve(page, CV());
        if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.context().route('https://coursera.org/**', route => route.fulfill({ contentType: 'text/html', body: '' }));
        await page.goto('./?lang=ar#resume');
        const certs = page.locator('#certificates-container');
        await certs.locator('[data-action="verify-cert"]').first().click();
        const dialog = page.locator('#cert-dialog');
        await expect(dialog).toBeVisible();
        await expect(page.locator('#cert-dialog-title')).toHaveText('شهادة جوجل');
        await expect(dialog.locator('.cert-seal--ok')).toHaveText('موثّقة عبر Coursera');
        await expect(dialog).toContainText('ABC123');
        await expect(page.locator('#cert-dialog-open')).toHaveAttribute('href', 'https://coursera.org/verify/professional-cert/ABC123');
        if (browserName === 'chromium') {
            await dialog.locator('[data-action="copy-credential"]').click();
            await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('ABC123');
        }
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();

        await certs.locator('[data-action="verify-cert"]').nth(1).click();          // ID only: no public page
        await expect(dialog.locator('.cert-seal--none')).toBeVisible();
        await expect(page.locator('#cert-dialog-open')).toBeHidden();
        await dialog.locator('[data-action="close-cert"]').click();

        await certs.locator('[data-action="verify-cert"]').nth(2).click();          // unknown site: a link, not "verified"
        await expect(dialog.locator('.cert-seal--link')).toBeVisible();
        await dialog.locator('[data-action="close-cert"]').click();
        await expect(certs.locator('[data-action="verify-cert"]')).toHaveCount(3);   // not for the planned CCNA

        const [popup] = await Promise.all([
            page.context().waitForEvent('page'),
            certs.locator('a[data-action="verify-cert"]').first().click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] })
        ]);
        await popup.close();                                                       // the browser opened the link itself
        await expect(dialog).toBeHidden();
        expect(consoleErrors.filter(e => !/coursera/.test(e))).toEqual([]);
    });
});

test.describe('offline', () => {
    test('a bar while the connection is down, a toast when it is back', async ({ page, context }) => {
        await serve(page, clone());
        await openSite(page);
        await context.setOffline(true);
        await expect(page.locator('#offline-banner')).toBeVisible();
        await expect(page.locator('#offline-banner')).toContainText('غير متصل');
        await context.setOffline(false);
        await expect(page.locator('#offline-banner')).toBeHidden();
        await expect(page.locator('.toastify, [class*="toast"]').filter({ hasText: 'عاد الاتصال' }).first()).toBeVisible();
    });

    test('the CV PDF is kept for offline downloads, and a newer data.json redraws the page', async ({ page, context }) => {
        const data = clone();
        await serve(page, data);
        await openSite(page);
        await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe('activated');
        await page.reload();
        await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
        await expect.poll(() => page.evaluate(async () => (await (await caches.open('portfolio-docs-v19')).keys()).map(r => new URL(r.url).pathname)))
            .toContain(`/CV/${data.profile.cv}`);

        // A deploy changes data.json: the saved copy is shown first, then the page redraws with the new one
        const newer = structuredClone(data);
        newer.profile.name.ar = 'اسم بعد النشر';
        await context.unroute('**/data.json*');
        await serve(page, newer);
        await page.reload();
        await expect(page.locator('[data-path="profile.name"]')).toHaveText('اسم بعد النشر');

        await context.route(/\/CV\//, route => route.abort('internetdisconnected'));
        const ok = await page.evaluate(async path => (await fetch(path)).ok, data.profile.cv);
        expect(ok).toBe(true);
    });
});
