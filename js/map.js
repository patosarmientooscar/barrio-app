/* ==========================================================================
   Barrio — Real Street-Level Madrid Map (Leaflet) & Airbnb-Style List
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.MapModule = (function () {
  var map = null;
  var pinsLayer = null;
  var chainsLayer = null;
  var routeLayer = null;
  var userLayer = null;
  var lastZone = null;
  var lastRouteKey = null;
  var dropPinsOnce = false;
  var postalLayer = null;
  var liveUserMarker = null;
  var liveLayer = null;
  var liveAccuracy = null;
  var markersById = {};
  var realLayer = null;
  var realShops = {};
  var realStatus = 'idle';
  var realLastKey = null;
  var realMoveT = null;
  var shadowed = {};
  var carouselKey = null;
  var carouselScrollLock = false;
  var suggestIdx = -1;
  var placeT = null;
  var placeQuery = '';
  var RECENTS_KEY = 'barrio_recent_cp';
  var scanTimers = [];
  var lastPostalRun = null;

  var SVG_CLOSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var SVG_GRID = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';
  var SVG_MAP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/></svg>';
  var SVG_PLAY = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';
  var SVG_HEART = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

  function init() {
    initLeaflet();

    var searchInput = document.getElementById('shop-search');
    var clearSearchBtn = document.getElementById('btn-clear-search');

    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        var raw = e.target.value.trim();
        var val = raw.toLowerCase();
        var st = window.BarrioApp.state;

        if (clearSearchBtn) {
          clearSearchBtn.classList.toggle('hidden', raw.length === 0);
        }

        // Solo dígitos → modo código postal (autocompletado + búsqueda animada)
        if (/^\d+$/.test(raw)) {
          renderPostalSuggestions(raw);
          if (raw.length < 5) lastPostalRun = null;
          if (raw.length === 5) {
            runPostalSearch(raw);
          }
          return;
        }
        if (!raw) {
          clearPostal();
          st.search = '';
          render();
          return;
        }
        // Texto → sugerencias de lugares (metro, barrios, calles) y tiendas
        if (st.search) { st.search = ''; render(); }
        clearTimeout(placeT);
        var q = raw;
        renderPlaceSuggestions(q, true);
        placeT = setTimeout(function () { renderPlaceSuggestions(q, false); }, 260);
      });
    }

    if (searchInput) {
      searchInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          var v = searchInput.value.trim();
          if (/^\d+$/.test(v)) {
            e.preventDefault();
            runPostalSearch(v, true);
          } else if (v.length >= 2) {
            e.preventDefault();
            var first = document.querySelector('#cp-suggest .cp-suggest-item:not(.is-locate)');
            if (first) first.click();
            else window.BarrioApp.searchPlaces(v).then(function (list) {
              if (list.length) runPlaceSearch(list[0]);
              else shakePill(txt('No encontramos ese sitio en Madrid', 'We could not find that place in Madrid'));
            });
          }
        }
      });
      searchInput.addEventListener('blur', function () {
        setTimeout(hidePostalSuggestions, 150);
      });
    }

    if (clearSearchBtn && searchInput) {
      clearSearchBtn.addEventListener('click', function () {
        cancelPostalScan();
        hidePostalSuggestions();
        lastPostalRun = null;
        clearPostal();
        searchInput.value = '';
        window.BarrioApp.state.search = '';
        window.BarrioApp.state.activePostalCode = null;
        clearSearchBtn.classList.add('hidden');
        render();
      });
    }

    var zoneBtn = document.getElementById('btn-zone-toggle');
    var popover = document.getElementById('zone-popover');
    zoneBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = popover.classList.toggle('hidden');
      zoneBtn.setAttribute('aria-expanded', String(!open));
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('#zone-popover') && !e.target.closest('#btn-zone-toggle')) {
        popover.classList.add('hidden');
        zoneBtn.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('btn-view-toggle').addEventListener('click', function () {
      var st = window.BarrioApp.state;
      closeRealCard();
      st.viewMode = st.viewMode === 'map' ? 'list' : 'map';
      st.selectedShopId = null;
      render();
      if (st.viewMode === 'map') invalidateSize();
    });

    document.getElementById('btn-clear-route').addEventListener('click', function () {
      window.BarrioApp.clearActiveRoute();
    });

    document.getElementById('btn-zoom-in').addEventListener('click', function () {
      if (map) map.zoomIn();
    });

    document.getElementById('btn-zoom-out').addEventListener('click', function () {
      if (map) map.zoomOut();
    });

    document.getElementById('btn-recenter').addEventListener('click', function () {
      var app = window.BarrioApp;
      app.haptic();
      if (app.Geo.status === 'live' && app.Geo.pos) {
        clearPostal();
        app.state.selectedShopId = null;
        map.flyTo(app.Geo.pos, Math.max(map.getZoom(), 16), { duration: 0.7 });
        render();
        return;
      }
      app.startLocation();
    });

    bindGeo();
    bindSearchExtras(searchInput);
    try {
      if (localStorage.getItem('barrio_geo_ok') !== '1') {
        var rb = document.getElementById('btn-recenter');
        rb.classList.add('is-hint');
        rb.addEventListener('click', function () { rb.classList.remove('is-hint'); }, { once: true });
      }
    } catch (e) {}

    window.addEventListener('resize', invalidateSize);
  }

  function initLeaflet() {
    var mapEl = document.getElementById('leaflet-map');
    if (!mapEl) return;

    if (typeof L === 'undefined') {
      mapEl.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;padding:24px;text-align:center;color:#7a5a5e;font-size:13px;">Interactive map tiles require an active internet connection. Switch to List view below to browse all 8 shops.</div>';
      return;
    }

    var st = window.BarrioApp.state;
    var zoneObj = window.BarrioApp.DATA.zones.find(function (z) { return z.id === st.zone; }) || window.BarrioApp.DATA.zones[0];
    lastZone = zoneObj.id;

    map = L.map(mapEl, {
      center: zoneObj.center,
      zoom: zoneObj.zoom,
      minZoom: 12,
      maxZoom: 18,
      zoomControl: false,
      attributionControl: true,
      inertia: true,
      inertiaDeceleration: 2400,
      tap: true
    });

    map.attributionControl.setPrefix(false);

    if (L.isGoogle) {
      var attr = document.createElement('div');
      attr.className = 'osm-attrib';
      attr.textContent = '© OpenStreetMap';
      document.getElementById('map-container').appendChild(attr);
    }
    if (!L.isGoogle) L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      maxNativeZoom: 18,
      attribution: '&copy; Esri &copy; OpenStreetMap'
    }).addTo(map);

    chainsLayer = L.layerGroup().addTo(map);
    routeLayer = L.layerGroup().addTo(map);
    userLayer = L.layerGroup().addTo(map);
    realLayer = L.layerGroup().addTo(map);
    postalLayer = L.layerGroup().addTo(map);
    liveLayer = L.layerGroup().addTo(map);
    pinsLayer = L.layerGroup().addTo(map);

    map.on('click', function () {
      closeRealCard();
      if (window.BarrioApp.state.selectedShopId) {
        window.BarrioApp.state.selectedShopId = null;
        render();
      }
    });

    map.on('zoomend', syncZoomClass);
    map.on('zoomend', function () { drawRealShops(); });
    map.on('moveend', function () {
      clearTimeout(realMoveT);
      realMoveT = setTimeout(function () {
        loadRealView();
        if (map.getZoom() >= 15) loadGoogleNearby([map.getCenter().lat, map.getCenter().lng], 700);
      }, 450);
    });
    syncZoomClass();
    setTimeout(loadRealView, 400);

    setTimeout(invalidateSize, 120);
  }

  function invalidateSize() {
    if (map) {
      setTimeout(function () {
        map.invalidateSize({ animate: false });
      }, 60);
    }
  }

  function flyToActiveZone(immediate) {
    if (!map) return;
    var st = window.BarrioApp.state;
    var zoneObj = window.BarrioApp.DATA.zones.find(function (z) { return z.id === st.zone; }) || window.BarrioApp.DATA.zones[0];

    if (st.zone === 'all') {
      var pts = window.BarrioApp.DATA.shops.map(function (s) { return [s.lat, s.lng]; });
      if (pts.length) {
        map.fitBounds(pts, {
          paddingTopLeft: [28, 125],
          paddingBottomRight: [28, 95],
          maxZoom: 15,
          animate: !immediate
        });
        return;
      }
    }

    if (immediate) {
      map.setView(zoneObj.center, zoneObj.zoom, { animate: true });
    } else {
      map.flyTo(zoneObj.center, zoneObj.zoom, { duration: 0.65 });
    }
  }

  function panToShopWithOffset(shop) {
    if (!map || !shop) return;
    var z = Math.max(map.getZoom(), 15);
    var pt = map.project([shop.lat, shop.lng], z);
    // Offset upward slightly in pixels so the bottom preview card never hides the pin
    var sheetOpen = !!document.querySelector('#map-preview-sheet:not(.hidden)') || !!window.BarrioApp.state.selectedShopId;
    pt.y += sheetOpen ? 85 : 45;
    var targetLatLng = map.unproject(pt, z);
    map.panTo(targetLatLng, { animate: true, duration: 0.35 });
  }

  function getFilteredShops() {
    var app = window.BarrioApp;
    var st = app.state;
    return app.DATA.shops.filter(function (s) {
      if (st.zone !== 'all' && s.zone !== st.zone) return false;
      if (st.filter !== 'all') {
        if (st.filter === 'open' && !app.openInfo(s).open) return false;
        else if (st.filter === 'promos' && !s.promo) return false;
        else if (st.filter === 'under15' && !s.under15) return false;
        else if (st.filter === 'student' && !s.studentDiscount) return false;
        else if (st.filter === 'quiet' && s.crowd !== 'quiet') return false;
        else if (st.filter === 'accessible' && s.accessibility.indexOf('Stroller OK') === -1 && s.accessibility.indexOf('Step-free') === -1) return false;
        else if (['open', 'promos', 'under15', 'student', 'quiet', 'accessible'].indexOf(st.filter) === -1) {
          if (s.moodTags.indexOf(st.filter) === -1) return false;
        }
      }
      if (st.search) {
        var hay = [
          s.name, s.category, s.address, s.landmark, s.postalCode || '',
          s.moodTags.join(' '),
          s.featuredProducts.map(function (p) { return p.name + ' ' + p.price; }).join(' ')
        ].join(' ').toLowerCase();
        if (hay.indexOf(st.search) === -1) return false;
      }
      return true;
    });
  }

  function render() {
    var app = window.BarrioApp;
    var st = app.state;
    var zoneObj = app.DATA.zones.find(function (z) { return z.id === st.zone; }) || app.DATA.zones[0];

    updateZoneLabel(zoneObj);

    // Zone dropdown popover
    var popover = document.getElementById('zone-popover');
    popover.innerHTML = app.DATA.zones.map(function (z) {
      var active = z.id === st.zone;
      var cpTag = z.postalCode ? '<span class="zone-cp-tag">' + z.postalCode + '</span>' : '';
      return (
        '<button type="button" class="zone-option ' + (active ? 'active' : '') + '" data-zone="' + z.id + '">' +
          '<span>' + z.label + '</span>' +
          (active ? '<span>✓</span>' : cpTag) +
        '</button>'
      );
    }).join('');
    popover.querySelectorAll('.zone-option').forEach(function (opt) {
      opt.addEventListener('click', function () {
        cancelPostalScan();
        clearPostal();
        st.zone = opt.getAttribute('data-zone');
        st.selectedShopId = null;
        popover.classList.add('hidden');
        render();
      });
    });

    // Filter strip
    var filterEl = document.getElementById('filter-strip');
    var prevKind = null;
    filterEl.innerHTML = app.DATA.moodFilters.map(function (f) {
      var lbl = f.es ? app.t(f.es, f.label) : f.label;
      var sep = f.kind === 'vibe' && prevKind === 'practical' ? '<span class="filter-sep" aria-hidden="true"></span>' : '';
      prevKind = f.kind;
      return sep + '<button type="button" class="filter-pill ' + (f.kind === 'vibe' ? 'is-vibe ' : '') + (f.id === st.filter ? 'active' : '') + '" data-filter="' + f.id + '">' +
        (f.id === 'open' ? '<i class="open-dot"></i>' : f.id === 'promos' ? '<i class="promo-dot"></i>' : '') + lbl + '</button>';
    }).join('');
    filterEl.querySelectorAll('.filter-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        st.filter = btn.getAttribute('data-filter');
        st.selectedShopId = null;
        window.BarrioApp.haptic(6);
        dropPinsOnce = true;
        render();
      });
    });

    // Active route banner
    var routeBanner = document.getElementById('active-route-banner');
    if (st.activeRoute && st.activeRoute.stops.length) {
      routeBanner.classList.remove('hidden');
      document.getElementById('active-route-title').textContent = st.activeRoute.title;
    } else {
      routeBanner.classList.add('hidden');
    }

    var filtered = getFilteredShops();
    renderRealLegend(false);

    document.getElementById('map-container').classList.toggle('hidden', st.viewMode !== 'map');
    document.getElementById('list-container').classList.toggle('hidden', st.viewMode !== 'list');

    var viewToggleBtn = document.getElementById('btn-view-toggle');
    var showPreview = st.viewMode === 'map' && filtered.some(function (s) { return s.id === st.selectedShopId; });
    viewToggleBtn.classList.toggle('hidden', showPreview);
    viewToggleBtn.innerHTML = st.viewMode === 'map'
      ? SVG_GRID + '<span>Tiles (' + filtered.length + ')</span>'
      : SVG_MAP + '<span>Map</span>';

    if (st.viewMode === 'map') {
      renderMapLayers(zoneObj, filtered);
      renderPreviewSheet(filtered);
    } else {
      renderListView(filtered);
    }
  }

  function renderMapLayers(zoneObj, shops) {
    if (!map) return;
    var app = window.BarrioApp;
    var st = app.state;
    renderPostalArea();

    // Fly smoothly if zone changed
    if (lastZone !== st.zone) {
      lastZone = st.zone;
      if (!st.activeRoute) {
        flyToActiveZone(false);
      }
    }

    // Muted commercial chains
    chainsLayer.clearLayers();
    if (realStatus !== 'ok') zoneObj.chains.forEach(function (c) {
      var icon = L.divIcon({
        className: 'barrio-chain-icon',
        html: '<div class="map-chain-marker">' + c.name + '</div>',
        iconSize: [0, 0]
      });
      L.marker([c.lat, c.lng], { icon: icon, interactive: false }).addTo(chainsLayer);
    });

    // User GPS beacon
    userLayer.clearLayers();
    var geoLive = app.Geo.status === 'live' && app.Geo.pos;
    if (zoneObj.userLoc && !geoLive && !st.activePostalCode) {
      var userIcon = L.divIcon({
        className: 'barrio-user-icon',
        html: '<div class="user-gps-beacon" title="Your location"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8]
      });
      L.marker(zoneObj.userLoc, { icon: userIcon, interactive: false, zIndexOffset: 200 }).addTo(userLayer);
    }

    // Route Polyline
    routeLayer.clearLayers();
    var routeKey = st.activeRoute ? st.activeRoute.stops.join(',') : null;
    if (st.activeRoute && st.activeRoute.stops.length > 1) {
      var routePts = st.activeRoute.stops.map(function (id) {
        var shop = window.BarrioApp.getShop(id);
        return shop ? [shop.lat, shop.lng] : null;
      }).filter(Boolean);

      if (routePts.length > 1) {
        L.polyline(routePts, { color: '#FFFFFF', weight: 6, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
        L.polyline(routePts, { color: '#f2735a', weight: 3.5, dashArray: '6 7', opacity: 0.96, lineCap: 'round', lineJoin: 'round' }).addTo(routeLayer);
        if (lastRouteKey !== routeKey) {
          lastRouteKey = routeKey;
          map.fitBounds(routePts, {
            paddingTopLeft: [34, 125],
            paddingBottomRight: [34, 175],
            maxZoom: 16
          });
        }
      }
    } else {
      lastRouteKey = null;
    }

    // Vibrant Airbnb-style Indie Shop Markers
    pinsLayer.clearLayers();
    markersById = {};
    shops.forEach(function (s, pinIdx) {
      var isSelected = st.selectedShopId === s.id;
      var routeIdx = st.activeRoute ? st.activeRoute.stops.indexOf(s.id) : -1;
      var routeBadge = routeIdx !== -1 ? '<span class="pin-route-num">' + (routeIdx + 1) + '</span>' : '';
      var labelHtml =
        '<div class="indie-pin-wrap ' + (isSelected ? 'selected' : '') + (dropPinsOnce ? ' pin-drop' : '') + '"' +
          (dropPinsOnce ? ' style="--pin-i:' + pinIdx + ';"' : '') + '>' +
          '<span class="pin-bubble">' +
            routeBadge +
            '<span class="pin-crowd-dot crowd-' + s.crowd + '"></span>' +
            '<span>' + (s.shortName || s.name.split(' ')[0]) + '</span>' +
            '<span class="pin-price">' + s.priceBracket + '</span>' +
            (s.promo ? '<span class="pin-promo" title="Promo">%</span>' : '') +
          '</span>' +
        '</div>';

      var icon = L.divIcon({
        className: 'barrio-pin-icon',
        html: labelHtml,
        iconSize: [0, 0]
      });

      var marker = L.marker([s.lat, s.lng], {
        icon: icon,
        zIndexOffset: isSelected ? 900 : 300
      });

      marker.on('click', function (e) {
        L.DomEvent.stopPropagation(e);
        app.haptic(6);
        closeRealCard();
        st.selectedShopId = s.id;
        panToShopWithOffset(s);
        render();
      });

      marker.addTo(pinsLayer);
      markersById[s.id] = marker;
    });
    dropPinsOnce = false;
  }

  /* ---------- Carrusel de tiendas (deslizable, sincronizado con los pines) ---------- */
  var SVG_WALK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 3v6M7 13l2-4 4 1 3 3 3 1"/></svg>';
  var SVG_ROUTE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';

  function statusHtml(shop) {
    var o = window.BarrioApp.openInfo(shop);
    return '<span class="sc-status ' + (o.open ? (o.soon ? 'is-soon' : 'is-open') : 'is-closed') + '"><i></i>' + o.label + '</span>';
  }

  function renderPreviewSheet(shops) {
    var app = window.BarrioApp;
    var sheet = document.getElementById('map-preview-sheet');
    var st = app.state;
    var sel = shops.find(function (s) { return s.id === st.selectedShopId; });

    if (!sel) {
      sheet.classList.add('hidden');
      sheet.innerHTML = '';
      carouselKey = null;
      return;
    }

    var ordered = app.sortByDistance(shops);
    var key = ordered.map(function (s) { return s.id; }).join(',') + '|' + st.lang + '|' + st.savedIds.join(',') + '|' + app.getOrigin().source;
    var fresh = key !== carouselKey;

    if (fresh) {
      carouselKey = key;
      sheet.innerHTML =
        '<div class="sc-grab" aria-hidden="true"><i></i></div>' +
        '<div class="sc-track" id="sc-track">' +
        ordered.map(function (s) {
          var saved = st.savedIds.indexOf(s.id) !== -1;
          return (
            '<article class="sc-card" data-shop-id="' + s.id + '">' +
              '<div class="sc-top">' +
                '<button type="button" class="sc-thumb" data-sc="reel" aria-label="' + app.t('Ver reel', 'Play reel') + '">' +
                  '<img src="' + s.image + '" alt="" />' +
                  '<span class="sc-play">' + SVG_PLAY + '</span>' +
                '</button>' +
                '<div class="sc-body">' +
                  '<div class="sc-title-row">' +
                    '<h3>' + s.name + '</h3>' +
                    '<button type="button" class="sc-heart ' + (saved ? 'saved' : '') + '" data-sc="save" aria-label="' + app.t('Guardar', 'Save') + '">' + SVG_HEART + '</button>' +
                  '</div>' +
                  '<p class="sc-meta">' + s.category + ' · ' + s.priceBracket + ' ' + s.avgSpend + '</p>' +
                  statusHtml(s) +
                  '<p class="sc-dist">' + SVG_WALK + '<span data-dist-for="' + s.id + '">' + app.walkShort(s) + '</span></p>' +
                  (app.metroText([s.lat, s.lng]) ? '<p class="sc-metro"><i class="metro-m">M</i>' + app.metroText([s.lat, s.lng]) + '</p>' : '') +
                '</div>' +
              '</div>' +
              promoHtml(s) +
              '<div class="sc-actions">' +
                '<a class="btn-soft sc-go" data-sc="go" href="' + app.directionsUrl(s) + '" target="_blank" rel="noopener">' + SVG_ROUTE + '<span>' + app.t('Cómo llegar', 'Directions') + '</span></a>' +
                '<button type="button" class="btn-primary" data-sc="open">' + app.t('Precios y detalles', 'Prices & details') + '</button>' +
              '</div>' +
            '</article>'
          );
        }).join('') +
        '</div>';
      bindCarousel(sheet);
    }

    sheet.classList.remove('hidden');
    scrollCarouselTo(st.selectedShopId, fresh);
  }

  function scrollCarouselTo(id, instant) {
    var track = document.getElementById('sc-track');
    if (!track) return;
    var card = track.querySelector('[data-shop-id="' + id + '"]');
    if (!card) return;
    track.querySelectorAll('.sc-card').forEach(function (c) { c.classList.toggle('active', c === card); });
    carouselScrollLock = true;
    track.scrollTo({ left: card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2, behavior: instant ? 'auto' : 'smooth' });
    clearTimeout(scrollCarouselTo._t);
    scrollCarouselTo._t = setTimeout(function () { carouselScrollLock = false; }, instant ? 60 : 450);
  }

  function highlightPin(id) {
    Object.keys(markersById).forEach(function (k) {
      var m = markersById[k];
      var el = m.getElement && m.getElement();
      if (!el) return;
      var w = el.querySelector('.indie-pin-wrap');
      if (w) w.classList.toggle('selected', k === id);
      m.setZIndexOffset(k === id ? 900 : 300);
    });
  }

  function bindCarousel(sheet) {
    var app = window.BarrioApp;
    var st = app.state;
    var track = sheet.querySelector('#sc-track');
    var settleT = null;

    track.addEventListener('scroll', function () {
      if (carouselScrollLock) return;
      clearTimeout(settleT);
      settleT = setTimeout(function () {
        var mid = track.scrollLeft + track.clientWidth / 2;
        var best = null, bestD = Infinity;
        track.querySelectorAll('.sc-card').forEach(function (c) {
          var d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
          if (d < bestD) { bestD = d; best = c; }
        });
        if (!best) return;
        var id = best.getAttribute('data-shop-id');
        if (id === st.selectedShopId) return;
        st.selectedShopId = id;
        app.haptic(5);
        track.querySelectorAll('.sc-card').forEach(function (c) { c.classList.toggle('active', c === best); });
        highlightPin(id);
        panToShopWithOffset(app.getShop(id));
      }, 90);
    }, { passive: true });

    track.querySelectorAll('.sc-card').forEach(function (card) {
      var id = card.getAttribute('data-shop-id');
      card.addEventListener('click', function (e) {
        var act = e.target.closest('[data-sc]');
        if (!card.classList.contains('active') && !act) {
          st.selectedShopId = id;
          scrollCarouselTo(id);
          highlightPin(id);
          panToShopWithOffset(app.getShop(id));
          return;
        }
        if (!act) return;
        var kind = act.getAttribute('data-sc');
        if (kind === 'reel') app.openReel(id);
        else if (kind === 'open') app.openShop(id);
        else if (kind === 'save') {
          app.haptic(10);
          app.toggleSave(id);
          act.classList.toggle('saved');
          act.classList.remove('pop'); void act.offsetWidth; act.classList.add('pop');
        }
      });
    });

    // Arrastrar en vertical: abajo cierra, arriba abre la ficha
    var startY = 0, startX = 0, dy = 0, mode = null;
    sheet.addEventListener('pointerdown', function (e) {
      if (e.target.closest('a,button')) return;
      startY = e.clientY; startX = e.clientX; dy = 0; mode = null;
    });
    sheet.addEventListener('pointermove', function (e) {
      if (!startY) return;
      var ddy = e.clientY - startY, ddx = e.clientX - startX;
      if (!mode && (Math.abs(ddy) > 8 || Math.abs(ddx) > 8)) mode = Math.abs(ddy) > Math.abs(ddx) ? 'v' : 'h';
      if (mode !== 'v') return;
      dy = ddy > 0 ? ddy : ddy * 0.35;
      sheet.style.transition = 'none';
      sheet.style.transform = 'translateY(' + dy + 'px)';
    });
    function end() {
      if (!startY) return;
      startY = 0;
      sheet.style.transition = '';
      sheet.style.transform = '';
      if (mode !== 'v') return;
      if (dy > 70) {
        st.selectedShopId = null;
        sheet.classList.add('is-dismissing');
        setTimeout(function () { sheet.classList.remove('is-dismissing'); render(); }, 180);
      } else if (dy < -24) {
        app.openShop(st.selectedShopId);
      }
    }
    sheet.addEventListener('pointerup', end);
    sheet.addEventListener('pointercancel', end);
    sheet.addEventListener('pointerleave', end);
  }

  function updateLiveDistances() {
    var app = window.BarrioApp;
    document.querySelectorAll('[data-dist-for]').forEach(function (el) {
      var shop = app.getShop(el.getAttribute('data-dist-for'));
      if (shop) el.textContent = el.hasAttribute('data-dist-long') ? app.walkText(shop) : app.walkShort(shop);
    });
  }

  function renderListView(shops) {
    var app = window.BarrioApp;
    var listEl = document.getElementById('list-container');
    if (!shops.length) {
      listEl.innerHTML = '<div class="surface-card tile-empty" style="text-align:center;padding:24px;"><strong>' + app.t('Ninguna tienda coincide con este filtro.', 'No indie spots match this filter.') + '</strong><p style="font-size:12.5px;color:#7a5a5e;margin:6px 0 0;">' + app.t('Cambia de barrio o borra la búsqueda.', 'Try switching neighbourhood or clearing search.') + '</p></div>';
      return;
    }
    var origin = app.getOrigin();
    var head = '<div class="list-head"><span>' + shops.length + ' ' + app.t('tiendas', 'shops') + '</span><span>' +
      app.t('Ordenadas por cercanía a ', 'Sorted by distance from ') + '<b>' + (origin.source === 'gps' ? app.t('ti', 'you') : origin.label) + '</b></span></div>';
    listEl.innerHTML = head + app.sortByDistance(shops).map(function (s, idx) {
      var isSaved = app.state.savedIds.indexOf(s.id) !== -1;
      var stagger = Math.min(idx, 5);
      var o = app.openInfo(s);
      return (
        '<article class="shop-tile" data-shop-id="' + s.id + '" style="--tile-i:' + stagger + ';">' +
          '<div class="tile-media-wrap">' +
            '<img src="' + s.image + '" alt="' + s.name + '" loading="lazy" />' +
            '<div class="tile-top-row">' +
              '<span class="tile-badge"><i class="pin-crowd-dot crowd-' + s.crowd + '"></i>' + s.priceBracket + '</span>' +
              '<button type="button" class="tile-heart-btn ' + (isSaved ? 'saved' : '') + '" data-tile-save="' + s.id + '" aria-label="Save shop">' + SVG_HEART + '</button>' +
            '</div>' +
            (s.promo ? '<span class="tile-perk-pill is-promo">' + (s.promo.type === 'sunset' ? 'Sunset finds' : 'Promo') + '</span>'
              : s.studentDiscount ? '<span class="tile-perk-pill">' + app.t('Descuento estudiante', 'Student perk') + '</span>' : '') +
          '</div>' +
          '<div class="tile-info">' +
            '<h4 class="tile-title">' + s.name + '</h4>' +
            '<p class="tile-meta"><span data-dist-for="' + s.id + '">' + app.walkShort(s) + '</span> · ' + s.avgSpend + '</p>' +
            '<p class="tile-status ' + (o.open ? 'is-open' : 'is-closed') + '"><i></i>' + o.label + '</p>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    listEl.querySelectorAll('.shop-tile').forEach(function (tile) {
      tile.addEventListener('click', function () {
        app.openShop(tile.getAttribute('data-shop-id'));
      });
    });
    renderRealListSection();

    listEl.querySelectorAll('[data-tile-save]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        app.toggleSave(btn.getAttribute('data-tile-save'));
        render();
      });
    });
  }

  /* ---------- Búsqueda por código postal (autocompletado + escaneo animado) ---------- */
  var SVG_PIN_SM = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  var SVG_CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

  function txt(es, en) {
    return window.BarrioApp.state.lang === 'es' ? es : en;
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function zoneForPostal(cp) {
    return window.BarrioApp.DATA.zones.find(function (z) {
      return z.postalCodes && z.postalCodes.indexOf(cp) !== -1;
    }) || null;
  }

  function shopsInZone(zoneId) {
    return window.BarrioApp.DATA.shops.filter(function (s) {
      return zoneId === 'all' || s.zone === zoneId;
    });
  }

  // Minutos andando desde el centro del CP a la tienda más cercana (~80 m/min)
  function walkMinutes(center, shops) {
    if (!center || !shops.length) return null;
    var best = Infinity;
    shops.forEach(function (s) {
      var dLat = (s.lat - center[0]) * 111320;
      var dLng = (s.lng - center[1]) * 111320 * Math.cos(center[0] * Math.PI / 180);
      best = Math.min(best, Math.sqrt(dLat * dLat + dLng * dLng));
    });
    return Math.max(1, Math.round(best / 80));
  }

  function ensureSuggestBox() {
    var box = document.getElementById('cp-suggest');
    if (box) return box;
    box = document.createElement('div');
    box.id = 'cp-suggest';
    box.className = 'cp-suggest hidden';
    box.setAttribute('role', 'listbox');
    var pill = document.querySelector('.floating-search-pill');
    pill.parentNode.insertBefore(box, pill.nextSibling);
    return box;
  }

  function hidePostalSuggestions() {
    var box = document.getElementById('cp-suggest');
    if (box) box.classList.add('hidden');
  }

  function renderPostalSuggestions(prefix) {
    var box = ensureSuggestBox();
    var items = [];
    window.BarrioApp.DATA.zones.forEach(function (z) {
      (z.postalCodes || []).forEach(function (cp) {
        if (cp.indexOf(prefix) === 0) items.push({ cp: cp, zone: z });
      });
    });
    if (prefix.length >= 5 || !items.length) {
      hidePostalSuggestions();
      return;
    }
    items = items.slice(0, 4);
    box.innerHTML =
      '<div class="cp-suggest-head">' + txt('Códigos postales con tiendas Barrio', 'Postal codes with Barrio shops') + '</div>' +
      items.map(function (it, i) {
        var n = shopsInZone(it.zone.id).length;
        return (
          '<button type="button" class="cp-suggest-item" data-cp="' + it.cp + '" style="--sg-i:' + i + ';">' +
            '<span class="cp-suggest-icon">' + SVG_PIN_SM + '</span>' +
            '<span class="cp-suggest-code"><b>' + it.cp.slice(0, prefix.length) + '</b>' + it.cp.slice(prefix.length) + '</span>' +
            '<span class="cp-suggest-zone">' + it.zone.shortLabel + '</span>' +
            '<span class="cp-suggest-count">' + n + ' ' + txt(n === 1 ? 'tienda' : 'tiendas', n === 1 ? 'shop' : 'shops') + '</span>' +
          '</button>'
        );
      }).join('');
    box.classList.remove('hidden');
    box.querySelectorAll('.cp-suggest-item').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        var cp = btn.getAttribute('data-cp');
        var input = document.getElementById('shop-search');
        input.value = cp;
        var clearBtn = document.getElementById('btn-clear-search');
        if (clearBtn) clearBtn.classList.remove('hidden');
        runPostalSearch(cp, true);
      });
    });
  }

  function ensureScanOverlay() {
    var el = document.getElementById('cp-scan');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'cp-scan';
    el.className = 'cp-scan hidden';
    el.setAttribute('aria-live', 'polite');
    el.innerHTML =
      '<div class="cp-scan-radar" aria-hidden="true">' +
        '<span></span><span></span><span></span>' +
        '<i class="cp-scan-sweep"></i>' +
        '<b class="cp-scan-dot"></b>' +
      '</div>' +
      '<div class="cp-scan-card">' +
        '<span class="cp-scan-icon"><i class="cp-spinner"></i></span>' +
        '<span class="cp-scan-text"><strong class="cp-scan-title"></strong><span class="cp-scan-sub"></span></span>' +
        '<span class="cp-scan-count"></span>' +
        '<span class="cp-scan-progress"><i></i></span>' +
      '</div>';
    document.getElementById('map-container').appendChild(el);
    return el;
  }

  function setScanText(el, title, sub) {
    var t = el.querySelector('.cp-scan-title');
    var s = el.querySelector('.cp-scan-sub');
    var card = el.querySelector('.cp-scan-card');
    card.classList.remove('text-swap');
    void card.offsetWidth; // reinicia la animación del texto
    card.classList.add('text-swap');
    t.textContent = title;
    s.textContent = sub || '';
  }

  function animateCount(el, to, ms) {
    var start = performance.now();
    function tick(now) {
      var p = Math.min(1, (now - start) / ms);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) scanTimers.push(requestAnimationFrame(tick) * -1);
    }
    requestAnimationFrame(tick);
  }

  function later(fn, ms) {
    scanTimers.push(setTimeout(fn, ms));
  }

  function cancelPostalScan() {
    scanTimers.forEach(function (id) {
      if (id < 0) cancelAnimationFrame(-id); else clearTimeout(id);
    });
    scanTimers = [];
    var el = document.getElementById('cp-scan');
    if (el) el.className = 'cp-scan hidden';
    var pill = document.querySelector('.floating-search-pill');
    if (pill) pill.classList.remove('is-searching', 'is-invalid');
    var mc = document.getElementById('map-container');
    if (mc) mc.classList.remove('is-scanning');
  }

  function shakePill(msg) {
    var pill = document.querySelector('.floating-search-pill');
    pill.classList.remove('is-invalid');
    void pill.offsetWidth;
    pill.classList.add('is-invalid');
    setTimeout(function () { pill.classList.remove('is-invalid'); }, 500);
    if (msg) window.BarrioApp.showToast(msg);
  }

  var searchToken = null;
  var realCountForPostal = null;

  function runPostalSearch(cp, force) {
    var app = window.BarrioApp;
    if (cp.length !== 5) {
      shakePill(txt('Escribe los 5 dígitos del código postal', 'Type all 5 digits of the postal code'));
      return;
    }
    if (!force && lastPostalRun === cp) return;
    if (cp.slice(0, 2) !== '28') {
      lastPostalRun = cp;
      hidePostalSuggestions();
      shakePill(txt('Barrio de momento solo está en Madrid (28xxx)', 'Barrio is only live in Madrid for now (28xxx)'));
      return;
    }
    saveRecent(cp);
    runPlaceFlow({
      label: cp,
      kind: 'cp',
      locating: txt('Localizando ', 'Locating ') + cp + '…',
      resolve: function () {
        return app.geocodePostal(cp).then(function (res) {
          if (!res) return null;
          var local = zoneForPostal(cp);
          var area = (res.source === 'osm' && res.area && res.area !== 'Madrid') ? res.area : (local ? local.shortLabel : 'Madrid');
          return { center: res.center, area: area };
        });
      }
    }, cp);
  }

  // Lugar elegido en las sugerencias (metro, barrio, calle…)
  function runPlaceSearch(place) {
    saveRecent({ name: place.name, kind: place.kind, sub: place.sub, center: place.center });
    var input = document.getElementById('shop-search');
    if (input) input.value = place.name;
    var clearBtn = document.getElementById('btn-clear-search');
    if (clearBtn) clearBtn.classList.remove('hidden');
    window.BarrioApp.state.search = '';
    runPlaceFlow({
      label: place.name,
      kind: place.kind,
      locating: txt('Buscando ', 'Finding ') + (place.kind === 'metro' ? 'Metro ' : '') + place.name + '…',
      resolve: function () { return Promise.resolve({ center: place.center, area: place.sub }); }
    }, 'place:' + place.name);
  }

  var PLACE_RADIUS = { cp: 2000, barrio: 1500, metro: 1000, calle: 800, lugar: 1000 };

  function runPlaceFlow(place, runKey) {
    var app = window.BarrioApp;
    var st = app.state;
    lastPostalRun = runKey;

    hidePostalSuggestions();
    cancelPostalScan();
    closeRealCard();
    var input = document.getElementById('shop-search');
    if (input) input.blur();

    var k = reducedMotion() ? 0.35 : 1;
    var token = {};
    searchToken = token;

    if (st.viewMode !== 'map') {
      st.viewMode = 'map';
      st.selectedShopId = null;
      render();
      invalidateSize();
    }

    var pill = document.querySelector('.floating-search-pill');
    var mc = document.getElementById('map-container');
    var el = ensureScanOverlay();
    var countEl = el.querySelector('.cp-scan-count');
    var iconEl = el.querySelector('.cp-scan-icon');

    iconEl.innerHTML = '<i class="cp-spinner"></i>';
    countEl.textContent = '';
    el.className = 'cp-scan is-locating';
    el.style.setProperty('--scan-k', k);
    pill.classList.add('is-searching');
    mc.classList.add('is-scanning');
    st.selectedShopId = null;
    app.haptic(8);

    setScanText(el, place.locating, txt('Consultando el mapa de Madrid', 'Checking the Madrid map'));
    if (map) map.flyTo(map.getCenter(), Math.max(12, map.getZoom() - 2), { duration: 0.8 * k });

    var started = performance.now();
    var radius = PLACE_RADIUS[place.kind] || 1500;
    var radiusMin = Math.round(radius / 78);

    place.resolve().then(function (res) {
      if (searchToken !== token) return;

      if (!res) {
        el.className = 'cp-scan is-done is-error';
        iconEl.innerHTML = SVG_X_SM;
        setScanText(el, txt('No encontramos ', 'We could not find ') + place.label, txt('Revisa lo que has escrito o usa tu ubicación', 'Check the spelling or use your location'));
        pill.classList.remove('is-searching');
        mc.classList.remove('is-scanning');
        lastPostalRun = null;
        later(function () { el.className = 'cp-scan is-done is-error is-leaving'; }, 2400);
        later(function () { el.className = 'cp-scan hidden'; }, 2800);
        return;
      }

      var area = res.area || 'Madrid';
      var wait = Math.max(0, 650 * k - (performance.now() - started));
      var where = place.kind === 'cp' ? area + ' · ' + place.label : (place.kind === 'metro' ? 'Metro ' : '') + place.label;

      // Paso 1 — lugar encontrado: el mapa viaja allí y se dibuja la zona
      later(function () {
        setScanText(el, where, place.kind === 'cp' ? txt('Zona encontrada', 'Area found') : app.placeKindLabel(place.kind) + ' · ' + area);
        if (map) map.flyTo(res.center, place.kind === 'cp' || place.kind === 'barrio' ? 14.6 : 15.4, { duration: 1.1 * k, easeLinearity: 0.2 });
        st.activePostalCode = place.label;
        st.placeKind = place.kind;
        st.postalCenter = res.center;
        st.postalArea = area;
        renderPostalArea();
        realCountForPostal = null;
        loadGoogleNearby(res.center, Math.min(radius, 1200));
        loadRealShops(res.center, true, Math.min(radius, 1500)).then(function () {
          if (searchToken === token && realStatus === 'ok') realCountForPostal = realCounts(radius);
        });
      }, wait);

      // Paso 2 — escanear comercios alrededor
      later(function () {
        st.search = '';
        var nearest = app.sortByDistance(app.DATA.shops)[0];
        st.zone = nearest && app.distanceTo(nearest) < 3000 ? nearest.zone : 'all';
        var near = getFilteredShops().filter(function (s) { return app.distanceTo(s) <= radius; });
        el.className = 'cp-scan is-scanning-shops';
        setScanText(el, txt('Buscando comercios independientes', 'Scanning independent shops'),
          place.kind === 'metro' ? txt('A menos de ' + radiusMin + ' min andando de la parada', 'Within ' + radiusMin + ' min walk of the station')
            : txt('Radio de ' + app.fmtDist(radius) + ' alrededor', app.fmtDist(radius) + ' around'));
        countEl.setAttribute('data-target', near.length);
        animateCount(countEl, near.length, 900 * k);
      }, wait + 1000 * k);

      // Paso 3 — resultado + pines que caen
      later(function () {
        var all = app.sortByDistance(getFilteredShops());
        var near = all.filter(function (s) { return app.distanceTo(s) <= radius; });
        var real = realCountForPostal ? realCountForPostal.indie : 0;

        lastZone = st.zone;
        dropPinsOnce = true;
        render();
        if (map) {
          if (near.length) {
            var pts = near.map(function (s) { return [s.lat, s.lng]; }).concat([res.center]);
            map.flyToBounds(pts, { paddingTopLeft: [40, 170], paddingBottomRight: [40, 120], maxZoom: 16, duration: 0.9 * k });
          } else {
            map.flyTo(res.center, place.kind === 'metro' || place.kind === 'calle' ? 16 : 15.2, { duration: 0.9 * k });
          }
        }

        el.className = 'cp-scan is-done';
        iconEl.innerHTML = SVG_CHECK;
        countEl.textContent = '';
        var shortWhere = place.kind === 'cp' ? place.label : (place.kind === 'metro' ? 'Metro ' : '') + place.label;
        var title, sub;
        if (near.length) {
          title = near.length + ' ' + txt(near.length === 1 ? 'tienda Barrio' : 'tiendas Barrio', near.length === 1 ? 'Barrio shop' : 'Barrio shops') + ' · ' + shortWhere;
          sub = real ? '+' + real + txt(' independientes reales alrededor', ' real indie shops around') : txt('La más cercana a ' + app.walkMin(near[0]) + ' min', 'Closest is ' + app.walkMin(near[0]) + ' min away');
        } else if (real) {
          title = real + txt(' tiendas independientes · ', ' independent shops · ') + shortWhere;
          sub = txt('Tiendas reales a menos de ' + radiusMin + ' min andando', 'Real shops within ' + radiusMin + ' min walk');
        } else if (realStatus === 'loading') {
          title = shortWhere;
          sub = txt('Cargando tiendas reales de la zona…', 'Loading real shops nearby…');
        } else {
          title = txt('Aún no hay tiendas Barrio aquí', 'No Barrio shops here yet');
          sub = all.length ? txt('Las más cercanas están a ', 'Closest ones are ') + app.fmtDist(app.distanceTo(all[0])) + txt('', ' away') : '';
        }
        setScanText(el, title, sub);
        app.haptic([10, 40, 10]);
      }, wait + 2000 * k);

      later(function () {
        el.className = 'cp-scan is-done is-leaving';
        pill.classList.remove('is-searching');
        mc.classList.remove('is-scanning');
      }, wait + 4200 * k);
      later(function () { el.className = 'cp-scan hidden'; }, wait + 4600 * k);
    });
  }

  var SVG_X_SM = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var SVG_LOCATE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>';
  var SVG_CLOCK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>';

  /* ---------- CP: área en el mapa, limpiar, recientes ---------- */
  function renderPostalArea() {
    if (!map || !postalLayer) return;
    var st = window.BarrioApp.state;
    postalLayer.clearLayers();
    if (!st.activePostalCode || !st.postalCenter) return;
    var ringR = { metro: 500, calle: 350, barrio: 750, cp: 700, lugar: 450 }[st.placeKind || 'cp'] || 700;
    L.circle(st.postalCenter, {
      radius: ringR, color: '#f2735a', weight: 1.5, opacity: 0.7, dashArray: '4 6',
      fillColor: '#f2735a', fillOpacity: 0.05, interactive: false, className: 'postal-area-ring'
    }).addTo(postalLayer);
    L.marker(st.postalCenter, {
      interactive: false,
      icon: L.divIcon({
        className: 'barrio-cp-icon',
        html: '<div class="cp-center-pin kind-' + (st.placeKind || 'cp') + '"><span>' + (st.placeKind === 'metro' ? '<b class="metro-m">M</b>' : '') + escapeHtml(st.activePostalCode) + '</span></div>',
        iconSize: [0, 0]
      })
    }).addTo(postalLayer);
  }

  function clearPostal() {
    var st = window.BarrioApp.state;
    if (!st.activePostalCode && !st.postalCenter) return;
    st.activePostalCode = null;
    st.postalCenter = null;
    var lbl = st.activePostalCode;
    st.postalArea = null;
    st.placeKind = null;
    lastPostalRun = null;
    var input = document.getElementById('shop-search');
    if (input && (/^\d+$/.test(input.value.trim()) || input.value.trim() === lbl)) {
      input.value = '';
      var c = document.getElementById('btn-clear-search');
      if (c) c.classList.add('hidden');
    }
    if (postalLayer) postalLayer.clearLayers();
  }

  function getRecents() {
    try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch (e) { return []; }
  }
  function recentKey(x) { return typeof x === 'string' ? x : x.kind + ':' + x.name; }
  function saveRecent(item) {
    var r = getRecents().filter(function (x) { return recentKey(x) !== recentKey(item); });
    r.unshift(item);
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(r.slice(0, 4))); } catch (e) {}
  }

  function renderFocusSuggestions() {
    var app = window.BarrioApp;
    var box = ensureSuggestBox();
    var recents = getRecents();
    var geo = app.Geo;
    var locLabel = geo.status === 'live'
      ? txt('Volver a mi ubicación', 'Back to my location')
      : geo.status === 'denied' ? txt('Ubicación bloqueada en el navegador', 'Location blocked in your browser') : txt('Usar mi ubicación actual', 'Use my current location');
    var html =
      '<button type="button" class="cp-suggest-item is-locate" data-locate="1" style="--sg-i:0;">' +
        '<span class="cp-suggest-icon is-blue">' + SVG_LOCATE + '</span>' +
        '<span class="cp-suggest-zone">' + locLabel + '</span>' +
        '<span></span>' +
        '<span class="cp-suggest-count">' + (geo.status === 'live' ? 'GPS' : '') + '</span>' +
      '</button>';
    if (recents.length) {
      html += '<div class="cp-suggest-head">' + txt('Búsquedas recientes', 'Recent searches') + '</div>';
      html += recents.map(function (cp, i) {
        if (typeof cp !== 'string') return placeItemHtml(cp, i + 1, '', true);
        var z = zoneForPostal(cp);
        return (
          '<button type="button" class="cp-suggest-item" data-cp="' + cp + '" style="--sg-i:' + (i + 1) + ';">' +
            '<span class="cp-suggest-icon is-grey">' + SVG_CLOCK + '</span>' +
            '<span class="cp-suggest-code"><b>' + cp + '</b></span>' +
            '<span class="cp-suggest-zone">' + (z ? z.shortLabel : 'Madrid') + '</span>' +
            '<span></span>' +
          '</button>'
        );
      }).join('');
    } else {
      html += '<div class="cp-suggest-hint">' + txt('Busca un código postal, una parada de metro, un barrio o una calle de Madrid', 'Search a postal code, metro station, neighbourhood or street in Madrid') + '</div>';
    }
    box.innerHTML = html;
    box.classList.remove('hidden');
    suggestIdx = -1;
    bindSuggestItems(box);
  }

  function bindSuggestItems(box) {
    box.querySelectorAll('.cp-suggest-item').forEach(function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      btn.addEventListener('click', function () {
        var input = document.getElementById('shop-search');
        if (btn.hasAttribute('data-locate')) {
          hidePostalSuggestions();
          input.blur();
          cancelPostalScan();
          clearPostal();
          window.BarrioApp.startLocation();
          render();
          return;
        }
        if (btn.hasAttribute('data-place-idx')) {
          var all = getRecents();
          var pi = parseInt(btn.getAttribute('data-place-idx').replace('r', ''), 10) - 1;
          var item = all[pi];
          if (item && typeof item !== 'string') runPlaceSearch(item);
          return;
        }
        var cp = btn.getAttribute('data-cp');
        input.value = cp;
        var clearBtn = document.getElementById('btn-clear-search');
        if (clearBtn) clearBtn.classList.remove('hidden');
        runPostalSearch(cp, true);
      });
    });
  }

  function bindSearchExtras(input) {
    if (!input) return;
    input.addEventListener('focus', function () {
      if (!input.value.trim()) renderFocusSuggestions();
      else if (/^\d+$/.test(input.value.trim())) renderPostalSuggestions(input.value.trim());
    });
    input.addEventListener('input', function () {
      if (!input.value.trim()) renderFocusSuggestions();
    });
    input.addEventListener('keydown', function (e) {
      var box = document.getElementById('cp-suggest');
      if (!box || box.classList.contains('hidden')) return;
      var items = box.querySelectorAll('.cp-suggest-item');
      if (!items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        suggestIdx = (suggestIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items.forEach(function (it, i) { it.classList.toggle('kb-focus', i === suggestIdx); });
      } else if (e.key === 'Enter' && suggestIdx >= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        items[suggestIdx].click();
      } else if (e.key === 'Escape') {
        hidePostalSuggestions();
        input.blur();
      }
    }, true);
  }

  /* ---------- Etiqueta de zona + GPS en vivo ---------- */
  function updateZoneLabel(zoneObj) {
    var app = window.BarrioApp;
    var st = app.state;
    var lbl = document.getElementById('current-zone-label');
    var btn = document.getElementById('btn-zone-toggle');
    if (!lbl) return;
    var live = app.Geo.status === 'live' && !st.activePostalCode;
    btn.classList.toggle('is-live', live);
    if (st.activePostalCode) lbl.textContent = st.activePostalCode;
    else if (live) lbl.textContent = app.Geo.postcode || app.t('Cerca de ti', 'Near you');
    else lbl.textContent = (zoneObj || app.DATA.zones.find(function (z) { return z.id === st.zone; }) || app.DATA.zones[0]).shortLabel;
  }

  function updateLiveMarker(animate) {
    var app = window.BarrioApp;
    var G = app.Geo;
    if (!map || !liveLayer) return;
    if (G.status !== 'live' || !G.pos) {
      liveLayer.clearLayers();
      liveUserMarker = null;
      liveAccuracy = null;
      return;
    }
    var acc = Math.min(G.accuracy || 30, 400);
    if (!liveUserMarker) {
      liveAccuracy = L.circle(G.pos, { radius: acc, color: '#2563eb', weight: 1, opacity: 0.35, fillColor: '#2563eb', fillOpacity: 0.08, interactive: false }).addTo(liveLayer);
      liveUserMarker = L.marker(G.pos, {
        interactive: false,
        zIndexOffset: 1000,
        icon: L.divIcon({ className: 'barrio-live-icon', html: '<div class="live-dot"><i class="live-heading"></i></div>', iconSize: [22, 22], iconAnchor: [11, 11] })
      }).addTo(liveLayer);
    } else {
      var from = liveUserMarker.getLatLng();
      var to = L.latLng(G.pos[0], G.pos[1]);
      var t0 = performance.now();
      var dur = animate === false ? 0 : 650;
      (function step(now) {
        var p = dur ? Math.min(1, (now - t0) / dur) : 1;
        var e = 1 - Math.pow(1 - p, 3);
        var ll = L.latLng(from.lat + (to.lat - from.lat) * e, from.lng + (to.lng - from.lng) * e);
        liveUserMarker.setLatLng(ll);
        liveAccuracy.setLatLng(ll);
        if (p < 1) requestAnimationFrame(step);
      })(t0);
      liveAccuracy.setRadius(acc);
    }
    var el = liveUserMarker.getElement && liveUserMarker.getElement();
    if (el) {
      var h = el.querySelector('.live-heading');
      if (h) {
        h.style.opacity = G.heading === null ? '0' : '1';
        if (G.heading !== null) h.style.transform = 'rotate(' + G.heading + 'deg)';
      }
    }
  }

  function bindGeo() {
    var app = window.BarrioApp;
    var btn = document.getElementById('btn-recenter');
    app.onGeo(function (kind, G) {
      var st = app.state;
      if (btn) {
        btn.classList.toggle('is-asking', G.status === 'asking');
        btn.classList.toggle('is-live', G.status === 'live');
      }
      if (kind === 'first-fix') {
        closeRealCard();
        cancelPostalScan();
        clearPostal();
        var nearest = app.sortByDistance(app.DATA.shops);
        var close = nearest.filter(function (s) { return app.distanceTo(s) <= 1500; });
        st.zone = nearest[0] && app.distanceTo(nearest[0]) < 8000 ? nearest[0].zone : 'all';
        lastZone = st.zone;
        st.selectedShopId = null;
        dropPinsOnce = true;
        updateLiveMarker(false);
        render();
        if (map) {
          var pts = [G.pos].concat(nearest.slice(0, 3).map(function (s) { return [s.lat, s.lng]; }));
          if (close.length) map.flyToBounds(pts, { paddingTopLeft: [40, 150], paddingBottomRight: [40, 110], maxZoom: 16, duration: 1.1 });
          else map.flyTo(G.pos, 15, { duration: 1.1 });
        }
        loadRealShops(G.pos, true);
        loadGoogleNearby(G.pos, 900);
        app.haptic([10, 50, 10]);
        app.showToast(close.length
          ? app.t('Ubicación activada · ' + close.length + ' tiendas a menos de 20 min', 'Location on · ' + close.length + ' shops under 20 min away')
          : app.t('Ubicación activada · la tienda más cercana está a ' + app.fmtDist(app.distanceTo(nearest[0])), 'Location on · closest shop is ' + app.fmtDist(app.distanceTo(nearest[0])) + ' away'));
      } else if (kind === 'move') {
        updateLiveMarker(true);
        updateLiveDistances();
      } else if (kind === 'recenter') {
        if (map && G.pos) map.flyTo(G.pos, Math.max(map.getZoom(), 16), { duration: 0.7 });
      } else if (kind === 'status') {
        updateLiveMarker(false);
        if (G.status !== 'live') render();
      }
      updateZoneLabel();
    });

    // Si ya dio permiso antes, arranca el GPS en silencio
    try {
      if (localStorage.getItem('barrio_geo_ok') === '1' && navigator.permissions) {
        navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
          if (p.state === 'granted') app.startLocation({ quiet: true });
        }).catch(function () {});
      }
    } catch (e) {}
  }

  /* ---------- Tiendas reales (OpenStreetMap) ---------- */
  var SVG_STORE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/></svg>';
  var SVG_EXT = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';

  function syncZoomClass() {
    var mc = document.getElementById('map-container');
    if (mc && map) {
      var z = map.getZoom();
      mc.classList.toggle('z-labels', z >= 16);
      mc.classList.toggle('z-far', z < 15);
    }
  }

  function realList() {
    return Object.keys(realShops).map(function (k) { return realShops[k]; });
  }

  function realEnabled() {
    return window.BarrioApp.state.realOn !== false;
  }

  function viewRadius() {
    if (!map) return 900;
    var b = map.getBounds();
    var c = map.getCenter();
    var d = window.BarrioApp.distM([c.lat, c.lng], [b.getNorth(), b.getEast()]);
    return Math.max(600, Math.min(1500, Math.round(d / 100) * 100));
  }

  function loadRealShops(center, force, radius) {
    var RS = window.BarrioApp.RealShops;
    if (!RS || !realEnabled()) return Promise.resolve([]);
    radius = radius || viewRadius();
    var k = RS.key(center, radius);
    if (!force && k === realLastKey) return Promise.resolve(realList());
    realLastKey = k;
    realStatus = realStatus === 'ok' ? 'ok' : 'loading';
    renderRealLegend(true);
    return RS.fetchAround(center, radius).then(function (list) {
      list.forEach(function (r) { if (!shadowed[r.id]) realShops[r.id] = r; });
      var ids = Object.keys(realShops);
      if (ids.length > 1400) ids.slice(0, ids.length - 1400).forEach(function (id) { delete realShops[id]; });
      realStatus = 'ok';
      drawRealShops();
      renderRealLegend(false);
      if (window.BarrioApp.state.viewMode === 'list') renderRealListSection();
      return list;
    }).catch(function () {
      if (realStatus !== 'ok') realStatus = 'error';
      realLastKey = null;
      renderRealLegend(false);
      return [];
    });
  }

  // Carga todas las tiendas reales del área visible (por casillas, con caché)
  function loadRealView() {
    var RS = window.BarrioApp.RealShops;
    if (!map || !RS || !realEnabled()) return;
    if (map.getZoom() < 14) { drawRealShops(); renderRealLegend(false); return; }
    var b = map.getBounds().pad(0.15);
    realStatus = realStatus === 'ok' ? 'ok' : 'loading';
    renderRealLegend(true);
    var partial = function (list) {
      list.forEach(function (r) { if (!shadowed[r.id]) realShops[r.id] = r; });
      realStatus = 'ok';
      drawRealShops();
      renderRealLegend(true);
    };
    RS.fetchBounds(b.getSouth(), b.getWest(), b.getNorth(), b.getEast(), partial).then(function (res) {
      res.list.forEach(function (r) { if (!shadowed[r.id]) realShops[r.id] = r; });
      var ids = Object.keys(realShops);
      if (ids.length > 6000) ids.slice(0, ids.length - 6000).forEach(function (id) { delete realShops[id]; });
      realStatus = 'ok';
      drawRealShops();
      renderRealLegend(false);
      if (window.BarrioApp.state.viewMode === 'list') renderRealListSection();
    }).catch(function () {
      if (realStatus !== 'ok') realStatus = 'error';
      renderRealLegend(false);
    });
  }

  function drawRealShops() {
    if (!map || !realLayer) return;
    realLayer.clearLayers();
    if (!realEnabled()) return;
    var app = window.BarrioApp;
    var view = map.getBounds().pad(0.25);
    var z = map.getZoom();
    var showFood = app.state.realFood !== false;
    var visible = realList().filter(function (r) {
      if (!view.contains([r.lat, r.lng])) return false;
      if (r.food && !showFood) return false;
      if (z < 15 && (r.chain || r.food)) return false;
      return true;
    });
    // Con el zoom lejos, prioriza las que encajan con Barrio para no saturar
    if (z < 15 && visible.length > 450) visible = visible.filter(function (r) { return r.featured; }).concat(visible.filter(function (r) { return !r.featured; })).slice(0, 450);
    visible.forEach(function (r) {
      var cls = 'real-pin' + (r.chain ? ' is-chain' : ' is-indie') + (r.featured && !r.chain ? ' is-feat' : '') + (r.food ? ' is-food' : '') + (r.source === 'google' ? ' is-google' : '');
      var icon = L.divIcon({
        className: 'barrio-real-icon',
        html: '<div class="' + cls + '"><i></i><span>' + escapeHtml(r.name) + '</span></div>',
        iconSize: [0, 0]
      });
      var m = L.marker([r.lat, r.lng], { icon: icon, interactive: !r.chain, zIndexOffset: r.chain ? -200 : (r.featured ? 50 : 0), keyboard: false });
      if (!r.chain) {
        m.on('click', function (e) {
          L.DomEvent.stopPropagation(e);
          app.haptic(6);
          openRealCard(r);
        });
      }
      m.addTo(realLayer);
    });
  }

  function escapeHtml(t) {
    return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function realCounts(radius) {
    var app = window.BarrioApp;
    var o = app.getOrigin().point;
    radius = radius || app.RealShops.RADIUS;
    var near = realList().filter(function (r) { return app.distM(o, [r.lat, r.lng]) <= radius; });
    return {
      indie: near.filter(function (r) { return !r.chain; }).length,
      chain: near.filter(function (r) { return r.chain; }).length
    };
  }

  function viewCounts() {
    if (!map) return { indie: 0, food: 0, chain: 0 };
    var view = map.getBounds();
    var c = { indie: 0, food: 0, chain: 0 };
    realList().forEach(function (r) {
      if (!view.contains([r.lat, r.lng])) return;
      if (r.chain) c.chain++;
      else if (r.food) c.food++;
      else c.indie++;
    });
    return c;
  }

  function renderRealLegend(loading) {
    var app = window.BarrioApp;
    var host = document.querySelector('.map-floating-top');
    if (!host) return;
    var el = document.getElementById('real-legend');
    if (!el) {
      el = document.createElement('div');
      el.id = 'real-legend';
      el.className = 'real-legend';
      host.appendChild(el);
      el.addEventListener('click', function (e) {
        var btn = e.target.closest('button');
        if (!btn) return;
        app.haptic(6);
        if (btn.getAttribute('data-lg') === 'price') { togglePriceLegend(); return; }
        if (btn.getAttribute('data-lg') === 'food') {
          app.state.realFood = app.state.realFood === false;
        } else {
          app.state.realOn = !realEnabled();
          if (realEnabled()) loadRealView();
        }
        app.saveState();
        drawRealShops();
        renderRealLegend(false);
        render();
      });
    }
    var verified = getFilteredShops().length;
    var html = '<button type="button" class="lg-main" data-lg="main" aria-label="' + app.t('Mostrar u ocultar tiendas reales', 'Show or hide real shops') + '">' +
      '<span class="lg-item lg-barrio"><i></i>' + verified + ' Barrio</span>';
    var foodBtn = '';
    if (!realEnabled()) {
      html += '<span class="lg-item lg-off">' + app.t('Mostrar tiendas reales', 'Show real shops') + '</span>';
    } else if (loading && realStatus !== 'ok') {
      html += '<span class="lg-item lg-loading"><i class="cp-spinner"></i>' + app.t('Cargando tiendas reales…', 'Loading real shops…') + '</span>';
    } else if (realStatus === 'error') {
      html += '<span class="lg-item lg-off">' + app.t('Tiendas reales sin conexión', 'Real shops offline') + '</span>';
    } else if (map && map.getZoom() < 14 && !realList().length) {
      html += '<span class="lg-item lg-off">' + app.t('Acerca el mapa para ver tiendas reales', 'Zoom in to see real shops') + '</span>';
    } else {
      var c = viewCounts();
      html += '<span class="lg-item lg-indie"><i></i>' + c.indie + ' ' + app.t('tiendas', 'shops') + '</span>' +
        '<span class="lg-item lg-chain"><i></i>' + c.chain + ' ' + app.t('cadenas', 'chains') + '</span>' +
        (loading ? '<i class="cp-spinner lg-spin"></i>' : '');
      var foodOn = app.state.realFood !== false;
      foodBtn = '<button type="button" class="lg-food ' + (foodOn ? 'is-on' : '') + '" data-lg="food" aria-pressed="' + foodOn + '">' +
        '<i></i>' + (foodOn ? c.food + ' ' : '') + app.t('bares y restaurantes', 'bars & restaurants') + '</button>';
    }
    html += '</button>' + foodBtn + '<button type="button" class="lg-price" data-lg="price" aria-label="' + app.t('Qué significan €, €€ y €€€', 'What €, €€ and €€€ mean') + '">€ · €€ · €€€</button>';
    el.innerHTML = html;
    el.classList.toggle('is-off', !realEnabled());
  }

  function openRealCard(r) {
    var app = window.BarrioApp;
    var st = app.state;
    if (st.selectedShopId) { st.selectedShopId = null; render(); }
    var mc = document.getElementById('map-container');
    var card = document.getElementById('real-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'real-card';
      card.className = 'real-card hidden';
      mc.appendChild(card);
    }
    var dist = app.distM(app.getOrigin().point, [r.lat, r.lng]);
    var mins = Math.max(1, Math.round(dist / 78));
    var hours = app.RealShops.prettyHours(r.hours);
    var gmaps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(r.name + ' ' + (r.address || '') + ' Madrid');
    var dir = 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + r.lat + ',' + r.lng;
    card.innerHTML =
      '<div class="rc-head">' +
        '<span class="rc-icon">' + SVG_STORE + '</span>' +
        '<div class="rc-title">' +
          '<h3>' + escapeHtml(r.name) + '</h3>' +
          '<p>' + (r.typeLabel || app.RealShops.label(r.kind)) + (r.secondHand ? ' · ' + app.t('segunda mano', 'second-hand') : '') + '</p>' +
        '</div>' +
        '<button type="button" class="preview-close" data-rc="close" aria-label="' + app.t('Cerrar', 'Close') + '">' + SVG_CLOSE + '</button>' +
      '</div>' +
      '<div class="rc-facts">' +
        '<span class="sc-dist">' + SVG_WALK + (mins > 35 ? app.fmtDist(dist) : mins + ' min · ' + app.fmtDist(dist)) + '</span>' +
        (r.address ? '<span class="rc-addr">' + escapeHtml(r.address) + '</span>' : '') +
        (app.metroText([r.lat, r.lng]) ? '<span class="sc-metro"><i class="metro-m">M</i>' + app.metroText([r.lat, r.lng]) + '</span>' : '') +
        (hours ? '<span class="rc-hours">' + SVG_CLOCK + escapeHtml(hours) + '</span>' : '') +
      '</div>' +
      (app.GPlaces && app.GPlaces.enabled()
        ? '<div class="rc-google" id="rc-google"><div class="rc-g-loading"><i class="cp-spinner"></i>' + app.t('Cargando fotos, valoración y horario…', 'Loading photos, rating and hours…') + '</div></div>'
        : '') +
      '<p class="rc-note">' + (r.source === 'google'
        ? app.t('Tienda real de Google Maps. Aún no está en Barrio: sin reel ni precios todavía.', 'Real shop from Google Maps. Not on Barrio yet: no reel or prices so far.')
        : app.t('Tienda real de OpenStreetMap. Aún no está en Barrio: sin reel ni precios todavía.', 'Real shop from OpenStreetMap. Not on Barrio yet: no reel or prices so far.')) + '</p>' +
      '<div class="rc-actions">' +
        '<a class="btn-soft" href="' + dir + '" target="_blank" rel="noopener">' + SVG_ROUTE + '<span>' + app.t('Cómo llegar', 'Directions') + '</span></a>' +
        '<a class="btn-soft" href="' + (r.website || gmaps) + '" target="_blank" rel="noopener">' + SVG_EXT + '<span>' + (r.website ? 'Web' : 'Maps') + '</span></a>' +
        '<button type="button" class="btn-primary" data-rc="invite">' + app.t('Invitar a Barrio', 'Invite to Barrio') + '</button>' +
      '</div>';
    card.classList.remove('hidden');
    document.getElementById('view-map').classList.add('has-real-card');
    card.classList.remove('rc-in'); void card.offsetWidth; card.classList.add('rc-in');
    card.querySelector('[data-rc="close"]').addEventListener('click', closeRealCard);
    if (app.GPlaces && app.GPlaces.enabled()) fillGoogleDetails(r);
    card.querySelector('[data-rc="invite"]').addEventListener('click', function () {
      app.haptic([8, 40, 8]);
      app.showToast(app.t('Invitación preparada para ' + r.name + ' · alta en 5 minutos', 'Invite ready for ' + r.name + ' · 5-minute setup'));
      app.openMerchantModal();
    });
    document.querySelectorAll('.real-pin.is-active').forEach(function (p) { p.classList.remove('is-active'); });
    realLayer.eachLayer(function (m) {
      var ll = m.getLatLng();
      if (Math.abs(ll.lat - r.lat) < 1e-7 && Math.abs(ll.lng - r.lng) < 1e-7) {
        var el = m.getElement && m.getElement();
        if (el) el.querySelector('.real-pin').classList.add('is-active');
      }
    });
    if (map) {
      var z = Math.max(map.getZoom(), 16);
      var pt = map.project([r.lat, r.lng], z);
      pt.y += 80;
      map.flyTo(map.unproject(pt, z), z, { duration: 0.5 });
    }
  }

  function closeRealCard() {
    var card = document.getElementById('real-card');
    var vm = document.getElementById('view-map');
    if (vm) vm.classList.remove('has-real-card');
    if (card && !card.classList.contains('hidden')) {
      card.classList.add('hidden');
      document.querySelectorAll('.real-pin.is-active').forEach(function (p) { p.classList.remove('is-active'); });
    }
  }

  function renderRealListSection() {
    var app = window.BarrioApp;
    var listEl = document.getElementById('list-container');
    if (!listEl) return;
    var old = document.getElementById('real-list-section');
    if (old) old.remove();
    if (!realEnabled() || realStatus !== 'ok') return;
    var o = app.getOrigin().point;
    var items = realList().filter(function (r) { return !r.chain; })
      .map(function (r) { return { r: r, d: app.distM(o, [r.lat, r.lng]) }; })
      .filter(function (x) { return x.d <= 1500; })
      .sort(function (a, b) { return (b.r.featured - a.r.featured) || (a.d - b.d); })
      .slice(0, 18)
      .sort(function (a, b) { return a.d - b.d; });
    if (!items.length) return;
    var sec = document.createElement('section');
    sec.id = 'real-list-section';
    sec.className = 'real-list-section';
    sec.innerHTML =
      '<div class="list-head"><span>' + app.t('Independientes reales cerca', 'Real independent shops nearby') + '</span><span>OpenStreetMap</span></div>' +
      items.map(function (x, i) {
        var mins = Math.max(1, Math.round(x.d / 78));
        return (
          '<button type="button" class="real-row" data-real-id="' + x.r.id + '" style="--tile-i:' + Math.min(i, 6) + ';">' +
            '<span class="rc-icon">' + SVG_STORE + '</span>' +
            '<span class="real-row-main"><b>' + escapeHtml(x.r.name) + '</b><small>' + app.RealShops.label(x.r.kind) + (x.r.address ? ' · ' + escapeHtml(x.r.address) : '') + '</small></span>' +
            '<span class="real-row-dist">' + (mins > 35 ? app.fmtDist(x.d) : mins + ' min') + '</span>' +
          '</button>'
        );
      }).join('');
    listEl.appendChild(sec);
    sec.querySelectorAll('.real-row').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var r = realShops[btn.getAttribute('data-real-id')];
        app.state.viewMode = 'map';
        render();
        invalidateSize();
        setTimeout(function () { openRealCard(r); }, 120);
      });
    });
  }

  /* ---------- Sugerencias de lugares y tiendas ---------- */
  var SVG_TRAIN = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l-2-4M15 21l2-4"/><circle cx="9" cy="14" r="0.8" fill="currentColor"/><circle cx="15" cy="14" r="0.8" fill="currentColor"/></svg>';
  var SVG_AREA = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3z"/><path d="M9 4v13M15 7v13"/></svg>';
  var SVG_STREET = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3L5 21M16 3l3 18M12 5v2M12 11v2M12 17v2"/></svg>';
  var lastPlaceResults = [];

  function highlightMatch(name, q) {
    var n = window.BarrioApp.normText(name), nq = window.BarrioApp.normText(q).replace(/^(metro|estacion)\s+/, '');
    var i = nq ? n.indexOf(nq) : -1;
    if (i < 0) return escapeHtml(name);
    return escapeHtml(name.slice(0, i)) + '<b>' + escapeHtml(name.slice(i, i + nq.length)) + '</b>' + escapeHtml(name.slice(i + nq.length));
  }

  function placeItemHtml(p, i, q, recent) {
    var icon = p.kind === 'metro' ? SVG_TRAIN : p.kind === 'barrio' ? SVG_AREA : p.kind === 'calle' ? SVG_STREET : SVG_PIN_SM;
    return (
      '<button type="button" class="cp-suggest-item place-item" data-place-idx="' + (recent ? 'r' : '') + i + '" style="--sg-i:' + i + ';">' +
        '<span class="cp-suggest-icon kind-' + p.kind + (recent ? ' is-grey' : '') + '">' + (recent ? SVG_CLOCK : icon) + '</span>' +
        '<span class="place-main"><span class="place-name">' + (p.kind === 'metro' ? '<i class="metro-m">M</i>' : '') + (q ? highlightMatch(p.name, q) : escapeHtml(p.name)) + '</span>' +
        '<span class="place-sub">' + escapeHtml(p.sub || 'Madrid') + '</span></span>' +
        '<span></span>' +
        '<span class="cp-suggest-count">' + window.BarrioApp.placeKindLabel(p.kind) + '</span>' +
      '</button>'
    );
  }

  function shopMatches(q) {
    var app = window.BarrioApp;
    var nq = app.normText(q);
    if (nq.length < 2) return [];
    var verified = app.DATA.shops.filter(function (s) {
      return app.normText(s.name + ' ' + s.category + ' ' + s.moodTags.join(' ')).indexOf(nq) !== -1;
    }).slice(0, 3).map(function (s) { return { id: s.id, name: s.name, sub: s.category + ' · ' + app.walkShort(s), verified: true }; });
    var real = nq.length < 3 ? [] : realList().filter(function (r) {
      return !r.chain && app.normText(r.name).indexOf(nq) !== -1;
    }).slice(0, 3).map(function (r) { return { id: r.id, name: r.name, sub: app.RealShops.label(r.kind) + (r.address ? ' · ' + r.address : ''), verified: false }; });
    return verified.concat(real);
  }

  function renderPlaceSuggestions(q, instantOnly) {
    var app = window.BarrioApp;
    placeQuery = q;
    var shops = shopMatches(q);
    var paint = function (places) {
      if (placeQuery !== q) return;
      lastPlaceResults = places;
      var box = ensureSuggestBox();
      var html = '';
      if (places.length) {
        html += '<div class="cp-suggest-head">' + txt('Lugares de Madrid', 'Places in Madrid') + '</div>';
        html += places.map(function (p, i) { return placeItemHtml(p, i, q, false); }).join('');
      }
      if (shops.length) {
        html += '<div class="cp-suggest-head">' + txt('Tiendas', 'Shops') + '</div>';
        html += shops.map(function (s, i) {
          return (
            '<button type="button" class="cp-suggest-item shop-item" data-shop-pick="' + s.id + '" style="--sg-i:' + (places.length + i) + ';">' +
              '<span class="cp-suggest-icon ' + (s.verified ? '' : 'kind-real') + '">' + (s.verified ? SVG_HEART : SVG_STORE) + '</span>' +
              '<span class="place-main"><span class="place-name">' + highlightMatch(s.name, q) + '</span><span class="place-sub">' + escapeHtml(s.sub) + '</span></span>' +
              '<span></span>' +
              '<span class="cp-suggest-count">' + (s.verified ? 'Barrio' : 'OSM') + '</span>' +
            '</button>'
          );
        }).join('');
      }
      if (!html) {
        html = instantOnly
          ? '<div class="cp-suggest-hint"><i class="cp-spinner"></i> ' + txt('Buscando en Madrid…', 'Searching Madrid…') + '</div>'
          : '<div class="cp-suggest-hint">' + txt('Sin resultados. Prueba con una parada de metro, un barrio o una calle.', 'No results. Try a metro station, neighbourhood or street.') + '</div>';
      }
      box.innerHTML = html;
      box.classList.remove('hidden');
      suggestIdx = -1;
      box.querySelectorAll('.place-item').forEach(function (btn) {
        btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        btn.addEventListener('click', function () {
          var p = lastPlaceResults[parseInt(btn.getAttribute('data-place-idx'), 10)];
          if (p) runPlaceSearch(p);
        });
      });
      box.querySelectorAll('.shop-item').forEach(function (btn) {
        btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-shop-pick');
          hidePostalSuggestions();
          document.getElementById('shop-search').blur();
          if (realShops[id]) {
            if (app.state.viewMode !== 'map') { app.state.viewMode = 'map'; render(); invalidateSize(); }
            openRealCard(realShops[id]);
          } else {
            closeRealCard();
            app.state.viewMode = 'map';
            app.state.selectedShopId = id;
            var shop = app.getShop(id);
            if (shop && app.state.zone !== 'all' && shop.zone !== app.state.zone) app.state.zone = shop.zone;
            render();
            panToShopWithOffset(shop);
          }
        });
      });
    };
    if (instantOnly) {
      // Pinta ya lo local y las tiendas; la búsqueda en OSM llega después
      paint(app.localPlaces(q));
      return;
    }
    app.searchPlaces(q).then(paint);
  }

  /* ---------- Google Places: tiendas alrededor + ficha enriquecida ---------- */
  function loadGoogleNearby(center, radius) {
    var app = window.BarrioApp;
    if (!app.GPlaces || !app.GPlaces.enabled() || !realEnabled()) return Promise.resolve([]);
    return app.GPlaces.nearby(center, radius).then(function (list) {
      if (!list.length) return list;
      list.forEach(function (g) {
        // Quita el duplicado de OpenStreetMap si es la misma tienda
        Object.keys(realShops).forEach(function (id) {
          var o = realShops[id];
          if (o.source !== 'google' && app.distM([o.lat, o.lng], [g.lat, g.lng]) < 45 &&
            app.normText(o.name).slice(0, 6) === app.normText(g.name).slice(0, 6)) {
            g.address = g.address || o.address;
            g.hours = g.hours || o.hours;
            delete realShops[id];
            shadowed[id] = true;
          }
        });
        realShops[g.id] = g;
      });
      drawRealShops();
      renderRealLegend(false);
      return list;
    });
  }

  function stars(n) {
    var full = Math.round(n * 2) / 2;
    var out = '';
    for (var i = 1; i <= 5; i++) out += '<i class="st ' + (full >= i ? 'on' : full >= i - 0.5 ? 'half' : '') + '"></i>';
    return out;
  }

  function fillGoogleDetails(r) {
    var app = window.BarrioApp;
    app.GPlaces.details(r).then(function (d) {
      var box = document.getElementById('rc-google');
      var card = document.getElementById('real-card');
      if (!box || !card || card.classList.contains('hidden')) return;
      if (!d || d.notFound) { box.remove(); return; }
      if (d.limited) {
        box.innerHTML = '<div class="rc-g-loading">' + app.t('Límite diario de fichas de Google alcanzado. Vuelve mañana.', 'Daily Google details limit reached. Back tomorrow.') + '</div>';
        return;
      }
      var photo = d.photos[0] ? app.GPlaces.photoUrl(d.photos[0], 720) : null;
      var credit = d.photos[0] ? app.GPlaces.photoCredit(d.photos[0]) : '';
      var openTxt = d.closedForGood ? app.t('Cerrada definitivamente', 'Permanently closed')
        : d.open === true ? app.t('Abierto ahora', 'Open now') : d.open === false ? app.t('Cerrado ahora', 'Closed now') : '';
      var price = d.price ? { INEXPENSIVE: '€', MODERATE: '€€', EXPENSIVE: '€€€', VERY_EXPENSIVE: '€€€€' }[d.price] || '' : '';
      box.innerHTML =
        (photo ? '<figure class="rc-photo"><img src="' + photo + '" alt="" loading="eager" />' +
          (credit ? '<figcaption>' + app.t('Foto: ', 'Photo: ') + escapeHtml(credit) + '</figcaption>' : '') + '</figure>' : '') +
        '<div class="rc-g-row">' +
          (d.rating ? '<span class="rc-gnote">Google ' + d.rating.toFixed(1).replace('.', app.state.lang === 'es' ? ',' : '.') + ' · ' + d.ratings.toLocaleString(app.state.lang === 'es' ? 'es-ES' : 'en-GB') + app.t(' opiniones', ' reviews') + '</span>' : '') +
          (openTxt ? '<span class="sc-status ' + (d.open ? 'is-open' : 'is-closed') + '"><i></i>' + openTxt + '</span>' : '') +
          (price ? '<span class="rc-price">' + price + '</span>' : '') +
        '</div>' +
        (d.today ? '<p class="rc-today">' + SVG_CLOCK + app.t('Hoy: ', 'Today: ') + escapeHtml(d.today) + '</p>' : '') +
        '<p class="rc-g-credit">' + app.t('Datos de Google Maps', 'Data from Google Maps') + '</p>';
      box.classList.add('is-ready');
      if (photo) {
        var img = box.querySelector('img');
        img.addEventListener('load', function () { img.classList.add('is-loaded'); });
      }
      if (d.url) {
        var links = card.querySelectorAll('.rc-actions a');
        if (links[1] && !r.website) { links[1].href = d.url; links[1].querySelector('span').textContent = 'Google Maps'; }
      }
      if (d.address && !r.address) {
        var facts = card.querySelector('.rc-facts');
        if (facts) facts.insertAdjacentHTML('beforeend', '<span class="rc-addr">' + escapeHtml(d.address.split(',').slice(0, 2).join(',')) + '</span>');
      }
    });
  }

  // Promo / Sunset finds en la tarjeta del carrusel
  function promoHtml(s) {
    var app = window.BarrioApp;
    var p = app.promoInfo(s);
    if (!p) return '';
    var lbl = p.type === 'sunset' ? 'Sunset finds' : p.type === 'quiet' ? app.t('Hora tranquila', 'Quiet hour') : 'Promo';
    return '<div class="sc-promo ' + (p.active ? 'is-live' : '') + '">' +
      '<span class="sc-promo-tag">' + lbl + (p.when ? ' · ' + p.when : '') + (p.active && p.when ? ' · ' + app.t('ahora', 'now') : '') + '</span>' +
      '<span class="sc-promo-text">' + escapeHtml(p.text.replace(/^[^:]{3,24}:\s*/, '')) + '</span>' +
    '</div>';
  }

  // Leyenda de precios del dossier: € < 15 · €€ 15–40 · €€€ > 40
  function togglePriceLegend() {
    var app = window.BarrioApp;
    var el = document.getElementById('price-legend');
    if (el) { el.remove(); return; }
    el = document.createElement('div');
    el.id = 'price-legend';
    el.className = 'price-legend';
    el.innerHTML =
      '<p class="pl-title">' + app.t('Cuánto te vas a gastar', 'What you’ll spend') + '</p>' +
      '<div class="pl-row"><b>€</b><span>' + app.t('menos de 15 €', 'under €15') + '</span></div>' +
      '<div class="pl-row"><b>€€</b><span>15–40 €</span></div>' +
      '<div class="pl-row"><b>€€€</b><span>' + app.t('más de 40 €', 'over €40') + '</span></div>' +
      '<p class="pl-note">' + app.t('Gasto medio por visita, para que no entres a ciegas.', 'Average spend per visit, so you never walk in blind.') + '</p>';
    document.querySelector('.map-floating-top').appendChild(el);
    setTimeout(function () {
      document.addEventListener('click', function close(e) {
        if (!e.target.closest('#price-legend') && !e.target.closest('[data-lg="price"]')) {
          var x = document.getElementById('price-legend');
          if (x) x.remove();
          document.removeEventListener('click', close);
        }
      });
    }, 0);
  }

  return {
    init: init,
    render: render,
    invalidateSize: invalidateSize
  };
})();
