// Set Control page analytics hooks. Same shape and rules as hf-analytics.js (Handoff): cookie-free, no ids,
// nothing about the visitor. Page visits and referral source are ALREADY counted by ss-funnel.js and
// meta-pixel.js on this page, so there is no page-view event here (no double counting).
//
// OFF until the server side exists: DEADWORK HQ does not accept these names yet. To switch on, deploy a /sc
// route that accepts them (a copy of loadoutAnalytics.ts with these names), then set ENABLED = true.
// window.scEvents lists what would have been sent.
//
// Events (each at most once per page load):
//   setcontrol_section_view     a main section came into view, with sec=<name> (mobile ecosystem = sec "ecosystem")
//   setcontrol_cta_click        a "Get early access" / "Try the demo" link, with where=<...>
//   setcontrol_demo_start       first tap inside the demonstration
//   setcontrol_demo_complete    every made-up person confirmed an update in the demonstration
//   setcontrol_tour_step        an interface tour step opened by a person, with step=<name>
//   setcontrol_form_start       first focus in a signup field
//   setcontrol_signup           a signup the server really saved (from notify.js), with f=<form>
// Signup conversion rate = setcontrol_signup divided by the page visits ss-funnel already counts.
(function () {
  try {
    var ENABLED = false;
    var ENDPOINT = 'https://deadwork-hq.stockshredder.workers.dev/sc';
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) ENABLED = false;
    if (navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') ENABLED = false;
    try { if (localStorage.getItem('dw-internal') === '1') ENABLED = false; } catch (e) {}

    var q = new URLSearchParams(location.search);
    var tag = (q.get('ref') || q.get('utm_source') || q.get('src') || '').slice(0, 40);
    var campaign = (q.get('utm_campaign') || q.get('campaign') || '').slice(0, 60);
    var refHost = '';
    try { if (document.referrer) refHost = new URL(document.referrer).hostname.slice(0, 100); } catch (e) {}

    var fired = {};
    var log = window.scEvents = [];
    function send(name, extra, onceKey) {
      var key = onceKey || name;
      if (fired[key]) return;
      fired[key] = 1;
      var body = { e: name, d: window.innerWidth < 768 ? 'mobile' : 'desktop', s: tag, c: campaign, r: refHost };
      if (extra) for (var k in extra) body[k] = extra[k];
      log.push(body);
      if (!ENABLED) return;
      var text = JSON.stringify(body);
      try {
        if (navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, new Blob([text], { type: 'text/plain' }));
        else fetch(ENDPOINT, { method: 'POST', body: text, keepalive: true, mode: 'no-cors' });
      } catch (e) {}
    }
    var on = function (type, fn) { document.addEventListener(type, function (ev) { fn(ev.detail || {}); }); };
    on('sc:section', function (d) { send('setcontrol_section_view', { sec: d.sec }, 'sec:' + d.sec); });
    on('sc:cta', function (d) { send('setcontrol_cta_click', { where: d.where }, 'cta:' + d.where); });
    on('sc:demo-start', function () { send('setcontrol_demo_start'); });
    on('sc:demo-complete', function () { send('setcontrol_demo_complete'); });
    on('sc:tour', function (d) { send('setcontrol_tour_step', { step: d.step }, 'step:' + d.step); });
    on('sc:form-start', function () { send('setcontrol_form_start'); });
    on('dw:notify-success', function (d) { if (d.product === 'set-control') send('setcontrol_signup', { f: d.form || 'page' }, 'signup:' + d.form); });
  } catch (e) {}
})();
