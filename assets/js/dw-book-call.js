/* DEADWORK "Book a call" button (Daniel 2026-12-05): replaces the site chat box (dw-chat.js) on every
 * page that had it. A small floating link, same spot and look as the old chat button, that opens the
 * 15-minute Google Calendar booking page in a new tab. No server, no form, nothing stored.
 *
 * window.DWBookCallConfig (optional, set before this file loads):
 *   bottom      distance from the bottom, px (default 24)
 *   hideBelow   hide the floating button at or under this width; the page has its own link there
 *
 * Old chat links (#chat, #chat&for=<base64 name+email>) still arrive from the Stock Shredder app's
 * Help menu and the trial emails: the address bar is cleaned right away (the token holds an email
 * address) and the page scrolls to its own "Book a call" line if it has one.
 */
(function () {
  'use strict';
  if (window.__dwBookCall) return; window.__dwBookCall = true;

  var BOOK_URL = 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ1c-uW9LOaQB_pb-Etq52JLdijbgUD0-nw_tlTDKr2XE_geFnQC8TddcC6mWzI88wFhwP3oG96B';
  var T = {
    en: ['Book a call', 'Book a call (opens in a new tab)'],
    es: ['Reserva una llamada', 'Reserva una llamada (se abre en una pestaña nueva)'],
    fr: ['Réservez un appel', "Réservez un appel (s'ouvre dans un nouvel onglet)"],
    de: ['Gespräch buchen', 'Gespräch buchen (öffnet in einem neuen Tab)'],
    it: ['Prenota una chiamata', 'Prenota una chiamata (si apre in una nuova scheda)'],
    zh: ['预约通话', '预约通话 (在新标签页中打开)'],
    ja: ['通話を予約', '通話を予約 (新しいタブで開きます)']
  };
  var lang = (document.documentElement.getAttribute('lang') || 'en').slice(0, 2).toLowerCase();
  var t = T[lang] || T.en;
  var cfg = window.DWBookCallConfig || {};
  var bottom = typeof cfg.bottom === 'number' ? cfg.bottom : 24;

  // ---- old #chat links: clean the address bar, then show the page's own Book a call line ----
  if (/^#chat\b/.test(location.hash)) {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    var line = document.querySelector('[data-book-call-line]');
    if (line) {
      var go = function () {
        line.scrollIntoView({ block: 'center' });
        line.classList.add('is-flash');
        setTimeout(function () { line.classList.remove('is-flash'); }, 2400);
      };
      if (document.readyState === 'complete') setTimeout(go, 60); else window.addEventListener('load', function () { setTimeout(go, 60); });
    }
  }

  var css = '.dwb-call{position:fixed;right:20px;bottom:' + bottom + 'px;z-index:2147483000;display:flex;align-items:center;gap:10px;height:46px;padding:0 18px 0 16px;' +
    'background:var(--ink,#0a0a09);color:var(--bone,#e6e0d3);border:1px solid var(--line-strong,rgba(230,224,211,.3));' +
    'font:600 11px/1 var(--font-mono,"JetBrains Mono",ui-monospace,Menlo,monospace);letter-spacing:.18em;text-transform:uppercase;text-decoration:none;' +
    'box-shadow:0 10px 30px rgba(0,0,0,.45);transition:border-color .16s}' +
    '.dwb-call:hover{border-color:var(--bone,#e6e0d3);color:var(--bone,#e6e0d3)}' +
    '.dwb-call:focus-visible{outline:2px solid var(--bone,#e6e0d3);outline-offset:2px}' +
    '.dwb-call svg{flex:none}' +
    '@media (max-width:520px){.dwb-call{height:40px;padding:0 14px 0 12px;gap:8px;font-size:10px;right:max(12px,env(safe-area-inset-right,0px));bottom:calc(14px + env(safe-area-inset-bottom,0px))}}' +
    (cfg.hideBelow ? '@media (max-width:' + cfg.hideBelow + 'px){.dwb-call{display:none}}' : '') +
    '@media print{.dwb-call{display:none}}';

  function mount() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var a = document.createElement('a');
    a.className = 'dwb-call'; a.href = BOOK_URL; a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('aria-label', t[1]);
    a.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5"/><path d="M3.5 10h17M8 2.5v5M16 2.5v5"/></svg><span></span>';
    a.lastChild.textContent = t[0];
    document.body.appendChild(a);
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
