/* ==========================================================================
   Barrio — Google Places (API New)
   - nearby(center, radius): tiendas populares alrededor (solo datos básicos → barato)
   - details(shop): ficha con foto, valoración, horario y enlace a Google Maps
   - Topes diarios por navegador para no salir de la parte gratuita
   - Caché solo en memoria (las condiciones de Google no permiten guardar sus datos)
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.GPlaces = (function () {
  var cfg = window.BARRIO_CONFIG || {};
  var limits = cfg.dailyLimits || { nearby: 120, details: 25, photos: 25 };
  var nearbyDone = [];
  var detailCache = {};

  var TYPES = [
    'book_store', 'clothing_store', 'florist', 'gift_shop', 'bakery', 'cafe', 'shoe_store', 'jewelry_store',
    'furniture_store', 'home_goods_store', 'bicycle_store', 'pet_store', 'sporting_goods_store', 'market',
    'liquor_store', 'hardware_store', 'store', 'coffee_shop', 'art_gallery', 'cosmetics_store', 'butcher_shop',
    'grocery_store', 'electronics_store', 'toy_store', 'discount_store'
  ];

  function enabled() {
    return !!(window.L && window.L.isGoogle && cfg.googlePlaces !== false && window.google && google.maps && google.maps.places && google.maps.places.Place);
  }

  /* ---- Topes diarios ---- */
  function today() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function usage() {
    try {
      var u = JSON.parse(localStorage.getItem('barrio_gp_usage') || '{}');
      if (u.day !== today()) u = { day: today(), nearby: 0, details: 0, photos: 0 };
      return u;
    } catch (e) { return { day: today(), nearby: 0, details: 0, photos: 0 }; }
  }
  function canUse(kind) { return usage()[kind] < (limits[kind] || 0); }
  function count(kind) {
    var u = usage();
    u[kind] = (u[kind] || 0) + 1;
    try { localStorage.setItem('barrio_gp_usage', JSON.stringify(u)); } catch (e) {}
  }

  /* ---- Tiendas alrededor ---- */
  function nearby(center, radius) {
    if (!enabled()) return Promise.resolve([]);
    var app = window.BarrioApp;
    radius = Math.min(radius || 700, 1500);
    // No repetir si ya buscamos cerca de aquí
    if (nearbyDone.some(function (c) { return app.distM(c, center) < radius * 0.6; })) return Promise.resolve([]);
    if (!canUse('nearby')) return Promise.resolve([]);
    count('nearby');
    nearbyDone.push(center);
    return google.maps.places.Place.searchNearby({
      fields: ['id', 'displayName', 'location', 'primaryType', 'primaryTypeDisplayName'],
      locationRestriction: { center: { lat: center[0], lng: center[1] }, radius: radius },
      includedTypes: TYPES,
      maxResultCount: 20,
      rankPreference: google.maps.places.SearchNearbyRankPreference ? google.maps.places.SearchNearbyRankPreference.POPULARITY : 'POPULARITY',
      language: app.state.lang === 'es' ? 'es' : 'en',
      region: 'es'
    }).then(function (res) {
      return (res.places || []).map(function (p) {
        var name = p.displayName && (p.displayName.text || p.displayName) || '';
        var loc = p.location;
        var lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
        var lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
        var typeLabel = p.primaryTypeDisplayName && (p.primaryTypeDisplayName.text || p.primaryTypeDisplayName);
        return {
          id: 'g-' + p.id,
          placeId: p.id,
          source: 'google',
          name: String(name),
          lat: lat,
          lng: lng,
          kind: p.primaryType || 'store',
          typeLabel: typeLabel ? String(typeLabel) : null,
          chain: app.RealShops.isChainName(String(name)),
          featured: true,
          food: false,
          hours: null,
          address: null
        };
      }).filter(function (r) { return r.name; });
    }).catch(function (e) {
      console.warn('Places nearby', e);
      return [];
    });
  }

  /* ---- Ficha con foto, valoración y horario ---- */
  var DETAIL_FIELDS = ['id', 'displayName', 'formattedAddress', 'rating', 'userRatingCount', 'regularOpeningHours',
    'utcOffsetMinutes', 'photos', 'googleMapsURI', 'websiteURI', 'priceLevel', 'businessStatus', 'location'];

  function details(shop) {
    if (!enabled()) return Promise.resolve(null);
    if (detailCache[shop.id]) return Promise.resolve(detailCache[shop.id]);
    if (!canUse('details')) return Promise.resolve({ limited: true });
    count('details');
    var P = google.maps.places.Place;
    var app = window.BarrioApp;
    var lang = app.state.lang === 'es' ? 'es' : 'en';
    var getPlace;
    if (shop.placeId) {
      var place = new P({ id: shop.placeId, requestedLanguage: lang });
      getPlace = place.fetchFields({ fields: DETAIL_FIELDS }).then(function () { return place; });
    } else {
      // Tienda de OpenStreetMap: la buscamos en Google por nombre y posición
      getPlace = P.searchByText({
        textQuery: shop.name + (shop.address ? ', ' + shop.address : '') + ', Madrid',
        fields: DETAIL_FIELDS,
        locationBias: { center: { lat: shop.lat, lng: shop.lng }, radius: 80 },
        maxResultCount: 1,
        language: lang,
        region: 'es'
      }).then(function (res) {
        var p = res.places && res.places[0];
        if (!p || !p.location) return null;
        var lat = typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat;
        var lng = typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng;
        return app.distM([lat, lng], [shop.lat, shop.lng]) < 150 ? p : null;
      });
    }
    return getPlace.then(function (p) {
      if (!p) { detailCache[shop.id] = { notFound: true }; return detailCache[shop.id]; }
      var openP = (p.isOpen && p.regularOpeningHours) ? p.isOpen().catch(function () { return undefined; }) : Promise.resolve(undefined);
      return openP.then(function (open) {
        var d = {
          rating: p.rating || null,
          ratings: p.userRatingCount || 0,
          open: open,
          today: todayHours(p.regularOpeningHours),
          address: p.formattedAddress || null,
          url: p.googleMapsURI || null,
          web: p.websiteURI || null,
          price: p.priceLevel || null,
          closedForGood: p.businessStatus === 'CLOSED_PERMANENTLY',
          photos: (p.photos || []).slice(0, 4)
        };
        detailCache[shop.id] = d;
        return d;
      });
    }).catch(function (e) {
      console.warn('Places details', e);
      return null;
    });
  }

  // weekdayDescriptions empieza en lunes
  function todayHours(h) {
    if (!h || !h.weekdayDescriptions) return null;
    var idx = (new Date().getDay() + 6) % 7;
    var line = h.weekdayDescriptions[idx] || '';
    return line.replace(/^[^:]+:\s*/, '');
  }

  function photoUrl(photo, w) {
    if (!photo || !canUse('photos')) return null;
    count('photos');
    try { return photo.getURI({ maxWidth: w || 640 }); } catch (e) { return null; }
  }

  function photoCredit(photo) {
    var a = photo && photo.authorAttributions && photo.authorAttributions[0];
    if (!a) return '';
    return a.displayName || '';
  }

  return {
    enabled: enabled,
    nearby: nearby,
    details: details,
    photoUrl: photoUrl,
    photoCredit: photoCredit,
    usage: usage
  };
})();
