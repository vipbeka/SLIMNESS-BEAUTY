/* Shared by index.html and the generated SEO pages (/p/<slug>/, /c/<slug>/, 404). */
/* =====================================================================
   NAVBAR — hamburger (<768px) + «المزيد» dropdown (768–1279px)
   Runs on its own so the menu works even before the catalog loads.
   ===================================================================== */
(function () {
  'use strict';
  var links = document.getElementById('navLinks');
  var toggle = document.getElementById('navToggle');
  var more = document.getElementById('navMore');
  var moreBtn = document.getElementById('navMoreBtn');
  if (!links) return;

  function setMenu(open) {
    links.classList.toggle('open', open);
    if (toggle) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      var ic = toggle.querySelector('i');
      if (ic) { ic.classList.toggle('fa-bars', !open); ic.classList.toggle('fa-xmark', open); }
    }
  }
  function setMore(open) {
    if (!more || !moreBtn) return;
    more.classList.toggle('is-open', open);
    moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  if (toggle) toggle.addEventListener('click', function (e) {
    e.stopPropagation();
    setMenu(!links.classList.contains('open'));
  });
  if (moreBtn) moreBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    setMore(!more.classList.contains('is-open'));
  });

  // close after choosing a link (anchor jumps, return modal, track page)
  links.addEventListener('click', function (e) {
    if (e.target.closest('a, button.nav-link:not(.nav-more-btn)')) { setMore(false); setMenu(false); }
  });
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.navbar')) { setMore(false); setMenu(false); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (more && more.classList.contains('is-open')) { setMore(false); moreBtn.focus(); }
    else if (links.classList.contains('open')) { setMenu(false); if (toggle) toggle.focus(); }
  });
  // leaving the tablet/mobile ranges resets stale open states
  var mq = window.matchMedia('(min-width: 768px)');
  var onMq = function () { setMenu(false); setMore(false); };
  if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
})();
