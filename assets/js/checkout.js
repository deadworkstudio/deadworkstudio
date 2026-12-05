// Stock Shredder — embedded Stripe Checkout. Loaded only on the Stock Shredder product page.
//
// Reuses the already-deployed payment Worker (stock-shredder-payments.stockshredder.workers.dev)
// that the Electron app's CheckoutPanel.tsx already talks to — same /checkout and /verify
// endpoints, same live Stripe key as footage-curator/src/shared/stripe.ts (the Worker's secret
// key is live-mode, so this publishable key must match or Stripe.js rejects the session outright).
// No backend changes needed; the Worker's CORS is wide open for this.
(function () {
  // Words for the page's language (assets/js/lang.js); English when there is no translation.
  var T = function (k, v) { return window.DW_T ? window.DW_T(k, v) : String(k).replace(/\{(\w+)\}/g, function (m, n) { return v && n in v ? v[n] : m; }); };

  var WORKER_URL = 'https://stock-shredder-payments.stockshredder.workers.dev';
  // Trial signups 2026-11-19: one page step on the cookie-free beacon (ss-funnel.js dwEvent).
  // ss-funnel.js loads with defer and can arrive after an early step (landing on #trial), so steps
  // wait in window.dwQueue until it is ready; it sends them then. Team/GPC/DNT browsers never send.
  function step(name) {
    try {
      if (window.dwEvent) window.dwEvent(name);
      else (window.dwQueue = window.dwQueue || []).push(name);
    } catch (e) {}
  }
  // Meta ads pixel (assets/js/meta-pixel.js, 2026-11-22). Does nothing when the pixel is off.
  function pixel(name, data, eventId) {
    try { if (window.dwPixel) window.dwPixel(name, data, eventId); } catch (e) {}
  }
  // The browser's remembered last outside visit (ss-funnel.js), sent only with a checkout so the
  // sale is credited to where this person first came from, even days later. Nothing for GPC/DNT.
  // Creator Partner code (2026-12-02): a partner's link lands here with ?partner=CODE, or a
  // visitor types the code in "Have a code?". Remembered on this device for 30 days and sent with
  // every checkout, where the payments server checks it, adds the partner's discount and credits
  // the partner. Nothing here decides money; a stale or fake code is simply ignored there.
  var PARTNER_KEY = 'dw-partner';
  function rememberPartner(code) {
    try { localStorage.setItem(PARTNER_KEY, JSON.stringify({ code: code, at: Date.now() })); } catch (err) {}
  }
  function partnerCode() {
    try {
      var v = JSON.parse(localStorage.getItem(PARTNER_KEY) || 'null');
      if (v && v.code && Date.now() - v.at < 30 * 864e5) return v.code;
    } catch (err) {}
    return undefined;
  }
  (function () {
    var p = new URLSearchParams(window.location.search).get('partner');
    if (p && /^[A-Za-z0-9]{3,20}$/.test(p)) rememberPartner(p.toUpperCase());
  })();

  function lastTouch() {
    try {
      if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return undefined;
      var t = JSON.parse(localStorage.getItem('dw-touch') || 'null');
      if (!t || typeof t.t !== 'number' || !(Date.now() - t.t < 30 * 86400000)) return undefined;
      return { s: String(t.s || '').slice(0, 40), c: String(t.c || '').slice(0, 60), r: String(t.r || '').slice(0, 120), t: t.t };
    } catch (e) {
      return undefined;
    }
  }
  function heroVariant() {
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return undefined;
    return window.dwHero === 'a' || window.dwHero === 'b' ? 'hero-' + window.dwHero : undefined;
  }
  var STRIPE_PUBLISHABLE_KEY = 'pk_live_51UIwxREHfnNaW3GQg8edd5eoY1Y3hQJDOKAZvbJiH2xLLjvoyIUdBTXiO55w31LCjPLcwozvcZIn10AlQkBCEh3h00gjfoagZc';
  // Local testing only: a dev server on this machine talks to a local Worker in Stripe test mode.
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    WORKER_URL = 'http://localhost:8799';
    STRIPE_PUBLISHABLE_KEY = 'pk_test_51UIwxREHfnNaW3GQ913S4kWMAxlgqjxZXMHiKrQYgJ7xK2GtFWkMknQum3EI2BID71pORSQGtQPOFM7QPY0CtLjS00JsMgXnmj';
  }

  // THE one table for Stock Shredder's plans on this site (2026-11-09 pre-launch fix). Every price,
  // clip count, saving and cost per clip on the page is worked out from it when the page loads, so
  // nothing typed into the HTML can drift. Must match the payment Worker (worker/src/billing.ts
  // BASE_MONTHLY_CENTS + DISCOUNT_PERCENT, worker/src/index.ts FINAL_PLAN_CLIPS); the Worker's
  // test-site-numbers.mjs fails if they ever differ. The Worker charges its own copy, never these.
  // Jan 1, 2027 (Daniel 12-05): new prices for new sign-ups. Founding customers stay on their old
  // Stripe Prices; the Worker charges its own copy (billing.ts _v4), this table only shows them.
  var PLANS = {
    starter: { name: 'Starter', baseCents: 4900, clips: 250 },
    creator: { name: 'Creator', baseCents: 9900, clips: 600 },
    pro: { name: 'Pro', baseCents: 19900, clips: 1200 },
    studio: { name: 'Studio', baseCents: 29900, clips: 2000 }
  };

  var grid = document.querySelector('[data-pricing-grid]');
  var panel = document.querySelector('[data-checkout-panel]');
  var success = document.querySelector('[data-checkout-success]');
  if (!grid || !panel || !success) return; // this page doesn't have the pricing section

  // Billing selector (2026-10-28, second pass): Monthly, 6 months, 12 months, all billed monthly at
  // clean round prices. Annual (one up-front payment) is no longer sold. Every price below is
  // the owner's table, in cents, kept in sync by hand with the payment Worker's
  // worker/src/billing.ts PRICE_CENTS — the Worker charges its own copy, never these, so a drift
  // here could only ever mislabel a price, never change what Stripe charges (and Stripe's own
  // form shows the real amount before anyone pays).
  // Owner's launch table (2026-11-03): one base monthly price per plan; 6 months is 10% off and
  // 12 months is 15% off, both still billed monthly. Every shown price is derived from these, never
  // typed in by hand. Must match the payment Worker's worker/src/billing.ts (it charges its own copy).
  // Percent off each payment, same as the Worker's DISCOUNT_PERCENT (whole numbers, so the
  // rounding matches the Worker's Math.round(base * (100 - pct) / 100) to the cent).
  var DISCOUNT_PERCENT = { month: 0, m6: 10, m12: 15 };
  var CENTS = {};
  Object.keys(PLANS).forEach(function (plan) {
    CENTS[plan] = {};
    Object.keys(DISCOUNT_PERCENT).forEach(function (opt) {
      CENTS[plan][opt] = Math.round((PLANS[plan].baseCents * (100 - DISCOUNT_PERCENT[opt])) / 100);
    });
  });
  // Cost per clip in cents, two places: ¢11.60, ¢8.46 (Daniel 2026-11-22: cent sign first).
  // Sales audit 2026-11-12: cents per clip made Creator look no better than Starter (11.60 vs
  // 11.50). Show the time it saves instead, at 2 minutes per clip by hand (Daniel 2026-11-15,
  // back from 4; same figure as the plan finder's HAND_MINUTES_PER_CLIP).
  function perClipText(cents, clips) {
    return T('Saves about {hours} hours a month', { hours: Math.round(clips * 2 / 60) });
  }
  var TERM_MONTHS = { month: 0, m6: 6, m12: 12, year: 12 };
  // The line under the selector: what's paid when, for how long, and how it ends. Same policy as
  // the terms paragraph under the grid and the text Stripe shows above its Subscribe button.
  var TERM_NOTE = {
    month: '<strong>Billed monthly.</strong> Cancel anytime. No fee.',
    m6: '<strong>6-month commitment. Can\'t be canceled early.</strong> Billed monthly for 6 months at 10% off every payment. After 6 months it continues month to month at the same price, and from then on you can cancel anytime.',
    m12: '<strong>12-month commitment. Can\'t be canceled early.</strong> Billed monthly for 12 months at 15% off every payment. After 12 months it continues month to month at the same price, and from then on you can cancel anytime.'
  };
  var TERM_NOTE_SHORT = {
    month: 'Billed monthly. Cancel anytime.',
    m6: 'Billed monthly for 6 months, then month to month. No early cancel.',
    m12: 'Billed monthly for 12 months, then month to month. No early cancel.'
  };
  function usd(cents) {
    var whole = Math.floor(cents / 100);
    var rem = cents % 100;
    return '$' + whole.toLocaleString('en-US') + (rem ? '.' + (rem < 10 ? '0' : '') + rem : '');
  }

  var termGroup = document.querySelector('[data-term]');
  var termNote = document.querySelector('[data-term-note]');
  // Starts on whichever option the markup marks active (Monthly since 2026-11-18; was 12 months from 2026-11-15), so the page's
  // default lives in one place.
  var activeTerm = termGroup && termGroup.querySelector('[data-term-opt].is-active');
  var currentInterval = (activeTerm && activeTerm.getAttribute('data-term-opt')) || 'month'; // one of month | m6 | m12

  function renderPrices(option) {
    // Daniel 2026-11-15: the big yellow box read as off-putting next to the prices. Above the cards
    // it's one quiet line; the full TERM_NOTE wording shows in checkout, right above Pay.
    if (termNote) termNote.innerHTML = T(TERM_NOTE_SHORT[option]);
    if (termNote) termNote.classList.remove('is-commitment');
    // Swapping the number mid-transition (rather than before or after it) is what makes the
    // blur+fade read as one number smoothly becoming another instead of the old one vanishing
    // and a different one popping in once it's gone — see the emil-design-eng skill's note on
    // using blur to mask an otherwise-abrupt crossfade.
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.prototype.forEach.call(grid.querySelectorAll('.pricing-card'), function (card) {
      var btn = card.querySelector('[data-plan-button]');
      var plan = btn && btn.getAttribute('data-plan-button');
      var row = CENTS[plan];
      var priceEl = card.querySelector('.pricing-price');
      var saveEl = card.querySelector('[data-pricing-save]');
      var billEl = card.querySelector('[data-pricing-bill]');
      var clipsEl = card.querySelector('.pricing-clips');
      var perClipEl = card.querySelector('.pricing-per-clip');
      var cpcEl = card.querySelector('[data-pricing-cpc]');
      if (!row || !priceEl) return;
      var cents = row[option];
      var perMonth = option === 'year' ? Math.round(cents / 12) : cents;

      var apply = function () {
        priceEl.innerHTML = '<span class="num">' + usd(cents) + '</span>' + (option === 'year' ? T('/yr') : T('/mo'));

        // The "save" line is always rendered (never [hidden]) so its height is reserved whether
        // or not it currently has text — toggling a class instead of hidden means switching
        // options never changes the card's height. Savings are only ever vs. paying Monthly for
        // the same stretch: per term for 6/12 months, per year for annual.
        if (saveEl) {
          if (option === 'month') {
            // opacity: 0 (via is-visible coming off) only hides this visually — the leftover text
            // is still in the accessibility tree and gets read out on Monthly unless it's hidden
            // explicitly too.
            saveEl.classList.remove('is-visible');
            saveEl.setAttribute('aria-hidden', 'true');
          } else {
            saveEl.textContent = option === 'year'
              ? T('Save {amount}/yr', { amount: usd(row.month * 12 - cents) })
              : T('Save {amount} over {months} mo', { amount: usd((row.month - cents) * TERM_MONTHS[option]), months: TERM_MONTHS[option] });
            saveEl.classList.add('is-visible');
            saveEl.removeAttribute('aria-hidden');
          }
        }
        // How it's billed, on every card, so monthly payments and one upfront payment can't be
        // confused: annual says "One payment today" and what it works out to per month.
        if (billEl) {
          billEl.innerHTML = option === 'year'
            ? T('One payment today<br><span class="pricing-equiv">Works out to {amount}/mo</span>', { amount: usd(perMonth) })
            : option === 'month' ? T('Billed monthly') : T('Billed monthly &middot; {months}-month term', { months: TERM_MONTHS[option] });
        }
        priceEl.classList.remove('is-swapping');
      };

      if (reduceMotion) {
        apply();
      } else {
        priceEl.classList.add('is-swapping');
        setTimeout(apply, 90);
      }

      // Clips are always shown as the monthly figure, whatever the option — a yearly total
      // (e.g. "2,400 clips / yr") read like the whole year's worth lands upfront, which
      // contradicts the "clips reset on the 1st" note. Cost-per-clip DOES follow the option.
      var monthlyClips = PLANS[plan].clips;
      if (clipsEl) {
        clipsEl.setAttribute('data-clips-monthly', String(monthlyClips));
        clipsEl.textContent = T('{clips} clips / mo', { clips: monthlyClips.toLocaleString('en-US') });
      }
      if (perClipEl) perClipEl.textContent = perClipText(perMonth, monthlyClips);
      // Daniel 2026-11-19: show cents per clip on every price again (US cents, two places, so
      // Starter 11.60¢ and Creator 11.50¢ never round to the same number). Follows the term.
      if (cpcEl) cpcEl.textContent = T('¢{cents} per clip', { cents: (perMonth / monthlyClips).toFixed(2) });
    });
  }

  if (termGroup) {
    var termOpts = termGroup.querySelectorAll('[data-term-opt]');
    var selectTerm = function (btn, focus) {
      // Switching options mid-checkout used to silently update prices behind the open checkout
      // panel, with no visible effect — back out to the pricing grid instead, same as clicking
      // Cancel, so the selector actually does something the person can see.
      if (!panel.hidden) showGrid('');
      currentInterval = btn.getAttribute('data-term-opt');
      Array.prototype.forEach.call(termOpts, function (b) {
        var on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });
      if (focus) btn.focus();
      renderPrices(currentInterval);
      // The plan finder above the cards quotes the fitting plan's price on this term.
      try { document.dispatchEvent(new CustomEvent('ss:term', { detail: { option: currentInterval } })); } catch (e) { /* old browser: finder keeps its last line */ }
    };
    Array.prototype.forEach.call(termOpts, function (btn, i) {
      btn.addEventListener('click', function () { selectTerm(btn, false); });
      // Radio-group keyboard behavior: arrows move the selection, as with native radios.
      btn.addEventListener('keydown', function (e) {
        var step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        selectTerm(termOpts[(i + step + termOpts.length) % termOpts.length], true);
      });
    });
    renderPrices(currentInterval);
  }

  var frame = document.getElementById('checkout-frame');
  var statusEl = panel.querySelector('[data-checkout-status]');
  var retryBtn = panel.querySelector('[data-checkout-retry]');
  var cancelBtn = panel.querySelector('[data-checkout-cancel]');
  var pricingError = document.querySelector('[data-pricing-error]');
  var keyEl = success.querySelector('[data-activation-key]');
  var copyBtn = success.querySelector('[data-copy-key]');
  var successTitle = success.querySelector('[data-checkout-success-title]');
  var successHeading = successTitle;
  var successSteps = success.querySelector('[data-checkout-success-steps]');
  var successNote = success.querySelector('[data-checkout-success-note]');
  var macDownload = document.getElementById('download-success');
  var winDownload = document.getElementById('download-success-alt');

  // SHRED launch trial v2 (docs/superpowers/specs/2026-10-26-shred-trial-design.md) — the trial
  // offer panel above the pricing grid. Absent on any page that doesn't have one, same tolerance
  // as the rest of this file.
  var trialOffer = document.querySelector('[data-trial-offer]');
  var trialForm = trialOffer ? trialOffer.querySelector('[data-trial-offer-form]') : null;
  var trialEmailInput = trialOffer ? trialOffer.querySelector('[data-trial-email]') : null;
  // No-card trial (Daniel 2026-11-19): the box asks for a first name too, and the Worker starts the
  // trial with no card when the request says noCard. A page without the name field keeps the card flow.
  var trialNameInput = trialOffer ? trialOffer.querySelector('[data-trial-name]') : null;
  var trialErrorEl = trialOffer ? trialOffer.querySelector('[data-trial-offer-error]') : null;
  var trialStatusEl = trialOffer ? trialOffer.querySelector('[data-trial-offer-status]') : null;
  var trialDateEls = trialOffer ? trialOffer.querySelectorAll('[data-trial-offer-date]') : [];
  var trialCodeInput = trialOffer ? trialOffer.querySelector('[data-trial-code]') : null;
  var trialCodeStatus = trialOffer ? trialOffer.querySelector('[data-trial-code-status]') : null;
  var trialCodeJumpWrap = document.querySelector('[data-trial-code-jump-wrap]');
  var trialSubmitBtn = trialOffer ? trialOffer.querySelector('[data-trial-submit]') : null;
  var trialResendToggle = trialOffer ? trialOffer.querySelector('[data-trial-resend-toggle]') : null;
  var trialResendForm = trialOffer ? trialOffer.querySelector('[data-trial-resend-form]') : null;
  var trialResendEmailInput = trialOffer ? trialOffer.querySelector('[data-trial-resend-email]') : null;
  var trialResendSubmitBtn = trialOffer ? trialOffer.querySelector('[data-trial-resend-submit]') : null;
  // Night Shoot look (Daniel 2026-11-21): the REC timecode in the trial box runs at 24 fps from 00:00:07:00,
  // only while the box is on screen, and stays still for reduced motion. Decoration only.
  (function () {
    var tc = trialOffer ? trialOffer.querySelector('[data-trial-tc]') : null;
    if (!tc || !window.requestAnimationFrame) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var t0 = 0, on = false, raf = 0;
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function step(now) {
      if (!t0) t0 = now;
      var f = Math.floor((now - t0) / (1000 / 24)) + 7 * 24;
      tc.textContent = '00:' + p2(Math.floor(f / 1440) % 60) + ':' + p2(Math.floor(f / 24) % 60) + ':' + p2(f % 24);
      if (on) raf = requestAnimationFrame(step);
    }
    function set(v) { if (v === on) return; on = v; if (on) raf = requestAnimationFrame(step); else cancelAnimationFrame(raf); }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { set(es[0].isIntersecting); }).observe(trialOffer);
    else set(true);
  })();
  // Chat "Send trial link" (Daniel 11-20): #trial&for=<base64 {n,e}> fills in their first name and
  // email, then the address bar goes back to #trial so the email isn't left in history.
  (function () {
    if (!/^#trial\b/.test(location.hash)) return; // #chat&for=… belongs to the chat box (dw-chat.js)
    var m = /[#&]for=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (!m) return;
    try {
      var raw = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
      var d = JSON.parse(decodeURIComponent(Array.prototype.map.call(raw, function (ch) { return '%' + ('0' + ch.charCodeAt(0).toString(16)).slice(-2); }).join('')));
      if (trialNameInput && d.n) trialNameInput.value = String(d.n).slice(0, 80);
      if (trialEmailInput && d.e) trialEmailInput.value = String(d.e).slice(0, 320);
    } catch (e) {}
    try { history.replaceState(null, '', location.pathname + location.search + '#trial'); } catch (e) {}
  })();
  var trialResendStatusEl = trialOffer ? trialOffer.querySelector('[data-trial-resend-status]') : null;
  var DEFAULT_OFFER_CODE = 'SHRED'; // launch offer, shown to everyone
  // Launch offer runs through Dec 31, 2026 (Daniel, 2026-11-04): the box stops showing after
  // 11:59 pm Pacific that night. The Worker stops accepting the code at the same moment.
  var DEFAULT_OFFER_ENDS = Date.parse('2027-01-01T08:00:00Z');
  var currentOfferCode = null; // set once /offer confirms a real, active code
  var trialSubmitInFlight = false; // one in-flight /checkout(offer) request at a time
  var trialResendInFlight = false; // one in-flight /trial/resend-link request at a time

  // Windows visitors get the .exe as the primary button and the .dmg as the small secondary
  // link, and vice versa for everyone else — navigator.userAgentData is the modern replacement
  // for sniffing the UA string; platform/userAgent cover browsers that don't support it yet.
  // Growth sprint 2026-11-24 (Daniel: no card): with the no-card trial (the trial box has a first-name
  // field), phones start the trial right there. The key is emailed, so they open it on their computer.
  // Phone visitors used to get "Send it to my computer" and 0 of 3 came back. The card trial (no name
  // field) still sends phones the link, since a card step on a phone is what lost them.
  function phoneSendsToComputer() {
    return isPhoneVisitor() && !document.querySelector('[data-trial-name]');
  }

  // Board #15 (Daniel 2026-11-25): with the no-card trial, a phone starts it with just an email.
  // The email is built for the computer: one link there shows the right download and the key.
  function phoneNoCard() {
    return isPhoneVisitor() && !!trialNameInput;
  }

  function isPhoneVisitor() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod|Android|Mobile/i.test(ua)) return true;
    // iPadOS reports itself as a Mac; a touch screen gives it away.
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  }

  function isWindowsVisitor() {
    if (navigator.userAgentData && navigator.userAgentData.platform) {
      return /win/i.test(navigator.userAgentData.platform);
    }
    var platform = navigator.platform || navigator.userAgent || '';
    return /win/i.test(platform);
  }

  var stripe = null;
  function getStripe() {
    if (!stripe) stripe = Stripe(STRIPE_PUBLISHABLE_KEY);
    return stripe;
  }

  // Branded plan checkout (2026-11-05): our own summary, email field and Pay button around Stripe's
  // payment fields (Checkout Sessions with ui_mode 'elements'). The SHRED trial keeps Stripe's
  // embedded form below.
  var bco = panel.querySelector('[data-bco]');
  var bcoForm = bco ? bco.querySelector('[data-bco-form]') : null;
  var bcoPlan = bco ? bco.querySelector('[data-bco-plan]') : null;
  var bcoPrice = bco ? bco.querySelector('[data-bco-price]') : null;
  var bcoBill = bco ? bco.querySelector('[data-bco-bill]') : null;
  var bcoClips = bco ? bco.querySelector('[data-bco-clips]') : null;
  var bcoTotal = bco ? bco.querySelector('[data-bco-total]') : null;
  var bcoExpress = bco ? bco.querySelector('[data-bco-express]') : null;
  var bcoOr = bco ? bco.querySelector('[data-bco-or]') : null;
  var bcoEmail = bco ? bco.querySelector('[data-bco-email]') : null;
  var bcoPayment = bco ? bco.querySelector('[data-bco-payment]') : null;
  var bcoTerms = bco ? bco.querySelector('[data-bco-terms]') : null;
  var bcoError = bco ? bco.querySelector('[data-bco-error]') : null;
  var bcoPay = bco ? bco.querySelector('[data-bco-pay]') : null;
  var brandedSdk = null; // the Checkout Elements SDK instance for the open plan checkout
  var brandedActions = null; // its loadActions() result (updateEmail / confirm)
  var brandedElements = []; // mounted Payment / Express Checkout elements, destroyed on teardown
  var brandedCanConfirm = false;
  var brandedTotalText = '';
  var brandedPaying = false;
  var brandedFormReady = false; // Stripe's payment fields have finished loading
  var brandedRun = 0; // bumps on every start/teardown so a late async step can't touch a newer checkout

  // Stripe's embedded form (the SHRED trial, and the fallback plan checkout). The dahlia Stripe.js
  // this page loads for the branded checkout renamed initEmbeddedCheckout() to
  // createEmbeddedCheckoutPage() and throws on the old name, so use whichever exists.
  function initEmbedded(options) {
    var s = getStripe();
    if (typeof s.createEmbeddedCheckoutPage === 'function') return Promise.resolve(s.createEmbeddedCheckoutPage(options));
    return s.initEmbeddedCheckout(options);
  }

  var embeddedCheckout = null; // the mounted Stripe EmbeddedCheckout instance, so we can destroy it cleanly
  var sessionId = null; // the current Checkout Session id — reused by "Try again" so we never start a second session for one charge
  var currentPlanId = null;
  var currentPlanInterval = 'month'; // snapshotted from currentInterval (month | m6 | m12 | year) when "Buy now" is clicked, so changing the selector mid-checkout can't change an in-flight session
  // L2 (2026-10-26 QA): which flavor of Checkout is currently in flight — a setup-mode trial
  // start never charges anything, so verifySession()'s generic "that charge didn't go through"
  // copy is simply untrue for it; this flag lets that one fallthrough branch answer correctly.
  var currentCheckoutIsTrial = false;

  function showPricingError(message) {
    if (!pricingError) return;
    pricingError.textContent = message || '';
    pricingError.hidden = !message;
  }

  function showStatus(message, isBad) {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.hidden = !message;
    statusEl.classList.toggle('checkout-status-bad', !!isBad);
  }

  function teardownBranded() {
    brandedRun++;
    brandedElements.forEach(function (el) {
      try {
        el.destroy();
      } catch (err) {
        // already gone
      }
    });
    brandedElements = [];
    brandedSdk = null;
    brandedActions = null;
    brandedCanConfirm = false;
    brandedPaying = false;
    brandedFormReady = false;
    if (!bco) return;
    bco.hidden = true;
    if (bcoExpress) bcoExpress.innerHTML = '';
    if (bcoPayment) bcoPayment.innerHTML = '';
    if (bcoOr) bcoOr.hidden = true;
    showBrandedError('');
    if (bcoPay) {
      bcoPay.disabled = true;
      bcoPay.removeAttribute('aria-busy');
    }
  }

  function showBrandedError(message) {
    if (!bcoError) return;
    bcoError.textContent = message || '';
    bcoError.hidden = !message;
    if (message) bcoError.focus();
  }

  function updatePayButton() {
    if (!bcoPay) return;
    // Solid as soon as Stripe's form is ready; Stripe checks the fields when Pay is pressed and
    // marks anything missing right in the form (its own canConfirm stays false until the email,
    // which we only hand over on Pay, is set).
    bcoPay.disabled = !brandedActions || !brandedFormReady || brandedPaying;
    bcoPay.textContent = brandedPaying ? 'Processing\u2026' : (brandedFormReady ? 'Pay ' + (brandedTotalText || '') : 'Loading\u2026');
  }

  function teardownCheckout() {
    teardownBranded();
    if (embeddedCheckout) {
      try {
        embeddedCheckout.destroy();
      } catch (err) {
        // already destroyed / never mounted — nothing to clean up
      }
      embeddedCheckout = null;
    }
    if (frame) {
      frame.innerHTML = '';
      frame.classList.remove('is-loading');
      frame.hidden = false;
    }
  }

  function showGrid(errorMessage) {
    teardownCheckout();
    panel.hidden = true;
    success.hidden = true;
    grid.hidden = false;
    // L2: a trial checkout (or its own panel) may have hidden the trial offer box on the way
    // in — bring it back whenever there's still a live offer code to show it for, so cancelling
    // out of a trial's embedded Checkout doesn't lose the box entirely.
    if (trialOffer && currentOfferCode) trialOffer.hidden = false;
    showPricingError(errorMessage || '');
    // Cancelling (or an error sending the person back) leaves focus on an element that just got
    // hidden unless we move it ourselves — to the error itself when there is one to read, otherwise
    // the first plan button so keyboard/screen-reader users land back inside the visible grid.
    if (errorMessage && pricingError) {
      pricingError.focus();
    } else {
      var firstPlanBtn = grid.querySelector('[data-plan-button]');
      if (firstPlanBtn) firstPlanBtn.focus();
    }
  }

  // "How did you hear about us?" (Daniel 2026-11-13). One optional tap on the "You're in" screen,
  // tied to the Checkout session that just finished (the Worker only accepts a finished one, and
  // only for that session's own email). Never blocks anything: any failure still says thanks.
  var heardBox = success ? success.querySelector('[data-heard]') : null;
  var heardSent = false;
  function sendHeard(heardSessionId, answer, detail) {
    if (heardSent) return;
    heardSent = true;
    var thanks = heardBox.querySelector('[data-heard-thanks]');
    var other = heardBox.querySelector('[data-heard-other]');
    Array.prototype.forEach.call(heardBox.querySelectorAll('[data-heard-opt]'), function (b) {
      b.disabled = true;
      b.setAttribute('aria-pressed', b.getAttribute('data-heard-opt') === answer ? 'true' : 'false');
    });
    if (other) other.hidden = true;
    if (thanks) thanks.textContent = 'Thanks, that helps a lot.';
    try {
      fetch(WORKER_URL + '/heard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: heardSessionId, answer: answer, detail: detail || undefined }),
        keepalive: true
      }).catch(function () {});
    } catch (e) {
      // optional question: nothing to do
    }
  }
  // Daniel 2026-11-21: "Can we just add a button to click before the trial starts?" The same
  // six choices now also sit in the trial box, under Start free trial. Optional: nothing waits on
  // it and the trial starts exactly as before. A pick is kept here (and in sessionStorage, for the
  // trip out to a payment site and back) and sent with the same POST /heard once the trial (or a
  // plan) has finished, so the Worker needs no change. Picked here = no second question after.
  var preHeardBox = trialOffer ? trialOffer.querySelector('[data-trial-heard]') : null;
  var preHeardDetail = preHeardBox ? preHeardBox.querySelector('[data-trial-heard-detail]') : null;
  var preHeardAnswer = null;
  function savePreHeard() {
    try {
      if (preHeardAnswer) sessionStorage.setItem('dw-heard-pre', JSON.stringify({ a: preHeardAnswer, d: preHeardDetail ? preHeardDetail.value.trim().slice(0, 120) : '' }));
      else sessionStorage.removeItem('dw-heard-pre');
    } catch (e) {
      // storage blocked: the pick still works on this page
    }
  }
  function readPreHeard() {
    var detail = preHeardDetail ? preHeardDetail.value.trim().slice(0, 120) : '';
    if (preHeardAnswer) return { a: preHeardAnswer, d: detail };
    try {
      var stored = JSON.parse(sessionStorage.getItem('dw-heard-pre') || 'null');
      if (stored && typeof stored.a === 'string') return { a: stored.a, d: detail || String(stored.d || '').slice(0, 120) };
    } catch (e) {
      // nothing stored
    }
    return null;
  }
  if (preHeardBox) {
    var preOpts = preHeardBox.querySelectorAll('[data-trial-heard-opt]');
    Array.prototype.forEach.call(preOpts, function (b) {
      b.addEventListener('click', function () {
        var answer = b.getAttribute('data-trial-heard-opt');
        preHeardAnswer = preHeardAnswer === answer ? null : answer; // tap again to undo
        Array.prototype.forEach.call(preOpts, function (x) {
          x.setAttribute('aria-pressed', x.getAttribute('data-trial-heard-opt') === preHeardAnswer ? 'true' : 'false');
        });
        if (preHeardDetail) {
          preHeardDetail.hidden = preHeardAnswer !== 'other';
          if (preHeardAnswer === 'other') preHeardDetail.focus();
        }
        savePreHeard();
      });
    });
    if (preHeardDetail) preHeardDetail.addEventListener('change', savePreHeard);
  }

  function showHeardQuestion(heardSessionId) {
    if (!heardBox || !heardSessionId || heardSent) return;
    var pre = readPreHeard();
    if (pre && /^(youtube|instagram|tiktok|google|friend|other)$/.test(pre.a)) {
      // Already answered in the trial box: send it, and don't ask again on "You're in".
      sendHeard(heardSessionId, pre.a, pre.a === 'other' ? pre.d : '');
      heardBox.hidden = true;
      try {
        sessionStorage.removeItem('dw-heard-pre');
      } catch (e) {
        // fine
      }
      return;
    }
    heardBox.hidden = false;
    var other = heardBox.querySelector('[data-heard-other]');
    var detail = heardBox.querySelector('[data-heard-detail]');
    Array.prototype.forEach.call(heardBox.querySelectorAll('[data-heard-opt]'), function (b) {
      b.onclick = function () {
        var answer = b.getAttribute('data-heard-opt');
        if (answer === 'other' && other) {
          Array.prototype.forEach.call(heardBox.querySelectorAll('[data-heard-opt]'), function (x) {
            x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
          });
          other.hidden = false;
          if (detail) detail.focus();
          return;
        }
        sendHeard(heardSessionId, answer);
      };
    });
    if (other) {
      other.onsubmit = function (evt) {
        evt.preventDefault();
        sendHeard(heardSessionId, 'other', detail ? detail.value.trim().slice(0, 120) : '');
      };
    }
  }

  // The Worker's endsOnText is English ("November 26, 2026 at 8:10 AM Pacific"). On a translated page
  // show the same moment in the page's language, still in Pacific time (trial signups 2026-11-19).
  function trialEndText(trial) {
    var lang = (document.documentElement.lang || 'en').toLowerCase();
    if (lang.indexOf('en') === 0 || typeof trial.endsAt !== 'number' || !window.Intl) return trial.endsOnText;
    try {
      return new Intl.DateTimeFormat(document.documentElement.lang, { year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles', timeZoneName: 'short' }).format(new Date(trial.endsAt));
    } catch (e) {
      return trial.endsOnText;
    }
  }

  // The Worker hands a phone browser a short-lived token for the computer-time picker below.
  var trialForwardToken = null;
  var trialGoCode = null;
  // Booked-time trial (Constraint brief 2026-12-05): the computer time a phone sign-up picked on the
  // form, sent with the trial start (deskAt); the Worker books it and the welcome says so.
  var trialDeskAt = null;
  var trialBooked = null;
  // Constraint fix #3 (2026-12-01): phones ask "When will you be at your computer?" and the Worker
  // emails the one-tap computer link at that time (POST /trial/desk-time, same browser token as
  // send-elsewhere). Times are the visitor's own clock.
  function deskWhen(at) {
    var lang = document.documentElement.lang || 'en';
    try {
      return {
        day: new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(new Date(at)),
        time: new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit' }).format(new Date(at))
      };
    } catch (e) {
      return { day: new Date(at).toDateString(), time: new Date(at).toLocaleTimeString() };
    }
  }
  function addDeskTime(afterEl) {
    if (!trialForwardToken || !afterEl || document.querySelector('[data-desk-time]')) return;
    var now = new Date();
    var at = function (dayOffset, hour) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, 0, 0, 0); return d.getTime(); };
    var picks = [];
    if (at(0, 19) - now.getTime() > 15 * 60000) picks.push({ label: T('Tonight, 7 PM'), at: at(0, 19) });
    picks.push({ label: T('Tomorrow, 9 AM'), at: at(1, 9) });
    picks.push({ label: T('Tomorrow, 12 PM'), at: at(1, 12) });
    var box = document.createElement('div');
    box.className = 'desk-time';
    box.setAttribute('data-desk-time', '');
    var q = document.createElement('p');
    q.className = 'desk-time-q';
    q.textContent = T('When will you be at your computer?');
    var sub = document.createElement('p');
    sub.className = 'desk-time-sub';
    sub.textContent = T("We'll email you the link then.");
    var row = document.createElement('div');
    row.className = 'desk-time-row';
    var form = document.createElement('form');
    form.className = 'desk-time-form';
    form.hidden = true;
    form.noValidate = true;
    var input = document.createElement('input');
    input.type = 'datetime-local';
    input.id = 'desk-time-at';
    input.setAttribute('aria-label', T('Pick a time'));
    var set = document.createElement('button');
    set.type = 'submit';
    set.textContent = T('Set');
    form.appendChild(input); form.appendChild(set);
    var msg = document.createElement('p');
    msg.className = 'desk-time-msg';
    msg.setAttribute('role', 'status');
    var busy = false;
    var save = function (when) {
      if (busy) return;
      busy = true; msg.textContent = '';
      fetch(WORKER_URL + '/trial/desk-time', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: trialForwardToken, at: when })
      }).then(function (res) {
        if (res.ok) { row.hidden = true; form.hidden = true; sub.hidden = true; var w = deskWhen(when); msg.textContent = T("Done. We'll email the link {day} at {time}.", w); step('trial-desk-time'); return; }
        msg.textContent = res.status === 400 ? T('Pick a time in the next 7 days.') : T('Could not save. Use the link in your email instead.');
      }).catch(function () {
        msg.textContent = T('Could not save. Use the link in your email instead.');
      }).then(function () { busy = false; });
    };
    picks.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'desk-time-pick';
      b.textContent = p.label;
      b.addEventListener('click', function () { save(p.at); });
      row.appendChild(b);
    });
    var other = document.createElement('button');
    other.type = 'button';
    other.className = 'desk-time-pick desk-time-other';
    other.textContent = T('Pick a time');
    other.addEventListener('click', function () { other.hidden = true; form.hidden = false; input.focus(); });
    row.appendChild(other);
    form.addEventListener('submit', function (evt) {
      evt.preventDefault();
      var when = input.value ? new Date(input.value).getTime() : NaN;
      if (!isFinite(when)) { msg.textContent = T('Pick a time in the next 7 days.'); input.focus(); return; }
      save(when);
    });
    box.appendChild(q); box.appendChild(sub); box.appendChild(row); box.appendChild(form); box.appendChild(msg);
    afterEl.parentNode.insertBefore(box, afterEl.nextSibling);
  }

  // Booked-time trial: the "You're in" screen confirms the time they picked on the form.
  function addBookedNote(afterEl) {
    if (!trialBooked || !afterEl || document.querySelector('[data-booked-note]')) return;
    var box = document.createElement('div');
    box.className = 'desk-time';
    box.setAttribute('data-booked-note', '');
    var q = document.createElement('p');
    q.className = 'desk-time-q';
    q.textContent = T('Your computer time is booked.');
    var msg = document.createElement('p');
    msg.className = 'desk-time-msg';
    msg.textContent = T("We'll email your one-tap sign-in {day} at {time}.", deskWhen(trialBooked));
    box.appendChild(q); box.appendChild(msg);
    afterEl.parentNode.insertBefore(box, afterEl.nextSibling);
    step('trial-booked-shown');
  }

  // Booked-time trial: on a phone, the form asks "When will you be at your computer?" before the
  // trial starts. Optional: no pick keeps the old flow (picker on the "You're in" screen).
  function addFormDeskPicker(beforeEl) {
    if (!beforeEl || document.querySelector('[data-form-desk-time]')) return;
    var now = new Date();
    var at = function (dayOffset, hour) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, 0, 0, 0).getTime(); };
    var picks = [];
    if (at(0, 19) - now.getTime() > 15 * 60000) picks.push({ label: T('Tonight, 7 PM'), at: at(0, 19) });
    picks.push({ label: T('Tomorrow, 9 AM'), at: at(1, 9) });
    picks.push({ label: T('Tomorrow, 12 PM'), at: at(1, 12) });
    var box = document.createElement('div');
    box.className = 'desk-time form-desk-time';
    box.setAttribute('data-form-desk-time', '');
    var q = document.createElement('p');
    q.className = 'desk-time-q';
    q.textContent = T('When will you be at your computer?');
    var row = document.createElement('div');
    row.className = 'desk-time-row';
    var input = document.createElement('input');
    input.type = 'datetime-local';
    input.hidden = true;
    input.setAttribute('aria-label', T('Pick a time'));
    var buttons = [];
    var choose = function (b, when) {
      buttons.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      trialDeskAt = isFinite(when) ? when : null;
    };
    picks.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'desk-time-pick';
      b.textContent = p.label;
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { input.hidden = true; choose(b, p.at); step('trial-form-desk-time'); });
      buttons.push(b);
      row.appendChild(b);
    });
    var other = document.createElement('button');
    other.type = 'button';
    other.className = 'desk-time-pick desk-time-other';
    other.textContent = T('Pick a time');
    other.setAttribute('aria-pressed', 'false');
    other.addEventListener('click', function () { input.hidden = false; choose(other, input.value ? new Date(input.value).getTime() : NaN); input.focus(); });
    input.addEventListener('change', function () { choose(other, input.value ? new Date(input.value).getTime() : NaN); step('trial-form-desk-time'); });
    buttons.push(other);
    row.appendChild(other);
    box.appendChild(q); box.appendChild(row); box.appendChild(input);
    beforeEl.parentNode.insertBefore(box, beforeEl);
  }

  // Phone-to-computer (Daniel 2026-12-03, "the phone is the bridge"): the code they type at
  // deadworkstudio.com/go on the computer. No inbox needed there; the page signs the app in.
  function addGoCode(afterEl) {
    if (!trialGoCode || !afterEl || document.querySelector('[data-go-code]')) return;
    var box = document.createElement('div');
    box.className = 'go-code';
    box.setAttribute('data-go-code', '');
    var q = document.createElement('p');
    q.className = 'desk-time-q';
    q.textContent = T('On your computer, go to');
    var url = document.createElement('p');
    url.className = 'go-code-url';
    url.textContent = 'deadworkstudio.com/go';
    var sub = document.createElement('p');
    sub.className = 'desk-time-sub';
    sub.textContent = T('and type this code:');
    var code = document.createElement('p');
    code.className = 'go-code-code';
    code.textContent = trialGoCode;
    code.setAttribute('aria-label', trialGoCode.split('').join(' '));
    var note = document.createElement('p');
    note.className = 'desk-time-sub';
    note.textContent = T('It starts the right download and opens Stock Shredder signed in. Take a photo of this screen so you have it.');
    box.appendChild(q); box.appendChild(url); box.appendChild(sub); box.appendChild(code); box.appendChild(note);
    afterEl.parentNode.insertBefore(box, afterEl.nextSibling);
    step('trial-go-code-shown');
  }

  // Phone sign-ups (Daniel 12-3): offer a 15-minute setup call right under the computer-time box,
  // the one next step that works from the phone. Opens Daniel's Google Calendar booking page.
  var BOOK_CALL_URL = 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ1c-uW9LOaQB_pb-Etq52JLdijbgUD0-nw_tlTDKr2XE_geFnQC8TddcC6mWzI88wFhwP3oG96B';
  function addBookCall(afterEl) {
    if (!afterEl || document.querySelector('[data-book-call]')) return;
    var box = document.createElement('div');
    box.className = 'book-call';
    box.setAttribute('data-book-call', '');
    var q = document.createElement('p');
    q.className = 'desk-time-q';
    q.textContent = T('Rather do it together?');
    var sub = document.createElement('p');
    sub.className = 'desk-time-sub';
    sub.textContent = T("Book 15 minutes and we'll set it up with you on a Google Meet call.");
    var a = document.createElement('a');
    a.className = 'desk-time-pick book-call-link';
    a.href = BOOK_CALL_URL;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = T('Book 15 minutes');
    a.addEventListener('click', function () { step('trial-book-call'); });
    box.appendChild(q); box.appendChild(sub); box.appendChild(a);
    afterEl.parentNode.insertBefore(box, afterEl.nextSibling);
  }

  function showSuccess(activationKey, trial, firstName, sentTo) {
    var finishedSessionId = sessionId;
    teardownCheckout();
    showHeardQuestion(finishedSessionId);
    panel.hidden = true;
    grid.hidden = true;
    success.hidden = false;
    // L2: the trial offer box (email field + its own form) has nothing left to do once the
    // trial — or any purchase — has actually completed; leaving it visible behind the success
    // panel let someone immediately try to start a second trial from the same page.
    if (trialOffer) trialOffer.hidden = true;
    if (keyEl) keyEl.textContent = activationKey || '';
    // Confirmed email (2026-11-19): a no-card trial's key only goes to the inbox, never this page.
    var keyByEmail = !activationKey;
    var keyBox = keyEl ? keyEl.closest('.activation-key-box') : null;
    if (keyBox) keyBox.hidden = keyByEmail;

    // A short welcome: "You're in, Macy." when the Worker knows a first name, else "You're in."
    // endsOnText rides pre-formatted from the Worker (§3 — this file never computes its own end
    // date). Phones can't run the app, so they get pointed at the email instead of downloads.
    var name = (firstName || '').trim().split(/\s+/)[0];
    var onPhone = isPhoneVisitor();
    var isTrial = !!(trial && trial.endsOnText);
    if (isTrial) step('trial-done');
    if (isTrial) {
      pixel('StartTrial', { value: 0, currency: 'USD', content_name: 'Stock Shredder free trial' }, finishedSessionId ? 'trial-' + finishedSessionId : null);
      pixel('Lead', { content_name: 'Stock Shredder free trial' }, finishedSessionId ? 'lead-' + finishedSessionId : null);
    } else if (activationKey) {
      var paidCents = currentPlanId && CENTS[currentPlanId] ? CENTS[currentPlanId][currentPlanInterval] : null;
      pixel('Purchase', { value: typeof paidCents === 'number' ? paidCents / 100 : 0, currency: 'USD', content_name: 'Stock Shredder ' + (currentPlanId || 'plan'), content_ids: ['stock-shredder'], content_type: 'product' }, finishedSessionId ? 'buy-' + finishedSessionId : null);
    }
    if (successTitle) successTitle.textContent = name ? T("You're in, {name}.", { name: name }) : T("You're in.");
    if (successNote) {
      successNote.textContent = keyByEmail && trial && trial.startsOnSignIn
        ? T('We sent your activation key to {email}. Your 7 days and 100 clips start when you first sign in on your computer.', { email: sentTo || T('your email') })
        : keyByEmail
        ? T('We sent your activation key to {email}. Your free trial runs until {date} or 100 clips.', { email: sentTo || T('your email'), date: trialEndText(trial) })
        : isTrial
        ? T('Your free trial runs until {date} or 100 clips. Nothing is charged unless you pick a plan.', { date: trialEndText(trial) })
        : T("Thanks for the support. Here's your activation key.");
    }
    if (successSteps) {
      // Trial signups 2026-11-19: the app has no "Account > Activate with a key" for a new install
      // (Account only shows a key you already have). The key goes in "Already have an activation
      // key?", the same words as the welcome email (worker customerEmail.ts PASTE_KEY_TEXT).
      var pasteStep = '<li>' + T('Open it, click <strong>Already have an activation key?</strong> and paste your key.') + '</li>';
      if (keyByEmail && !onPhone) pasteStep = '<li>' + T('Open it, click <strong>Already have an activation key?</strong> and paste the key from our email.') + '</li>';
      successSteps.innerHTML = onPhone && keyByEmail && phoneNoCard()
        ? '<li>' + T('Open our email on your computer.') + '</li><li>' + T('Tap <strong>Open Stock Shredder on my computer</strong>. It picks the right download and shows your key.') + '</li>'
        : onPhone
        ? '<li>' + T('Open the email we just sent you on your computer.') + '</li><li>' + T('Download Stock Shredder from it.') + '</li>' + pasteStep
        : '<li>' + T('Install Stock Shredder.') + '</li>' + pasteStep + '<li>' + T('Drop in a folder of raw footage and start shredding.') + '</li>';
      // Booked-time trial (2026-12-05): the send-to-another-email step is gone from the phone page.
      // Board #15: a phone can't run the app yet, so show it working right here (20 seconds, muted).
      if (onPhone && isTrial && !document.querySelector('[data-phone-demo]')) {
        var demo = document.createElement('div');
        demo.className = 'checkout-phone-demo';
        demo.setAttribute('data-phone-demo', '');
        var cap = document.createElement('p');
        cap.className = 'checkout-phone-demo-cap';
        cap.textContent = T("Here's what it does with one card dump:");
        var vid = document.createElement('video');
        vid.src = '/assets/video/watch/one-card-dump-v2-720.mp4';
        vid.poster = '/assets/video/watch/one-card-dump-poster.jpg';
        vid.muted = true; vid.defaultMuted = true; vid.playsInline = true; vid.loop = true; vid.controls = true; vid.autoplay = true;
        vid.setAttribute('playsinline', ''); vid.setAttribute('muted', ''); vid.setAttribute('preload', 'metadata');
        demo.appendChild(cap); demo.appendChild(vid);
        successSteps.parentNode.insertBefore(demo, successSteps.nextSibling);
        try { var pr = vid.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
      }
      // Constraint fix #3: right under the steps, above the demo, so it's the first thing they see.
      if (onPhone) addGoCode(successSteps);
      if (onPhone && keyByEmail && trialBooked) addBookedNote(successSteps);
      else if (onPhone && keyByEmail) addDeskTime(document.querySelector('[data-go-code]') || successSteps);
      if (onPhone) addBookCall(document.querySelector('[data-desk-time]') || document.querySelector('[data-booked-note]') || successSteps);
    }

    // Show the visitor's own platform as the big button, the other platform as a small secondary
    // link — macDownload/winDownload keep whatever the release-fetch script resolved as the
    // latest .dmg/.exe, so this only ever reorders/relabels them, never re-derives the URLs.
    // Phones and tablets can't run the app: no download buttons there, just a pointer to the
    // purchase email, which carries the key plus Mac and Windows download links.
    if (macDownload) macDownload.hidden = onPhone;
    if (winDownload) winDownload.hidden = onPhone;
    if (macDownload && winDownload && !onPhone) {
      var onWindows = isWindowsVisitor();
      var primary = onWindows ? winDownload : macDownload;
      var secondary = onWindows ? macDownload : winDownload;
      primary.className = 'pill pill-solid';
      secondary.className = 'mono checkout-success-alt';
      primary.textContent = 'Download Stock Shredder';
      secondary.textContent = onWindows ? 'Also for Mac' : 'Also for Windows';
      primary.parentNode.insertBefore(primary, secondary);
    }

    // Move focus into the panel that just appeared — otherwise it's silently left on the
    // Stripe iframe's own "Pay" button, which is now hidden/destroyed.
    if (successHeading) successHeading.focus();
  }

  // Asks our Worker to create a real Stripe Checkout Session for the chosen plan and hands back
  // the clientSecret Stripe.js needs to render its embedded form. Stashes the sessionId so
  // /verify (and a possible "Try again") can confirm the same session later.
  function fetchClientSecret() {
    return fetch(WORKER_URL + '/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // `interval` too, for a Worker that predates `billing` — but the Worker must be deployed
      // first anyway, or 6/12-month buyers would be charged the monthly price.
      body: JSON.stringify({ planId: currentPlanId, billing: currentPlanInterval, interval: currentPlanInterval === 'year' ? 'year' : 'month', touch: lastTouch(), partner: partnerCode() })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Checkout request failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.clientSecret || !data.sessionId) {
          throw new Error('Checkout response was missing clientSecret/sessionId');
        }
        sessionId = data.sessionId;
        return data.clientSecret;
      })
      .catch(function (err) {
        // Stripe.js does NOT reliably reject the initEmbeddedCheckout() promise when this
        // throws — in practice it retries this call a few times, then gives up silently inside
        // its own iframe (the checkout.mount() UI just hangs). So the error has to be surfaced
        // here, synchronously, rather than relying on a .catch() around initEmbeddedCheckout().
        showStatus("Couldn't start checkout. Click Cancel and pick a plan to try again.", true);
        throw err;
      });
  }

  // Confirms the completed Stripe session with our Worker. Kept separate from onComplete so the
  // "Try again" button can re-run the same confirmation against the same sessionId — by the time
  // we're here the charge has already happened (or Stripe says it hasn't), so a retry must never
  // start a brand-new checkout session.
  function verifySession() {
    if (!sessionId) return;
    if (retryBtn) retryBtn.hidden = true;
    showStatus('Confirming your payment…', false);
    return fetch(WORKER_URL + '/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sessionId })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Verify request failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (data && data.ok && data.customerId && data.planId && data.activationKey) {
          showSuccess(data.activationKey, data.trial, data.firstName);
          return;
        }
        // SHRED launch trial v2: a repeat-trial detection (email/card already used, or this email
        // already has an account) caught at completion time — the Worker already detached the
        // saved card and emailed an explanation. Nothing was ever charged either way, so this
        // goes back to the trial box itself (not the generic checkout panel) with its specific
        // reason verbatim, rather than the generic "that charge didn't go through" message.
        // Sales audit 2026-11-12: this email already pays on another account, so the Worker
        // canceled and refunded the new plan and emailed them. Say so plainly.
        if (data && data.duplicateRefunded) {
          teardownCheckout();
          panel.hidden = true;
          success.hidden = true;
          grid.hidden = false;
          showPricingError(data.message || 'You already have a plan on this email, so this one was refunded in full.');
          return;
        }
        if (data && data.trialRejected) {
          teardownCheckout();
          panel.hidden = true;
          success.hidden = true;
          if (trialOffer) {
            grid.hidden = true;
            trialOffer.hidden = false;
            showTrialError(data.message || "This trial couldn't be started.");
          } else {
            grid.hidden = false;
            showPricingError(data.message || "This trial couldn't be started.");
          }
          return;
        }
        // L2: a setup-mode trial session never charges anything — if it somehow lands here
        // (the card itself failed to save, say) the paid-flow's "that charge didn't go through"
        // copy is simply untrue for it, and sending the visitor back to the generic pricing grid
        // loses the trial entirely. Route back to the trial box with trial-appropriate wording.
        if (currentCheckoutIsTrial) {
          teardownCheckout();
          panel.hidden = true;
          success.hidden = true;
          if (trialOffer) {
            grid.hidden = true;
            trialOffer.hidden = false;
            showTrialError("We couldn't save your card. Nothing was charged. Try again.");
          } else {
            grid.hidden = false;
            showPricingError("We couldn't save your card. Nothing was charged. Try again.");
          }
          return;
        }
        // The Worker successfully asked Stripe, and Stripe confirmed the charge did not go
        // through (e.g. a decline) — nothing to retry-confirm, so send them back to pick again.
        if (retryBtn) retryBtn.hidden = true;
        showGrid("That charge didn't go through, so nothing was billed. Pick a plan to try again.");
      })
      .catch(function () {
        // We don't know whether Stripe's charge succeeded — only that our Worker couldn't be
        // reached (or returned something unexpected) to confirm it. Offer to retry the SAME
        // session instead of implying it's safe to just re-enter a card.
        if (retryBtn) retryBtn.hidden = false;
        showStatus("We couldn't confirm the payment. You may have been charged. Click Try again to check once more.", true);
      });
  }

  function startCheckout(planId) {
    step('plan-checkout');
    pixel('InitiateCheckout', { content_name: 'Stock Shredder ' + planId, currency: 'USD' });
    var plan = PLANS[planId];
    if (!plan || !frame) return;
    // Teardown first, always — a stray double-click on a plan button, or starting a paid
    // checkout right after a trial one, must never leave two embedded Checkout instances
    // mounted at once (one leaked, one visible).
    teardownCheckout();

    currentPlanId = planId;
    currentPlanInterval = currentInterval;
    currentCheckoutIsTrial = false;
    sessionId = null;
    showPricingError('');
    if (retryBtn) retryBtn.hidden = true;

    grid.hidden = true;
    success.hidden = true;
    if (trialOffer) trialOffer.hidden = true;
    panel.hidden = false;
    // The grid button that opened this is now hidden — move focus into the panel itself (it's
    // given tabindex="-1" in the markup for exactly this) so keyboard/screen-reader users land
    // somewhere that still exists, and the aria-live status below gets announced from here on.
    panel.focus();

    // Stripe's embedded form takes a second or two to fetch and render — without this the panel
    // briefly shows nothing but the Cancel button. Show a loading state and the shimmer, and
    // bring the (possibly off-screen, especially on phones) panel into view before the form shows up.
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (bco && typeof getStripe().initCheckoutElementsSdk === 'function') {
      startBrandedCheckout(planId);
      panel.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      return;
    }

    showStatus('Loading secure checkout…', false);
    frame.classList.add('is-loading');
    panel.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });

    initEmbedded({
        fetchClientSecret: fetchClientSecret,
        onComplete: function () {
          verifySession();
        }
      })
      .then(function (checkout) {
        // A cancel/close could have happened while this was in flight — don't mount a stale panel.
        if (panel.hidden) {
          checkout.destroy();
          return;
        }
        embeddedCheckout = checkout;
        frame.classList.remove('is-loading');
        showStatus('', false);
        checkout.mount(frame);
      })
      .catch(function () {
        showGrid("Couldn't start checkout. Pick a plan to try again.");
      });
  }

  var BRANDED_AUTH = 'By paying, you allow DEADWORK STUDIO to charge your card on these terms.';

  // Stripe's fields drawn in the site's own type and colors: Archivo, square corners, ink on bone.
  var BRANDED_APPEARANCE = {
    theme: 'flat',
    variables: {
      fontFamily: 'Archivo, "Helvetica Neue", Helvetica, Arial, sans-serif',
      fontSizeBase: '16px',
      colorPrimary: '#141412',
      colorBackground: '#FBF9F4',
      colorText: '#141412',
      colorTextSecondary: '#4A4741',
      colorTextPlaceholder: '#8A867E',
      colorDanger: '#A3241D',
      borderRadius: '0px',
      spacingUnit: '4px',
      gridRowSpacing: '14px',
      focusBoxShadow: 'none',
      focusOutline: 'none'
    },
    rules: {
      '.Input': { border: '1px solid rgba(20, 20, 18, .28)', boxShadow: 'none', padding: '13px 14px' },
      '.Input:focus': { border: '1px solid #141412', boxShadow: 'inset 0 0 0 1px #141412' },
      '.Input--invalid': { border: '1px solid #A3241D', boxShadow: 'none' },
      '.Label': { fontSize: '13px', fontWeight: '400', color: '#4A4741', marginBottom: '6px' },
      '.Tab': { border: '1px solid rgba(20, 20, 18, .28)', boxShadow: 'none', backgroundColor: '#FBF9F4' },
      '.Tab:hover': { border: '1px solid #141412' },
      '.Tab--selected': { border: '1px solid #141412', boxShadow: 'inset 0 0 0 1px #141412', backgroundColor: '#FBF9F4' },
      '.Tab--selected:focus': { boxShadow: 'inset 0 0 0 1px #141412' },
      '.AccordionItem': { border: '1px solid rgba(20, 20, 18, .28)', boxShadow: 'none' },
      '.Block': { border: '1px solid rgba(20, 20, 18, .28)', boxShadow: 'none' },
      '.CheckboxInput': { border: '1px solid rgba(20, 20, 18, .5)' }
    }
  };

  function brandedFonts() {
    // Absolute https URLs: Stripe's fields load the font from inside their own frame (the site's
    // font files allow any origin).
    var base = 'https://deadworkstudio.com/';
    return [
      { family: 'Archivo', src: 'url(' + base + 'assets/fonts/archivo-variable.woff2)', weight: '100 900' },
      { family: 'JetBrains Mono', src: 'url(' + base + 'assets/fonts/jetbrains-mono-500.woff2?v=20261027a)', weight: '500' }
    ];
  }

  function fillBrandedSummary(planId) {
    var plan = PLANS[planId];
    var cents = CENTS[planId][currentPlanInterval];
    var clips = plan ? plan.clips : 0;
    if (bcoPlan) bcoPlan.textContent = plan.name;
    if (bcoPrice) bcoPrice.textContent = usd(cents);
    if (bcoBill) {
      bcoBill.textContent = currentPlanInterval === 'month'
        ? T('Monthly \u00b7 Cancel anytime')
        : T('{months}-month commitment \u00b7 No early cancel', { months: TERM_MONTHS[currentPlanInterval] });
    }
    if (bcoClips) bcoClips.textContent = clips ? T('{clips} clips / mo', { clips: clips.toLocaleString('en-US') }) : '';
    brandedTotalText = (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
    if (bcoTotal) bcoTotal.textContent = brandedTotalText;
    // Until the Worker answers, the site's own wording for this option (the Worker's own copy of the
    // same terms replaces it a moment later).
    if (bcoTerms) bcoTerms.innerHTML = TERM_NOTE[currentPlanInterval] + ' ' + BRANDED_AUTH;
    updatePayButton();
  }

  function startBrandedCheckout(planId) {
    var run = brandedRun;
    fillBrandedSummary(planId);
    bco.hidden = false;
    showStatus('', false);
    if (bcoPayment) bcoPayment.classList.add('is-loading');

    fetch(WORKER_URL + '/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: planId,
        billing: currentPlanInterval,
        interval: currentPlanInterval === 'year' ? 'year' : 'month',
        ui: 'custom',
        returnUrl: location.origin + location.pathname,
        touch: lastTouch(),
        partner: partnerCode()
      })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Checkout request failed: ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (run !== brandedRun) return;
        if (!data || !data.clientSecret || !data.sessionId) throw new Error('missing clientSecret');
        sessionId = data.sessionId;
        if (bcoTerms && data.terms) bcoTerms.textContent = data.terms + ' ' + BRANDED_AUTH;
        var sdk = getStripe().initCheckoutElementsSdk({
          clientSecret: data.clientSecret,
          elementsOptions: { appearance: BRANDED_APPEARANCE, fonts: brandedFonts() }
        });
        brandedSdk = sdk;
        sdk.on('change', function (session) {
          if (run !== brandedRun) return;
          brandedCanConfirm = !!session.canConfirm;
          var t = session.total && session.total.total;
          if (t && t.amount) {
            brandedTotalText = t.amount;
            if (bcoTotal) bcoTotal.textContent = t.amount;
          }
          updatePayButton();
        });

        // Link, Apple Pay, Google Pay and the like, as one tap, above the card form.
        var express = sdk.createExpressCheckoutElement({
          buttonHeight: 50,
          buttonTheme: { applePay: 'black', googlePay: 'black' },
          layout: { maxColumns: 1 },
          // Only the one-tap options up top, so there's no "See more" row; everything else is in
          // the list below.
          paymentMethods: { amazonPay: 'never', paypal: 'never' }
        });
        express.on('ready', function (evt) {
          var any = evt && evt.availablePaymentMethods && Object.keys(evt.availablePaymentMethods).some(function (k) { return evt.availablePaymentMethods[k]; });
          if (bcoOr) bcoOr.hidden = !any;
          if (bcoExpress && !any) bcoExpress.innerHTML = '';
        });
        express.on('confirm', function (evt) {
          if (!brandedActions) return;
          showBrandedError('');
          brandedPaying = true;
          updatePayButton();
          brandedActions.confirm({ expressCheckoutConfirmEvent: evt, redirect: 'if_required' }).then(handleBrandedConfirm);
        });
        express.mount(bcoExpress);
        brandedElements.push(express);

        // Stripe's own card line ("...charge you according to the terms until you cancel") reads
        // wrong next to a 6/12-month term that can't be canceled early, so the card line is ours
        // instead (BRANDED_AUTH below the terms). Other methods keep Stripe's own wording.
        var payment = sdk.createPaymentElement({ layout: { type: 'accordion', radios: 'always', spacedAccordionItems: false }, terms: { card: 'never' } });
        payment.on('ready', function () {
          if (bcoPayment) bcoPayment.classList.remove('is-loading');
          brandedFormReady = true;
          updatePayButton();
        });
        payment.mount(bcoPayment);
        brandedElements.push(payment);

        return sdk.loadActions().then(function (result) {
          if (run !== brandedRun) return;
          if (result.type !== 'success') throw new Error(result.error && result.error.message);
          brandedActions = result.actions;
          updatePayButton();
          // The email goes to Stripe only when Pay is pressed: handing it over earlier makes
          // Stripe tick its own "save my info with Link" box, which then demands a phone number
          // and keeps Pay disabled with no visible reason.
        });
      })
      .catch(function (err) {
        if (run !== brandedRun) return;
        if (window.console) console.error('Branded checkout failed to start', err);
        showGrid("Couldn't start checkout. Pick a plan to try again.");
      });
  }

  function handleBrandedConfirm(result) {
    if (!result) return;
    if (result.type === 'error') {
      brandedPaying = false;
      updatePayButton();
      if (bcoPay) bcoPay.removeAttribute('aria-busy');
      showBrandedError((result.error && result.error.message) || "That payment didn't go through. Nothing was charged.");
      return;
    }
    // Paid without leaving the page (cards, Link, wallets): finish here. Methods that hand off to
    // another site come back to this page with ?session_id= instead (see resumeFromReturn).
    teardownBranded();
    verifySession();
  }

  if (bcoForm) {
    bcoForm.addEventListener('submit', function (evt) {
      evt.preventDefault();
      if (!brandedActions || brandedPaying) return;
      var email = bcoEmail ? bcoEmail.value.trim() : '';
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showBrandedError('Enter your email so we can send your activation key.');
        if (bcoEmail) bcoEmail.focus();
        return;
      }
      showBrandedError('');
      brandedPaying = true;
      updatePayButton();
      if (bcoPay) bcoPay.setAttribute('aria-busy', 'true');
      // Sales audit 2026-11-12: stop a second subscription before the card is charged. Any
      // failure of this check lets the payment go ahead (the Worker refunds a duplicate anyway).
      fetch(WORKER_URL + '/checkout/email-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email })
      })
        .then(function (r) { return r.ok ? r.json() : { ok: true }; })
        .catch(function () { return { ok: true }; })
        .then(function (check) {
          if (check && check.ok === false) {
            brandedPaying = false;
            updatePayButton();
            if (bcoPay) bcoPay.removeAttribute('aria-busy');
            showBrandedError(check.message || 'This email already has a Stock Shredder plan. Change it inside the app.');
            return;
          }
          return payBranded(email);
        });
    });
  }

  function payBranded(email) {
      return brandedActions.updateEmail(email).then(function (res) {
        if (res && res.type === 'error') {
          brandedPaying = false;
          updatePayButton();
          if (bcoPay) bcoPay.removeAttribute('aria-busy');
          showBrandedError((res.error && res.error.message) || 'Check your email address.');
          return;
        }
        return brandedActions.confirm({ redirect: 'if_required' }).then(handleBrandedConfirm);
      });
  }

  // Back from a payment method that finishes on its own site (Klarna, Cash App Pay, Amazon Pay) or
  // a bank check: Stripe returns here with ?session_id=. Confirm it the same way as an in-page payment.
  (function resumeFromReturn() {
    var returned = null;
    try {
      returned = new URLSearchParams(location.search).get('session_id');
    } catch (err) {
      returned = null;
    }
    if (!returned || !/^cs_(test|live)_/.test(returned)) return;
    try {
      var clean = new URL(location.href);
      clean.searchParams.delete('session_id');
      history.replaceState(null, '', clean.pathname + clean.search + '#pricing');
    } catch (err) {
      // fine, the id just stays in the address bar
    }
    sessionId = returned;
    grid.hidden = true;
    success.hidden = true;
    panel.hidden = false;
    if (frame) frame.hidden = true;
    var pricingSection = document.getElementById('pricing');
    if (pricingSection) pricingSection.scrollIntoView({ block: 'start' });
    verifySession();
  })();

  Array.prototype.forEach.call(document.querySelectorAll('[data-plan-button]'), function (btn) {
    btn.addEventListener('click', function () {
      startCheckout(btn.getAttribute('data-plan-button'));
    });
  });

  if (retryBtn) {
    retryBtn.addEventListener('click', function () {
      verifySession();
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      showGrid('');
    });
  }

  if (copyBtn && keyEl) {
    copyBtn.addEventListener('click', function () {
      var text = keyEl.textContent || '';
      if (!text || !navigator.clipboard || !navigator.clipboard.writeText) return;
      navigator.clipboard.writeText(text).then(function () {
        var original = copyBtn.textContent;
        copyBtn.textContent = 'Copied';
        setTimeout(function () {
          copyBtn.textContent = original;
        }, 1600);
      });
    });
  }

  // ---- SHRED launch trial v2 (docs/superpowers/specs/2026-10-26-shred-trial-design.md) --------

  function showTrialError(message) {
    if (!trialErrorEl) return;
    trialErrorEl.textContent = message || '';
    trialErrorEl.hidden = !message;
    if (message) trialErrorEl.focus();
  }

  // L4: same as showTrialError, but appends a REAL anchor to #pricing instead of plain text —
  // built with DOM nodes (never innerHTML) so the server-provided message can't inject markup.
  function showTrialErrorWithPricingLink(message) {
    if (!trialErrorEl) return;
    trialErrorEl.textContent = '';
    trialErrorEl.appendChild(document.createTextNode((message || "This trial couldn't be started.") + ' '));
    var link = document.createElement('a');
    // Translated pages carry <base href="/products/stock-shredder/">, so a bare '#pricing' opened
    // the English page and lost this message. Stay on this page (trial signups 2026-11-19).
    link.href = location.pathname + location.search + '#pricing';
    link.textContent = T('See plans');
    trialErrorEl.appendChild(link);
    trialErrorEl.hidden = false;
    trialErrorEl.focus();
  }

  function showTrialStatus(message) {
    if (!trialStatusEl) return;
    trialStatusEl.textContent = message || '';
  }

  // Asks the Worker whether a code is a real, currently-active offer before ever showing the
  // panel for it — a dead or typo'd ?code= just falls through to the ordinary pricing grid
  // (showPricingError, not the trial panel itself) rather than showing an empty/broken trial box.
  // §3: the real end date comes straight from the Worker's own endsOnText — this file never
  // computes it, just displays it.
  // `quiet` = the default SHRED offer shown to every visitor (no ?code= in the URL): if it's
  // switched off in the Worker, the box just stays hidden, with no error and no scroll.
  // Board #24 (2026-11-25): an ad visitor (?code=) on a phone sometimes landed on the world map
  // with the trial box 230px down or fully off screen: the smooth scroll ran 11,000px while
  // images above were still loading and pushing the box down (iPhone Safari has no scroll
  // anchoring). Jump straight there, then keep the box at the top for a few seconds while the
  // page settles, unless the visitor starts scrolling themselves.
  function landOnTrialBox() {
    var stopped = false;
    var until = Date.now() + 5000;
    function stop() { stopped = true; }
    ['touchstart', 'wheel', 'keydown', 'mousedown'].forEach(function (ev) {
      window.addEventListener(ev, stop, { once: true, passive: true });
    });
    function pin() {
      if (stopped || Date.now() > until || trialOffer.hidden) return;
      var top = trialOffer.getBoundingClientRect().top;
      if (Math.abs(top - 12) > 24) window.scrollTo({ top: window.pageYOffset + top - 12, behavior: 'instant' });
      setTimeout(pin, 250);
    }
    pin();
  }

  function checkOffer(code, quiet, attempt) {
    if (!trialOffer || !code) return;
    var isDefault = String(code).toUpperCase() === DEFAULT_OFFER_CODE;
    fetch(WORKER_URL + '/offer?code=' + encodeURIComponent(code))
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.valid) {
          // Trial signups 2026-11-19: a dead, typo'd or remembered-but-expired code used to hide
          // the free trial box completely. Forget it and fall back to the default SHRED offer, so
          // an old link still lands on the 100 free clips.
          try {
            sessionStorage.removeItem('ss-offer');
          } catch (err) {}
          if (!isDefault && Date.now() < DEFAULT_OFFER_ENDS) {
            if (!quiet) showPricingError(T("That code isn't active, but you can still get 100 free clips below."));
            checkOffer(DEFAULT_OFFER_CODE, true);
            return;
          }
          if (isDefault) {
            // The Worker itself says SHRED is off: only now hide the box shown up front.
            currentOfferCode = null;
            trialOffer.hidden = true;
            if (trialCodeJumpWrap) trialCodeJumpWrap.hidden = true;
            if (trialCodeInput && trialCodeInput.value.toUpperCase() === DEFAULT_OFFER_CODE) {
              trialCodeInput.value = '';
              showCodeStatus('', false);
            }
          }
          if (quiet) return;
          showPricingError((data && data.message) || "That code isn't active.");
          return;
        }
        currentOfferCode = data.code;
        try {
          if (!quiet) sessionStorage.setItem('ss-offer', data.code);
        } catch (err) {
          // Private browsing / storage disabled — the code still works for this one page view,
          // it just won't survive a reload without the query string.
        }
        Array.prototype.forEach.call(trialDateEls, function (el) {
          if (data.endsOnText) el.textContent = data.endsOnText;
        });
        trialOffer.hidden = false;
        if (trialCodeJumpWrap) trialCodeJumpWrap.hidden = false;
        if (quiet) return;
        codeApplied(data.code);
        landOnTrialBox();
      })
      .catch(function () {
        // A network hiccup (or a non-JSON error page) checking the code: try once more. The
        // default SHRED box stays up either way; /checkout itself reports a real problem.
        if (!attempt) setTimeout(function () { checkOffer(code, quiet, 1); }, 1500);
      });
  }

  (function initOfferFromUrl() {
    if (!trialOffer) return;
    var code = null;
    try {
      code = new URLSearchParams(window.location.search).get('code');
    } catch (err) {
      code = null;
    }
    // Only a ?code= typed into the link scrolls to the trial box. A code remembered from an
    // earlier page view in this tab (sessionStorage) still applies, but quietly, so coming back
    // to this page (home page buttons, the menu) opens at the top. Daniel 2026-11-18.
    var fromUrl = !!code;
    if (!code) {
      try {
        code = sessionStorage.getItem('ss-offer');
      } catch (err) {
        code = null;
      }
    }
    // Trial signups 2026-11-19: the default SHRED box shows right away instead of waiting on
    // the /offer call, so a slow or blocked request never hides the free trial (it used to leave
    // "Start with 100 free clips" jumping to paid plans only). /offer still runs and can hide it.
    if (Date.now() < DEFAULT_OFFER_ENDS) {
      currentOfferCode = DEFAULT_OFFER_CODE;
      trialOffer.hidden = false;
    }
    if (code) checkOffer(code, !fromUrl);
    else if (Date.now() < DEFAULT_OFFER_ENDS) checkOffer(DEFAULT_OFFER_CODE, true);
    if (fromUrl && trialCodeInput) trialCodeInput.value = String(code).trim().toUpperCase();
    // Daniel 2026-11-22: "autofill the code SHRED". The default offer fills the box and shows it
    // applied straight away (it already is); /offer can still take it back if SHRED is switched off.
    else if (trialCodeInput && currentOfferCode === DEFAULT_OFFER_CODE) codeApplied(DEFAULT_OFFER_CODE);
    if (trialCodeJumpWrap && !trialOffer.hidden) trialCodeJumpWrap.hidden = false;
  })();

  // Daniel 2026-11-22: the Meta ad says "with Code SHRED", so there's a box to type it. SHRED
  // already applies to every visitor; Apply asks the Worker's /offer (case-insensitive) and
  // confirms it. A dead or typo'd code says so and leaves the SHRED trial below as it is.
  var trialCodeForm = trialOffer ? trialOffer.querySelector('[data-trial-code-form]') : null;
  function showCodeStatus(message, ok) {
    if (!trialCodeStatus) return;
    trialCodeStatus.textContent = message || '';
    trialCodeStatus.hidden = !message;
    trialCodeStatus.classList.toggle('is-ok', !!ok);
  }
  function codeApplied(code) {
    if (trialCodeInput) trialCodeInput.value = code;
    showCodeStatus('✓ ' + T('Code {code} applied. Enter your email below to get your 100 free clips.', { code: code }), true);
  }
  if (trialCodeForm && trialCodeInput) {
    trialCodeForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = String(trialCodeInput.value || '').trim().toUpperCase();
      if (!code) {
        showCodeStatus(T('Type a code first.'), false);
        trialCodeInput.focus();
        return;
      }
      var applyBtn = trialCodeForm.querySelector('[data-trial-code-apply]');
      if (applyBtn) applyBtn.disabled = true;
      function done() {
        if (applyBtn) applyBtn.disabled = false;
      }
      fetch(WORKER_URL + '/offer?code=' + encodeURIComponent(code))
        .then(function (res) { return res.json(); })
        .then(function (data) {
          done();
          if (!data || !data.valid) {
            // Not a trial offer: maybe a Creator Partner's code. Keep the SHRED trial on the box
            // and remember the partner for checkout.
            fetch(WORKER_URL + '/partner/check?code=' + encodeURIComponent(code))
              .then(function (res) { return res.json(); })
              .then(function (p) {
                if (p && p.valid) {
                  rememberPartner(p.code);
                  codeApplied(p.code);
                  if (trialEmailInput) trialEmailInput.focus();
                } else {
                  showCodeStatus(T("That code isn't active, but you can still get 100 free clips below."), false);
                }
              })
              .catch(function () {
                showCodeStatus(T("That code isn't active, but you can still get 100 free clips below."), false);
              });
            return;
          }
          currentOfferCode = data.code;
          try {
            sessionStorage.setItem('ss-offer', data.code);
          } catch (err) {}
          Array.prototype.forEach.call(trialDateEls, function (el) {
            if (data.endsOnText) el.textContent = data.endsOnText;
          });
          trialOffer.hidden = false;
          codeApplied(data.code);
          if (trialEmailInput) trialEmailInput.focus();
        })
        .catch(function () {
          done();
          // Couldn't reach the Worker: SHRED is the default offer already on the box, so say it's
          // applied; /checkout itself still checks the code when the trial starts.
          if (code === DEFAULT_OFFER_CODE && currentOfferCode === DEFAULT_OFFER_CODE) {
            codeApplied(code);
            if (trialEmailInput) trialEmailInput.focus();
          } else {
            showCodeStatus(T("That code isn't active, but you can still get 100 free clips below."), false);
          }
        });
    });
  }

  // Hero "Have a code? Enter it here": jump to the trial box and put the cursor in the code box.
  var trialCodeJump = document.querySelector('[data-trial-code-jump]');
  if (trialCodeJump && trialCodeInput) {
    trialCodeJump.addEventListener('click', function (e) {
      if (!trialOffer || trialOffer.hidden) return; // plain link
      e.preventDefault();
      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      trialOffer.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      setTimeout(function () { trialCodeInput.focus({ preventScroll: true }); }, reduceMotion ? 0 : 450);
    });
  }

  // Starts a trial (setup-mode) Checkout Session for the entered email. Unlike startCheckout
  // above, this fetches the client secret ITSELF first (not via Stripe.js's own
  // fetchClientSecret callback) so a 409/429/network failure from the Worker can be shown right
  // in the trial box, with the panel never opening at all — fail fast, instead of Stripe's
  // embedded form opening and only then failing to mount.
  // Sales audit 2026-11-12: when the app opens this page from "Start SHRED" it adds ?claim= (a
  // random code only the app knows) and ?email=. The claim rides along on the trial checkout so
  // the app can pick up the key by itself, no copy and paste. The email just saves typing.
  var appParams = new URLSearchParams(window.location.search);
  var appClaim = /^[A-Za-z0-9_-]{24,80}$/.test(appParams.get('claim') || '') ? appParams.get('claim') : null;
  var appEmail = appParams.get('email') || '';
  if (trialEmailInput && appEmail && !trialEmailInput.value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(appEmail) && appEmail.length < 200) {
    trialEmailInput.value = appEmail;
  }

  function trialBody(email) {
    var body = { offer: currentOfferCode, email: email, touch: lastTouch(), partner: partnerCode() };
    if (appClaim) body.claim = appClaim;
    // Headline test (2026-12-05): which hero headline this browser saw (English page, inline script
    // by the h1). Same privacy rule as the touch: nothing for GPC/DNT browsers.
    var hero = heroVariant();
    if (hero) body.hero = hero;
    if (trialNameInput) {
      body.name = (trialNameInput.value || '').trim();
      body.noCard = true;
      if (phoneNoCard()) body.phone = true;
      if (phoneNoCard() && trialDeskAt) body.deskAt = trialDeskAt;
    }
    return body;
  }

  function startTrialCheckout(email) {
    if (!currentOfferCode || !frame || trialSubmitInFlight) return;
    trialSubmitInFlight = true;
    showTrialError('');
    showTrialStatus('Starting…');
    if (trialSubmitBtn) {
      trialSubmitBtn.disabled = true;
      trialSubmitBtn.setAttribute('aria-busy', 'true');
    }

    fetch(WORKER_URL + '/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(trialBody(email))
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { status: res.status, ok: res.ok, data: data };
        });
      })
      .then(function (result) {
        trialSubmitInFlight = false;
        if (trialSubmitBtn) {
          trialSubmitBtn.disabled = false;
          trialSubmitBtn.removeAttribute('aria-busy');
        }
        showTrialStatus('');
        // No-card trial: the Worker started it already and sent back the key. (A Worker without
        // the no-card code answers with a card Checkout below instead, so nothing breaks.)
        if (result.ok && result.data && result.data.noCard && (result.data.activationKey || result.data.emailSent)) {
          sessionId = result.data.sessionId || null;
          currentCheckoutIsTrial = true;
          trialForwardToken = result.data.forwardToken || null;
          trialGoCode = /^[A-Z0-9]{4}$/.test(result.data.goCode || '') ? result.data.goCode : null;
          trialBooked = result.data.booked && isFinite(result.data.booked.at) ? result.data.booked.at : null;
          showSuccess(result.data.activationKey || null, result.data.trial, result.data.firstName, trialEmailInput ? (trialEmailInput.value || '').trim() : '');
          var reduceMotionNc = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          if (success && success.scrollIntoView) success.scrollIntoView({ block: 'start', behavior: reduceMotionNc ? 'auto' : 'smooth' });
          return;
        }
        if (result.status === 400 && result.data && result.data.code === 'name' && trialNameInput) {
          step('trial-invalid-name');
          showTrialError(T('Enter your first name.'));
          trialNameInput.focus();
          return;
        }
        if (!result.ok || !result.data || !result.data.clientSecret || !result.data.sessionId) {
          var data = result.data || {};
          step(result.status === 409 && data.code === 'not_eligible' ? 'trial-not-eligible' : result.status === 429 ? 'trial-rate-limited' : 'trial-error');
          if (result.status === 409 && data.code === 'not_eligible') {
            // L4: the Worker's own not_eligible message already ends with "Pick a plan below
            // instead." (see trials.ts's TRIAL_NOT_ELIGIBLE_MESSAGE) — appending another, nearly
            // identical "See plans below instead." on top just repeated the same instruction
            // twice in one sentence. Link "See plans" to #pricing for real instead, matching the
            // spec's own error-mapping note (§5.4 step 5 / §7 item 3).
            showTrialErrorWithPricingLink(T(data.error || "This email can't start a SHRED trial."));
          } else if (result.status === 502 && data.code === 'email_failed') {
            // The trial exists but its key email didn't go out; trying again re-sends it.
            showTrialError(T("Your trial is set up, but we couldn't send the email with your key. Try again in a minute and we'll resend it."));
          } else if (result.status === 409) {
            showTrialError(data.error || "This trial couldn't be started.");
          } else if (result.status === 429) {
            showTrialError(data.code === 'network_cap' ? T('Too many new trials from this network today. Try again tomorrow.') : data.error || 'Too many attempts. Try again in an hour.');
          } else if (result.status === 400 && data.code === 'disposable') {
            showTrialError(T("Use your everyday email. We send your activation key there, and throwaway inboxes can't start a trial."));
          } else if (result.status === 400 && data.error) {
            // A plain refusal of what was typed (e.g. not a real email address) reads fine as is.
            showTrialError(data.error);
          } else {
            // Server trouble (5xx, or a broken reply): never show the server's own wording, which
            // is written for logs, not customers (audit 2026-11-06).
            showTrialError("Couldn't start your trial. Nothing was charged. Please try again in a minute.");
          }
          return;
        }
        // Teardown first — a stray double-click (or a resend-link submit racing a fresh trial
        // start) must never leave two embedded Checkout instances mounted at once.
        teardownCheckout();
        step('trial-card-step');
        sessionId = result.data.sessionId;
        currentCheckoutIsTrial = true;
        var clientSecret = result.data.clientSecret;

        grid.hidden = true;
        success.hidden = true;
        // L2: the trial box's own email form has nothing left to do once its Checkout form is
        // open — leaving it visible duplicated the "$0 today" messaging right above Stripe's own
        // card-saving form and let someone submit a second trial start mid-flight.
        if (trialOffer) trialOffer.hidden = true;
        panel.hidden = false;
        panel.focus();
        // L2: this is a card SAVE, not a charge — "Loading secure checkout…" (shared with the
        // paid flow) reads like a purchase is about to happen.
        showStatus('Saving your card…', false);
        frame.classList.add('is-loading');
        var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        panel.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });

        initEmbedded({
            // Already have the real clientSecret from the pre-flight call above — nothing left
            // to fetch, so this just hands it straight back.
            fetchClientSecret: function () {
              return Promise.resolve(clientSecret);
            },
            onComplete: function () {
              verifySession();
            }
          })
          .then(function (checkout) {
            if (panel.hidden) {
              checkout.destroy();
              return;
            }
            embeddedCheckout = checkout;
            frame.classList.remove('is-loading');
            showStatus('', false);
            checkout.mount(frame);
          })
          .catch(function () {
            showGrid("Couldn't start checkout. Try again.");
          });
      })
      .catch(function () {
        trialSubmitInFlight = false;
        if (trialSubmitBtn) {
          trialSubmitBtn.disabled = false;
          trialSubmitBtn.removeAttribute('aria-busy');
        }
        showTrialStatus('');
        step('trial-error');
        showTrialError("Couldn't reach us. Nothing was charged. Try again.");
      });
  }

  if (trialForm && trialEmailInput) {
    trialForm.addEventListener('submit', function (evt) {
      evt.preventDefault();
      if (trialSubmitInFlight) return;
      var email = (trialEmailInput.value || '').trim();
      // On a phone the main button only emails the link to their computer, where they type the
      // name, so the name is only needed when the trial really starts here.
      var phoneSend = phoneSendsToComputer() && !trialForm.hasAttribute('data-start-now');
      if (trialNameInput && !phoneSend && !(trialNameInput.value || '').trim()) {
        step('trial-invalid-name');
        showTrialError(T('Enter your first name.'));
        trialNameInput.focus();
        return;
      }
      if (!email) {
        step('trial-invalid-email');
        showTrialError('Enter your email to start the trial.');
        trialEmailInput.focus();
        return;
      }
      // Catch an obvious typo here instead of a round trip (the server still checks properly).
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        step('trial-invalid-email');
        showTrialError('Check your email address. It should look like name@example.com.');
        trialEmailInput.focus();
        return;
      }
      // Sales audit 2026-11-12: the 7 days start when the card is saved, and a phone can't run the
      // app. On phones the main button sends the link to their computer instead, so the clock
      // starts where they'll use it. "Start now anyway" (data-trial-start-now) skips this. If the
      // send fails for any reason (older server, network), fall back to starting the trial.
      step('trial-submit');
      if (phoneSendsToComputer() && !trialForm.hasAttribute('data-start-now')) {
        sendTrialToComputer(email);
        return;
      }
      startTrialCheckout(email);
    });
  }

  function sendTrialToComputer(email) {
    trialSubmitInFlight = true;
    if (trialSubmitBtn) { trialSubmitBtn.disabled = true; trialSubmitBtn.setAttribute('aria-busy', 'true'); }
    showTrialError('');
    showTrialStatus('Sending\u2026');
    fetch(WORKER_URL + '/trial/send-to-computer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email })
    })
      .then(function (res) {
        trialSubmitInFlight = false;
        if (trialSubmitBtn) { trialSubmitBtn.disabled = false; trialSubmitBtn.removeAttribute('aria-busy'); }
        if (res.ok) {
          step('phone-send');
          showTrialStatus('Sent. Open it on your computer to get your 100 free clips. Your 7 days start there.');
          return;
        }
        // Trial signups 2026-11-19: only a missing route (older server) falls back to starting the
        // trial here. Anything else used to start the card step on the phone silently, which is
        // exactly what this button exists to avoid. Say what happened instead.
        if (res.status === 404) {
          showTrialStatus('');
          startTrialCheckout(email);
          return;
        }
        return res.json().catch(function () { return {}; }).then(function (data) {
          showTrialStatus('');
          step(res.status === 429 ? 'trial-rate-limited' : 'trial-error');
          showTrialError(res.status === 429 ? T('Too many attempts. Try again in an hour.') : res.status === 400 ? T('Check your email address. It should look like name@example.com.') : T("Couldn't send it. Tap Start now anyway to start here."));
        });
      })
      .catch(function () {
        // Network failure: the email never went, so starting the trial right here is still better
        // than a dead end (the person can still tap it on their computer later).
        trialSubmitInFlight = false;
        if (trialSubmitBtn) { trialSubmitBtn.disabled = false; trialSubmitBtn.removeAttribute('aria-busy'); }
        showTrialStatus('');
        startTrialCheckout(email);
      });
  }

  // Board #15: on a phone with the no-card trial, first name + email (Daniel 11-25: greet by name), and a line saying what happens next.
  (function phoneNoCardMode() {
    if (!trialForm || !phoneNoCard()) return;
    var note = document.querySelector('[data-trial-phone-note]');
    if (note) {
      note.textContent = T("On your phone? Pick when you'll be at your computer. Your 7 days start there, and we'll email you a one-tap sign-in right on time.");
      note.hidden = false;
      // Right under the button, where it's read before tapping. The own-footage line (Daniel
      // 2026-12-05) keeps the spot directly under the button, so this goes just after it.
      var safeLine = trialForm.nextElementSibling && trialForm.nextElementSibling.classList.contains('trial-offer-safe') ? trialForm.nextElementSibling : trialForm;
      safeLine.parentNode.insertBefore(note, safeLine.nextSibling);
    }
    // Daniel 2026-11-26 ("fastest easiest way to capture these trial leads"): on phones the box is
    // just name, email and the button. The ad link already carries the code, so the code field
    // only shows its "applied" line, and "How did you hear" waits for the "You're in" screen
    // (showHeardQuestion asks there when it wasn't answered here).
    if (preHeardBox) preHeardBox.hidden = true;
    if (trialSubmitBtn) addFormDeskPicker(trialSubmitBtn);
    var codeFromLink = /[?&]code=[^&]+/i.test(location.search);
    var codeForm = trialOffer ? trialOffer.querySelector('[data-trial-code-form]') : null;
    if (codeForm && codeFromLink) {
      Array.prototype.forEach.call(codeForm.querySelectorAll('.trial-code-label, .trial-code-row'), function (el) { el.hidden = true; });
    }
  })();

  // Phones: relabel the trial button and offer the plain trial as a small link.
  (function phoneTrialMode() {
    if (!trialForm || !phoneSendsToComputer()) return;
    if (trialSubmitBtn) trialSubmitBtn.textContent = 'Send it to my computer';
    // Sending the link needs only the email; the name field comes back for "Start now anyway".
    if (trialNameInput) trialNameInput.hidden = true;
    var nowLink = document.querySelector('[data-trial-start-now]');
    if (!nowLink) return;
    nowLink.hidden = false;
    nowLink.addEventListener('click', function () {
      trialForm.setAttribute('data-start-now', '');
      if (trialNameInput) trialNameInput.hidden = false;
      if (trialSubmitBtn) trialSubmitBtn.textContent = 'Start free trial';
      nowLink.hidden = true;
      if (trialNameInput && !trialNameInput.value) trialNameInput.focus();
      else if (trialEmailInput) trialEmailInput.focus();
    });
  })();

  // "Already started a trial? Email me my plan link" — a small second form, posting to
  // /trial/resend-link. Always the same on-screen acknowledgement regardless of whether the
  // email matched anything (the Worker itself never leaks that either — see its own comment).
  if (trialResendToggle && trialResendForm) {
    trialResendToggle.addEventListener('click', function () {
      var hidden = trialResendForm.hidden;
      trialResendForm.hidden = !hidden;
      trialResendToggle.setAttribute('aria-expanded', hidden ? 'true' : 'false');
      if (hidden && trialResendEmailInput) trialResendEmailInput.focus();
    });
  }

  if (trialResendForm && trialResendEmailInput) {
    trialResendForm.addEventListener('submit', function (evt) {
      evt.preventDefault();
      if (trialResendInFlight) return;
      var email = (trialResendEmailInput.value || '').trim();
      if (!email) {
        if (trialResendStatusEl) trialResendStatusEl.textContent = 'Enter your email first.';
        trialResendEmailInput.focus();
        return;
      }
      trialResendInFlight = true;
      if (trialResendSubmitBtn) {
        trialResendSubmitBtn.disabled = true;
        trialResendSubmitBtn.setAttribute('aria-busy', 'true');
      }
      if (trialResendStatusEl) trialResendStatusEl.textContent = 'Sending…';
      fetch(WORKER_URL + '/trial/resend-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email })
      })
        .then(function (res) {
          return res.json();
        })
        .then(function (data) {
          if (trialResendStatusEl) {
            trialResendStatusEl.textContent = (data && data.message) || "If that email has a SHRED trial, we've sent its link.";
          }
        })
        .catch(function () {
          if (trialResendStatusEl) trialResendStatusEl.textContent = "Couldn't reach us. Try again.";
        })
        .then(function () {
          trialResendInFlight = false;
          if (trialResendSubmitBtn) {
            trialResendSubmitBtn.disabled = false;
            trialResendSubmitBtn.removeAttribute('aria-busy');
          }
        });
    });
  }

  // Trial signups 2026-11-19: page steps for the funnel (ss-funnel.js dwEvent). Clicks are caught
  // on the document so the hero, the sticky bar and every download button count, in all 7 languages.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a, button') : null;
    if (!a) return;
    if (a.matches('[data-trial-jump], .ss-sticky .pill')) step('cta-trial');
    else if (a.matches('#download-mac, #download-success[href*=".dmg"], [data-download="mac"]') || /\.dmg(\?|$)/.test(a.getAttribute('href') || '')) step('download-mac');
    else if (a.matches('#download-win, [data-download="windows"]') || /apps\.microsoft\.com/.test(a.getAttribute('href') || '')) step('download-win');
  }, true);
  if (trialOffer && 'IntersectionObserver' in window) {
    var seenObs = new IntersectionObserver(function (entries) {
      if (entries.some(function (en) { return en.isIntersecting; }) && !trialOffer.hidden) {
        step('trial-box-seen');
        seenObs.disconnect();
      }
    }, { threshold: 0.4 });
    seenObs.observe(trialOffer);
  }
})();
