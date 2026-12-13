/* ==========================================================================
   Barrio — Clean 15s Unedited Visual Discovery Reels Module
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.ReelsModule = (function () {
  var currentIndex = 0;
  var elapsed = 0;
  var isPaused = false;
  var showCC = true;
  var timerId = null;

  var SVG_HEART = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
  var SVG_TAG = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>';
  var SVG_QR = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>';
  var SVG_PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  var SVG_CLOSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  function init() {
    document.getElementById('btn-toggle-cc').addEventListener('click', function () {
      showCC = !showCC;
      this.classList.toggle('active', showCC);
      updateSubtitleVisibility();
    });

    document.getElementById('btn-reel-prev').addEventListener('click', function () {
      scrollToIndex(Math.max(0, currentIndex - 1));
    });

    document.getElementById('btn-reel-next').addEventListener('click', function () {
      var total = window.BarrioApp.DATA.shops.length;
      scrollToIndex(Math.min(total - 1, currentIndex + 1));
    });

    var feed = document.getElementById('reels-feed');
    feed.addEventListener('scroll', onFeedScroll, { passive: true });
  }

  function render() {
    var app = window.BarrioApp;
    var feed = document.getElementById('reels-feed');
    var savedIds = app.state.savedIds;

    feed.innerHTML = app.DATA.shops.map(function (shop, idx) {
      var isSaved = savedIds.indexOf(shop.id) !== -1;
      var crowdLabel = shop.crowd.charAt(0).toUpperCase() + shop.crowd.slice(1);
      var firstCaption = shop.reel.captions[0] ? shop.reel.captions[0].text : '';

      return (
        '<article class="reel-slide ' + (idx === currentIndex ? 'playing' : '') + '" data-index="' + idx + '" data-shop-id="' + shop.id + '">' +
          (shop.reel.video
            ? '<video class="reel-media reel-video" src="' + shop.reel.video + '" poster="' + shop.image + '" muted playsinline loop preload="metadata"></video>'
            : '<img class="reel-media reel-kb" src="' + shop.image + '" alt="' + shop.name + ' reel preview" style="' + kbVars(idx) + '--kb-dur:' + (shop.reel.duration || 15) + 's;" />') +
          '<div class="reel-grain" aria-hidden="true"></div>' +
          '<div class="reel-author">' +
            '<span class="reel-avatar" style="background:' + shop.pinColor + ';">' + shop.name.charAt(0) + '</span>' +
            '<span class="reel-author-text"><b>' + shop.name + '</b><span>' + postedAgo(shop) + '</span></span>' +
          '</div>' +
          '<div class="reel-heart-layer" aria-hidden="true"></div>' +
          '<div class="reel-gradient"></div>' +
          '<div class="reel-progress-track"><div class="reel-progress-fill" id="reel-progress-' + idx + '"></div></div>' +
          '<div class="reel-tap-area" data-index="' + idx + '"><div class="reel-pause-badge">' + SVG_PAUSE + '</div></div>' +

          '<div class="reel-side-rail">' +
            '<button type="button" class="reel-rail-btn ' + (isSaved ? 'saved' : '') + '" data-action="save" data-shop-id="' + shop.id + '">' +
              '<span class="rail-circle">' + SVG_HEART + '</span>' +
              '<span>' + (shop.reel.likes + (isSaved ? 1 : 0)) + '</span>' +
            '</button>' +
            '<button type="button" class="reel-rail-btn" data-action="prices" data-shop-id="' + shop.id + '">' +
              '<span class="rail-circle">' + SVG_TAG + '</span>' +
              '<span>Prices</span>' +
            '</button>' +
            '<button type="button" class="reel-rail-btn" data-action="qr" data-shop-id="' + shop.id + '">' +
              '<span class="rail-circle">' + SVG_QR + '</span>' +
              '<span>QR</span>' +
            '</button>' +
          '</div>' +

          '<div class="reel-bottom-info">' +
            '<div class="reel-subtitle-box" id="reel-cc-' + idx + '"><span>' + firstCaption + '</span></div>' +
            '<h3 class="reel-shop-title">' + shop.name + '</h3>' +
            '<div class="reel-meta-line">' +
              '<span>' + shop.priceBracket + ' (' + shop.avgSpend + ')</span>' +
              '<span>·</span>' +
              '<span>' + crowdLabel + '</span>' +
              '<span>·</span>' +
              '<span data-dist-for="' + shop.id + '" data-dist-long>' + app.walkText(shop) + '</span>' +
            '</div>' +
            '<button type="button" class="reel-open-btn" data-action="profile" data-shop-id="' + shop.id + '">View shop &amp; prices</button>' +
          '</div>' +

          '<div class="reel-price-drawer hidden" id="reel-price-drawer-' + shop.id + '">' +
            '<h4>' +
              '<span>Upfront Prices · ' + shop.name + '</span>' +
              '<button type="button" data-action="close-prices" data-shop-id="' + shop.id + '" style="display:inline-flex;">' + SVG_CLOSE + '</button>' +
            '</h4>' +
            shop.featuredProducts.slice(0, 3).map(function (p) {
              return '<div class="price-peek-item"><span>' + p.name + '</span><strong>' + p.price + '</strong></div>';
            }).join('') +
            (shop.studentDiscount ? '<div style="margin-top:8px;font-size:11.5px;font-weight:600;color:#1F9D68;">' + shop.studentDiscount + '</div>' : '') +
          '</div>' +
        '</article>'
      );
    }).join('');

    bindSlideEvents();
    updateSubtitleVisibility();
    syncActiveSlideClass();
  }

  function bindSlideEvents() {
    var feed = document.getElementById('reels-feed');

    feed.querySelectorAll('.reel-tap-area').forEach(function (area) {
      var downAt = 0, holdT = null, held = false, lastTap = 0, singleT = null;
      area.addEventListener('pointerdown', function () {
        downAt = performance.now();
        held = false;
        holdT = setTimeout(function () { held = true; setPaused(true, area); }, 220);
      });
      function up(e) {
        clearTimeout(holdT);
        if (!downAt) return;
        downAt = 0;
        if (held) { setPaused(false, area); return; }
        var now = performance.now();
        if (now - lastTap < 280) {
          clearTimeout(singleT);
          lastTap = 0;
          likeBurst(area, e);
          return;
        }
        lastTap = now;
        singleT = setTimeout(function () { setPaused(!isPaused, area); }, 260);
      }
      area.addEventListener('pointerup', up);
      area.addEventListener('pointercancel', function () { clearTimeout(holdT); if (held) setPaused(false, area); downAt = 0; });
    });

    feed.querySelectorAll('[data-action="save"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.BarrioApp.toggleSave(btn.getAttribute('data-shop-id'));
        render();
        scrollToIndex(currentIndex, true);
      });
    });

    feed.querySelectorAll('[data-action="qr"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.BarrioApp.openQrModal(btn.getAttribute('data-shop-id'));
      });
    });

    feed.querySelectorAll('[data-action="profile"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        window.BarrioApp.openShop(btn.getAttribute('data-shop-id'));
      });
    });

    feed.querySelectorAll('[data-action="prices"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.getElementById('reel-price-drawer-' + btn.getAttribute('data-shop-id')).classList.remove('hidden');
      });
    });

    feed.querySelectorAll('[data-action="close-prices"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.getElementById('reel-price-drawer-' + btn.getAttribute('data-shop-id')).classList.add('hidden');
      });
    });
  }

  function kbVars(idx) {
    // Cada reel se mueve distinto, como una cámara en mano
    var presets = [
      [1.04, 1.16, -2, 1, 2, -2], [1.14, 1.03, 2, -1, -1, 2], [1.05, 1.15, 0, 2, 1, -1], [1.12, 1.04, -1, -2, 2, 1]
    ];
    var p = presets[idx % presets.length];
    return '--kb-s0:' + p[0] + ';--kb-s1:' + p[1] + ';--kb-x0:' + p[2] + '%;--kb-y0:' + p[3] + '%;--kb-x1:' + p[4] + '%;--kb-y1:' + p[5] + '%;';
  }

  function postedAgo(shop) {
    var t = window.BarrioApp.t;
    var left = shop.reel.expiresInHours || 24;
    var ago = Math.max(1, 48 - left);
    return t('Hace ' + ago + ' h · sin editar · caduca en ' + left + ' h', ago + 'h ago · unedited · expires in ' + left + 'h');
  }

  function setPaused(p, area) {
    isPaused = p;
    var slide = area.closest('.reel-slide');
    slide.classList.toggle('paused', p);
    slide.classList.toggle('playing', !p);
    var v = slide.querySelector('video');
    if (v) { if (p) v.pause(); else v.play().catch(function () {}); }
  }

  function likeBurst(area, e) {
    var app = window.BarrioApp;
    var slide = area.closest('.reel-slide');
    var id = slide.getAttribute('data-shop-id');
    var layer = slide.querySelector('.reel-heart-layer');
    var r = slide.getBoundingClientRect();
    var h = document.createElement('span');
    h.className = 'reel-heart-burst';
    h.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
    h.style.left = ((e && e.clientX ? e.clientX - r.left : r.width / 2)) + 'px';
    h.style.top = ((e && e.clientY ? e.clientY - r.top : r.height / 2)) + 'px';
    h.style.setProperty('--tilt', (Math.random() * 30 - 15) + 'deg');
    layer.appendChild(h);
    setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 900);
    app.haptic(12);
    if (app.state.savedIds.indexOf(id) === -1) {
      app.toggleSave(id);
      var btn = slide.querySelector('[data-action="save"]');
      if (btn) {
        btn.classList.add('saved', 'pop');
        var n = btn.querySelector('span:last-child');
        if (n) n.textContent = parseInt(n.textContent, 10) + 1;
      }
    }
  }

  function updateSubtitleVisibility() {
    document.querySelectorAll('.reel-subtitle-box').forEach(function (el) {
      el.classList.toggle('hidden', !showCC);
    });
  }

  function onFeedScroll() {
    var feed = document.getElementById('reels-feed');
    if (!feed.clientHeight) return;
    var newIdx = Math.round(feed.scrollTop / feed.clientHeight);
    if (newIdx !== currentIndex && newIdx >= 0 && newIdx < window.BarrioApp.DATA.shops.length) {
      currentIndex = newIdx;
      elapsed = 0;
      isPaused = false;
      syncActiveSlideClass();
    }
  }

  function syncActiveSlideClass() {
    document.querySelectorAll('.reel-slide').forEach(function (slide, idx) {
      var active = idx === currentIndex;
      var wasActive = slide.classList.contains('is-current');
      slide.classList.toggle('is-current', active);
      slide.classList.toggle('playing', active && !isPaused);
      slide.classList.remove('paused');
      var kb = slide.querySelector('.reel-kb');
      if (kb && active && !wasActive) { kb.style.animationName = 'none'; void kb.offsetWidth; kb.style.animationName = ''; }
      var v = slide.querySelector('video');
      if (v) {
        if (active) { try { v.currentTime = 0; } catch (e) {} v.play().catch(function () {}); }
        else v.pause();
      }
      var bar = slide.querySelector('.reel-progress-fill');
      if (bar && !active) bar.style.width = '0%';
    });
  }

  function scrollToIndex(idx, instant) {
    var feed = document.getElementById('reels-feed');
    currentIndex = idx;
    elapsed = 0;
    isPaused = false;
    if (feed) {
      feed.scrollTo({
        top: idx * feed.clientHeight,
        behavior: instant ? 'auto' : 'smooth'
      });
    }
    syncActiveSlideClass();
  }

  function jumpToShop(shopId) {
    var idx = window.BarrioApp.DATA.shops.findIndex(function (s) { return s.id === shopId; });
    if (idx === -1) idx = 0;
    window.BarrioApp.switchTab('reels');
    setTimeout(function () { scrollToIndex(idx, true); }, 30);
  }

  var lastTs = 0;
  function startTicker() {
    stopTicker();
    lastTs = performance.now();
    function frame(now) {
      timerId = requestAnimationFrame(frame);
      var dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (window.BarrioApp.state.tab !== 'reels' || isPaused) return;
      var shops = window.BarrioApp.DATA.shops;
      var shop = shops[currentIndex];
      if (!shop) return;

      var dur = shop.reel.duration || 15;
      elapsed += dt;
      if (elapsed >= dur) {
        // Siguiente reel automáticamente (vuelve al primero al final)
        scrollToIndex((currentIndex + 1) % shops.length);
        return;
      }

      var bar = document.getElementById('reel-progress-' + currentIndex);
      if (bar) bar.style.width = Math.min(100, (elapsed / dur) * 100) + '%';

      var ccEl = document.getElementById('reel-cc-' + currentIndex);
      if (ccEl && shop.reel.captions) {
        var activeCap = shop.reel.captions[0];
        for (var i = 0; i < shop.reel.captions.length; i++) {
          if (elapsed >= shop.reel.captions[i].t) activeCap = shop.reel.captions[i];
        }
        if (activeCap && ccEl.getAttribute('data-cap') !== activeCap.text) {
          ccEl.setAttribute('data-cap', activeCap.text);
          ccEl.innerHTML = '<span class="cc-swap">' + activeCap.text + '</span>';
        }
      }
    }
    timerId = requestAnimationFrame(frame);
  }

  function stopTicker() {
    if (timerId) {
      cancelAnimationFrame(timerId);
      timerId = null;
    }
    document.querySelectorAll('.reel-slide video').forEach(function (v) { v.pause(); });
  }

  return {
    init: init,
    render: render,
    jumpToShop: jumpToShop,
    resumeCurrent: startTicker,
    pauseAll: stopTicker
  };
})();
