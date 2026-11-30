// Handoff product page: the hero's Mac, iPhone and Watch loops in sync, and the six-step tour.
// No dependencies. Everything degrades to posters/stills: with reduced motion nothing plays by itself
// and the tour doesn't advance on its own; without JS the first step shows and the rest stay hidden.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;
  function play(v) { if (!v || reduce) return; try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
  function pause(v) { if (v) try { v.pause(); } catch (e) {} }
  // When the browser is busy it can hand over several updates at once, oldest first. Only the last one is true now:
  // acting on the first could leave a video paused while it is on screen.
  function newest(es) { return es[es.length - 1]; }
  // tell hf-analytics.js (if present) about a moment, without it knowing about the markup
  function emit(name, detail) { try { document.dispatchEvent(new CustomEvent('hf:' + name, { detail: detail || {} })); } catch (e) {} }

  // ---- hero: the Mac, iPhone and Watch loops of the same sample card; the phone and Watch follow the Mac's clock ----
  (function () {
    var duo = document.querySelector('[data-hf-duo]'); if (!duo) return;
    var mac = duo.querySelector('[data-hf-sync="mac"]');
    var followers = [].slice.call(duo.querySelectorAll('[data-hf-sync]')).filter(function (v) { return v !== mac; });
    if (!mac) return;

    // The iPhone and Watch come out once the copy is playing and go back in just before the loop restarts,
    // the same rise-and-fade the sections lower on the page use. Off with reduced motion (CSS), and the class
    // is only added once JS runs, so without JS everything simply shows.
    function choreograph(clock) {
      if (reduce) return;
      duo.classList.add('is-choreo'); window.__hfChoreo = true;
      var since = Date.now(), ever = false;
      return setInterval(function () {
        var now = clock.currentTime, dur = clock.duration || 0, out;
        if (!clock.paused && now > 0.05) ever = true;
        if (!ever) out = Date.now() - since > 2500;       // never started (autoplay blocked, low power): just show them
        else if (clock.paused || !dur) out = true;        // paused off screen: leave them out
        else out = now > 0.15 && now < dur - 1.3;         // out while it copies, back in just before the loop restarts
        duo.classList.toggle('is-out', out);
      }, 80);
    }

    // Phones: one video holds all three screens (Mac, iPhone, Watch tiled), drawn into a canvas over each
    // device every frame. One file to download and one clock, so the three can never drift apart; WebKit on
    // iPhone could not keep three separate videos in step. Desktop keeps the three sharper files below.
    var atlasSrc = (mac.getAttribute('data-src-1k') || '').replace(/mac-1080-v12\.mp4/, 'hero-phone-atlas-v2.mp4');
    if (window.matchMedia && window.matchMedia('(max-width: 699px)').matches && atlasSrc.indexOf('hero-phone-atlas') > -1) {
      var screens = [mac].concat(followers);
      if (reduce) { screens.forEach(function (v) { if (v.getAttribute('data-poster-still')) v.setAttribute('poster', v.getAttribute('data-poster-still')); }); return; }
      // where each screen sits in the combined video (pixels)
      var MAP = { mac: [0, 0, 960, 600], phone: [0, 600, 480, 1044], watch: [480, 600, 396, 484] };
      // the inline script in the page normally starts this already (window.__hfAtlasRun); otherwise do it here
      var run = window.__hfAtlasRun, src;
      if (run) {
        src = run.src;
        window.addEventListener('resize', run.place);
        if ('ResizeObserver' in window) { var ro0 = new ResizeObserver(run.place); screens.forEach(function (v) { ro0.observe(v); }); }
      } else {
        var src0 = null;
        if (!src0) {
          src = document.createElement('video');
          src.muted = true; src.defaultMuted = true; src.loop = true; src.playsInline = true;
          src.setAttribute('muted', ''); src.setAttribute('playsinline', ''); src.setAttribute('aria-hidden', 'true');
          src.preload = 'auto';
          src.style.cssText = 'position:absolute;left:0;top:0;width:4px;height:4px;opacity:.01;pointer-events:none';
          src.src = atlasSrc;
          duo.appendChild(src);
        }
        var outs = screens.map(function (v) {
          var c = document.createElement('canvas');
          c.setAttribute('aria-hidden', 'true');
          v.insertAdjacentElement('afterend', c);
          return { v: v, c: c, ctx: c.getContext('2d'), r: MAP[v.getAttribute('data-hf-sync')] };
        }).filter(function (o) { return o.r && o.ctx; });
        var shown = false;
        // lay each canvas exactly over its video (same box, same rounded corners); again on resize
        function place() {
          var d = Math.min(window.devicePixelRatio || 1, 3);
          outs.forEach(function (o) {
            var v = o.v, w = v.offsetWidth, h = v.offsetHeight;
            o.c.style.cssText = 'position:absolute;left:' + v.offsetLeft + 'px;top:' + v.offsetTop + 'px;width:' + w + 'px;height:' + h + 'px;border-radius:' + getComputedStyle(v).borderRadius + ';pointer-events:none;opacity:' + (shown ? 1 : 0);
            var cw = Math.max(1, Math.min(o.r[2], Math.round(w * d))), ch = Math.max(1, Math.round(cw * h / Math.max(w, 1)));
            if (o.c.width === cw && o.c.height === ch) return; // setting the size clears the canvas, and the 0 poster would flash
            o.c.width = cw; o.c.height = ch;
            if (shown) { try { o.ctx.drawImage(src, o.r[0], o.r[1], o.r[2], o.r[3], 0, 0, cw, ch); } catch (e) {} }
          });
        }
        function draw() {
          outs.forEach(function (o) { try { o.ctx.drawImage(src, o.r[0], o.r[1], o.r[2], o.r[3], 0, 0, o.c.width, o.c.height); } catch (e) {} });
          if (!shown) { shown = true; outs.forEach(function (o) { o.c.style.opacity = 1; }); }
        }
        place();
        window.addEventListener('resize', place);
        // layout can still settle after this (fonts, reveal animations): re-fit whenever a device box changes size
        if ('ResizeObserver' in window) { var ro = new ResizeObserver(place); outs.forEach(function (o) { ro.observe(o.v); }); }
        src.addEventListener('playing', place);
        if (src.requestVideoFrameCallback) {
          var onFrame = function () { draw(); src.requestVideoFrameCallback(onFrame); };
          src.requestVideoFrameCallback(onFrame);
        } else {
          var loop = function () { if (src.paused || src.ended) return; if (src.readyState >= 2) draw(); requestAnimationFrame(loop); };
          src.addEventListener('playing', function () { requestAnimationFrame(loop); });
          if (!src.paused) requestAnimationFrame(loop);
        }

      }
      choreograph(src);
      play(src);
      if (!hasIO) return;
      new IntersectionObserver(function (es) { if (newest(es).isIntersecting) play(src); else pause(src); }, { threshold: 0 }).observe(duo);
      return;
    }

    // pick the recording for this screen: device pixels the hero will actually fill
    var dpr = window.devicePixelRatio || 1;
    [mac].concat(followers).forEach(function (v) {
      if (v.querySelector('source')) return; // already started by the inline script in the page
      var px = (v.getBoundingClientRect().width || 300) * dpr;
      // 1920 is the largest file: the Mac picture is never wider than about 1730 device pixels on a 2x screen, and
      // Mac video chips refuse H.264 taller than 2304 pixels (a 3840 x 2400 file froze the hero at 2 in Chrome).
      var mid = v === mac ? 1100 : 400;
      var src = (px > mid && v.getAttribute('data-src-2k')) || v.getAttribute('data-src-1k') || v.getAttribute('data-src-2k');
      if (!src) return;
      var s = document.createElement('source'); s.src = src; s.type = 'video/mp4'; v.appendChild(s);
      // reduced motion: nothing plays, so show the end result (green) instead of the 0 it starts on
      if (reduce && v.getAttribute('data-poster-still')) v.setAttribute('poster', v.getAttribute('data-poster-still'));
    });
    var inView = false;
    // All files share one timeline (frame N of each shows the same number) and the same length, so they loop
    // together. Each follower is held to the Mac's time: a big gap is a seek, a small one is closed by nudging
    // its playback speed. Checked every frame while playing, so they stay within a frame or two of each other.
    // The loops end on the frame they start on, so the restart shows no jump.
    function syncOne(f) {
      if (!(f.readyState >= 1) || !(mac.readyState >= 1)) return;
      var dur = mac.duration || f.duration || 0;
      var d = f.currentTime - mac.currentTime;
      if (dur && Math.abs(d) > dur / 2) d -= d > 0 ? dur : -dur; // one of them has just looped
      if (f.seeking) return;
      if (Math.abs(d) > 0.1) { try { f.currentTime = mac.currentTime + 0.03; } catch (e) {} f.playbackRate = 1; } // a tenth of a second is already a number step apart
      else if (Math.abs(d) > 0.015) f.playbackRate = Math.max(0.85, Math.min(1.15, 1 - d * 3));
      else if (f.playbackRate !== 1) f.playbackRate = 1;
    }
    function sync() { followers.forEach(syncOne); }
    var ticking = false;
    function tick() {
      if (mac.paused || mac.ended) { ticking = false; return; }
      sync();
      if (mac.requestVideoFrameCallback) mac.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
    }
    function startTick() { if (!ticking) { ticking = true; tick(); } }
    mac.addEventListener('seeked', sync);
    mac.addEventListener('playing', function () { if (inView) followers.forEach(play); sync(); startTick(); });
    followers.forEach(function (f) { f.addEventListener('playing', function () { syncOne(f); }); });
    mac.addEventListener('pause', function () { followers.forEach(pause); });
    // the Mac has to wait for more of its file (slow connection): the others wait with it; 'playing' starts them again
    mac.addEventListener('waiting', function () { followers.forEach(pause); });
    if (reduce) return;
    // Start at once: the hero is the first thing on screen, so its files load with the page (no waiting to be
    // scrolled to), and all three start on the same frame as soon as each can play.
    var all = [mac].concat(followers), started = !!window.__hfStarted; // the inline script may have started them
    if (started && !mac.paused) startTick();
    inView = true;
    // load() restarts and pauses a video, so only call it on one the inline script has not already started loading
    all.forEach(function (v) { v.preload = 'auto'; if (v.networkState === 0 || v.networkState === 3) { try { v.load(); } catch (e) {} } });
    // If a file can't be played here (a decode error, or it can't be fetched), switch that screen to its smaller
    // file and carry on from the same moment, instead of leaving all three frozen. If no file works on the Mac
    // screen, show the finished green pictures on all three.
    function resume() { if (inView && started && !document.hidden) { play(mac); followers.forEach(play); } }
    function showStills() {
      duo.classList.add('is-still'); // hf-clock.js: show the green screens' clocks
      all.forEach(function (v) {
        var st = v.getAttribute('data-poster-still');
        pause(v); v.textContent = ''; v.removeAttribute('src');
        if (st) v.setAttribute('poster', st);
        try { v.load(); } catch (e) {}
      });
    }
    function recover(v) {
      var small = v.getAttribute('data-src-1k'), at = v === mac ? v.currentTime || 0 : mac.currentTime || 0;
      if (v.__hfSmall || !small || (v.currentSrc || '').indexOf(small.split('/').pop()) > -1) { if (v === mac) showStills(); return; }
      v.__hfSmall = true;
      v.textContent = '';
      v.src = small;
      v.addEventListener('loadedmetadata', function once() {
        v.removeEventListener('loadedmetadata', once);
        try { v.currentTime = at; } catch (e) {}
        resume();
      });
      try { v.load(); } catch (e) {}
    }
    all.forEach(function (v) {
      v.addEventListener('error', function () { if (v.error || v.networkState === 3) recover(v); }, true); // capture: also a failed <source>
      if (v.error) recover(v);
    });
    // coming back to the tab (or back to the page with the Back button): carry on playing
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    function startAll() {
      if (started || !all.every(function (v) { return v.readyState >= 3; })) return;
      started = true;
      if (inView) { play(mac); followers.forEach(play); }
    }
    all.forEach(function (v) { v.addEventListener('canplay', startAll); v.addEventListener('loadeddata', startAll); });
    startAll();
    choreograph(mac);
    if (!hasIO) return;
    new IntersectionObserver(function (es) {
      inView = newest(es).isIntersecting;
      if (!started) return;
      if (inView) { play(mac); followers.forEach(play); } else { pause(mac); followers.forEach(pause); }
    }, { threshold: 0 }).observe(duo);
  })();

  // ---- team section (lock screen, app, Watch): one video holds all three screens on the hero's timeline,
  // drawn into a canvas over each device every frame, so they always show the same moment. The file starts
  // loading a screen before the section arrives and plays only while it is on screen. Reduced motion: the
  // posters show the green result and nothing loads.
  [].forEach.call(document.querySelectorAll('[data-hf-atlas]'), function (group) {
    var items = [].slice.call(group.querySelectorAll('[data-hf-tile]'));
    if (reduce) { items.forEach(function (v) { var st = v.getAttribute('data-poster-still'); if (st) v.setAttribute('poster', st); }); return; }
    if (!hasIO) return;
    var src = null, shown = false, outs = [];
    function place() {
      var d = Math.min(window.devicePixelRatio || 1, 3);
      outs.forEach(function (o) {
        var v = o.v, w = v.offsetWidth, h = v.offsetHeight;
        o.c.style.cssText = 'position:absolute;left:' + v.offsetLeft + 'px;top:' + v.offsetTop + 'px;width:' + w + 'px;height:' + h + 'px;border-radius:' + getComputedStyle(v).borderRadius + ';pointer-events:none;opacity:' + (shown ? 1 : 0);
        var cw = Math.max(1, Math.min(o.r[2], Math.round(w * d))), ch = Math.max(1, Math.round(cw * h / Math.max(w, 1)));
        if (o.c.width === cw && o.c.height === ch) return; // setting the size clears the canvas, and the 0 poster would flash
        o.c.width = cw; o.c.height = ch;
        if (shown) { try { o.ctx.drawImage(src, o.r[0], o.r[1], o.r[2], o.r[3], 0, 0, cw, ch); } catch (e) {} }
      });
    }
    function draw() {
      outs.forEach(function (o) { try { o.ctx.drawImage(src, o.r[0], o.r[1], o.r[2], o.r[3], 0, 0, o.c.width, o.c.height); } catch (e) {} });
      if (!shown) { shown = true; outs.forEach(function (o) { o.c.style.opacity = 1; }); }
    }
    function load() {
      if (src) return;
      src = document.createElement('video');
      src.muted = true; src.defaultMuted = true; src.loop = true; src.playsInline = true;
      src.setAttribute('muted', ''); src.setAttribute('playsinline', ''); src.setAttribute('aria-hidden', 'true');
      src.preload = 'auto';
      src.style.cssText = 'position:absolute;left:0;top:0;width:4px;height:4px;opacity:.01;pointer-events:none';
      src.src = group.getAttribute('data-hf-atlas');
      group.appendChild(src);
      outs = items.map(function (v) {
        var c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
        v.insertAdjacentElement('afterend', c);
        return { v: v, c: c, ctx: c.getContext('2d'), r: v.getAttribute('data-hf-tile').split(',').map(Number) };
      }).filter(function (o) { return o.ctx && o.r.length === 4; });
      place();
      window.addEventListener('resize', place);
      // layout can still settle after this (fonts, reveal animations): re-fit whenever a device box changes size
      if ('ResizeObserver' in window) { var ro = new ResizeObserver(place); outs.forEach(function (o) { ro.observe(o.v); }); }
      src.addEventListener('playing', place);
      if (src.requestVideoFrameCallback) {
        var onFrame = function () { draw(); src.requestVideoFrameCallback(onFrame); };
        src.requestVideoFrameCallback(onFrame);
      } else {
        var loop = function () { if (src.paused || src.ended) return; if (src.readyState >= 2) draw(); requestAnimationFrame(loop); };
        src.addEventListener('playing', function () { requestAnimationFrame(loop); });
      }
    }
    // fetch it once the page itself has loaded, so it is ready by the time anyone scrolls down to it
    if (document.readyState === 'complete') setTimeout(load, 300); else window.addEventListener('load', function () { setTimeout(load, 300); });
    new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) load(); }, { rootMargin: '1200px 0px' }).observe(group);
    new IntersectionObserver(function (es) { if (newest(es).isIntersecting) { load(); play(src); } else pause(src); }, { threshold: 0 }).observe(group);
  });

  // ---- team section: real iPhone recordings. The file loads only when the phone comes into view, plays
  // while on screen and pauses off it; with reduced motion it never loads and the poster shows the result.
  [].forEach.call(document.querySelectorAll('video[data-hf-loop]'), function (v) {
    if (reduce) { if (v.getAttribute('data-poster-still')) v.setAttribute('poster', v.getAttribute('data-poster-still')); return; }
    if (!hasIO) return;
    var loaded = false;
    new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) { pause(v); return; }
        if (!loaded) { loaded = true; var s = document.createElement('source'); s.src = v.getAttribute('data-hf-loop'); s.type = 'video/mp4'; v.appendChild(s); v.load(); }
        play(v);
      });
    }, { threshold: 0.25 }).observe(v);
  });

  // ---- the tour: tabs (click, tap, arrow keys), plus an auto tour until the first interaction ----
  (function () {
    var tour = document.querySelector('[data-hf-tour]'); if (!tour) return;
    var nav = tour.querySelector('[data-hf-nav]');
    var tabs = [].slice.call(tour.querySelectorAll('[data-hf-step]'));
    var panes = [].slice.call(tour.querySelectorAll('[data-hf-pane]'));
    var autoBtn = tour.querySelector('[data-hf-auto]'), autoLbl = tour.querySelector('[data-hf-auto-label]');
    var STEP_MS = 6000, CONFIRM_STATE_MS = 2200;
    var cur = 0, inView = false, autoDone = !!reduce, autoT = 0, stateT = 0;

    // Confirm step: four results, one at a time
    var statesBox = tour.querySelector('[data-hf-states]');
    var stateBtns = [].slice.call(tour.querySelectorAll('[data-hf-state]'));
    var stateOrder = stateBtns.map(function (b) { return b.getAttribute('data-hf-state'); });
    var curState = 'ok';
    function showState(key) {
      curState = key;
      stateBtns.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-hf-state') === key ? 'true' : 'false'); });
      [].forEach.call(tour.querySelectorAll('[data-hf-state-text]'), function (p) { p.hidden = p.getAttribute('data-hf-state-text') !== key; });
      if (!statesBox) return;
      [].forEach.call(statesBox.children, function (m) {
        var on = m.getAttribute('data-hf-state-media') === key;
        m.classList.toggle('is-on', on);
        m.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (m.tagName === 'VIDEO') { if (on && inView && cur === 3) { try { m.currentTime = 0; } catch (e) {} play(m); } else pause(m); }
      });
    }

    function paneVideos(i) {
      var p = panes[i]; if (!p) return [];
      return [].slice.call(p.querySelectorAll('video')).filter(function (v) { return !v.hasAttribute('data-hf-state-media'); });
    }
    function wake(i) {
      paneVideos(i).forEach(function (v) { if (inView) play(v); });
      if (i === 3) showState(curState);
    }
    function sleepAll(except) {
      panes.forEach(function (p, k) { if (k !== except) [].forEach.call(p.querySelectorAll('video'), pause); });
    }

    function show(i, how) {
      if (i < 0 || i >= tabs.length) return;
      var changed = i !== cur;
      cur = i;
      tabs.forEach(function (t, k) {
        var on = k === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
      });
      panes.forEach(function (p, k) {
        var on = k === i;
        p.hidden = !on;
        p.classList.toggle('is-on', on);
      });
      sleepAll(i);
      wake(i);
      if (changed && how) emit('tour-step', { step: tabs[i].getAttribute('data-name') || String(i + 1), how: how });
    }

    // ---- auto tour ----
    function autoUi() {
      if (autoBtn) autoBtn.setAttribute('aria-checked', autoDone ? 'false' : 'true');
      if (autoLbl) autoLbl.textContent = autoDone ? 'Off' : 'On';
      nav.classList.toggle('is-auto', !autoDone && inView);
      nav.style.setProperty('--hf-auto', (cur === 3 ? STEP_MS + CONFIRM_STATE_MS * 2 : STEP_MS) + 'ms');
    }
    function clearAuto() { clearTimeout(autoT); clearTimeout(stateT); autoT = stateT = 0; }
    function schedule() {
      clearAuto();
      if (autoDone || !inView) { autoUi(); return; }
      autoUi();
      if (cur === 3) {
        // walk the four results while on Confirm
        var k = 0;
        var walk = function () { k++; if (k < stateOrder.length) { showState(stateOrder[k]); stateT = setTimeout(walk, CONFIRM_STATE_MS); } };
        showState(stateOrder[0]);
        stateT = setTimeout(walk, CONFIRM_STATE_MS);
      }
      autoT = setTimeout(function () {
        show((cur + 1) % tabs.length, 'auto');
        // restart the bar animation
        nav.classList.remove('is-auto'); void nav.offsetWidth;
        schedule();
      }, cur === 3 ? CONFIRM_STATE_MS * stateOrder.length + 600 : STEP_MS);
    }
    function stopAuto() {
      if (autoDone) return;
      autoDone = true; clearAuto(); autoUi();
    }
    if (autoBtn) autoBtn.addEventListener('click', function () {
      if (autoDone) { autoDone = false; schedule(); } else stopAuto();
      emit('tour-auto', { on: !autoDone });
    });

    // ---- input: click/tap selects; arrows, Home and End move and select (WAI-ARIA tabs, automatic activation) ----
    tabs.forEach(function (t, k) {
      t.addEventListener('click', function () { stopAuto(); show(k, 'click'); });
    });
    nav.addEventListener('keydown', function (e) {
      var at = tabs.indexOf(document.activeElement); if (at < 0) return;
      var to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (to === null) return;
      e.preventDefault(); stopAuto();
      to = (to + tabs.length) % tabs.length;
      tabs[to].focus(); show(to, 'key');
    });
    stateBtns.forEach(function (b) {
      b.addEventListener('click', function () { stopAuto(); showState(b.getAttribute('data-hf-state')); emit('tour-state', { state: b.getAttribute('data-hf-state') }); });
    });
    // a tap or click on the picture itself also counts as "I'm looking now"
    var stage = tour.querySelector('[data-hf-stage]');
    if (stage) stage.addEventListener('pointerdown', stopAuto);

    // ---- only plays while on screen ----
    if (hasIO) {
      new IntersectionObserver(function (es) {
        var was = inView;
        inView = newest(es).isIntersecting;
        if (inView) { wake(cur); if (!was) schedule(); }
        else { sleepAll(-1); clearAuto(); autoUi(); }
      }, { threshold: 0.45 }).observe(tour);
    }
    show(0);
    autoUi();
  })();

  // ---- any "Notify me" link that jumps to a form puts the cursor in its email field ----
  [].forEach.call(document.querySelectorAll('a[href="#notify"], a[href="#top-cta"]'), function (a) {
    a.addEventListener('click', function () {
      emit('cta', { where: a.getAttribute('data-hf-cta') || 'link' });
      var target = document.querySelector(a.getAttribute('href'));
      var input = target && target.querySelector('input[type="email"]');
      if (input) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }, reduce ? 0 : 450);
    });
  });

  // ---- below-the-fold video posters load only when they come near the screen (data-poster), so the top
  // video does not share the connection with pictures nobody can see yet
  (function () {
    var vids = [].slice.call(document.querySelectorAll('video[data-poster]')); if (!vids.length) return;
    var set = function (v) { var p = v.getAttribute('data-poster'); if (p && !v.getAttribute('poster')) v.setAttribute('poster', p); v.removeAttribute('data-poster'); };
    if (!hasIO) { vids.forEach(set); return; }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { set(e.target); io.unobserve(e.target); } }); }, { rootMargin: '900px 0px' });
    vids.forEach(function (v) { io.observe(v); });
  })();
})();
