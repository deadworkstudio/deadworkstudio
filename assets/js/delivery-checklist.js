/* Free stock footage delivery checklist (Stock Shredder tool). Runs in the browser only;
   nothing is sent anywhere. Pick the sites you sell on and get one checklist with the
   strictest rule for each check, then tick it off, print it or download it as a CSV.
   Rules from each site's own pages (Adobe Stock, Pond5, Shutterstock, Storyblocks), November 2026. */
(function () {
  var root = document.getElementById('delivery-checklist');
  if (!root) return;

  var NAMES = { a: 'Adobe Stock', p: 'Pond5', s: 'Shutterstock', b: 'Storyblocks' };
  var STORE = 'dw-delivery-list-v1';
  var $ = function (id) { return document.getElementById(id); };
  var sent = false;

  function has(on, k) { return on.indexOf(k) > -1; }
  function list(on) { return on.map(function (k) { return NAMES[k]; }).join(', '); }
  function gb(n) { return String(n).replace(/\.0$/, '') + ' GB'; }

  // Each check: [group, id, function(sites) -> text, or null to leave it out].
  var CHECKS = [
    ['Footage', 'one', function (on) {
      return has(on, 'p') ? 'One shot per file. Split montages and anything with a cut inside it.' : 'One shot per file, no edits inside the clip.';
    }],
    ['Footage', 'len', function (on) {
      var short = on.some(function (k) { return k !== 'b'; });
      return short ? 'Every clip 5 to 60 seconds. 10 to 20 is safe on every site.' : 'Every clip under 3 minutes. Short single shots are what most buyers search for.';
    }],
    ['Footage', 'fps', function (on) {
      var t = 'Camera frame rate kept, at a standard rate: 23.98, 24, 25, 29.97, 30, 50, 59.94 or 60.';
      if (has(on, 'a')) t += ' Adobe Stock does not list 48.';
      return t;
    }],
    ['Footage', 'size', function () { return 'Native camera size. No upscaling: HD blown up to 4K gets refused.'; }],
    ['Footage', 'res', function (on) { return has(on, 'b') ? 'Storyblocks: one size per clip. Don\'t upload the same shot in HD and 4K.' : null; }],
    ['Footage', 'clean', function () { return 'No shake or focus hunting, especially at the start and end. No watermarks or interlacing.'; }],
    ['Footage', 'color', function (on) {
      var t = 'Log given a light Rec 709 grade. Nothing heavy, buyers grade it themselves.';
      if (has(on, 's')) t += ' Deliver SDR unless a site asks for HDR.';
      return t;
    }],
    ['Export', 'codec', function (on) {
      return 'ProRes 422 or 422 HQ in a MOV. It\'s on every site\'s list.' + (has(on, 'b') ? ' H.264 for Storyblocks needs 50 Mbps or more.' : '');
    }],
    ['Export', 'mov', function (on) { return has(on, 'b') ? 'HD as MOV for Storyblocks. MP4 is fine for 4K.' : null; }],
    ['Export', 'cap', function (on) {
      var hd = [], uhd = [];
      if (has(on, 'a')) { hd.push(3.9); uhd.push(3.9); }
      if (has(on, 'p')) { hd.push(3); uhd.push(5); }
      if (has(on, 's')) { hd.push(10); uhd.push(10); }
      if (has(on, 'b')) { hd.push(4); uhd.push(6); }
      var h = Math.min.apply(null, hd), u = Math.min.apply(null, uhd);
      return h === u ? 'Every file under ' + gb(h) + '.' : 'HD files under ' + gb(h) + ', 4K files under ' + gb(u) + '. Watch long ProRes clips.';
    }],
    ['Export', 'audio', function (on) {
      return has(on, 'b') && on.length === 1 ? 'Audio removed. Storyblocks usually doesn\'t take it.' :
        'Audio off, unless it\'s clean sound recorded on set that helps the shot. Never music or added sound effects.';
    }],
    ['Files', 'name', function (on) {
      return has(on, 'p') ? 'File names in plain letters, numbers and underscores. Pond5 doesn\'t allow spaces, dashes, accents or symbols.' : 'Plain, readable file names with no special characters.';
    }],
    ['Files', 'dupe', function () { return 'No clip you already sent to the same site.'; }],
    ['Titles and keywords', 'title', function (on) {
      var t = [];
      if (has(on, 'a')) t.push('Adobe Stock under 70 characters');
      if (has(on, 'b')) t.push('Storyblocks 16 to 140');
      return 'A plain title that says what\'s in the shot' + (t.length ? ': ' + t.join(', ') + '.' : '.') + ' No camera names.';
    }],
    ['Titles and keywords', 'kw', function (on) {
      var t = [];
      if (has(on, 'a')) t.push('Adobe Stock up to 49, most important first');
      if (has(on, 'p')) t.push('Pond5 up to 50');
      if (has(on, 's')) t.push('Shutterstock 7 to 50');
      if (has(on, 'b')) t.push('Storyblocks 6 to 100');
      return 'Keywords: ' + t.join('; ') + '. Each word once, in English.';
    }],
    ['Titles and keywords', 'desc', function (on) { return has(on, 's') ? 'Shutterstock description in English, no links, trademarks or emoji.' : null; }],
    ['Rights', 'logo', function () { return 'No visible logos or brands on commercial clips. Frame them out, or upload as editorial.'; }],
    ['Rights', 'model', function () { return 'A signed model release for every recognizable person, attached at upload.'; }],
    ['Rights', 'prop', function () { return 'A property release or permit for private property and paid venues.'; }],
    ['Rights', 'excl', function (on) { return 'No exclusive deal that stops you selling this clip on ' + list(on) + '.'; }]
  ];

  var state = { sites: ['a', 'p', 's'], done: {} };

  function sites() {
    return Array.prototype.filter.call(root.querySelectorAll('[data-site]'), function (c) { return c.checked; })
      .map(function (c) { return c.getAttribute('data-site'); });
  }
  function items() {
    var on = state.sites;
    return CHECKS.map(function (c) { return { group: c[0], id: c[1], text: c[2](on) }; }).filter(function (i) { return i.text; });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {} }

  function render() {
    var out = $('dc-list');
    if (!state.sites.length) {
      out.innerHTML = '<p class="dc-none">Pick at least one site.</p>';
      $('dc-total').textContent = 'No sites picked';
      save(); return;
    }
    var all = items(), groups = [], by = {}, done = 0;
    all.forEach(function (i) { if (!by[i.group]) { by[i.group] = []; groups.push(i.group); } by[i.group].push(i); if (state.done[i.id]) done++; });
    out.innerHTML = groups.map(function (g) {
      return '<section class="dc-group"><h3>' + esc(g) + '</h3><ul>' + by[g].map(function (i) {
        return '<li class="dc-item' + (state.done[i.id] ? ' dc-done' : '') + '"><label><input type="checkbox" data-id="' + i.id + '"' +
          (state.done[i.id] ? ' checked' : '') + ' /> <span>' + esc(i.text) + '</span></label></li>';
      }).join('') + '</ul></section>';
    }).join('');
    $('dc-total').textContent = done + ' of ' + all.length + ' checked';
    save();
  }

  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.hasAttribute('data-site')) { state.sites = sites(); render(); return; }
    if (t.dataset.id) { state.done[t.dataset.id] = t.checked; render(); }
  });

  function used() {
    if (sent) return;
    sent = true;
    window.dwEvent ? window.dwEvent('tool-delivery-done') : (window.dwQueue = window.dwQueue || []).push('tool-delivery-done');
  }

  $('dc-csv').addEventListener('click', function () {
    if (!state.sites.length) return;
    var q = function (s) { return '"' + String(s).replace(/"/g, '""') + '"'; };
    var rows = ['Section,Check,Done'].concat(items().map(function (i) { return [q(i.group), q(i.text), state.done[i.id] ? 'Yes' : ''].join(','); }));
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }));
    a.download = 'stock-delivery-checklist.csv';
    document.body.appendChild(a); a.click(); a.remove();
    used();
  });
  $('dc-print').addEventListener('click', function () {
    if (!state.sites.length) return;
    // Print a copy at the top level of the page so nothing else takes up paper.
    var el = $('dc-print-sheet');
    if (!el) { el = document.createElement('div'); el.id = 'dc-print-sheet'; document.body.appendChild(el); }
    el.innerHTML = '<h1>Stock footage delivery checklist · ' + esc(list(state.sites)) + '</h1>' + $('dc-list').innerHTML;
    document.body.classList.add('dc-printing');
    used();
    window.print();
  });
  window.addEventListener('afterprint', function () { document.body.classList.remove('dc-printing'); });
  $('dc-reset').addEventListener('click', function () { state.done = {}; render(); });

  Array.prototype.forEach.call(root.querySelectorAll('[data-cta="tool"]'), function (a) {
    a.addEventListener('click', function () { if (window.dwEvent) window.dwEvent('tool-delivery-cta'); });
  });

  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.sites && saved.done) state = saved;
  } catch (e) {}
  Array.prototype.forEach.call(root.querySelectorAll('[data-site]'), function (c) { c.checked = state.sites.indexOf(c.getAttribute('data-site')) > -1; });
  render();
})();
