/* =====================================================================
   تقنيات الرشاقة والجمال — Premium Motion Controller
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

/* =====================================================================
   Hero background — underwater caustics (canvas, hero only)
   ===================================================================== */
(function () {
  'use strict';

  // Caustics: the net of focused light that water throws on a pool floor. Three
  // domain-warped wave trains interfere; the filaments are the zero crossings, so
  // they braid and pinch the way real caustics do instead of just scrolling.
  // PERF: the field is evaluated on a low-res buffer (~170x108) and bilinearly
  // upscaled, so cost is independent of viewport size. Sine comes from a LUT.
  var c = document.querySelector('.sbt-hero .bg-caustics-pool-canvas');
  if (!c) return;
  var hero = c.closest('.sbt-hero') || c.parentNode;

  // --- Advanced-editing knobs (universal runtime injects window.__ocKnobs) ---
  function ocKnob(k, d) { var K = window.__ocKnobs || {}; return K[k] != null ? +K[k] : d; }

  var SPEED = 3; // local time factor (replaces the global 3x time override)
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var ctx = c.getContext('2d');
  if (!ctx) return;
  var dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  var W = 0, H = 0;

  // Sine LUT. Power-of-two length so the wrap is a bitmask, and a negative
  // index masks correctly in two's complement.
  var LN = 2048, LMASK = LN - 1, LUT = new Float32Array(LN);
  for (var i = 0; i < LN; i++) LUT[i] = Math.sin(i / LN * Math.PI * 2);
  var LK = LN / (Math.PI * 2);
  function fsin(a) { return LUT[((a * LK) | 0) & LMASK]; }

  var buf = document.createElement('canvas');
  var bctx = buf.getContext('2d');
  var bw = 0, bh = 0, img = null, data = null;

  var scale = 1, sharp = 1, glow = 1, trains = 3;
  function seedKnobs() {
    scale = ocKnob('scale', 1);
    sharp = ocKnob('sharp', 1);
    glow = ocKnob('glow', 1);
    trains = Math.round(ocKnob('trains', 3));
  }
  seedKnobs();

  function resize(force) {
    var nw = c.clientWidth || hero.clientWidth || window.innerWidth;
    var nh = c.clientHeight || hero.clientHeight || window.innerHeight;
    if (!force && nw === W && nh === H && img) return false;
    W = nw; H = nh;
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bw = Math.max(80, Math.min(170, Math.round(W / 7.8)));
    bh = Math.max(52, Math.round(bw * (H / Math.max(1, W))));
    buf.width = bw; buf.height = bh;
    img = bctx.createImageData(bw, bh);
    data = img.data;
    // caustics are white-cyan light; only alpha varies per pixel
    for (var i = 0; i < bw * bh; i++) {
      data[i * 4] = 206; data[i * 4 + 1] = 244; data[i * 4 + 2] = 255;
    }
    return true;
  }
  resize(true);

  // Pointer, with a wandering virtual cursor when nobody is driving.
  // Position is relative to the canvas; moves outside the hero are ignored.
  var tx = 0.5, ty = 0.5, ex = 0.5, ey = 0.5, lastMove = -9999;
  window.addEventListener('pointermove', function (e) {
    var r = c.getBoundingClientRect();
    var x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) return;
    tx = x / Math.max(1, r.width); ty = y / Math.max(1, r.height);
    lastMove = Date.now();
  }, { passive: true });

  var start = Date.now(), t = 0, raf = 0, running = false, inView = true;

  function draw() {
    // Mobile/tablet browsers may drop and restore the canvas backing store,
    // which resets its size or transform: re-check every frame so the drawing
    // always covers the whole hero.
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) resize(true);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (Date.now() - lastMove > 2400) {
      tx = 0.5 + 0.3 * Math.sin(t * 0.21) * Math.cos(t * 0.13);
      ty = 0.5 + 0.24 * Math.sin(t * 0.17 + 1.1);
    }
    ex += (tx - ex) * 0.045;
    ey += (ty - ey) * 0.045;

    // The disturbance travels: the pool surface is pushed from where you are.
    var px = ex * bw, py = ey * bh;
    var k = 0.04 / scale;
    var t1 = t * 0.55, t2 = t * 0.41, t3 = t * 0.33;
    var sh = 0.4 * sharp;
    var p = 0;

    for (var y = 0; y < bh; y++) {
      var dy = y - py;
      for (var x = 0; x < bw; x++, p += 4) {
        var dx = x - px;
        // radial swell from the pointer. It has decayed to nothing past ~90
        // units, so most of the buffer skips the sqrt entirely.
        var d2 = dx * dx + dy * dy, swell = 0;
        if (d2 < 8100) {
          var r = Math.sqrt(d2);
          swell = fsin(r * 0.19 - t * 1.7) * (14 / (1 + r * 0.09));
        }

        var wx = x * k, wy = y * k;
        var f = fsin(wx * 6.1 + t1 + fsin(wy * 4.3 - t2) * 1.7 + swell * 0.06)
              + fsin(wy * 5.4 - t2 + fsin(wx * 3.7 + t3) * 1.5);
        if (trains > 2) f += fsin((wx + wy) * 4.0 + t3 * 1.3 + fsin((wx - wy) * 2.6 - t1) * 1.2);
        if (trains > 3) f += fsin((wx - wy * 0.6) * 7.2 - t1 * 0.8);

        // filaments live on the zero crossing: thin where |f| is small
        var a = 1 - Math.abs(f) * sh;
        if (a <= 0) { data[p + 3] = 0; continue; }
        a *= a; a *= a; a *= a;                 // ^8, a tight bright ridge
        var v = a * 255 * glow;
        data[p + 3] = v > 255 ? 255 : v;
      }
    }
    bctx.putImageData(img, 0, 0);

    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    ctx.globalCompositeOperation = 'lighter';
    // bloom pass first, then the crisp net over it
    ctx.globalAlpha = 0.4;
    ctx.drawImage(buf, -W * 0.035, -H * 0.035, W * 1.07, H * 1.07);
    ctx.globalAlpha = 0.92;
    ctx.drawImage(buf, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame() {
    if (!running) return;
    t = ((Date.now() - start) / 1000) * SPEED;
    draw();
    raf = requestAnimationFrame(frame);
  }

  // Run only while the tab is visible and the hero is on screen.
  function sync() {
    var should = !reduced && !document.hidden && inView;
    if (should && !running) {
      running = true;
      start = Date.now() - (t / SPEED) * 1000;
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  }

  function onResize() {
    // resizing clears the canvas: repaint now when no loop is running
    if (resize(false) && !running) { ex = tx; ey = ty; draw(); }
  }

  if (reduced) {
    // one still frame, no loop
    ex = tx; ey = ty; lastMove = Date.now();
    draw();
  } else {
    draw();
    sync();
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(onResize).observe(hero);
  }
  window.addEventListener('resize', onResize);

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    }).observe(hero);
  }

  document.addEventListener('visibilitychange', sync);
  c.addEventListener('contextrestored', function () { resize(true); if (!running) draw(); });

  // --- Knobs: live rebuild (idempotent; no rAF stacking, no new listeners) ---
  window.__ocReinit = function () { seedKnobs(); resize(true); if (!running) draw(); };
  window.__ocKnobsSchema = [
    { key: 'scale',  label: 'Wave scale', min: 0.6, max: 2.2, step: 0.1, default: 1 },
    { key: 'sharp',  label: 'Filament',   min: 0.6, max: 1.6, step: 0.05, default: 1 },
    { key: 'glow',   label: 'Brightness', min: 0.4, max: 1.8, step: 0.1, default: 1 },
    { key: 'trains', label: 'Wave trains', min: 2, max: 4, step: 1, default: 3 }
  ];
})();
