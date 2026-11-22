/* Journey concept · case studies and work index.
   Scarf progress bar, trail-style table of contents, gentle reveals. */
(function () {
  'use strict';

  var doc = document.documentElement;
  var bar = document.querySelector('.progress-bar');
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var sections = [];
  var maxFound = -1;
  var activeIndex = -2;
  var ticking = false;

  Array.prototype.forEach.call(document.querySelectorAll('.cs-toc a[href^="#"]'), function (link) {
    var target = document.getElementById(decodeURIComponent(link.getAttribute('href').slice(1)));
    if (target) sections.push({ link: link, target: target });
  });

  function update() {
    ticking = false;
    var y = window.pageYOffset || doc.scrollTop || 0;
    var max = doc.scrollHeight - window.innerHeight;

    if (bar) {
      bar.style.setProperty('--p', max > 0 ? Math.min(1, Math.max(0, y / max)).toFixed(4) : '0');
    }

    if (!sections.length) return;

    var line = window.innerHeight * 0.3;
    var current = -1;
    for (var i = 0; i < sections.length; i++) {
      if (sections[i].target.getBoundingClientRect().top <= line) current = i;
    }
    if (max > 0 && y >= max - 2) current = sections.length - 1;
    if (current === activeIndex) return;

    activeIndex = current;
    if (current > maxFound) maxFound = current;

    sections.forEach(function (s, idx) {
      var on = idx === current;
      s.link.classList.toggle('is-active', on);
      s.link.classList.toggle('is-found', idx <= maxFound);
      if (on) {
        s.link.setAttribute('aria-current', 'location');
      } else {
        s.link.removeAttribute('aria-current');
      }
    });
  }

  function requestUpdate() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  }

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  update();

  var reveals = document.querySelectorAll('.reveal');
  if (!reveals.length) return;

  if (reduce || !('IntersectionObserver' in window)) {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add('in'); });
    return;
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      io.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });

  var fold = window.innerHeight * 0.95;
  Array.prototype.forEach.call(reveals, function (el) {
    // Anything already on screen stays put, so nothing flickers on load.
    if (el.getBoundingClientRect().top < fold) {
      el.classList.add('in');
    } else {
      io.observe(el);
    }
  });
  doc.classList.add('reveal-ready');
})();
