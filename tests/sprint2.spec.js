import { readFileSync } from 'node:fs';
import { test, expect, openSite } from './fixtures.js';

const DATA = (({ visibility, fonts, scrollbar, motion, cursor, skillsStyle, cvVersions, assistant, ...rest }) => rest)(JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8')));
const clone = () => structuredClone(DATA);
const serve = (page, data) => page.context().route('**/data.json*', route => route.fulfill({ json: data }));
const AD = 'مطلوب مهندس شبكات NOC: خبرة في OSPF وVLAN وBGP، ومراقبة الشبكة عبر PRTG، ومعرفة بـ ITIL، ويفضل حاصل على CCNA، والعمل بنظام الورديات.';

test.describe('skills with evidence', () => {
    test('each skill shows how many items prove it; the list opens, links and closes by keyboard', async ({ page, consoleErrors }) => {
        await serve(page, clone());
        await openSite(page, 'resume');
        await expect(page.locator('#skills-container .skill-ev')).toHaveCount(0);   // nothing computed before the list is seen
        const ospf = DATA.skills.findIndex(s => /OSPF/.test(s.en));
        await page.locator('#skills-container').scrollIntoViewIfNeeded();   // computed when the list comes into view
        const btn = page.locator(`#skills-container .skill-ev[data-index="${ospf}"]`);
        await expect(btn).toHaveText(/الأدلة \(\d+\)/);
        await btn.click();
        const dialog = page.locator('#evidence-dialog');
        await expect(dialog).toBeVisible();
        await expect(page.locator('#evidence-title')).toContainText('OSPF');
        await expect(page.locator('#evidence-list li').filter({ hasText: 'مختبر التوجيه الاحتياطي OSPF' })).toHaveCount(1);
        await expect(dialog.locator('[data-action="close-evidence"]')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(btn).toBeFocused();

        await btn.click();                                                  // a project opens its details
        await page.locator('#evidence-list [data-action="evidence-project"]').first().click();
        await expect(dialog).toBeHidden();
        await expect(page.locator('#project-modal')).toBeVisible();
        expect(consoleErrors).toEqual([]);
    });

    test('a skill nothing mentions gets no button; English labels follow the language', async ({ page }) => {
        const data = clone();
        data.skills.push({ ar: 'مهارة بلا دليل', en: 'Origami', category: 'hard', level: 50 });
        await serve(page, data);
        await page.goto('./?lang=en#resume');
        const last = page.locator(`#skills-container .skill-item[data-real-index="${data.skills.length - 1}"]`);
        await expect(last).toContainText('Origami');
        await page.locator('#skills-container').scrollIntoViewIfNeeded();
        await expect(page.locator('#skills-container .skill-ev').first()).toHaveText(/Evidence \(\d+\)/);
        await expect(last.locator('.skill-ev')).toHaveCount(0);
    });
});

test.describe('learning plan', () => {
    test('a certificate in progress shows its progress; an earned one never does', async ({ page }) => {
        const data = clone();
        const i = data.certificates.findIndex(c => c.status === 'in-progress');
        data.certificates[i].progress = 40;
        data.certificates[0].progress = 90;                                 // earned: ignored
        await serve(page, data);
        await openSite(page, 'resume');
        const bar = page.locator('#certificates-container progress');
        await expect(bar).toHaveCount(1);
        await expect(bar).toHaveAttribute('value', '40');
        await expect(page.locator('#certificates-container .cert-progress')).toContainText('40%');
    });
});

test.describe('from the job match', () => {
    test('a cover letter in the page language, editable and copied', async ({ page, browserName }) => {
        await serve(page, clone());
        if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await openSite(page, 'resume');
        await page.locator('#job-text').fill(AD);
        await page.locator('[data-action="match-job"]').click();
        await page.locator('[data-action="cover-letter"]').click();
        const area = page.locator('#cover-text');
        await expect(area).toBeFocused();
        await expect(area).toHaveAttribute('dir', 'rtl');
        await expect(area).toHaveValue(/^السلام عليكم[\s\S]*وأدرس حالياً: CCNA\.[\s\S]*مهاراتي في BGP/);
        if (browserName === 'chromium') {
            await area.fill('نص معدّل');
            await page.locator('[data-action="copy-cover"]').click();
            await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('نص معدّل');
        }
        await page.locator('#lang-btn').click();
        await page.locator('[data-action="cover-letter"]').click();
        await expect(page.locator('#cover-text')).toHaveValue(/^Dear Hiring Manager,/);
    });

    test('the tailored CV prints alone: fit summary, relevant experience first', async ({ page }) => {
        await serve(page, clone());
        await openSite(page, 'resume');
        await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
        await page.locator('#job-text').fill(AD);
        await page.locator('[data-action="match-job"]').click();
        await page.locator('[data-action="tailored-cv"]').click();
        await expect.poll(() => page.evaluate(() => window.__printed)).toBe(1);
        const cv = page.locator('#tailored-cv');
        await page.emulateMedia({ media: 'print' });
        await expect(cv).toBeVisible();
        await expect(page.locator('#resume')).toBeHidden();
        await expect(cv.locator('section').first()).toContainText('من 9 مهارة يطلبها الإعلان');
        await expect(cv.locator('article h3').first()).toHaveText('متدرب شبكات');   // the role that mentions most of the ad
        await expect(cv.locator('.tcv-hit').first()).toBeVisible();
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
        await expect(page.locator('html')).not.toHaveClass(/print-tailored/);
    });
});
