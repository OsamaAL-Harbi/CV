// Google Analytics 4 + Microsoft Clarity, only with the visitor's consent (PDPL; see privacy.html).
// - No choice yet: the consent bar is shown and nothing is loaded.
// - "Accept" (js/actions.js → analytics-consent event): loaded once the page is idle.
// - "Decline", or the browser's Global Privacy Control signal: never loaded.
// Events sent with track() before that only wait in dataLayer and are never sent.
(function () {
    var GA_ID = 'G-KE86NNMX3J';
    var CLARITY_ID = 'vyu7dpoiy5';
    var KEY = 'analytics_consent';
    var started = false;

    function choice() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }
    function gpc() { return navigator.globalPrivacyControl === true; }

    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
        analytics_storage: choice() === 'granted' && !gpc() ? 'granted' : 'denied',
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
    });
    window.gtag('js', new Date());
    // Page views are sent by js/router.js for every section (#resume, #portfolio…), the first one included.
    window.gtag('config', GA_ID, { send_page_view: false });
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };

    function load(src) {
        var s = document.createElement('script');
        s.async = true;
        s.src = src;
        document.head.appendChild(s);
    }
    function start() {
        if (started || choice() !== 'granted' || gpc()) return;
        // Not in an admin session: no third-party script shares the page with the GitHub token
        try { if (sessionStorage.getItem('gh_token')) return; } catch (e) { /* storage blocked: no admin session */ }
        started = true;
        window.gtag('consent', 'update', { analytics_storage: 'granted' });
        window.clarity('consent');
        load('https://www.googletagmanager.com/gtag/js?id=' + GA_ID);
        load('https://www.clarity.ms/tag/' + CLARITY_ID);
    }
    function schedule() {
        if ('requestIdleCallback' in window) window.requestIdleCallback(start, { timeout: 3000 });
        else setTimeout(start, 1500);
    }
    function showBar() {
        var bar = document.getElementById('consent-bar');
        if (bar) bar.classList.remove('hidden');
    }

    window.addEventListener('analytics-consent', function () { if (document.readyState === 'complete') schedule(); });
    // ?consent opens the bar again (the privacy page links here to change the choice)
    var ask = /[?&]consent\b/.test(location.search);
    if (ask || (choice() === null && !gpc())) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showBar, { once: true });
        else showBar();
    }
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
})();
