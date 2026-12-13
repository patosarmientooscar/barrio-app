/* ==========================================================================
   Barrio — Core App Controller, State Persistence & Showcase Bindings
   ========================================================================== */
(function () {
  var STORAGE_KEY = 'barrio_proto_v2';

  var I18N = {
    en: {
      eyebrow: 'Local Commerce in a Digital World',
      tagline: 'See what is inside your neighbourhood before you step inside.',
      showcaseDesc: 'Interactive discovery prototype for young urban consumers (18–30). Replaces cold directories with a calm map-first feed, upfront prices, 15s unedited shop reels, and a 3-Stop QR Passport—with zero online checkout.',
      quickJump: 'Jump to screen',
      jumpMap: 'Explore',
      jumpReels: 'Reels',
      jumpPass: 'Passport',
      jumpBlend: 'Route Blend',
      jumpMerchant: 'Merchant Setup',
      jumpQr: 'Scan Storefront QR',
      focusView: 'Phone-only',
      resetDemo: 'Reset demo',
      searchPlaceholder: 'Your postal code or a shop…',
      navExplore: 'Explore',
      navReels: 'Reels',
      navPass: 'Passport',
      navRoutes: 'Routes',
      navProfile: 'Profile'
    },
    es: {
      eyebrow: 'Comercio Local en un Mundo Digital',
      tagline: 'Mira qué hay dentro de tu barrio antes de cruzar la puerta.',
      showcaseDesc: 'Prototipo interactivo de descubrimiento para jóvenes urbanos (18–30). Sustituye directorios fríos por un mapa visual limpio, precios claros, reels de 15s sin editar y pasaporte QR de 3 paradas—sin venta online.',
      quickJump: 'Ir a pantalla',
      jumpMap: 'Explorar',
      jumpReels: 'Reels',
      jumpPass: 'Pasaporte',
      jumpBlend: 'Route Blend',
      jumpMerchant: 'Alta Comercio',
      jumpQr: 'Escanear QR',
      focusView: 'Solo móvil',
      resetDemo: 'Reiniciar',
      searchPlaceholder: 'Tu código postal o una tienda…',
      navExplore: 'Explorar',
      navReels: 'Reels',
      navPass: 'Pasaporte',
      navRoutes: 'Rutas',
      navProfile: 'Perfil'
    }
  };

  function defaultState() {
    return {
      tab: 'map',
      viewMode: 'map',
      zone: 'moncloa',
      activePostalCode: null,
      postalCenter: null,
      postalArea: null,
      filter: 'all',
      search: '',
      selectedShopId: null,
      savedIds: ['bruma-coffee', 'hilo-sur-vintage'],
      stamps: ['bruma-coffee'],
      redeemedRewardId: null,
      rsvpEventIds: [],
      selectedFriendId: 'nuria',
      activeRoute: null,
      userMoods: window.BarrioApp.DATA.userArchetype.defaultMoods.slice(),
      lang: 'en'
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return Object.assign(defaultState(), JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  var app = window.BarrioApp;
  app.state = loadState();

  app.saveState = function () {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(app.state));
    } catch (e) {}
  };

  app.getShop = function (id) {
    return app.DATA.shops.find(function (s) { return s.id === id; });
  };

  app.switchTab = function (tab) {
    app.state.tab = tab;
    app.saveState();

    document.querySelectorAll('.app-view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + tab);
    });
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });

    if (tab === 'map') {
      app.MapModule.render();
      app.MapModule.invalidateSize();
    }
    if (tab === 'reels') {
      app.ReelsModule.render();
      app.ReelsModule.resumeCurrent();
    } else {
      app.ReelsModule.pauseAll();
    }
    if (tab === 'passport') app.PassportModule.render();
    if (tab === 'routes') app.SocialModule.render();
    if (tab === 'profile') app.ProfileModule.render();
  };

  app.openShop = function (shopId) {
    app.ProfileModule.openShopModal(shopId);
  };

  app.openReel = function (shopId) {
    app.ReelsModule.jumpToShop(shopId);
  };

  app.openQrModal = function (shopId) {
    app.PassportModule.openQrScanner(shopId);
  };

  app.openMerchantModal = function () {
    app.ProfileModule.openMerchantModal();
  };

  app.toggleSave = function (shopId) {
    var idx = app.state.savedIds.indexOf(shopId);
    var shop = app.getShop(shopId);
    if (idx === -1) {
      app.state.savedIds.push(shopId);
      app.showToast('Saved ' + (shop ? shop.name : 'shop') + '.');
    } else {
      app.state.savedIds.splice(idx, 1);
      app.showToast('Removed from saved spots.');
    }
    app.saveState();
  };

  app.toggleRsvp = function (eventId) {
    var idx = app.state.rsvpEventIds.indexOf(eventId);
    if (idx === -1) {
      app.state.rsvpEventIds.push(eventId);
      app.showToast('RSVP confirmed.');
    } else {
      app.state.rsvpEventIds.splice(idx, 1);
      app.showToast('RSVP cancelled.');
    }
    app.saveState();
  };

  app.launchRouteOnMap = function (stopIds, title, preferredZone) {
    var zonesPresent = {};
    stopIds.forEach(function (id) {
      var s = app.getShop(id);
      if (s) zonesPresent[s.zone] = true;
    });
    var zoneKeys = Object.keys(zonesPresent);
    app.state.zone = preferredZone || (zoneKeys.length === 1 ? zoneKeys[0] : 'all');
    app.state.filter = 'all';
    app.state.viewMode = 'map';
    app.state.selectedShopId = stopIds[0] || null;
    app.state.activeRoute = { title: title, stops: stopIds };
    app.switchTab('map');
    app.showToast('Route loaded: ' + title);
  };

  app.clearActiveRoute = function () {
    app.state.activeRoute = null;
    app.saveState();
    app.MapModule.render();
  };

  app.resetDemo = function () {
    localStorage.removeItem(STORAGE_KEY);
    app.state = defaultState();
    app.saveState();
    applyLanguage(app.state.lang);
    app.switchTab('map');
    app.showToast('Demo state reset.');
  };

  app.showToast = function (msg) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2600);
  };

  app.fireConfetti = function () {
    var canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    canvas.width = canvas.offsetWidth || 374;
    canvas.height = canvas.offsetHeight || 740;

    var colors = ['#E05A3A', '#1A1716', '#1F9D68', '#E09120'];
    var pieces = [];
    for (var i = 0; i < 65; i++) {
      pieces.push({
        x: Math.random() * canvas.width,
        y: -15 - Math.random() * 140,
        w: 6 + Math.random() * 4,
        h: 7 + Math.random() * 5,
        vy: 2.5 + Math.random() * 3.4,
        vx: (Math.random() - 0.5) * 2,
        rot: Math.random() * Math.PI,
        color: colors[i % colors.length]
      });
    }

    var frame = 0;
    function tick() {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += 0.08;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (frame < 110) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(tick);
  };

  function applyLanguage(lang) {
    app.state.lang = lang;
    app.saveState();
    var dict = I18N[lang] || I18N.en;
    document.querySelectorAll('[data-i18n]').forEach(function (node) {
      var key = node.getAttribute('data-i18n');
      if (dict[key]) node.innerHTML = dict[key];
    });
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === lang);
    });
    var searchEl = document.getElementById('shop-search');
    if (searchEl && dict.searchPlaceholder) {
      searchEl.placeholder = dict.searchPlaceholder;
    }
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-tab').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        app.switchTab(tabBtn.getAttribute('data-tab'));
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach(function (bd) {
      bd.addEventListener('click', function () {
        var targetId = bd.getAttribute('data-close');
        if (targetId === 'shop-modal') app.ProfileModule.stopAudio();
        if (targetId) document.getElementById(targetId).classList.add('hidden');
      });
    });

    // Escape closes the topmost open layer (the search box keeps its own Escape handler)
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || (e.target && e.target.id === 'shop-search')) return;
      var openModals = Array.prototype.filter.call(document.querySelectorAll('.app-modal'), function (m) {
        return !m.classList.contains('hidden');
      });
      if (openModals.length) {
        var bd = openModals[openModals.length - 1].querySelector('.modal-backdrop');
        if (bd) bd.click();
        return;
      }
      var zonePop = document.getElementById('zone-popover');
      if (zonePop && !zonePop.classList.contains('hidden')) {
        zonePop.classList.add('hidden');
        var zoneBtn = document.getElementById('btn-zone-toggle');
        if (zoneBtn) { zoneBtn.setAttribute('aria-expanded', 'false'); zoneBtn.focus(); }
        return;
      }
      var realClose = document.querySelector('#real-card:not(.hidden) [data-rc="close"]');
      if (realClose) { realClose.click(); return; }
      if (app.state.tab === 'map' && app.state.selectedShopId) {
        app.state.selectedShopId = null;
        app.MapModule.render();
      }
    });

    document.querySelectorAll('.demo-jump').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var jump = btn.getAttribute('data-jump');
        document.querySelectorAll('.app-modal').forEach(function (m) { m.classList.add('hidden'); });
        if (jump === 'qr') {
          app.openQrModal();
        } else if (jump === 'merchant') {
          app.switchTab('profile');
          app.openMerchantModal();
        } else if (jump === 'blend') {
          app.switchTab('routes');
          app.SocialModule.setSubTab('blend');
        } else {
          app.switchTab(jump);
        }
      });
    });

    document.getElementById('btn-reset-desktop').addEventListener('click', function () {
      app.resetDemo();
    });

    document.getElementById('btn-focus-mode').addEventListener('click', function () {
      document.body.classList.add('focus-mode');
      document.getElementById('btn-exit-focus').classList.remove('hidden');
      app.MapModule.invalidateSize();
    });
    document.getElementById('btn-exit-focus').addEventListener('click', function () {
      document.body.classList.remove('focus-mode');
      document.getElementById('btn-exit-focus').classList.add('hidden');
      app.MapModule.invalidateSize();
    });

    document.querySelectorAll('.lang-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        applyLanguage(btn.getAttribute('data-lang'));
        app.switchTab(app.state.tab);
      });
    });
  }

  function bootstrap() {
    app.MapModule.init();
    app.ReelsModule.init();
    app.PassportModule.init();
    app.SocialModule.init();
    app.ProfileModule.init();

    bindGlobalEvents();
    applyLanguage(app.state.lang);

    // Hora real en la barra de estado del móvil
    var clock = document.querySelector('.status-time');
    function tickClock() {
      var d = new Date();
      if (clock) clock.textContent = d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
    }
    tickClock();
    setInterval(tickClock, 15000);
    app.switchTab(app.state.tab || 'map');
  }

  function start() {
    var ready = window.BarrioGoogleReady || Promise.resolve(false);
    ready.then(function (ok) {
      document.body.classList.toggle('maps-google', !!ok);
      bootstrap();
    }, function () { bootstrap(); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
