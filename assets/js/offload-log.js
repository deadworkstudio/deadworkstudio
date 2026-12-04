/* Free card offload log and DIT checklist template (Handoff tool). Runs in the browser only;
   nothing typed here is sent anywhere. Set cameras, cards and the copy rule, fill the log as
   you go, then print it or download it as a CSV. */
(function () {
  var root = document.getElementById('offload-log');
  if (!root) return;

  var BEFORE = [
    'Copy rule agreed: how many checked copies before a card is formatted',
    'Drives sized for the day, plus a spare',
    'Every drive labelled on the drive itself',
    'Every reader and cable tested',
    'Folder layout agreed: production, day, card',
    'One person named to say a card is safe'
  ];
  var END = [
    'Every card checked and back with camera, or set aside and labelled not safe',
    'One copy leaves with someone else',
    "Day's log sent to the producer and post",
    'Readers and drives packed, space checked for tomorrow'
  ];
  var LETTERS = 'ABCDEF';
  var STORE = 'dw-offload-log-v1';
  var $ = function (id) { return document.getElementById(id); };
  var tbody = $('ol-rows'), head = $('ol-head'), state = null, sent = false;

  function num(id, lo, hi, d) { return Math.max(lo, Math.min(hi, parseInt($(id).value, 10) || d)); }
  function settings() {
    return { cams: num('ol-cams', 1, 6, 1), cards: num('ol-cards', 1, 20, 4), copies: num('ol-copies', 1, 5, 2) };
  }
  function driveNames(n) {
    var typed = $('ol-drives').value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var out = [];
    for (var i = 0; i < n; i++) out.push((typed[i] || 'Drive ' + (i + 1)).slice(0, 24));
    return out;
  }
  function fresh() {
    var s = settings(), rows = [];
    for (var c = 0; c < s.cams; c++) {
      for (var k = 1; k <= s.cards; k++) {
        rows.push({ card: LETTERS[c] + ('00' + k).slice(-3), time: '', clips: '', done: [], fmt: '', notes: '' });
      }
    }
    return { rows: rows, before: [], end: [] };
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function result(r, n) {
    var got = 0;
    for (var i = 0; i < n; i++) if (r.done[i]) got++;
    if (!got) return ['', ''];
    if (got === n) return ['Safe to format', 'ol-safe'];
    return [got + ' of ' + n + ' checked', 'ol-short'];
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify({
        prod: $('ol-prod').value, day: $('ol-day').value, cams: $('ol-cams').value, cards: $('ol-cards').value,
        copies: $('ol-copies').value, drives: $('ol-drives').value, state: state
      }));
    } catch (e) {}
  }

  function ticks(list, el, key) {
    el.innerHTML = list.map(function (t, i) {
      return '<li><label><input type="checkbox" data-list="' + key + '" data-i="' + i + '"' + (state[key][i] ? ' checked' : '') + ' /> <span>' + esc(t) + '</span></label></li>';
    }).join('');
  }

  function render() {
    var n = settings().copies, drives = driveNames(n), safe = 0;
    head.innerHTML = '<tr><th scope="col">Card</th><th scope="col">Time in</th><th scope="col">Clips</th>' +
      drives.map(function (d) { return '<th scope="col" class="ol-d">' + esc(d) + '<small>checked</small></th>'; }).join('') +
      '<th scope="col">Result</th><th scope="col">Formatted by</th><th scope="col">Notes</th></tr>';
    tbody.innerHTML = state.rows.map(function (r, ri) {
      var res = result(r, n);
      if (res[1] === 'ol-safe') safe++;
      var cells = drives.map(function (d, di) {
        return '<td class="ol-d"><input type="checkbox" data-r="' + ri + '" data-f="done" data-i="' + di + '"' + (r.done[di] ? ' checked' : '') +
          ' aria-label="' + esc(r.card) + ' checked on ' + esc(d) + '" /></td>';
      }).join('');
      return '<tr><th scope="row">' + esc(r.card) + '</th>' +
        '<td><input type="text" maxlength="8" data-r="' + ri + '" data-f="time" value="' + esc(r.time) + '" placeholder="09:40" aria-label="' + esc(r.card) + ' time in" /></td>' +
        '<td><input type="text" maxlength="24" data-r="' + ri + '" data-f="clips" value="' + esc(r.clips) + '" placeholder="C001-C024" aria-label="' + esc(r.card) + ' clip numbers" /></td>' +
        cells +
        '<td class="ol-res ' + res[1] + '">' + res[0] + '</td>' +
        '<td><input type="text" maxlength="6" data-r="' + ri + '" data-f="fmt" value="' + esc(r.fmt) + '" aria-label="' + esc(r.card) + ' formatted by" /></td>' +
        '<td><input type="text" maxlength="80" data-r="' + ri + '" data-f="notes" value="' + esc(r.notes) + '" aria-label="' + esc(r.card) + ' notes" /></td></tr>';
    }).join('');
    ticks(BEFORE, $('ol-before'), 'before');
    ticks(END, $('ol-end'), 'end');
    $('ol-total').textContent = state.rows.length + ' cards · ' + safe + ' safe to format';
    save();
  }

  function refreshResults() {
    var n = settings().copies, safe = 0;
    Array.prototype.forEach.call(tbody.rows, function (tr, ri) {
      var res = result(state.rows[ri], n), td = tr.querySelector('.ol-res');
      if (res[1] === 'ol-safe') safe++;
      td.textContent = res[0]; td.className = 'ol-res ' + res[1];
    });
    $('ol-total').textContent = state.rows.length + ' cards · ' + safe + ' safe to format';
    save();
  }

  var built = '';
  function key() { var s = settings(); return [s.cams, s.cards].join('|'); }
  // Only start a new log when cameras or cards really change, so a late "change" never wipes entries.
  function build(force) {
    if (force !== true && key() === built) return;
    built = key(); state = fresh(); render();
  }

  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.list) { state[t.dataset.list][t.dataset.i] = t.checked; save(); return; }
    if (t.dataset.f === 'done') { state.rows[t.dataset.r].done[t.dataset.i] = t.checked; refreshResults(); }
  });
  root.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.f && t.dataset.f !== 'done') { state.rows[t.dataset.r][t.dataset.f] = t.value; save(); }
  });
  ['ol-cams', 'ol-cards'].forEach(function (id) {
    $(id).addEventListener('change', build);
    $(id).addEventListener('input', function () { if ($(id).value) build(); });
  });
  ['ol-copies', 'ol-drives'].forEach(function (id) { $(id).addEventListener('change', render); });
  ['ol-prod', 'ol-day'].forEach(function (id) { $(id).addEventListener('input', save); });

  function used() {
    if (sent) return;
    sent = true;
    window.dwEvent ? window.dwEvent('tool-offload-done') : (window.dwQueue = window.dwQueue || []).push('tool-offload-done');
  }
  function title() {
    var p = $('ol-prod').value.trim(), d = $('ol-day').value.trim();
    return ['Card offload log', p, d ? 'Day ' + d : ''].filter(Boolean).join(' · ');
  }

  $('ol-csv').addEventListener('click', function () {
    var n = settings().copies, drives = driveNames(n);
    var q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; };
    var lines = [['Card', 'Time in', 'Clips'].concat(drives.map(function (d) { return d + ' checked'; }), ['Result', 'Formatted by', 'Notes']).map(q).join(',')];
    state.rows.forEach(function (r) {
      lines.push([r.card, r.time, r.clips].concat(drives.map(function (d, i) { return r.done[i] ? 'Yes' : ''; }), [result(r, n)[0], r.fmt, r.notes]).map(q).join(','));
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
    a.download = 'card-offload-log.csv';
    document.body.appendChild(a); a.click(); a.remove();
    used();
  });
  // Print a plain copy of the log at the top level of the page, so nothing else on the page
  // takes up paper. Ticked boxes print filled, empty ones print as boxes to tick by hand.
  function box(on) { return '<span class="olp-box' + (on ? ' olp-on' : '') + '"></span>'; }
  function printSheet() {
    var n = settings().copies, drives = driveNames(n);
    var list = function (items, key) {
      return '<ul>' + items.map(function (t, i) { return '<li>' + box(state[key][i]) + esc(t) + '</li>'; }).join('') + '</ul>';
    };
    return '<h1>' + esc(title()) + '</h1><h2>Before the shoot</h2>' + list(BEFORE, 'before') +
      '<table><thead><tr><th>Card</th><th>Time in</th><th>Clips</th>' +
      drives.map(function (d) { return '<th>' + esc(d) + ' checked</th>'; }).join('') +
      '<th>Result</th><th>Formatted by</th><th>Notes</th></tr></thead><tbody>' +
      state.rows.map(function (r) {
        return '<tr><td>' + esc(r.card) + '</td><td>' + esc(r.time) + '</td><td>' + esc(r.clips) + '</td>' +
          drives.map(function (d, i) { return '<td class="olp-c">' + box(r.done[i]) + '</td>'; }).join('') +
          '<td>' + result(r, n)[0] + '</td><td>' + esc(r.fmt) + '</td><td>' + esc(r.notes) + '</td></tr>';
      }).join('') + '</tbody></table><h2>End of day</h2>' + list(END, 'end');
  }
  $('ol-print').addEventListener('click', function () {
    var el = $('ol-print-sheet');
    if (!el) { el = document.createElement('div'); el.id = 'ol-print-sheet'; document.body.appendChild(el); }
    el.innerHTML = printSheet();
    document.body.classList.add('ol-printing');
    used();
    window.print();
  });
  window.addEventListener('afterprint', function () { document.body.classList.remove('ol-printing'); });
  $('ol-reset').addEventListener('click', function () { build(true); });

  Array.prototype.forEach.call(root.querySelectorAll('[data-cta="tool"]'), function (a) {
    a.addEventListener('click', function () { if (window.dwEvent) window.dwEvent('tool-offload-cta'); });
  });

  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.state && saved.state.rows) {
      ['prod', 'day', 'cams', 'cards', 'copies', 'drives'].forEach(function (k) { if (saved[k] != null) $('ol-' + k).value = saved[k]; });
      state = saved.state; built = key(); render(); return;
    }
  } catch (e) {}
  build(true);
})();
