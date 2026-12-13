/* ==========================================================================
   Barrio — Ubicación en tiempo real, códigos postales reales y distancias
   - GPS con watchPosition (punto azul en vivo + círculo de precisión)
   - Geocodificación de CP y geocodificación inversa con OpenStreetMap (Nominatim)
   - Distancias y minutos andando reales desde tu posición o desde el CP buscado
   - Horario "abierto ahora" calculado con la hora real
   - Aviso al llegar a una tienda (radio 35 m)
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

(function () {
  var app = window.BarrioApp;
  var MADRID = [40.4168, -3.7038];
  var MADRID_RADIUS_M = 45000; // incluye campus de la UCJC y Majadahonda
  var WALK_M_PER_MIN = 78;
  var ARRIVE_RADIUS_M = 35;

  var listeners = [];
  var watchId = null;
  var lastGeocodePos = null;
  var arrivedIds = {};
  var postalCache = {};

  var Geo = {
    status: 'idle', // idle | asking | live | denied | far | unsupported
    pos: null,
    accuracy: null,
    heading: null,
    postcode: null,
    area: null,
    updatedAt: null
  };
  app.Geo = Geo;

  app.t = function (es, en) {
    return app.state && app.state.lang === 'es' ? es : en;
  };

  app.haptic = function (pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern || 8); } catch (e) {}
  };

  function distM(a, b) {
    var R = 6371000;
    var toRad = Math.PI / 180;
    var dLat = (b[0] - a[0]) * toRad;
    var dLng = (b[1] - a[1]) * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a[0] * toRad) * Math.cos(b[0] * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  app.distM = distM;

  /* ---------- Origen de las distancias ---------- */
  // Prioridad: CP buscado > GPS en vivo > ubicación de ejemplo de la zona
  app.getOrigin = function () {
    var st = app.state;
    if (st.activePostalCode && st.postalCenter) {
      return { point: st.postalCenter, source: 'postal', label: st.activePostalCode };
    }
    if (Geo.status === 'live' && Geo.pos) {
      return { point: Geo.pos, source: 'gps', label: Geo.postcode || app.t('Tu ubicación', 'Your location') };
    }
    var zone = app.DATA.zones.find(function (z) { return z.id === st.zone; }) || app.DATA.zones[0];
    return { point: zone.userLoc || zone.center, source: 'zone', label: zone.shortLabel };
  };

  app.distanceTo = function (shop) {
    return distM(app.getOrigin().point, [shop.lat, shop.lng]);
  };

  app.walkMin = function (shop) {
    return Math.max(1, Math.round(app.distanceTo(shop) / WALK_M_PER_MIN));
  };

  function fmtDist(m) {
    if (m < 950) return Math.round(m / 10) * 10 + ' m';
    var km = (m / 1000).toFixed(1);
    return (app.state.lang === 'es' ? km.replace('.', ',') : km) + ' km';
  }
  app.fmtDist = fmtDist;

  // "4 min · 320 m" — si está lejos (más de 35 min andando) solo los km
  app.walkShort = function (shop) {
    var m = app.distanceTo(shop);
    var min = Math.max(1, Math.round(m / WALK_M_PER_MIN));
    if (min > 35) return fmtDist(m);
    return min + ' min · ' + fmtDist(m);
  };

  app.walkText = function (shop) {
    var m = app.distanceTo(shop);
    var min = Math.max(1, Math.round(m / WALK_M_PER_MIN));
    if (min > 35) return fmtDist(m) + app.t(' de ti', ' away');
    return min + app.t(' min andando', ' min walk');
  };

  app.sortByDistance = function (shops) {
    return shops.slice().sort(function (a, b) { return app.distanceTo(a) - app.distanceTo(b); });
  };

  app.directionsUrl = function (shop) {
    var o = app.getOrigin();
    var base = 'https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + shop.lat + ',' + shop.lng;
    return o.source === 'gps' ? base + '&origin=' + o.point[0] + ',' + o.point[1] : base;
  };

  /* ---------- Abierto ahora (hora real) ---------- */
  function toMin(hhmm) {
    var p = hhmm.trim().split(':');
    return parseInt(p[0], 10) * 60 + parseInt(p[1] || '0', 10);
  }
  app.openInfo = function (shop) {
    var parts = (shop.hoursToday || '').split(/[–-]/);
    if (parts.length < 2) return { open: true, soon: false, label: app.t('Abierto', 'Open') };
    var now = new Date();
    var cur = now.getHours() * 60 + now.getMinutes();
    var from = toMin(parts[0]);
    var to = toMin(parts[1]);
    var close = parts[1].trim();
    var openT = parts[0].trim();
    if (cur >= from && cur < to) {
      var left = to - cur;
      if (left <= 45) return { open: true, soon: true, label: app.t('Cierra en ' + left + ' min', 'Closes in ' + left + ' min') };
      return { open: true, soon: false, label: app.t('Abierto · cierra ' + close, 'Open · closes ' + close) };
    }
    if (cur < from) return { open: false, soon: false, label: app.t('Abre a las ' + openT, 'Opens at ' + openT) };
    return { open: false, soon: false, label: app.t('Cerrado · abre ' + openT, 'Closed · opens ' + openT) };
  };

  /* ---------- Suscripciones ---------- */
  app.onGeo = function (fn) { listeners.push(fn); };
  function emit(kind) {
    listeners.forEach(function (fn) { try { fn(kind, Geo); } catch (e) { console.error(e); } });
  }

  /* ---------- GPS ---------- */
  app.startLocation = function (opts) {
    opts = opts || {};
    if (!('geolocation' in navigator)) {
      Geo.status = 'unsupported';
      emit('status');
      app.showToast(app.t('Tu navegador no permite ubicación. Busca por código postal.', 'Your browser has no location. Search by postal code.'));
      return;
    }
    if (watchId !== null) {
      emit('recenter');
      return;
    }
    Geo.status = 'asking';
    emit('status');

    watchId = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000
    });
    try { localStorage.setItem('barrio_geo_ok', '1'); } catch (e) {}
    if (opts.quiet) return;
  };

  app.stopLocation = function () {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    Geo.status = 'idle';
    Geo.pos = null;
    emit('status');
  };

  function onPosition(p) {
    var pos = [p.coords.latitude, p.coords.longitude];
    var first = Geo.status !== 'live' && Geo.status !== 'far';

    if (distM(pos, MADRID) > MADRID_RADIUS_M) {
      Geo.status = 'far';
      Geo.pos = pos;
      emit('status');
      if (first) {
        app.showToast(app.t('Estás fuera de Madrid: te enseñamos la demo en Moncloa', 'You are outside Madrid: showing the Moncloa demo'));
      }
      return;
    }

    Geo.status = 'live';
    Geo.pos = pos;
    Geo.accuracy = p.coords.accuracy;
    Geo.heading = typeof p.coords.heading === 'number' && !isNaN(p.coords.heading) ? p.coords.heading : null;
    Geo.updatedAt = Date.now();

    emit(first ? 'first-fix' : 'move');

    if (!lastGeocodePos || distM(lastGeocodePos, pos) > 250) {
      lastGeocodePos = pos;
      reverseGeocode(pos);
    }
    checkArrivals(pos);
  }

  function onError(err) {
    if (err.code === 1) {
      Geo.status = 'denied';
      watchId = null;
      app.showToast(app.t('Ubicación bloqueada. Puedes buscar por código postal.', 'Location blocked. You can search by postal code.'));
    } else if (Geo.status !== 'live') {
      Geo.status = 'idle';
      app.showToast(app.t('No encontramos tu señal GPS. Prueba con tu código postal.', 'No GPS signal yet. Try your postal code.'));
    }
    emit('status');
  }

  function checkArrivals(pos) {
    app.DATA.shops.forEach(function (s) {
      if (arrivedIds[s.id]) return;
      if (distM(pos, [s.lat, s.lng]) <= ARRIVE_RADIUS_M) {
        arrivedIds[s.id] = true;
        app.haptic([12, 60, 12]);
        app.showToast(app.t('Estás en ' + s.name + '. Escanea el QR del mostrador para tu sello.', 'You are at ' + s.name + '. Scan the counter QR for your stamp.'));
        emit('arrived');
      }
    });
  }

  /* ---------- OpenStreetMap / Nominatim ---------- */
  function fetchJson(url, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms || 4000);
    return fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { 'Accept-Language': app.state.lang === 'es' ? 'es' : 'en' } })
      .then(function (r) { clearTimeout(t); if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .catch(function (e) { clearTimeout(t); throw e; });
  }

  function pickArea(addr) {
    if (!addr) return null;
    return addr.neighbourhood || addr.quarter || addr.suburb || addr.city_district || addr.town || addr.village || addr.city || null;
  }

  function reverseGeocode(pos) {
    var url = 'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=' + pos[0] + '&lon=' + pos[1];
    fetchJson(url, 5000).then(function (j) {
      Geo.postcode = (j.address && j.address.postcode) || Geo.postcode;
      Geo.area = pickArea(j.address) || Geo.area;
      emit('address');
    }).catch(function () {});
  }

  // Devuelve { center: [lat,lng], area: 'Arapiles', source: 'osm'|'local' } o null
  app.geocodePostal = function (cp) {
    if (postalCache[cp]) return Promise.resolve(postalCache[cp]);
    var local = app.DATA.zones.find(function (z) { return z.postalCodes && z.postalCodes.indexOf(cp) !== -1; });
    var fallback = local ? { center: local.center, area: local.shortLabel, source: 'local' } : null;
    var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&country=es&postalcode=' + cp;
    return fetchJson(url, 3500).then(function (arr) {
      if (!arr || !arr.length) return fallback;
      var r = arr[0];
      var res = {
        center: [parseFloat(r.lat), parseFloat(r.lon)],
        area: pickArea(r.address) || (local ? local.shortLabel : null),
        source: 'osm'
      };
      postalCache[cp] = res;
      return res;
    }).catch(function () { return fallback; });
  };

  /* ---------- Buscar lugares de Madrid: metro, barrios, calles ---------- */
  // Respaldo sin conexión (coordenadas aproximadas)
  var LOCAL_PLACES = [
    ['Sol', 'metro', 40.4169, -3.7035], ['Gran Vía', 'metro', 40.4197, -3.7016], ['Callao', 'metro', 40.4199, -3.7059],
    ['Ópera', 'metro', 40.4180, -3.7096], ['Tribunal', 'metro', 40.4262, -3.7012], ['Bilbao', 'metro', 40.4289, -3.7020],
    ['Quevedo', 'metro', 40.4327, -3.7067], ['Argüelles', 'metro', 40.4302, -3.7155], ['Moncloa', 'metro', 40.4350, -3.7190],
    ['Ciudad Universitaria', 'metro', 40.4440, -3.7270], ['Cuatro Caminos', 'metro', 40.4471, -3.7037], ['Ríos Rosas', 'metro', 40.4417, -3.7020],
    ['Iglesia', 'metro', 40.4339, -3.6987], ['Tirso de Molina', 'metro', 40.4124, -3.7044], ['Lavapiés', 'metro', 40.4089, -3.7012],
    ['Embajadores', 'metro', 40.4041, -3.7030], ['Atocha', 'metro', 40.4066, -3.6904], ['La Latina', 'metro', 40.4115, -3.7110],
    ['Chueca', 'metro', 40.4228, -3.6973], ['Retiro', 'metro', 40.4205, -3.6862], ['Majadahonda', 'metro', 40.4729, -3.8722],
    ['Chamberí', 'barrio', 40.4335, -3.7035], ['Arapiles', 'barrio', 40.4339, -3.7075], ['Malasaña', 'barrio', 40.4265, -3.7040],
    ['Lavapiés', 'barrio', 40.4089, -3.7012], ['Chueca', 'barrio', 40.4228, -3.6973], ['La Latina', 'barrio', 40.4115, -3.7110],
    ['Salamanca', 'barrio', 40.4300, -3.6800], ['Gaztambide', 'barrio', 40.4352, -3.7140], ['Vallehermoso', 'barrio', 40.4385, -3.7110],
    ['Trafalgar', 'barrio', 40.4318, -3.6990], ['Justicia', 'barrio', 40.4233, -3.6964], ['Palacio', 'barrio', 40.4150, -3.7135],
    ['Argüelles', 'barrio', 40.4290, -3.7170], ['Retiro', 'barrio', 40.4110, -3.6770]
  ];

  function norm(t) {
    return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  }
  app.normText = norm;
  app.localPlaces = function (q) { return localPlaces(q); };

  // Parada de metro más cercana: "2 min de Metro Argüelles" (tono del dossier)
  app.nearestMetro = function (pt) {
    var best = null, bestD = Infinity;
    LOCAL_PLACES.forEach(function (p) {
      if (p[1] !== 'metro') return;
      var d = distM(pt, [p[2], p[3]]);
      if (d < bestD) { bestD = d; best = p[0]; }
    });
    if (!best || bestD > 1300) return null;
    return { name: best, min: Math.max(1, Math.round(bestD / 78)) };
  };
  app.metroText = function (pt) {
    var m = app.nearestMetro(pt);
    if (!m) return '';
    return app.t(m.min + ' min de Metro ' + m.name, m.min + ' min from Metro ' + m.name);
  };

  // Promos: activa ahora si está dentro de su franja
  app.promoInfo = function (shop) {
    var p = shop && shop.promo;
    if (!p) return null;
    var active = true;
    if (p.from && p.to) {
      var d = new Date(), cur = d.getHours() * 60 + d.getMinutes();
      var f = p.from.split(':'), t = p.to.split(':');
      active = cur >= (+f[0] * 60 + +f[1]) && cur < (+t[0] * 60 + +t[1]);
    }
    return {
      type: p.type,
      text: app.state.lang === 'es' ? p.es : p.en,
      when: p.from ? p.from + '–' + p.to : '',
      active: active
    };
  };

  var KIND_ORDER = { metro: 0, barrio: 1, calle: 2, lugar: 3 };
  var MADRID_BBOX = '-4.05,40.25,-3.45,40.65';

  function localPlaces(q) {
    var nq = norm(q).replace(/^(metro|estacion|barrio|calle|c\/)\s+/, '');
    if (nq.length < 2) return [];
    return LOCAL_PLACES.filter(function (p) {
      var n = norm(p[0]);
      return n.indexOf(nq) === 0 || n.indexOf(' ' + nq) !== -1;
    }).map(function (p) {
      return { name: p[0], kind: p[1], sub: 'Madrid', center: [p[2], p[3]], source: 'local' };
    });
  }

  function classify(pr) {
    var k = pr.osm_key, v = pr.osm_value;
    if ((k === 'railway' && /^(station|subway_entrance|halt|stop)$/.test(v)) || (k === 'public_transport' && /^(station|stop_area)$/.test(v))) return 'metro';
    if (k === 'place' && /^(suburb|neighbourhood|quarter|city_block|borough)$/.test(v)) return 'barrio';
    if (pr.type === 'district') return 'barrio';
    if (k === 'boundary' && v === 'administrative') return 'barrio';
    if (k === 'highway' || pr.type === 'street') return 'calle';
    return 'lugar';
  }

  var placeCache = {};
  app.searchPlaces = function (q) {
    var nq = norm(q);
    var local = localPlaces(q);
    if (nq.length < 3) return Promise.resolve(local);
    if (placeCache[nq]) return Promise.resolve(placeCache[nq]);
    var clean = q.replace(/^\s*(metro|estaci[oó]n( de)?)\s+/i, '');
    var url = 'https://photon.komoot.io/api/?limit=10&bbox=' + MADRID_BBOX + '&lat=40.4168&lon=-3.7038&q=' + encodeURIComponent(clean);
    return fetchJson(url, 3500).then(function (geo) {
      var seen = {};
      var out = (geo.features || []).map(function (f) {
        var pr = f.properties || {};
        if (!pr.name) return null;
        var kind = classify(pr);
        var key = kind + '|' + norm(pr.name);
        if (seen[key]) return null;
        seen[key] = true;
        var sub = [pr.district || pr.locality, pr.city].filter(Boolean).join(', ') || 'Madrid';
        if (kind === 'calle' && pr.postcode) sub = pr.postcode + ' · ' + sub;
        return {
          name: pr.name,
          kind: kind,
          sub: sub,
          center: [f.geometry.coordinates[1], f.geometry.coordinates[0]],
          source: 'osm'
        };
      }).filter(Boolean);
      // Mezcla con los locales sin duplicar y ordena: metro, barrio, calle, lugar
      local.forEach(function (l) {
        if (!out.some(function (o) { return o.kind === l.kind && norm(o.name) === norm(l.name); })) out.push(l);
      });
      var wantsMetro = /^\s*(metro|estaci)/i.test(q);
      out.sort(function (a, b) {
        if (wantsMetro && a.kind !== b.kind) return a.kind === 'metro' ? -1 : b.kind === 'metro' ? 1 : 0;
        var sa = norm(a.name).indexOf(norm(clean)) === 0 ? 0 : 1;
        var sb = norm(b.name).indexOf(norm(clean)) === 0 ? 0 : 1;
        return (sa - sb) || (KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
      });
      out = out.slice(0, 6);
      placeCache[nq] = out;
      return out;
    }).catch(function () { return local; });
  };

  app.placeKindLabel = function (kind) {
    return {
      metro: app.t('Metro / tren', 'Metro / train'),
      barrio: app.t('Barrio', 'Neighbourhood'),
      calle: app.t('Calle', 'Street'),
      lugar: app.t('Lugar', 'Place'),
      cp: app.t('Código postal', 'Postal code')
    }[kind] || '';
  };
})();
