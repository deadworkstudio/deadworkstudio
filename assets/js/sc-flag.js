// Set Control flagship page: hero story, before/after, demonstration simulator, interface tour, day timeline.
// The simulator is made-up data held in this page only. Nothing is sent anywhere.
(function () {
  'use strict';
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return [].slice.call((el || document).querySelectorAll(s)); };
  var emit = function (name, detail) { document.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); };
  var onView = function (el, cb, threshold) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { cb(e.isIntersecting); }); }, { threshold: threshold || 0.3 }).observe(el);
  };

  /* ---------- hero: background footage only on wide screens with data to spare ---------- */
  var bg = $('video.fx-hero-bg');
  if (bg && !calm && window.innerWidth > 820 && !(navigator.connection && navigator.connection.saveData)) {
    bg.src = bg.getAttribute('data-src');
    var p = bg.play(); if (p && p.catch) p.catch(function () {});
    onView(bg, function (v) { if (v) { var q = bg.play(); if (q && q.catch) q.catch(function () {}); } else bg.pause(); }, 0.05);
  }
  var clock = $('[data-fx-clock]');
  if (clock && !calm) {
    var secs = 16 * 3600 + 2 * 60;
    setInterval(function () {
      secs++;
      clock.textContent = [Math.floor(secs / 3600), Math.floor(secs / 60) % 60, secs % 60].map(function (n) { return (n < 10 ? '0' : '') + n; }).join(':');
    }, 1000);
  }

  /* ---------- hero story: five beats ---------- */
  var story = $('[data-fx-story]');
  if (story) {
    var BEAT = 2800, beat = 0, timer = null, visible = false, held = false;
    var buttons = $$('.fx-beats button', story), frames = $$('[data-f]', story), now = $('.fx-now', story);
    var show = function (i) {
      beat = i;
      frames.forEach(function (img) {
        var on = img.getAttribute('data-f').split(',').indexOf(String(i)) > -1;
        if (on && img.loading === 'lazy') img.loading = 'eager';
        img.classList.toggle('is-on', on);
      });
      buttons.forEach(function (b, n) {
        b.removeAttribute('aria-current');
        if (n === i) { void b.offsetWidth; b.setAttribute('aria-current', 'step'); }
      });
      if (now) now.textContent = buttons[i].getAttribute('data-say');
    };
    var run = function () {
      clearTimeout(timer);
      story.classList.toggle('is-paused', !visible || held);
      if (visible && !held && !calm) timer = setTimeout(function () { show((beat + 1) % buttons.length); run(); }, BEAT);
    };
    story.style.setProperty('--beat', BEAT + 'ms');
    buttons.forEach(function (b, n) {
      b.addEventListener('click', function () { held = true; show(n); run(); });
    });
    show(calm ? 3 : 0);
    onView(story, function (v) { visible = v; run(); }, 0.25);
  }

  /* ---------- typographic pieces play while on screen ---------- */
  $$('[data-fx-play]').forEach(function (sec) { onView(sec, function (v) { sec.classList.toggle('is-on', v && !calm); }, 0.3); });

  /* ---------- before / after ---------- */
  var chaos = $('.fx-chaos');
  if (chaos) {
    var toggles = $$('[data-fx-order]', chaos), touched = false;
    var order = function (on) {
      chaos.classList.toggle('is-ordered', on);
      toggles.forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-fx-order') === '1') === on)); });
    };
    toggles.forEach(function (b) { b.addEventListener('click', function () { touched = true; order(b.getAttribute('data-fx-order') === '1'); }); });
    var later;
    onView($('.fx-board', chaos), function (v) {
      clearTimeout(later);
      if (v && !touched) later = setTimeout(function () { order(true); }, calm ? 0 : 1900);
      if (!v && !touched && !calm) order(false);
    }, 0.55);
  }

  /* ---------- demonstration simulator ---------- */
  var sim = $('[data-fx-sim]');
  if (sim) {
    var PEOPLE = [
      ['Maya Ortiz', 'Producer'], ['Jonah Reyes', '1st AD'], ['Priya Shah', 'Camera'], ['Marcus Lee', 'Camera'],
      ['Sam Whitfield', 'Gaffer'], ['Tessa Nguyen', 'Grip'], ['Devon Clark', 'Sound'], ['Akila Brooks', 'Talent'], ['Theo Park', 'Talent']
    ];
    var VIEWS = {
      gaffer: { i: 4, label: 'Gaffer', offset: 0 },
      camera: { i: 2, label: 'Director of photography', offset: 15 },
      talent: { i: 7, label: 'Talent', offset: 75 }
    };
    var PLACES = { studio: ['1200 Industrial St', 'Lot behind the loading dock.'], rooftop: ['418 Alameda St', 'Street parking. Load in from the alley.'] };
    var SCENES = [['12', 'Studio. Akila mixes paint'], ['12A', 'Insert. Brush on canvas'], ['13', 'Studio. The phone call'], ['14', 'Alley. Leaving with the painting'], ['15', 'Rooftop. Golden hour']];
    var fresh = function () {
      return { call: 360, place: 'studio', note: '', moved: {}, done: {}, late: false };
    };
    var sent = fresh(), draft = fresh(), update = 1, view = 'gaffer', started = false, completed = false, timers = [];
    var status = PEOPLE.map(function () { return 'confirmed'; });
    var changes = [];

    var time = function (min) {
      var h = Math.floor(min / 60), m = min % 60;
      return ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
    };
    var diff = function () {
      var out = [];
      if (draft.call !== sent.call) out.push('Call moved ' + time(sent.call).replace(/ [AP]M/, '') + ' to ' + time(draft.call));
      if (draft.place !== sent.place) out.push('New location: ' + PLACES[draft.place][0]);
      SCENES.forEach(function (s) {
        if (!!draft.moved[s[0]] !== !!sent.moved[s[0]]) out.push('Scene ' + s[0] + (draft.moved[s[0]] ? ' moved to Day 3' : ' back on Day 2'));
      });
      if (draft.note !== sent.note && draft.note) out.push('Announcement: ' + draft.note);
      return out;
    };
    var begin = function () { if (!started) { started = true; emit('sc:demo-start'); } };
    var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    var paint = function () {
      $$('[data-call]', sim).forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-call')) === draft.call)); });
      $$('[data-place]', sim).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-place') === draft.place)); });
      $$('[data-note]', sim).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-note') === draft.note)); });
      $$('[data-late]', sim).forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-late') === '1') === draft.late)); });
      $$('.fx-scenes li', sim).forEach(function (li) {
        var n = li.getAttribute('data-scene'), moved = !!draft.moved[n], done = !!draft.done[n];
        li.classList.toggle('is-moved', moved);
        li.classList.toggle('is-done', done);
        $('small', li).textContent = moved ? 'Day 3' : done ? 'Done' : 'Day 2';
        var m = $('[data-move]', li), d = $('[data-done]', li);
        m.textContent = moved ? 'Move back' : 'Move to Day 3';
        m.disabled = done;
        d.textContent = done ? 'Undo' : 'Done';
        d.disabled = moved;
      });

      var pending = diff(), box = $('.fx-pending', sim), list = $('[data-pending]', box), send = $('.fx-send', sim);
      box.classList.toggle('has', pending.length > 0);
      list.textContent = '';
      if (pending.length) {
        list.appendChild(el('strong', '', 'Not sent yet'));
        pending.forEach(function (t) { list.appendChild(el('div', '', t)); });
      } else list.appendChild(el('div', '', 'Everything on the phones is current. Change something above.'));
      send.disabled = !pending.length;
      send.textContent = pending.length ? 'Send update to the team' : 'Nothing to send';

      var me = VIEWS[view], place = PLACES[sent.place];
      $('[data-ph-update]', sim).textContent = 'Update ' + update + ' · ' + me.label;
      $('[data-ph-call]', sim).textContent = time(sent.call + me.offset);
      $('[data-ph-where]', sim).textContent = place[0] + '. ' + place[1];
      var scenesDone = SCENES.filter(function (s) { return draft.done[s[0]]; }).length;
      var runBox = $('[data-ph-run]', sim);
      runBox.classList.toggle('late', draft.late);
      runBox.textContent = (draft.late ? '15 min behind' : 'On time') + ' · ' + scenesDone + ' of ' + (SCENES.length - Object.keys(sent.moved).filter(function (k) { return sent.moved[k]; }).length) + ' done';
      var changed = $('[data-ph-changed]', sim);
      changed.hidden = !changes.length;
      changed.textContent = '';
      if (changes.length) {
        changed.appendChild(el('strong', '', 'Changed by Maya Ortiz'));
        changes.forEach(function (t) { changed.appendChild(el('div', '', t.indexOf('Call moved') === 0 && me.offset ? 'Your call moved to ' + time(sent.call + me.offset) : t)); });
      }
      var note = $('[data-ph-note]', sim);
      note.hidden = !sent.note;
      note.textContent = sent.note;
      var mine = status[me.i], confirm = $('.fx-confirm', sim);
      confirm.disabled = mine === 'confirmed' || mine === 'sending';
      confirm.textContent = mine === 'confirmed' ? 'Confirmed ✓' : mine === 'sending' ? 'Arriving…' : 'Confirm I have the changes';

      var confirmed = status.filter(function (s) { return s === 'confirmed'; }).length;
      var panel = $('.fx-status', sim), all = update > 1 && confirmed === PEOPLE.length;
      panel.classList.toggle('all', all);
      $('[data-st-title]', panel).textContent = update > 1 ? 'Who has update ' + update : 'Who has the call sheet';
      $('[data-st-count]', panel).textContent = all ? 'Everyone has it.' : confirmed + ' of ' + PEOPLE.length + ' confirmed';
      $$('.fx-people .p', panel).forEach(function (card, i) {
        var s = status[i];
        card.className = 'p s-' + s;
        $('small', card).textContent = { sending: 'Sending', delivered: 'On phone', seen: 'Seen', confirmed: 'Confirmed' }[s];
      });
      if (all && !completed) { completed = true; emit('sc:demo-complete'); }
    };

    var send = function () {
      var list = diff();
      if (!list.length) return;
      timers.forEach(clearTimeout); timers = [];
      changes = list;
      sent.call = draft.call; sent.place = draft.place; sent.note = draft.note;
      sent.moved = JSON.parse(JSON.stringify(draft.moved));
      update++;
      status = PEOPLE.map(function () { return 'sending'; });
      paint();
      var me = VIEWS[view].i;
      PEOPLE.forEach(function (person, i) {
        var step = function (s, at) {
          timers.push(setTimeout(function () {
            if (status[i] === 'confirmed') return;
            status[i] = s; paint();
          }, calm ? 0 : at));
        };
        var base = 350 + ((i * 5) % PEOPLE.length) * 260;
        step('delivered', base);
        // The phone you are holding waits for you: sending is not the same as knowing.
        if (i !== me) { step('seen', base + 900); step('confirmed', base + 1900 + (i % 3) * 500); }
      });
    };

    sim.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      begin();
      if (b.hasAttribute('data-call')) draft.call = Number(b.getAttribute('data-call'));
      else if (b.hasAttribute('data-place')) draft.place = b.getAttribute('data-place');
      else if (b.hasAttribute('data-note')) draft.note = draft.note === b.getAttribute('data-note') ? '' : b.getAttribute('data-note');
      else if (b.hasAttribute('data-late')) draft.late = b.getAttribute('data-late') === '1';
      else if (b.hasAttribute('data-move')) { var n = b.closest('li').getAttribute('data-scene'); draft.moved[n] ? delete draft.moved[n] : (draft.moved[n] = true); }
      else if (b.hasAttribute('data-done')) { var m = b.closest('li').getAttribute('data-scene'); draft.done[m] ? delete draft.done[m] : (draft.done[m] = true); }
      else if (b.hasAttribute('data-view')) {
        view = b.getAttribute('data-view');
        $$('[data-view]', sim).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        // Whoever you are no longer holding goes on to confirm by themselves.
        PEOPLE.forEach(function (p, i) { if (i !== VIEWS[view].i && status[i] !== 'confirmed') timers.push(setTimeout(function () { status[i] = 'confirmed'; paint(); }, 1200)); });
      }
      else if (b.classList.contains('fx-send')) { send(); return; }
      else if (b.classList.contains('fx-confirm')) status[VIEWS[view].i] = 'confirmed';
      else if (b.hasAttribute('data-reset')) {
        timers.forEach(clearTimeout); timers = [];
        sent = fresh(); draft = fresh(); update = 1; changes = [];
        status = PEOPLE.map(function () { return 'confirmed'; });
      }
      paint();
    });
    paint();
  }

  /* ---------- interface tour ---------- */
  var tour = $('[data-fx-tour]');
  if (tour) {
    var tabs = $$('[role="tab"]', tour), panels = $$('[role="tabpanel"]', tour), at = 0, auto = !calm, seen = false, tick = null;
    var autoBtn = $('[data-tour-auto]', tour);
    var open = function (i, how, focus) {
      at = (i + tabs.length) % tabs.length;
      tabs.forEach(function (t, n) { var on = n === at; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
      panels.forEach(function (p, n) { p.hidden = n !== at; p.classList.remove('is-live'); });
      var img = $('img', panels[at]); if (img) img.loading = 'eager';
      requestAnimationFrame(function () { requestAnimationFrame(function () { panels[at].classList.add('is-live'); }); });
      var strip = tabs[at].parentNode;
      strip.scrollTo({ left: tabs[at].offsetLeft - strip.clientWidth / 2 + tabs[at].clientWidth / 2, behavior: calm ? 'auto' : 'smooth' });
      if (focus) tabs[at].focus({ preventScroll: true });
      if (how !== 'auto') emit('sc:tour', { step: tabs[at].textContent.trim() });
    };
    var cycle = function () {
      clearInterval(tick);
      autoBtn.setAttribute('aria-pressed', String(auto));
      autoBtn.textContent = auto ? 'Pause tour' : 'Play tour';
      if (auto && seen) tick = setInterval(function () { open(at + 1, 'auto'); }, 5200);
    };
    var hand = function (i, focus) { auto = false; open(i, 'click', focus); cycle(); };
    tabs.forEach(function (t, n) {
      t.addEventListener('click', function () { hand(n); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, to = k === 'ArrowRight' ? n + 1 : k === 'ArrowLeft' ? n - 1 : k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : null;
        if (to === null) return;
        e.preventDefault(); hand((to + tabs.length) % tabs.length, true);
      });
    });
    $('[data-tour-prev]', tour).addEventListener('click', function () { hand(at - 1); });
    $('[data-tour-next]', tour).addEventListener('click', function () { hand(at + 1); });
    autoBtn.addEventListener('click', function () { auto = !auto; cycle(); });
    open(0, 'auto');
    onView(tour, function (v) { seen = v; cycle(); }, 0.35);
  }

  /* ---------- a day on set: the line fills as you read ---------- */
  var day = $('.fx-day');
  if (day) {
    var rows = $$('li', day), queued = false;
    var fill = function () {
      queued = false;
      var r = day.getBoundingClientRect(), line = window.innerHeight * 0.68;
      day.style.setProperty('--progress', Math.max(0, Math.min(100, (line - r.top) / r.height * 100)) + '%');
      rows.forEach(function (li) { li.classList.toggle('is-past', li.getBoundingClientRect().top < line); });
    };
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(fill); } }, { passive: true });
    window.addEventListener('resize', fill);
    fill();
  }

  /* ---------- section views and calls to action, for sc-analytics.js ---------- */
  $$('[data-sc-sec]').forEach(function (sec) {
    var sent1 = false;
    onView(sec, function (v) { if (v && !sent1) { sent1 = true; emit('sc:section', { sec: sec.getAttribute('data-sc-sec') }); } }, 0.15);
  });
  $$('[data-sc-cta]').forEach(function (a) { a.addEventListener('click', function () { emit('sc:cta', { where: a.getAttribute('data-sc-cta') }); }); });
  var seenForm = false;
  $$('form[data-notify-product="set-control"] input[type="email"], form[data-notify-product="set-control"] input[data-notify-name]').forEach(function (input) {
    input.addEventListener('focus', function () { if (!seenForm) { seenForm = true; emit('sc:form-start'); } });
  });
})();
