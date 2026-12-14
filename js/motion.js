/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Premium Motion Controller
   One observer, transform/opacity-first motion, dynamic DOM safe.
   ===================================================================== */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var revealObserver = null;
  var mutationObserver = null;
  var refreshTimer = 0;
  var started = false;

  function all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function markReveal(element, className) {
    if (!element) return;
    element.classList.add(className || 'motion-reveal');
    element.classList.remove('reveal', 'visible');
  }

  function observeReveal(element) {
    if (!element || element.dataset.motionObserved === '1') return;
    element.dataset.motionObserved = '1';
    if (reducedMotion) {
      element.classList.add('motion-revealed');
      return;
    }
    if (revealObserver) revealObserver.observe(element);
  }

  function setupHeadings() {
    all('.section-head').forEach(function (head) {
      markReveal(head, 'motion-section-head');
      all(':scope > *', head).forEach(function (part) {
        part.classList.add('motion-section-part');
      });
      observeReveal(head);
    });
  }

  function setupStaggeredGrid(selector) {
    all(selector).forEach(function (grid) {
      all(':scope > *', grid).forEach(function (item, index) {
        item.classList.add('motion-stagger-item');
        item.style.setProperty('--motion-index', String(Math.min(index, 9)));
        observeReveal(item);
      });
    });
  }

  function setupBaseElements() {
    var navbar = document.querySelector('.navbar');
    var topBars = all('.top-announce, .ticker');
    var trust = document.querySelector('.trust-band');
    var footer = document.querySelector('.footer');

    if (navbar) navbar.classList.add('motion-navbar');
    topBars.forEach(function (bar) { bar.classList.add('motion-top-bar'); });
    if (trust) trust.classList.add('motion-trust');
    // Hero keeps its original static entrance; motion is reserved for the remaining sections.

    if (footer) {
      footer.classList.add('motion-footer-ready', 'motion-reveal');
      observeReveal(footer);
    }

    if (navbar) navbar.dataset.motionPrepared = '1';
    if (trust) {
      all('.trust-item', trust).forEach(function (item) { observeReveal(item); });
      trust.dataset.motionPrepared = '1';
    }
  }

  function setupHero() {
    // The SBT hero (.sbt-hero) has its own CSS entrance animation (css/brand-sbt.css).
  }

  function setupImages() {
    all('.product-image-wrap img').forEach(function (img) {
      var wrap = img.closest('.product-image-wrap');
      if (!wrap || img.dataset.motionImageBound === '1') return;
      img.dataset.motionImageBound = '1';
      wrap.classList.add('motion-image-loading');

      var finish = function () {
        wrap.classList.remove('motion-image-loading');
        wrap.classList.add('motion-image-loaded');
      };
      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', finish, { once: true });
      if (img.complete) finish();
    });
  }

  function setupDynamicCards() {
    setupStaggeredGrid('.categories-grid, .products-grid, .why-grid, .testi-grid, .collections-grid');
    setupImages();
    all('.cart-item').forEach(function (item, index) {
      if (item.dataset.motionCartBound === '1') return;
      item.dataset.motionCartBound = '1';
      item.classList.add('motion-cart-item');
      item.style.animationDelay = (Math.min(index, 8) * 0.06) + 's';
    });
  }

  function setupObserver() {
    if (reducedMotion || !('IntersectionObserver' in window)) {
      all('.motion-reveal, .motion-stagger-item, .motion-section-head').forEach(function (el) {
        el.classList.add('motion-revealed');
      });
      return;
    }
    if (revealObserver) return;
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('motion-revealed');
        revealObserver.unobserve(entry.target);
      });
    }, {
      root: null,
      rootMargin: '0px 0px -20% 0px',
      threshold: 0.01
    });
  }

  function refresh() {
    setupObserver();
    setupBaseElements();
    setupHeadings();
    setupHero();
    all('.reveal').forEach(function (el) {
      markReveal(el);
      observeReveal(el);
    });
    setupDynamicCards();
    if (window.scrollY > 10) {
      document.body.classList.add('motion-scroll-started');
    }
  }

  function startHomeTimeline() {
    if (started) return;
    started = true;
    refresh();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        document.body.classList.add('motion-home-ready');
      });
    });
  }

  function scheduleRefresh() {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(refresh, 80);
  }

  function init() {
    refresh();
    if (document.body) {
      mutationObserver = new MutationObserver(function (records) {
        var relevant = records.some(function (record) {
          return record.addedNodes && record.addedNodes.length > 0;
        });
        if (relevant) scheduleRefresh();
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }
    startHomeTimeline();
    window.addEventListener('scroll', function () {
      if (window.scrollY > 10) document.body.classList.add('motion-scroll-started');
    }, { passive: true });
  }

  window.NanoMotion = {
    refresh: refresh,
    start: startHomeTimeline,
    reducedMotion: reducedMotion
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
