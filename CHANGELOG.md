# Changelog

All notable changes to this site. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [4.18.3] — 2026-12-13

### Fixed
- **New code reaches visitors right after a deploy.** The service worker asks the server for code files every time; the answer is a cheap "not modified" when nothing changed. Before, the browser could keep serving an old file for up to 10 minutes after a deploy (GitHub Pages' cache time), which is why the admin login still showed the old "Fine-grained PAT only" message. Service worker cache v20.

### Security
- The 4 open npm alerts, all in development tools and none shipped to the site, are fixed:
  - `body-parser` 1.20.9 (high, via Lighthouse CI);
  - `glob` 14.0.9 and `minimatch` 11.0.13 (moderate, via HTMLHint), set with `overrides` because HTMLHint asks for glob 13, which has no patched release.
  - `npm audit` now reports 0 vulnerabilities.

## [4.18.2] — 2026-12-13

### Changed
- **Admin login accepts classic tokens again**, at the owner's request. A classic token (`ghp_…`) logs in with a warning that it opens every repository, and fine-grained PATs remain the recommendation. The token is still stored encrypted, and the panel still refuses to run inside a frame. Tokens with characters GitHub never uses are refused before any request.

## [4.18.1] — 2026-12-13

### Security (admin panel)
- **The GitHub token is encrypted while kept for the tab** (`js/token-vault.js`):
  - AES-GCM 256 with a new non-extractable key at each login; sessionStorage holds only the ciphertext;
  - the key is deleted on logout and when the session expires;
  - a copy that cannot be decrypted (tampered, or from another tab) ends the session instead of being used;
  - without Web Crypto the token stays in memory only.
- **Fine-grained tokens only**: classic (`ghp_…`) and OAuth tokens, which open every repository of the account, are refused before anything is sent to GitHub. Before, they were accepted with a warning.
- **No admin panel inside another site's frame** (clickjacking): GitHub Pages cannot send `frame-ancestors`, so login and session restore refuse to run when the page is framed.
- The login box now gives the real limits: 30 minutes, 15 without activity. It said "an hour".

## [4.18.0] — 2026-12-10

Sprint 3 of the improvement plan.

### Added
- **Lab terminal** (`js/cli-sim.js`, `js/cli-term.js`), under each lab's network diagram:
  - choose a device, then type its commands;
  - IOS abbreviations work (`sh ip ro`), `?` lists the commands, Tab completes, ↑/↓ recall earlier ones, and `clear` empties the screen;
  - the output shown is what the owner pasted from the real lab, under admin → project → «مخرجات الأوامر» («R1# show ip route», then the output);
  - a command with no saved output says so, and nothing is invented.
- **Share a project**: «مشاركة» in the project dialog opens the phone's share sheet with the project's own page, or copies its link.
- **Certificate filter**: all / verified / earned / in progress, with counts, shown when there are enough certificates for it to help.
- **Admin drafts** (`js/drafts.js`):
  - unsaved edits are kept in this browser (IndexedDB) every few seconds and when the tab closes;
  - the next login offers to restore them, on top of the version they were made from, so saving still merges with anything changed on GitHub since;
  - the draft is cleared after a successful save, and only data.json content is stored, never the token.
- **Speculation rules**: in Chrome, project pages, articles, the recruiter page and the privacy page load in the background while the pointer rests on their link. The inline rules are allowed in the CSP by their hash.

### Changed
- Service worker cache v19.

## [4.17.0] — 2026-12-10

Sprint 2 of the improvement plan.

### Added
- **Skills with evidence** (`js/evidence.js`, `js/skill-evidence.js`):
  - each skill gets an «الأدلة (n)» button listing the experience, projects, earned certificates, volunteering and education that mention it, matched through the job matcher's lexicon;
  - a project opens its details, and the rest go to the resume;
  - it is computed only when the skills list comes into view, so the home page loads as before.
- **Learning plan**: a certificate «قيد الدراسة» can have a progress percentage (admin → certificate → «نسبة الإنجاز»), shown as a bar on its card. Earned certificates never show one.
- **Cover letter from the job match** (`js/cover-letter.js`):
  - «اكتب رسالة تقديم لهذه الوظيفة» writes a suggested letter in the page's language;
  - the matching skills are grouped under the experience or project that proves them, followed by what is being studied, the skills still to develop, the availability and the contact;
  - the letter can be edited, then copied.
- **CV tailored to the job** (`js/tailored-cv.js`): «اطبع سيرة مخصصة لهذه الوظيفة» prints, or saves as a PDF, a CV that starts with how it fits the ad, lists the requested skills first, orders the experience and projects by how many of the ad's skills they mention, and then gives the earned certificates and education.

### Changed
- Service worker cache v18.

## [4.16.0] — 2026-12-10

Sprint 1 of the improvement plan.

### Added
- **Privacy policy and analytics consent** (`privacy.html`, `js/analytics.js`), for Saudi Arabia's Personal Data Protection Law:
  - Google Analytics and Microsoft Clarity no longer load for every visitor; a bar asks first, and nothing is loaded before «موافق»;
  - «رفض» and the browser's Global Privacy Control signal mean they are never loaded, and an earlier consent is withdrawn in the open tab too;
  - the choice can be changed from «إعدادات الخصوصية» in the footer, or `?consent` (linked from the privacy page);
  - `privacy.html`, written at deploy in Arabic and English, says what is collected with and without consent, what stays on the device, how the assistant works in its current mode, and how to withdraw consent or ask for deletion.
- **One-page profile for recruiters** (`hire.html`, `hire-en.html`, written at deploy, no script):
  - who you are, availability, email, WhatsApp, LinkedIn and the CV on the first screen;
  - then highlights, key skills, the latest three roles, three projects, earned certificates with their verification links, education and languages;
  - only what the site shows publicly, and it prints on one page;
  - linked from the recruiter summary on the contact page, with a «نسخ الرابط» button.
- **Network tools** (portfolio page, `js/subnet.js`, `js/net-tools.js`):
  - a subnet calculator for an IP with a prefix or a dotted mask: network, broadcast, host range, usable hosts, mask, wildcard, binary mask, class and type (private, public, CGNAT…), with /31 and /32 handled;
  - a VLSM planner: an address block and a list of «name: hosts», largest first, with /30 for 2-host links;
  - mistakes are explained in the page's language, and the section can be hidden from admin.
- Every generated page links to the privacy policy.

### Changed
- Service worker cache v17.

## [4.15.1] — 2026-12-04

### Fixed
- **Job matcher and assistant**: an English term joined to an Arabic prefix («وVLAN»، «بـITIL»، «والـCCNA») was not found, so an Arabic ad listing «OSPF وVLAN وBGP» lost VLAN and BGP. English terms now take the same prefixes as Arabic ones (و، ب، ل، ال).

## [4.15.0] — 2026-12-04

### Added
- **Job matcher** (resume page, `js/matcher.js`, `js/lexicon.js`, `js/job-match.js`):
  - paste a job ad (Arabic or English) and the page finds the skills, tools and certificates it asks for, from a list of about 95 terms with their Arabic and English names;
  - it compares them with the visible CV: a score in a ring, Jaccard similarity, and three lists (in the CV, being learned, to develop);
  - a credential such as CCNA counts only from an earned certificate, and hidden items don't count;
  - it all runs in the browser: the ad is never sent anywhere, and only the score goes to analytics.
- **Portfolio assistant** (`js/assistant.js`, `js/chat.js`):
  - a floating chat that answers from `data.json` only, in the language of the question: contact, availability, experience, education, certificates, projects, languages, and "does he know X?" with the evidence;
  - the conversation lasts until the tab is closed (sessionStorage), and Escape closes it.
- **Optional Gemini mode** (admin → tools → «المساعد», `worker/ai-proxy.js`, `worker/README.md`):
  - answers come through a Cloudflare Worker the owner deploys, with the Gemini key kept as a Worker secret and never in the site;
  - the Worker checks the origin, rate-limits by IP, limits the question size, and sends Gemini only the public CV;
  - the deploy adds the Worker's address to the CSP `connect-src`, and any failure falls back to the local answers.
- **Lab diagrams** (`js/diagrams.js`, admin → project → «المخططات»):
  - a network topology per project, where clicking or pressing Enter on a device shows its CLI commands with a copy button;
  - a process flow per project (start, task, decision, end; mirrored in Arabic);
  - both are written as short text in admin, with errors that name the line, and drawn as SVG by the site itself (no library, no inline styles, so the CSP is unchanged);
  - they also appear on the static project pages, with each device's commands in a collapsible list;
  - the OSPF, VLAN/STP/EtherChannel and Monitoring & Ticketing labs come with diagrams.
- **Credential card**: «تحقق» on a certificate opens a card with the issuer, date and credential ID (copyable), and a green «موثّقة عبر …» badge when the link is on a known issuing platform (Coursera, Credly, Cisco, Microsoft Learn and others). Ctrl/⌘-click still opens the link directly. An earned certificate with only an ID gets a «التفاصيل» button.
- **Offline first** (`js/offline.js`):
  - `data.json`, `github.json` and `status.json` are served from the saved copy and refreshed in the background, and the page redraws when the new copy differs;
  - fonts, icons and images are served from the cache first;
  - the CV PDFs are kept for offline downloads;
  - a bar shows while the connection is down, and a toast when it is back.
- The matcher and the chat button can be hidden from admin like any section.
- **HTMLHint** (dev only, 1.9.2): CI checks the HTML of every published page (`npm run lint:html`, `.htmlhintrc`).

### Changed
- Service worker cache v16, with a separate cache for the CV files.

## [4.14.0] — 2026-11-20

### Added
- **Import from LinkedIn** (admin only → tools → «استيراد من LinkedIn», `js/linkedin-import.js`), one way from LinkedIn to the site:
  - LinkedIn has no API for personal profiles and does not allow reading its pages, so the source is the official copy of your data: the ZIP from LinkedIn's «Get a copy of your data», or the CSV files inside it;
  - the file is read in the browser only (a small ZIP reader built on `DecompressionStream`, no library) and nothing is sent anywhere;
  - it covers the summary, headline, experience, education, certificates, skills, languages, projects and volunteering;
  - titles written «عربي | English» and descriptions separated by ━━━ are split into the two languages;
  - what LinkedIn doesn't know is kept: certificate images, statuses and Credly badges, hidden items, skill levels, project details, and the text in a language LinkedIn doesn't have;
  - the admin chooses the sections (skills and headline are opt-in), sees a line-by-line preview, then applies and saves.
- **Achievements in numbers** (`data.json → highlights`): a list on the home page, edited, sorted and hidden in admin like any other list.
- **Job readiness** (`data.json → readiness`): what IT support and NOC roles need, each point with its evidence and a link to its lab, page or section. It sits on the resume page.
- **Recruiter summary**: «نسخ الملخص» and «إرسال بالواتساب» on the contact page, plus a command-palette entry. It gives the CV in a few lines in the page's language, with only earned certificates.
- **Credly badges**: a `badge` field on certificates. A credly.com badge link shows a Credly button and counts as verified; other hosts are ignored.
- **ATS page**: a «Back to the portfolio» link in both languages, hidden in print.
- The owner's LinkedIn posts are now four blog articles, and the sections above are seeded from their CV.

### Fixed
- **Build**: the Dependabot group update (#22) moved Font Awesome and Tailwind to new major versions that the build does not support, and they are pinned back. Dependabot now skips npm major versions.
- **Service worker**: `js/strings.js` (added in 4.13.0) was missing from the precached shell. Service worker cache v15.

## [4.13.0] — 2026-11-20

### Added
- **CV per career track** (admin → tools → «نسخ السيرة الذاتية», `data.json → cvVersions`):
  - up to four PDFs (IT support, networking, digital transformation, other), each uploaded or linked (Google Drive links become direct downloads);
  - listed under the resume heading.
- **Plain ATS resume** (`resume-ats.html`, written at deploy by `scripts/ats.mjs`):
  - the CV in English on one single-column page with real headings, for applicant tracking systems and application forms, to copy from or print to PDF;
  - no script, and its only style is allowed by hash;
  - linked next to the CV versions and listed in the sitemap.
- **JSON Resume** (`resume.json`, written at deploy by `scripts/resume-json.mjs`): the CV in the jsonresume.org format, linked next to the PDF download.
- **English page for search engines** (`en.html`, written at deploy by `scripts/english-page.mjs`):
  - English title, description, Open Graph, static texts and CV content without JavaScript;
  - canonical and hreflang both ways, listed in the sitemap;
  - `data-page-lang="en"` starts it in English, and the language button moves between `/CV/` and `/CV/en.html`;
  - without the generated page (local development), `?lang=en` works as before.
- **Labs, support cases and transformation projects in the blog** (admin → Blog → «النوع»):
  - each kind starts from a Markdown template (goal / environment / topology / configuration / result…, problem / diagnosis / fix / time…, context / work / standards / impact);
  - the site shows kind badges and filter chips, and the article and blog pages show the kind.
- **Images in articles**: `![alt](images/…)` (https or site paths only), plus «إدراج صورة» in the editor, which uploads an image and puts it where the cursor was.
- **Copy button** on code blocks in articles (`js/copy-code.js`, the only script the article pages allow).
- **Intro video** (admin → profile → YouTube link):
  - a thumbnail on the home page;
  - the privacy-enhanced player (youtube-nocookie.com) loads only on click, so there are no YouTube requests or cookies before that;
  - CSP `frame-src` allows only that host.
- **Real-visitor Web Vitals** (`js/vitals.js`, no library): LCP, CLS and the slowest interaction are sent once to GA as `web_vitals` when the page is hidden, never for the admin.
- **Security**:
  - CodeQL code scanning workflow (JavaScript and the workflows, security-extended), on pull requests, main and weekly;
  - Dependabot for npm and GitHub Actions;
  - every action pinned to a commit SHA.

### Changed
- **Admin session**: 30 minutes at most (was 60), and it ends after 15 minutes without a click or key press. Unsaved edits stay.
- **Profile photo uploads** are 384×384 (shown at 192 px): smaller files.
- **One main heading (`h1`) per view** (resume, portfolio, contact, not found), with the levels below following in order.
- Static UI strings moved to `js/strings.js` so the deploy can use them.
- Service worker cache v14.

### Fixed
- The resume header buttons made the page wider than a phone screen. The row now wraps.

## [4.12.0] — 2026-11-02

Full review: bugs, security and accessibility, plus new features.

### Added
- **Certificates in progress or planned** (admin → certificate → Status): labelled «قيد الدراسة / In progress» or «مخطط لها / Planned», with the date shown as the target date. They are left out of the certificates count, the career timeline, the verified count and the schema.org credentials.
- **Skills display** (admin → tools → «عرض المهارات», `data.json → skillsStyle`): percentage bars (default), four levels (Beginner / Intermediate / Advanced / Expert with dots, no numbers), or plain tags. It applies to print and the PDF too, with a live preview; cancel restores the previous style.
- **«احجز مكالمة / Book a call»** in the «متاح للعمل» badge when a booking page (Calendly, Google Calendar appointments…) is set in admin → متاح للعمل (https links only).
- **English hint**: visitors whose browser is not set to Arabic see a small bar, once, that offers the English version. Switching or closing is remembered, and it moves the back-to-top button out of its way.
- **404.html for /CV/**: a bilingual "page not found" page with links back, under a strict CSP.

### Fixed
- **"Generate PDF" produced blank cards** for every section not yet scrolled to: the scroll-reveal class hid them in html2canvas's copy.
- The **project editor** copied Arabic into empty English fields on save, so a missing translation became Arabic shown as English.
- The **skip link** opened the 404 view; it now only moves focus to the content (and `#main` shows the home page).
- **Page titles**:
  - the tab kept the repository name after a case study closed;
  - a language switch did not translate the title on the 404 view or of an open case study;
  - the not-found view is now `noindex`.
- **Home stats** counted sections that are hidden, and said "1 Projects".
- **Colour contrast (WCAG AA)** on every page, in both themes:
  - dark-mode coloured text now needs 4.5:1 on cards as well;
  - filled buttons in dark mode get their own shade (white text ≥ 4.5:1, `--primary-btn-dark`), with the admin contrast report gaining two rows;
  - grey labels, the footer, the location, the orange organisation names and the red PDF button were darkened or lightened.
- The local dev server (`scripts/serve.mjs`) could serve a sibling folder whose name starts with the site's folder name.

### Security
- Status alerts only trust issues opened by the workflow itself (anyone could open an issue or PR with the marker to silence an alert).
- Workflows:
  - permissions are granted per job;
  - checkouts no longer keep the token, so `npm ci` install scripts cannot read it.
- CSP:
  - `connect-src` narrowed from `*.google.com` to `www.google.com`;
  - `base-uri 'none'`.
- No analytics scripts load in an admin session.
- Published README HTML files start with a CSP that blocks everything, in case they are opened directly.

### Changed
- Tests run with the browser locale `ar-SA`; the English hint has its own `en-US` tests.
- Service worker cache v13.

## [4.11.0] — 2026-10-12

### Added
- **Mouse cursor styles** (admin → tools → «مؤشر الفأرة», `data.json → cursor`, `js/cursor.js`):
  - **brand** (default): an arrow and a hand in the primary colour with a white outline;
  - **gradient**: primary → secondary;
  - **ring**: the brand arrow plus a ring that follows it and grows over links and buttons;
  - **dot**: a dot in place of the arrow plus a trailing ring;
  - **system cursor**.
- The images are SVGs built in the colours actually in use (custom theme, light/dark mode) and redrawn when they
  change; icons are Font Awesome Free (CC BY 4.0).
- Mouse and trackpad only, so touch screens are untouched. Text fields keep the text cursor.
- Without JavaScript the system cursor shows. «dot» hides the system cursor only once its dot is following the
  pointer. The followers move without easing under «reduce motion» or motion off.
- The admin dialog draws every option in the site's colours, with a box to try each one. The page switches live,
  and cancel restores.
- The deploy writes the choice into `index.html` (applied by `js/early.js` before first paint), and into
  `assets/css/site-cursor.css` for the standalone project and blog pages.
- Service worker cache v12.

## [4.10.0] — 2026-10-12

### Added
- **Motion across the site** (`js/motion.js`, CSS in `src/tailwind.css`; admin → tools → «الحركة والتأثيرات»,
  `data.json → motion`: lively (default) / subtle / off):
  - scroll reveal: cards and section headings rise into place the first time they enter the viewport, staggered
    within their list (IntersectionObserver; new content from any render is picked up by a MutationObserver;
    lists that already revealed do not animate again on re-render; the timeline reveals as one block);
  - hero entrance once the loading screen is gone (transform only, so the LCP text is painted from the start),
    the profile photo pops in and its glow ring turns slowly;
  - hover lift on cards, a press on buttons (individual `translate`/`scale`, composing with tilt), a pointer
    spotlight in the primary colour (mouse only), the active nav underline grows in, mobile menu links slide in,
    a sweep across filled skill bars, a pulse on ongoing timeline milestones, section icons nudge on hover, the
    scroll-to-top button pops in;
  - nothing runs with the system «reduce motion» setting; content is never hidden without JavaScript; printing
    shows everything.
  - The deploy writes the level into `index.html` and `js/early.js` applies it before first paint.
- Service worker cache v11.

## [4.9.0] — 2026-10-12

### Added
- **Scrollbar styles** (admin → tools → «شريط التمرير», `data.json → scrollbar`, `js/scrollbar.js`): brand colour
  (default), gradient (primary → secondary), slim, bold and the system scrollbar — all in the colours from admin →
  colours, for the page and every scrolling box (e.g. the timeline). Each option is previewed in its own scrollable
  box and the page restyles live; cancel restores. The deploy writes the choice into `index.html` and the
  standalone pages, and `js/early.js` applies it before first paint (known names only).

### Fixed
- Dark mode: native controls and scrollbars follow it (`color-scheme`), so no white scrollbar track on dark pages.

## [4.8.0] — 2026-10-12

### Added
- **Career timeline** («المسيرة», resume page, `js/timeline.js` + `js/timeline-data.js`): experience, education,
  volunteering, certificates and workshops on one line, oldest to newest, grouped by year, from the dates already in
  the CV (items without a year are left out). Filter by type; selecting a milestone scrolls to its card and highlights
  it. Vertical on phones, horizontal scrolling from md up; hidden items and sections are left out; hideable from
  admin → visibility.
- **QR code** of the site address: generated at build time (`scripts/build-vendor.mjs`) with `qrcode-generator`
  2.0.4 (MIT, no dependencies, devDependency only — visitors get a 5.8 KB static SVG, no library), verified to decode
  to `https://osamaal-harbi.github.io/CV/`. Shown in the contact section with SVG and PNG (1024 px) downloads, and in
  the printed CV header; hideable (`qr`). CI checks the committed SVG matches the build.
- Service worker cache v9.

## [4.7.2] — 2026-10-12

### Security
- Deploy: a crafted `profile.image` in `data.json` could end the JSON-LD string and inject HTML into the published
  `<head>` (e.g. a `<meta http-equiv="refresh">` redirect). The image is now validated as a strict https URL and
  written JSON-encoded; the JSON-LD step stops the deploy if the block ever stops parsing instead of publishing it.
- GitHub cards: star/fork counts from `generated/github.json` are written as numbers (a tampered file could break
  out of an attribute).
- Admin → Monitoring: an invalid URL from `data.json` is escaped in the validation message (SweetAlert renders it
  as HTML).
- `fetch-github.mjs` only writes README copies for safe repository names (no path traversal from a tampered
  deployed JSON).
- `offline.html` gets a strict CSP (`default-src 'none'`, its one style allowed by hash).
- Markdown: emphasis no longer touches link addresses.

### Changed
- Project pages: headings no longer skip a level (accessibility).
- Removed the 16 unused weight-500 font files (no longer bundled since 4.7.1).

## [4.7.1] — 2026-10-12

### Changed
- First paint is lighter with the heavier font families (e.g. IBM Plex Sans Arabic): the medium weight (500) is no
  longer bundled — `font-medium` falls back to regular — so each script needs one font file fewer before first paint.
- The deploy inlines `js/early.js` into `index.html` and allows exactly that script in the CSP by its sha256 hash,
  saving a network round trip before first paint.
- Lighthouse CI runs 5 times (median), so a cold first run cannot decide the result; the 0.9 minimum is unchanged.
  Locally: performance 94–98 over 5 runs (was 84–92 with the same fonts).

## [4.7.0] — 2026-10-11

### Added
- **A page for every project**: the deploy writes `projects/<slug>.html` (slug from the English title, unique)
  with the project in Arabic and English, its own title, description, canonical URL, social-card tags and
  schema.org `SoftwareSourceCode`/`CreativeWork`; the project dialog links to it («صفحة المشروع»).
- **Blog** (`data.json → posts`, admin → «مقال جديد»): title, summary, body, date, tags, optional slug and cover
  image, in both languages, validated in the editor and previewable before publishing. The body is a safe Markdown
  subset rendered by `js/markdown.js` (no library, no raw HTML; only https or site links). Cards (newest first,
  reading time) in a new «المقالات» section; the deploy writes `blog/<slug>.html` (schema.org `BlogPosting`) and
  `blog/index.html`.
- **Recommendations** (`data.json → testimonials`): name, role and organization, text and a LinkedIn link, in a new
  section on the resume page; sortable, hideable, and hidden from visitors while empty.
- **Verified certificates**: a certificate with a verification link gets a «موثّقة» badge, a clearer «تحقق»
  button and an award icon; the number of verified certificates shows next to the heading.
- The new pages are added to `sitemap.xml`; the CV written into `index.html` at deploy now also has the
  recommendations and the article list. Recommendations and the blog can be hidden from admin → visibility, and the
  content checker covers them.

### Changed
- JSON-LD credentials use the verification link (`url`) and the credential ID (`identifier`).
- The deploy writes `assets/css/site-fonts.css` so the standalone pages use the fonts chosen in admin → Fonts.
- Service worker cache v8 (adds `js/pages.js` and `js/markdown.js`).
- Lighthouse CI measures the deploy output (`assemble-site.mjs` → `serve.mjs _site`), i.e. the page visitors get with
  the chosen fonts and prerendered CV, instead of the raw repository page (which loads the default font first and
  then the chosen one).
- Faster first paint of the home section: it no longer fades in with AOS (it stayed transparent until scripts
  ran), and the app does not rewrite profile texts the deploy already wrote, so the summary paints once
  (Largest Contentful Paint ≈ 1 s on a throttled phone instead of after the loading screen).
- Tests no longer depend on the owner's display settings in `data.json` (hidden sections, fonts, uploaded
  certificate images and links); each test sets the ones it is about.

## [4.6.0] — 2026-10-11

### Added
- **Site fonts** (admin → tools → Fonts): one Arabic family (Tajawal, IBM Plex Sans Arabic, Cairo, Almarai,
  Readex Pro, Noto Kufi Arabic, El Messiri) and one English family (same as Arabic, Inter, Poppins, Roboto,
  IBM Plex Sans), each card previewed in its own font and the page restyled live; cancel restores. Saved in
  `data.json → fonts`. All are SIL OFL 1.1, self-hosted (CSP stays `font-src 'self'`), arabic + latin subsets
  in 400/500/700/800 where the family has them; a visitor downloads only the chosen families and only the scripts
  on the page. Thmanyah is not offered: its licence is personal use only (no self-hosting or redistribution).
- The deploy writes the chosen stack into `index.html` (`<meta id="site-fonts">`) and `js/early.js` applies it
  before first paint, so the default font is never downloaded once another is chosen; the stack is validated
  (quoted family names only).

- **Search engines** (`scripts/prerender.mjs`, run by the deploy):
  - the CV is written into `index.html`: name, title, summary and location in place (the same text the app
    sets), and plain versions of experience, education, volunteering, skills, certificates, workshops, languages
    and projects inside their containers, which the app replaces on load. Crawlers that do not run JavaScript
    now see the whole CV; hidden sections and items stay out;
  - the schema.org `Person` is built from the CV: job title, description, university, skills (`knowsAbout`),
    languages, certificates (`hasCredential` with the issuer), current role, LinkedIn and GitHub;
  - admin → SEO has Google Search Console and Bing Webmaster verification fields (paste the whole tag or the
    token; only a valid token is kept), written into the page as `<meta>` tags at deploy.
- `root-site/`: the files for the `OsamaAL-Harbi.github.io` repository (host-root `robots.txt` pointing to the
  sitemap, `/` → `/CV/` redirect, `/cv` → `/CV/` from the 404 page). Not part of this site's deploy.

### Changed
- `scripts/build-vendor.mjs` builds `fonts.css` from every family in `js/fonts.js`; Tailwind's `font-sans` is
  `var(--font-stack)`. Service worker cache v7 (adds `js/fonts.js`).

## [4.5.0] — 2026-10-11

### Added (admin panel)
- **History**: the last 30 versions of `data.json` (GitHub commits); preview any of them as a line diff
  against the editor and restore it into the editor, then save.
- **Diff before publishing**: the save dialog shows exactly what changes in the file on GitHub, line by line
  (− removed / + added, line numbers), computed by `js/diff.js` (no library).
- **Profile photo upload** from the device: pick, drag to frame, zoom, and it is cropped to 512×512 and
  encoded as WebP (JPEG fallback) in the browser, then committed to `images/`. Uploaded images are previewed
  from memory until the next deploy publishes them.
- **Project images** (16:9, 1200×675) and **certificate images** (original shape, ≤ 1600 px) from their editors;
  shown on project cards, in the project modal and as certificate thumbnails.
- **Content checker**: empty fields (e.g. a period or a certificate date), duplicates, overly long texts, invalid
  levels or links, missing images/verification links — each with an "edit" button that opens the right editor.
- **Translation checker**: one language missing, Arabic text in an English field, no Arabic in an Arabic field,
  very different lengths.
- **Hide sections or items** without deleting them (`data.json → visibility.sections`, `item.hidden`): hidden for
  visitors, print and stats; dimmed and labelled for the admin; eye button on every card.
- **"Open to work" badge** above the name (status, roles, cities, work type per language).
- **SEO settings**: home title/description per language with character counters and a Google preview, and a
  share image (1200×630 JPEG upload). The deploy writes them into `index.html` so link previews (WhatsApp,
  LinkedIn, X) see them without JavaScript; the JSON-LD photo follows the uploaded profile photo; the sitemap date
  is refreshed on every deploy.
- **E-mail alerts** for monitored sites: the deploy workflow opens an issue that @-mentions the owner when a site
  goes down (GitHub e-mails mentions) and closes it with a comment when it is back; one issue per outage. Toggle
  on the monitoring page (`data.json → monitorAlerts`).
- A tools menu groups every admin tool; toolbar adds history, checker and tools.

## [4.4.0] — 2026-10-11

### Added
- **Admin → Site colours**: presets, a colour picker and harmonious secondary suggestions (analogous,
  triadic, split, complementary), previewed live on the page. `js/color.js` keeps the chosen hue and moves
  lightness as little as needed for WCAG AA in light and dark mode (white text on buttons, coloured text on
  the page) and shows the contrast report. Saved in `data.json → theme`; cached so `js/early.js` paints it
  from the first frame. Secondary colour is now a CSS variable as well.
- **CV upload** in the profile editor: a PDF from the device is checked (`%PDF-`, ≤ 10 MB) and committed to
  `cv/<name>.pdf` through the GitHub API, replacing a file of the same name; a Google Drive share link becomes a
  direct-download link. External CV links open in a new tab. `cv/` is published.
- **Live statistics** (admin → Statistics) from the Google Analytics Data API for every visitor: visitors,
  visits, section views and CV downloads with the change against the previous period, daily visitors chart
  (crosshair tooltip, table view), sections (Arabic and English titles merged), interactions, countries,
  devices, sources, projects (with the optional `project` custom dimension) and visitors right now.
  Google sign-in runs in a popup without loading any Google script (`oauth.html` + `js/oauth-callback.js`,
  same-origin BroadcastChannel, state check, read-only scope); the token stays in this tab for an hour.
  Settings (`data.json → analytics`: property ID and OAuth client ID) with a built-in setup guide.
- GA tracking that matches the SPA: one `page_view` per section (automatic page views off), and events for
  CV downloads, every contact method, vCard, shares, project and case-study views, PDF generation. The owner's
  visits in admin mode are not counted.

### Changed
- The per-device view counters (project card badges, modal count, session page visits) are removed; the
  numbers now come from Google Analytics.
- Buttons darken on hover with the theme colour instead of a fixed blue; particles use the theme colour;
  the admin toolbar scrolls on narrow screens.
- Deploy workflow on Node 24 actions (configure-pages v6, upload-pages-artifact v5, deploy-pages v5).
- CSP `connect-src` adds `https://analyticsdata.googleapis.com`. Service worker cache `portfolio-v6`.

### Fixed
- A unit test now fails when an admin toolbar action points to a function `js/admin.js` does not export.

## [4.3.0] — 2026-10-10

### Added
- **GitHub section** in the portfolio: contribution calendar for the last year (own SVG in the site colours,
  mirrored in RTL, tooltips and a screen-reader summary), language share across the featured repositories,
  repository cards (language, stars, forks, topics, last push, GitHub/live links) and recent public activity.
- **Admin → GitHub page**: lists the public repositories, pick up to 12 and order them, and switch the
  calendar, languages and activity on or off. Saved in `data.json` → `github`.
- **Case studies** (`#portfolio/<repo>`): the README of a featured repository, rendered by GitHub and passed
  through an allow-list sanitizer (`js/sanitize.js`: inert DOMParser, https-only links/images, relative paths
  resolved to the repository); deep-linkable, closes back to `#portfolio`.
- **System status**: PRTG-style sensors for the sites in `data.json` → `monitor` (admin → Monitoring page),
  checked every 12 hours with one retry: state, HTTP code, response time, 30-day uptime and a sparkline.
- **Deploy site** workflow (`.github/workflows/deploy.yml`): on every push to `main` and every 12 hours it
  builds `generated/github.json`, `generated/readme/*.html` and `generated/status.json` with the workflow's own
  token (no secret to create), keeps the deployed copy if GitHub cannot be reached, and publishes only the
  site's files to GitHub Pages. Requires Settings → Pages → Source: **GitHub Actions**.
- View Transitions between sections (the nav underline glides to the new link) and tilt-on-hover cards with
  a light spot (mouse only, off with "reduce motion").
- Unit tests for the data scripts (`npm run test:unit`, also in CI).

### Changed
- `data.json` gains two settings blocks, `github` (no repositories picked yet) and `monitor` (the portfolio
  itself); CV content is unchanged.

## [4.2.0] — 2026-10-10

### Fixed
- **Blank page when the browser blocks site data** (cookies/storage disabled): reading `localStorage` threw before
  `data.json` was loaded. Storage now goes through `js/storage.js`, which falls back to memory.
- The greeting ("صباح الخير" / "Good Morning") stayed in the previous language after switching.
- Home stats were hard-coded (3 certificates while `data.json` lists 5) and the year was shown as "2,026" in
  English; they are computed from `data.json`, present in the page before the count-up animation.
- `Ctrl + K` did nothing on an Arabic keyboard layout (`e.key` is "ن") or with Caps Lock; the palette also
  reopened with the old search text over an unfiltered list.
- Printing (and "Generate PDF") contained only the selected skills tab, and AOS could leave the resume title
  transparent on paper. Both skill groups are now printed, with the LinkedIn/GitHub URLs written out.
- Paragraphs in descriptions (blank lines in `data.json`) were merged into one block; an empty `period`
  showed an empty grey badge; empty challenge/result boxes were shown in the project modal.
- Admin save: a second save within 60 s could fail with a stale `sha` (the API response was cached), and a
  double click sent two PUTs. Editors dropped fields they do not show (`{...item, ...value}` now).
- Message counter showed "2001 / 2000" before trimming (`maxlength` is used instead); contact form labels
  were not linked to their fields; the 404 view kept the previous page title.
- Corrupted `sessionStorage` values no longer throw; `?lang=xx` / unknown saved languages fall back to Arabic.

### Added
- `?lang=en` link for the English version, `hreflang` alternates (page and sitemap); canonical, `og:url` and
  `og:locale` follow the language.
- "Save contact" button: a vCard generated from `data.json` in the browser.
- WhatsApp contact card (`wa.me` link from `profile.phone`, greeting in the visitor's language; hidden
  when there is no phone) and a matching command-palette entry.
- Optional certificate `url` field rendered as a "Verify credential" link (https only); Arabic month names
  for "January 2025"-style dates in the Arabic UI.
- Command palette: search button (also on phones), labels in the current language with search in both,
  arrow keys + Enter, backdrop click, new commands (download CV, copy email, save contact).
- Admin: list of changed sections before saving, warning when `data.json` changed on GitHub since the page
  loaded, "nothing to save", confirmation for "restore", warning before leaving with unsaved edits, Enter to
  log in, skill type as a select.
- Error message with a retry button when `data.json` cannot be loaded; static fallback without JavaScript.
- Reading progress bar.

### Accessibility
- Dialogs (project, palette, admin login) have `role="dialog"`, trap focus and return it to the opener;
  Escape closes them and the mobile menu.
- Project cards are keyboard-operable; focus moves to the new section's heading on navigation;
  `aria-current`, `aria-pressed` (tabs, filters, theme), progress bars with values, skip link,
  visible focus ring, full typewriter title for screen readers.
- Section heading and secondary text colours raised to WCAG AA contrast in light and dark mode.

### Changed
- Theme follows the operating system until the visitor picks one; `theme-color` matches the theme.
- Particles are skipped on phone-sized screens and with Data Saver; the service worker registers after load
  (cache `portfolio-v5`); scroll handling is passive and frame-throttled.
- The project filter bar is hidden while there is only one project.
- Manifest no longer locks the installed app to portrait. CI actions updated to v5 (Node 24).
- Notifications are shorter (2 s, errors 3 s), pause on hover and have a close button.
- JSON-LD `sameAs` uses the LinkedIn profile from `data.json` (`/in/osama-alharbi-it/`).

## [4.1.0] — 2026-10-09

### Fixed
- **Site did not load at all**: `script.js` still called `setupKonamiCode()`, removed in a02e4f5. The
  `ReferenceError` stopped start-up before `data.json` was loaded, so the loading screen never cleared.
- Service worker never installed: the precache list contained `assets/icon-192.png`/`icon-512.png`, which
  did not exist, so `cache.addAll()` failed. `offline.html` (deleted earlier) is recreated and used again.
- Profile image fallback re-requested a failing URL in an endless `onerror` loop.
- `updateMetaTags()` overwrote `twitter:card` with the page title.
- Admin drag & drop applied each drop several times after any edit (a new Sortable instance was stacked on
  every render) and misplaced items in filtered project/skill lists.
- PDF export saved the file as "download" when the interface was in Arabic.
- `robots.txt` / `sitemap.xml` pointed to `/portfolio/` instead of `/CV/`; sitemap `priority` was 1.1.
- Manifest shortcuts used `?page=…`, which the router ignores; they now open `#portfolio` / `#contact`.
- Closed mobile menu leaked its shadow into the page and kept its links in the tab order.

### Security
- Content-Security-Policy (meta) limited to the sources in use, without `'unsafe-inline'`/`'unsafe-eval'`;
  `Referrer-Policy: strict-origin-when-cross-origin`.
- All 45 inline `on*` handlers replaced with `data-action` attributes and one delegated listener.
- Every `data.json` value is escaped (`escapeHTML()`) before reaching HTML; project/profile links are used only
  when they are `https://` URLs (`safeUrl()`), blocking `javascript:` links.
- GitHub token moved from `localStorage` to `sessionStorage`, cleared on logout, tab close and after one hour;
  legacy `saved_token` / `backup_data` keys are purged; repository access is verified at login and the
  `owner/repo` value validated. The login dialog explains how to create a fine-grained, single-repository
  token with Contents read/write only and a short expiry.
- The persistent `localStorage` data backup became an in-memory "restore last saved version".
- Every CDN file is version-pinned (two were floating: `sweetalert2@11`, `toastify-js`) and loaded with
  `integrity` + `crossorigin`. The CSP allows jsDelivr only for those exact package paths (not the whole host,
  which serves any npm/GitHub file) and Google Tag Manager only under `/gtag/`; `scripts/check-sri.mjs`
  verifies the hashes and that each file is permitted by the CSP.
- When the admin session expires, the token is dropped but unsaved edits stay on the page and the login
  dialog reopens; admin load/editor failures now show an error instead of failing silently.
- Decap CMS admin (`admin/`) removed: it could not work on GitHub Pages and its schema would have deleted fields.

### Changed
- `script.js` split into ES modules under `js/`; the admin module is downloaded only when needed.
- Tailwind Play CDN replaced by a prebuilt `assets/css/tailwind.css` (Tailwind CLI 3.4).
- AOS CSS, the Font Awesome icons in use (as SVG masks, no icon fonts) and the Tajawal font (self-hosted,
  weights 400/500/700/800) are bundled; no third-party request blocks the first render. Google Fonts is no
  longer used.
- SweetAlert2, Sortable (admin), jsPDF + html2canvas (PDF), Toastify (first toast) and particles.js (after
  idle) load on demand. Analytics (GA4, Clarity) load after the page has finished loading.
- Brand blue is `#2563eb` in light mode for WCAG AA contrast (`#3b82f6` kept in dark mode); icon buttons have
  bilingual accessible names; animations respect `prefers-reduced-motion`.
- Service worker rewritten: network-first for the site (fresh after deploys), cache-first for pinned CDN
  files, offline page for unknown URLs, no caching of analytics or GitHub API calls, bounded runtime cache,
  caches renamed to `portfolio-v4`. Offline, the newest copy seen is served (runtime cache before the
  install-time precache) and cache writes are kept alive with `waitUntil`.
- Icons are inlined as SVG images in the copy html2canvas renders, so they appear in the generated PDF, and are
  marked `print-color-adjust: exact` so they print without "background graphics".
- SEO: charset first, static canonical/`og:url`, Open Graph image, `og:locale`, JSON-LD LinkedIn URL fixed.
- `data.json`: `profile.cv` points to the kept PDF; five skill levels stored as numbers instead of strings.
- Lighthouse (mobile, measured locally with gzip; jsDelivr files served from a byte-identical mirror):
  Performance 97–98, Accessibility 100, Best Practices 100, SEO 100. CI enforces ≥ 90 in every category.

### Added
- Local icons (favicon, 192/512 any + maskable, Apple touch icon), Open Graph image, PWA screenshots.
- Playwright tests (desktop + mobile), Lighthouse CI and a GitHub Actions workflow on every pull request.
- `npm start` dev server that serves the site under `/CV/` like GitHub Pages.

### Removed
- `admin/` (Decap CMS + Netlify Identity), `Osama_Alharbi_IT_CV.pdf` (older CV, `Osama_Alharbi.pdf` kept),
  `portfolio_project_structure.svg` (unused).
- Dead code: `FORMSPREE_ENDPOINT`, `closeProjectModal(event)`, the admin-only skills observer, the unused
  `periodicsync` handler, `.timeline-year` styles, `#image-upload-input`, `console.log` calls in `sw.js`.
