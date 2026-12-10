import { readFileSync } from 'node:fs';
import { test, expect, openSite } from './fixtures.js';

const DATA = (({ visibility, fonts, scrollbar, motion, cursor, skillsStyle, cvVersions, assistant, ...rest }) => rest)(JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')));
const clone = () => structuredClone(DATA);
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64');
const serve = (page, data) => page.context().route('**/data.json*', route => route.fulfill({ json: data }));
const projectIndex = (data, en) => data.projects.findIndex(p => p.title.en.startsWith(en));
const OUTPUTS = { SW1: { 'show etherchannel summary': 'Group  Port-channel  Protocol    Ports\n1      Po1(SU)         LACP      Fa0/1(P) Fa0/2(P)' } };

test.describe('lab terminal', () => {
    test('type a device\'s commands: saved output, abbreviations, ?, history, unknown and unsaved commands', async ({ page, consoleErrors }) => {
        const data = clone();
        const i = projectIndex(data, 'VLAN, STP');
        data.projects[i].cliOutputs = OUTPUTS;
        await serve(page, data);
        await page.goto('./?lang=en#portfolio');
        await page.evaluate(n => import('./js/modal.js').then(m => m.openProjectModal(n)), i);
        await page.locator('#modal-topology .dg-node[data-node="SW1"]').click();
        await expect(page.locator('#cli-prompt')).toHaveText('SW1#');
        const input = page.locator('#cli-input');
        const screen = page.locator('#cli-screen');
        await input.fill('sh ether sum');
        await input.press('Enter');
        await expect(screen).toContainText('SW1# sh ether sum');
        await expect(screen).toContainText('Po1(SU)         LACP');
        await input.fill('?');
        await input.press('Enter');
        await expect(screen).toContainText('show spanning-tree root');
        await input.fill('sh spanning-tree ro');
        await input.press('Enter');
        await expect(screen).toContainText('its output is not saved on the site yet');
        await input.fill('reload');
        await input.press('Enter');
        await expect(screen).toContainText('% Invalid input detected: "reload"');
        await input.press('ArrowUp');
        await expect(input).toHaveValue('reload');
        await input.fill('show spann');
        await input.press('Tab');
        await expect(input).toHaveValue('show spanning-tree root');
        await input.fill('clear');
        await input.press('Enter');
        await expect(screen.locator('div')).toHaveCount(0);
        await page.locator('#modal-topology .dg-node[data-node="R1"]').click();   // another device: a fresh screen
        await expect(page.locator('#cli-prompt')).toHaveText('R1#');
        await expect(screen).toContainText('Type one of this device');
        expect(page.url()).not.toContain('?cli');                              // the form never submits the page
        expect(consoleErrors).toEqual([]);
    });
});

test.describe('share a project', () => {
    test('the share sheet gets the project page; without it the link is copied', async ({ page, browserName }) => {
        const data = clone();
        await serve(page, data);
        await page.addInitScript(() => { window.__shared = []; navigator.share = async d => { window.__shared.push(d); }; });
        await page.goto('./#portfolio');
        const i = projectIndex(data, 'OSPF Failover');
        await page.evaluate(n => import('./js/modal.js').then(m => m.openProjectModal(n)), i);
        await page.locator('[data-action="share-project"]').click();
        await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
        const shared = await page.evaluate(() => window.__shared[0]);
        expect(shared.url).toMatch(/\/CV\/projects\/ospf-failover-lab-3-sites\.html$/);
        expect(shared.title).toContain('OSPF');
        if (browserName === 'chromium') {
            await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
            await page.evaluate(() => { delete Navigator.prototype.share; navigator.share = undefined; });
            await page.locator('[data-action="share-project"]').click();
            await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/ospf-failover-lab-3-sites\.html$/);
        }
    });
});

test.describe('certificate filter', () => {
    test('verified / earned / in progress narrow the list, with counts', async ({ page }) => {
        await serve(page, clone());
        await openSite(page, 'resume');
        const filters = page.locator('#cert-filters');
        await expect(filters).toBeVisible();
        const visible = () => page.locator('#certificates-container > [data-index]:visible').count();
        const all = await visible();
        await filters.locator('[data-filter="learning"]').click();
        await expect(filters.locator('[data-filter="learning"]')).toHaveAttribute('aria-pressed', 'true');
        const learning = DATA.certificates.filter(c => c.status === 'in-progress' || c.status === 'planned').length;
        await expect.poll(visible).toBe(learning);
        await expect(page.locator('#certificates-container > [data-index]:visible .cert-status')).toHaveCount(learning);
        await filters.locator('[data-filter="verified"]').click();
        await expect(page.locator('#certificates-container > [data-index]:visible .cert-verified')).toHaveCount(await visible());
        await filters.locator('[data-filter="all"]').click();
        await expect.poll(visible).toBe(all);
    });
});

test.describe('admin drafts', () => {
    test('unsaved edits survive a reload and are offered back at the next login', async ({ page }) => {
        const data = clone();
        await serve(page, data);
        await page.route('https://api.github.com/**', route => {
            const url = new URL(route.request().url());
            if (url.pathname.endsWith('/contents/data.json')) return route.fulfill({ json: { sha: 'abc', content: b64(data) } });
            return route.fulfill({ json: { full_name: 'OsamaAL-Harbi/CV' } });
        });
        const login = async () => {
            for (let i = 0; i < 3; i++) await page.locator('#secret-trigger').click();
            await page.locator('#token-input').fill('github_pat_TEST_ONLY');
            await page.locator('[data-action="login"]').click();
            await expect(page.locator('#admin-toolbar')).toBeVisible();
        };
        await openSite(page);
        await login();
        await page.waitForTimeout(500);
        await page.evaluate(() => import('./js/state.js').then(m => { m.state.appData.profile.title.ar = 'مسمى من مسودة'; }));
        await expect.poll(() => page.evaluate(() => new Promise(resolve => {
            const req = indexedDB.open('portfolio-admin', 1);
            req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('drafts')) { db.close(); resolve(null); return; }
                const get = db.transaction('drafts').objectStore('drafts').get('data-json');
                get.onsuccess = () => { db.close(); resolve(get.result?.data?.profile?.title?.ar || null); };
            };
        })), { timeout: 10000 }).toBe('مسمى من مسودة');

        await page.evaluate(() => sessionStorage.clear());                         // a new session, the tab closed
        await openSite(page);
        await login();
        await expect(page.locator('.swal2-popup')).toContainText('توجد تعديلات غير محفوظة');
        await page.locator('.swal2-confirm').click();
        await expect.poll(() => page.evaluate(() => import('./js/state.js').then(m => m.state.appData.profile.title.ar))).toBe('مسمى من مسودة');
        expect(await page.evaluate(() => import('./js/state.js').then(m => JSON.parse(m.state.lastSavedSnapshot).profile.title.ar))).toBe(DATA.profile.title.ar);
    });
});
