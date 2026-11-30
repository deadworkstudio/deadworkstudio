// Starts each moment's frames from the beginning when it scrolls into view.
(function () {
  var all = document.querySelectorAll('[data-mo]');
  if (!('IntersectionObserver' in window)) { all.forEach(function (el) { el.classList.add('is-on'); }); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle('is-on', e.isIntersecting); });
  }, { threshold: 0.35 });
  all.forEach(function (el) { io.observe(el); });
})();
