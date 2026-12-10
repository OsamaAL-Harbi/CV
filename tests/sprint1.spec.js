import { readFileSync } from 'node:fs';
import { test, expect, openSite } from './fixtures.js';

const DATA = (({ visibility, fonts, scrollbar, motion, cursor, skillsStyle, cvVersions, assistant, ...rest }) => rest)(JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')));
const serve = (page, data) => page.context().route('**/data.json*', route => route.fulfill({ json: data }));
const ANALYTICS = /googletagmanager\.com\/gtag\/js|clarity\.ms\/tag\//;

test.describe('analytics consent', () => {
    test.use({ consent: null });

    test('nothing loads before a choice; Accept loads analytics and is remembered', async ({ page, consoleErrors }) => {
        await serve(page, DATA);
        const loaded = [];
        page.on('request', r => { if (ANALYTICS.test(r.url())) loaded.push(r.url()); });
        await openSite(page);
        const bar = page.locator('#consent-bar');
        await expect(bar).toBeVisible();
        await expect(bar.locator('a[href="privacy.html"]')).toBeVisible();
        await page.waitForTimeout(1500);
        expect(loaded).toEqual([]);                                             // no choice: nothing loaded
        await bar.locator('[data-action="consent-accept"]').click();
        await expect(bar).toBeHidden();
        await expect.poll(() => loaded.length).toBe(2);                         // GA + Clarity
        expect(await page.evaluate(() => localStorage.getItem('analytics_consent'))).toBe('granted');
        await page.reload();
        await expect(page.locator('#loading-screen')).toBeHidden();
        await expect(bar).toBeHidden();
        expect(consoleErrors).toEqual([]);
    });

    test('Decline: nothing loads, the bar stays closed, and the footer opens it again', async ({ page }) => {
        await serve(page, DATA);
        const loaded = [];
        page.on('request', r => { if (ANALYTICS.test(r.url())) loaded.push(r.url()); });
        await page.goto('./?lang=en');
        const bar = page.locator('#consent-bar');
        await expect(bar).toContainText('only run if you agree');
        await bar.locator('[data-action="consent-decline"]').click();
        await expect(bar).toBeHidden();
        await page.reload();
        await page.waitForLoadState('load');
        await page.waitForTimeout(1500);
        await expect(bar).toBeHidden();
        expect(loaded).toEqual([]);
        await page.locator('footer [data-action="consent-open"]').click();
        await expect(bar).toBeVisible();
        await expect(bar.locator('[data-action="consent-accept"]')).toBeFocused();
    });

    test('?consent opens the bar even after a choice (the privacy page links there)', async ({ page }) => {
        await serve(page, DATA);
        await page.addInitScript(() => localStorage.setItem('analytics_consent', 'denied'));
        await page.goto('./?consent');
        await expect(page.locator('#consent-bar')).toBeVisible();
    });

    test('the browser\'s Global Privacy Control means no bar and no analytics', async ({ page }) => {
        await serve(page, DATA);
        await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }));
        const loaded = [];
        page.on('request', r => { if (ANALYTICS.test(r.url())) loaded.push(r.url()); });
        await openSite(page);
        await page.waitForTimeout(1500);
        await expect(page.locator('#consent-bar')).toBeHidden();
        expect(loaded).toEqual([]);
    });
});

test.describe('network tools', () => {
    test('subnet calculator by button and Enter, errors in the page language, VLSM table', async ({ page, consoleErrors }) => {
        await serve(page, DATA);
        await openSite(page, 'portfolio');
        const tools = page.locator('#tools-section');
        await tools.scrollIntoViewIfNeeded();
        await tools.locator('[data-net-form="subnet"] button[type="submit"]').click();
        const result = page.locator('#subnet-result');
        await expect(result).toContainText('192.168.10.64/26');
        await expect(result).toContainText('192.168.10.127');
        await expect(result).toContainText('خاص (RFC 1918)');

        await page.locator('#subnet-input').fill('10.0.0.1 255.255.255.252');
        await page.locator('#subnet-input').press('Enter');
        await expect(result).toContainText('10.0.0.0/30');

        await page.locator('#subnet-input').fill('10.0.0.300/24');
        await page.locator('#subnet-input').press('Enter');
        await expect(result.locator('[role="alert"]')).toHaveText('عنوان IP غير صحيح: كل جزء من 0 إلى 255');
        await page.locator('#lang-btn').click();
        await expect(result.locator('[role="alert"]')).toHaveText('Invalid IP address: each part is 0 to 255');

        await tools.locator('[data-net-form="vlsm"] button[type="submit"]').click();
        const rows = page.locator('#vlsm-result tbody tr');
        await expect(rows).toHaveCount(4);
        await expect(rows.first()).toContainText('192.168.1.0/26');
        await expect(rows.last()).toContainText('192.168.1.112/30');
        await page.locator('#vlsm-base').fill('10.0.0.0/28');
        await tools.locator('[data-net-form="vlsm"] button[type="submit"]').click();
        await expect(page.locator('#vlsm-result [role="alert"]')).toContainText('Sales');
        expect(consoleErrors).toEqual([]);
    });

    test('hidden from admin like any section', async ({ page }) => {
        await serve(page, { ...DATA, visibility: { sections: ['tools'] } });
        await openSite(page, 'portfolio');
        await expect(page.locator('#tools-section')).toBeHidden();
    });
});

test.describe('recruiter one-page profile', () => {
    test('the contact page links to it in the page language and copies its address', async ({ page, browserName }) => {
        await serve(page, DATA);
        if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await openSite(page, 'contact');
        const link = page.locator('#recruiter-page');
        await expect(link).toHaveAttribute('href', 'hire.html');
        await page.locator('#lang-btn').click();
        await expect(link).toHaveAttribute('href', 'hire-en.html');
        if (browserName === 'chromium') {
            await page.locator('[data-action="copy-recruiter-link"]').click();
            await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/CV\/hire-en\.html$/);
        }
        await expect(page.locator('footer a[href="privacy.html"]')).toBeVisible();
    });
});
