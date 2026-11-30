// Handoff page: the viewer's own date and time on every app screen. The pictures and videos have empty spots
// where the app shows a date or clock; this draws live text over them in the app's own type, in the page's
// language and the viewer's time zone. Nothing shows until it runs, so a wrong time never flashes, and the
// text sits in its own layer, so it can't move the page. Each layer is an SVG in its picture's own pixels, so
// it scales exactly with the picture and small text never jumps to a whole screen pixel, off its line.
// SPEC: for each screen, its pixel size and its texts. x/y = left (or right/centre, see a) and middle of the
// text, s = size, l = letter spacing, c = colour, f = font, b = weight, u = capitals, m = widest it may be
// (longer text is squeezed to fit), on = seconds of the video it shows for.
(function () {
  var SPEC = {"green":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"rgba(7,19,10,.86)","a":"r","u":1},
    {"t":"{mdy} / {hm}","x":681,"y":377.0,"s":14,"l":1.4,"c":"rgba(7,19,10,.86)","u":1}]},"amber":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"rgba(18,13,4,.86)","a":"r","u":1},
    {"t":"{mdy} / {hm}","x":691,"y":356.0,"s":14,"l":1.4,"c":"rgba(18,13,4,.86)","u":1}]},"red":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#F3EEE3","a":"r","u":1},
    {"t":"{mdy} / {hm}","x":665,"y":365.5,"s":14,"l":1.4,"c":"#F3EEE3","u":1}]},"grey":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"rgba(236,230,216,.86)","a":"r","u":1},
    {"t":"{mdy} / {hm}","x":685,"y":513.5,"s":14,"l":1.4,"c":"rgba(236,230,216,.86)","u":1}]},"run":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#938D80","a":"r","u":1}]},"modes":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#938D80","a":"r","u":1},
    {"t":"{iso}","x":754.5,"y":744.5,"s":12,"l":0.72,"c":"#938D80"}]},"history":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#938D80","a":"r","u":1},
    {"t":"{md} / {hm-6}","x":63.5,"y":367.0,"s":12,"l":0.87,"c":"#ECE6D8","u":1},
    {"t":"{hm-6}","x":1026.5,"y":617.5,"s":12,"l":0.72,"c":"#938D80","u":1,"m":62},
    {"t":"{hm}","x":1026.5,"y":651.5,"s":12,"l":0.72,"c":"#938D80","u":1,"m":62},
    {"t":"{iso}","x":1092.4,"y":446.0,"s":11,"l":0.6,"c":"#938D80"},
    {"t":"{iso}","x":1092.4,"y":540.0,"s":11,"l":0.6,"c":"#938D80"}]},"share":{"w":720,"h":1016,"i":[{"t":"{md+7}, {hm}.","x":346.5,"y":687.0,"s":16,"l":1.6,"c":"#938D80","u":1,"m":230},
    {"t":"{md+7}, {hm} \u00b7 0 VIEWS","x":80.6,"y":973.0,"s":16,"l":1.12,"c":"#938D80","u":1,"m":290}]},"page":{"w":780,"h":1624,"i":[{"t":"{hm}","x":390,"y":656.0,"s":40,"l":0,"c":"#ECE6D8","f":"sm","b":700,"u":1,"m":330},
    {"t":"{mdy}","x":390,"y":708.5,"s":28,"l":0,"c":"#938D80","f":"sm","b":600,"m":330},
    {"t":"Verified at {hm}, {mdy}. This is a record,","x":60.8,"y":1149,"s":28,"l":0,"c":"#938D80","f":"sf","b":400,"m":664},
    {"t":"{hm}, {mdy}","x":159,"y":1541.0,"s":24,"l":0,"c":"#938D80","f":"sf","b":600,"m":560}]},"copied":{"w":2000,"h":672,"i":[{"t":"{hm-6} (SAFE). SAME CLIPS, SAME SIZES, SAME DATES.","x":606,"y":547.0,"s":19.6,"l":1.9,"c":"#ECE6D8","f":"ar","b":700,"u":1,"m":900}]},"format":{"w":2000,"h":672,"i":[{"t":"{mdy} / {hm}","x":945,"y":518.0,"s":19.5,"l":1.95,"c":"rgba(7,19,10,.86)","u":1}]},"ph-run":{"w":900,"h":1956,"i":[{"t":"{st}","x":161.5,"y":72.5,"s":38,"l":0,"c":"#fff","f":"sf","b":600,"a":"c"},
    {"t":"{hms}","x":277.6,"y":1412.5,"s":24.6,"l":3.13,"c":"rgba(232,226,212,.66)","u":1}]},"ph-safe":{"w":900,"h":1956,"i":[{"t":"{st}","x":161.5,"y":72.5,"s":38,"l":0,"c":"#000","f":"sf","b":600,"a":"c"},
    {"t":"{hm}","x":578.5,"y":1107.0,"s":24.6,"l":3.58,"c":"rgba(7,19,10,.86)","u":1,"m":300},
    {"t":"LAST UPDATED {hms}","x":450,"y":1707.0,"s":24.6,"l":3.13,"c":"rgba(7,19,10,.86)","u":1,"a":"c"}]},"mac-run":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#938D80","a":"r","u":1}]},"mac-safe":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"rgba(7,19,10,.86)","a":"r","u":1},
    {"t":"{mdy} / {hm}","x":682,"y":437.0,"s":14,"l":1.4,"c":"rgba(7,19,10,.86)","u":1}]},"lock":{"w":600,"h":1304,"i":[{"t":"{wd}","x":300,"y":158,"s":31,"l":0,"c":"rgba(255,255,255,.92)","f":"sf","b":600,"a":"c"},
    {"t":"{st}","x":300,"y":254,"s":160,"l":-2,"c":"rgba(255,255,255,.86)","f":"sf","b":600,"a":"c"}]},"found":{"w":1440,"h":900,"i":[{"t":"{hm}","x":1332,"y":31.5,"s":12,"l":0.72,"c":"#938D80","a":"r","u":1},
    {"t":"{md}","x":1392,"y":672.5,"s":12,"l":1.2,"c":"#938D80","u":1,"a":"r","on":[[0,0.97],[6.1,9]]},
    {"t":"{hm}","x":282.5,"y":112.5,"s":12,"l":0.72,"c":"#E8E2D4","u":1,"on":[[1.1,6.05]]}]}};
  var FONT = {
    m: "'JetBrains Mono', ui-monospace, Menlo, monospace",
    ar: "'Archivo', 'Helvetica Neue', Arial, sans-serif",
    sf: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    sm: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
  };
  // height of each font's capitals, as a share of its size (text is placed by the middle of its capitals)
  var CAP = { m: 0.73, ar: 0.686, sf: 0.705, sm: 0.73 };
  var NS = 'http://www.w3.org/2000/svg';
  // the copy loop, in seconds: copying until RUN, green by SAFE, starts to go back at BACK, ends at END
  var RUN = 529 / 60, SAFE = 547 / 60, BACK = 651 / 60, END = 677 / 60;
  var els = [].slice.call(document.querySelectorAll('[data-hf-live]'));
  if (!els.length || !window.Intl) return;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // the page's language, in the viewer's own version of it when they match (English in London: 17:33)
  var lang = document.documentElement.lang || 'en', loc = lang;
  [].concat(navigator.languages || navigator.language || []).some(function (n) {
    if (String(n).split('-')[0].toLowerCase() !== lang.split('-')[0].toLowerCase()) return false;
    loc = n; return true;
  });
  function make(l) {
    function f(o) { return new Intl.DateTimeFormat(l, o); }
    return {
      hm: f({ hour: 'numeric', minute: '2-digit' }),
      hms: f({ hour: 'numeric', minute: '2-digit', second: '2-digit' }),
      md: f({ month: 'short', day: 'numeric' }),
      mdy: f({ month: 'short', day: 'numeric', year: 'numeric' }),
      wd: f({ weekday: 'short', month: 'short', day: 'numeric' })
    };
  }
  var F;
  try { F = make(loc); } catch (e) { loc = 'en'; F = make(loc); }
  // 24-hour clocks show 01:09, not 1:09 (Japanese doesn't add the zero)
  if (F.hm.resolvedOptions().hour12 === false && !/^ja/i.test(loc)) {
    F.hm = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit' });
    F.hms = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function plain(k) { return function (d) { return F[k].format(d); }; }
  var P = {
    hm: plain('hm'), hms: plain('hms'), md: plain('md'), mdy: plain('mdy'),
    wd: function (d) { return F.wd.format(d).replace(/^([^,\d]{2,5}),/, '$1'); },
    iso: function (d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); },
    // an iPhone's status bar and lock screen show the time without AM or PM
    st: function (d) {
      return F.hm.formatToParts(d).filter(function (p) { return p.type !== 'dayPeriod'; })
        .map(function (p) { return p.value; }).join('').trim();
    }
  };
  function text(tpl, now, caps) {
    var s = tpl.replace(/\{([a-z]+)([+-]\d+)?\}/g, function (_, k, off) {
      var d = new Date(now);
      if (off && k === 'hm') d.setMinutes(d.getMinutes() + Number(off));
      else if (off) d.setDate(d.getDate() + Number(off));
      return P[k](d).replace(/[  ]/g, ' ').replace(/\b([ap])\. ?m\./i, '$1m');
    });
    return caps ? s.toLocaleUpperCase(loc) : s;
  }

  var layers = [], items = [];
  els.forEach(function (el) {
    el.getAttribute('data-hf-live').split('|').forEach(function (key) {
      var sp = SPEC[key]; if (!sp) return;
      var box = document.createElementNS(NS, 'svg');
      box.setAttribute('class', 'hf-live');
      box.setAttribute('viewBox', '0 0 ' + sp.w + ' ' + sp.h);
      box.setAttribute('focusable', 'false');
      box.setAttribute('aria-hidden', 'true');
      var st = el.getAttribute('data-hf-state-media'); // step 04: shows and fades with its own result picture
      if (st) {
        box.setAttribute('data-hf-state-media', st);
        if (el.classList.contains('is-on')) box.classList.add('is-on');
      }
      (el.parentNode.tagName === 'PICTURE' ? el.parentNode : el).insertAdjacentElement('afterend', box);
      var video = el.tagName === 'VIDEO';
      var L = { el: el, box: box, its: [], o: -1, seen: true,
        kind: video && /-safe$/.test(key) ? 'safe' : video && /-run$/.test(key) ? 'run' : 'all' };
      sp.i.forEach(function (it) {
        var s = document.createElementNS(NS, 'text'), f = it.f || 'm', end = it.a === 'r' ? it.l : it.a === 'c' ? it.l / 2 : 0;
        s.setAttribute('x', it.x + end); // the last letter's spacing doesn't count towards the edge or the middle
        s.setAttribute('y', it.y + it.s * CAP[f] / 2);
        s.setAttribute('text-anchor', it.a === 'r' ? 'end' : it.a === 'c' ? 'middle' : 'start');
        s.style.fill = it.c;
        s.style.fontFamily = FONT[f];
        s.style.fontSize = it.s + 'px';
        s.style.fontWeight = it.b || 500;
        s.style.letterSpacing = it.l + 'px';
        box.appendChild(s);
        var o = { L: L, it: it, s: s, v: null, o: -1 };
        L.its.push(o); items.push(o);
      });
      layers.push(L);
    });
  });
  if (!layers.length) return;

  // squeeze a text that is longer than its space (some languages' dates)
  function fit(o) {
    if (!o.it.m) return;
    o.s.removeAttribute('textLength');
    o.s.removeAttribute('lengthAdjust');
    var w = 0; try { w = o.s.getComputedTextLength(); } catch (e) {}
    if (w > o.it.m) { o.s.setAttribute('textLength', o.it.m); o.s.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
  }
  // put each layer exactly over its picture (or the canvas drawn over it), fractions of a pixel included
  function place(L) {
    var el = L.el, st = L.box.style, c = [].filter.call(el.parentNode.children, function (n) { return n.tagName === 'CANVAS'; })[0] || el;
    if (!el.offsetWidth) return;
    var p = el.offsetParent || document.body, a = c.getBoundingClientRect(), b = p.getBoundingClientRect(), cs = getComputedStyle(el);
    var z = b.width / (p.offsetWidth || 1) || 1; // a parent that is scaled while it comes out
    st.left = (a.left - b.left) / z - p.clientLeft + 'px';
    st.top = (a.top - b.top) / z - p.clientTop + 'px';
    st.width = a.width / z + 'px';
    st.height = a.height / z + 'px';
    st.borderRadius = cs.borderRadius;
    var y = parseFloat(cs.objectPosition.split(' ')[1]);
    L.box.setAttribute('preserveAspectRatio', c !== el ? 'none' : 'xMidY' + (y === 0 ? 'Min' : y === 100 ? 'Max' : 'Mid') + ' slice');
    L.its.forEach(fit);
  }
  function placeAll() { layers.forEach(place); }
  function tick() {
    if (document.hidden) return;
    placeAll(); // also catches a canvas that was added, or a layout that settled, since the last second
    var now = Date.now();
    items.forEach(function (o) {
      var v = text(o.it.t, now, o.it.u);
      if (v === o.v) return;
      // reduced motion: the seconds don't tick, they catch up once a minute
      if (reduce && o.v !== null && o.it.t.indexOf('{hms}') > -1 && new Date(now).getSeconds() !== 0) return;
      o.v = v; o.s.textContent = v; fit(o);
    });
  }

  // which video a layer follows: the combined file (phones, team section), the hero's Mac, or its own
  function clockOf(L) {
    var duo = L.el.closest('[data-hf-duo]'), g = L.el.closest('[data-hf-atlas]');
    if (duo) return (window.__hfAtlasRun && window.__hfAtlasRun.src) || duo.querySelector('[data-hf-sync="mac"]');
    if (g) return [].filter.call(g.children, function (c) { return c.tagName === 'VIDEO'; })[0] || null;
    return L.el;
  }
  function ease(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function green(t) {
    return t < RUN ? 0 : t < SAFE ? ease((t - RUN) / (SAFE - RUN)) : t < BACK ? 1 : 1 - ease((t - BACK) / (END - BACK));
  }
  var moving = layers.filter(function (L) { return L.kind !== 'all' || L.its.some(function (o) { return o.it.on; }); });
  var raf = 0;
  function follow() {
    raf = 0;
    var any = false;
    moving.forEach(function (L) {
      if (!L.seen) return;
      any = true;
      var v = clockOf(L), t = v && v.readyState >= 1 ? v.currentTime : 0;
      if (L.kind !== 'all') {
        var g = reduce || L.el.closest('.is-still') ? 1 : green(t);
        var o = Math.round((L.kind === 'safe' ? g : 1 - g) * 50) / 50;
        if (o !== L.o) { L.o = o; L.box.style.opacity = o; }
      }
      L.its.forEach(function (x) {
        if (!x.it.on) return;
        var on = x.it.on.some(function (r) { return t >= r[0] && t < r[1]; }) ? 1 : 0;
        if (on !== x.o) { x.o = on; x.s.style.opacity = on; }
      });
    });
    if (any && !document.hidden && !reduce) raf = requestAnimationFrame(follow);
  }
  function wake() { if (!raf) raf = requestAnimationFrame(follow); }

  tick(); follow();
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { moving.forEach(function (L) { if (L.el === e.target) L.seen = e.isIntersecting; }); });
      wake();
    }, { rootMargin: '200px 0px' });
    moving.forEach(function (L) { io.observe(L.el); });
  }
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(placeAll);
    els.forEach(function (el) { ro.observe(el); });
  }
  window.addEventListener('resize', placeAll);
  window.addEventListener('load', placeAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeAll);
  document.addEventListener('visibilitychange', function () { tick(); wake(); });
  setInterval(tick, 1000);
})();
