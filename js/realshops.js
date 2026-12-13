/* ==========================================================================
   Barrio — Tiendas reales de OpenStreetMap (Overpass API)
   - Descarga comercios reales alrededor de un punto (sin clave, gratis)
   - Separa independientes de cadenas (etiqueta brand + lista de cadenas)
   - Caché por zona para no repetir peticiones
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.RealShops = (function () {
  var ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];
  var RADIUS = 900;
  var AMENITIES = '^(cafe|ice_cream|restaurant|bar|pub|fast_food|marketplace|bookcase|studio|arts_centre)$';
  var TILE = 0.01; // ~1,1 km x 0,85 km
  var tileCache = {};
  var tileInflight = {};
  var cache = {};
  var inflight = {};

  var CHAIN_NAMES = [
    'starbucks', 'zara', 'mercadona', 'carrefour', 'dia', 'lidl', 'aldi', 'alcampo', 'ahorramas', 'simply', 'eroski', 'supercor',
    "mcdonald's", 'burger king', 'telepizza', '100 montaditos', 'rodilla', 'pans & company', 'foster', 'vips', 'kfc', "domino's", 'five guys',
    'primark', 'h&m', 'mango', 'pull&bear', 'pull & bear', 'bershka', 'stradivarius', 'massimo dutti', 'oysho', 'zara home', 'lefties',
    'druni', 'primor', 'sephora', 'kiko', 'rituals', 'lush', 'flying tiger', 'decathlon', 'el corte inglés', 'el corte ingles', 'fnac',
    'tous', 'pandora', 'granier', 'panaria', 'santagloria', 'costa coffee', 'tim hortons', 'vodafone', 'movistar', 'orange', 'yoigo',
    'calzedonia', 'intimissimi', 'springfield', 'cortefiel', "women'secret", 'sprinter', 'foot locker', 'kiabi', 'normal', 'action',
    'ale-hop', 'casa del libro', 'tiendanimal', 'kiwoko', 'mediamarkt', 'media markt', 'worten', 'opticalia', 'general optica',
    'multiópticas', 'multiopticas', 'alain afflelou', 'clarel', 'bricor', 'leroy merlin', 'ikea', 'jysk', 'claire\'s', 'parfois', 'misako',
    'pepco', 'tedi', 'lizarran', 'la sureña', 'udon', 'ginos', 'tagliatella', 'la tagliatella', 'foodbox', 'goiko', 'taco bell'
  ];

  var SKIP_TYPES = /^(vacant|yes|car|car_parts|car_repair|tyres|fuel|funeral_directors|pawnbroker|money_lender|lottery|betting|gambling|e-cigarette|storage_rental|trade|wholesale)$/;

  var LABELS = {
    cafe: ['Cafetería', 'Café'], bakery: ['Panadería', 'Bakery'], pastry: ['Pastelería', 'Pastry'], books: ['Librería', 'Books'],
    second_hand: ['Segunda mano', 'Second-hand'], clothes: ['Ropa', 'Clothing'], shoes: ['Zapatería', 'Shoes'], music: ['Música', 'Music'],
    stationery: ['Papelería', 'Stationery'], florist: ['Floristería', 'Florist'], gift: ['Regalos', 'Gifts'], art: ['Arte', 'Art'],
    craft: ['Artesanía', 'Craft'], greengrocer: ['Frutería', 'Greengrocer'], butcher: ['Carnicería', 'Butcher'], deli: ['Delicatessen', 'Deli'],
    wine: ['Vinoteca', 'Wine shop'], coffee: ['Tostador de café', 'Coffee roaster'], tea: ['Tetería', 'Tea shop'], jewelry: ['Joyería', 'Jewellery'],
    hairdresser: ['Peluquería', 'Hairdresser'], beauty: ['Estética', 'Beauty'], optician: ['Óptica', 'Optician'], bicycle: ['Bicis', 'Bikes'],
    sports: ['Deporte', 'Sports'], toys: ['Juguetes', 'Toys'], pet: ['Animales', 'Pets'], furniture: ['Muebles', 'Furniture'],
    interior_decoration: ['Decoración', 'Interiors'], houseware: ['Hogar', 'Homeware'], hardware: ['Ferretería', 'Hardware'],
    convenience: ['Ultramarinos', 'Corner shop'], supermarket: ['Supermercado', 'Supermarket'], confectionery: ['Dulces', 'Sweets'],
    chocolate: ['Chocolates', 'Chocolate'], cosmetics: ['Cosmética', 'Cosmetics'], bag: ['Bolsos', 'Bags'], boutique: ['Boutique', 'Boutique'],
    vintage: ['Vintage', 'Vintage'], antiques: ['Antigüedades', 'Antiques'], photo: ['Fotografía', 'Photo'], frame: ['Marcos', 'Framing'],
    tattoo: ['Tatuajes', 'Tattoo'], ice_cream: ['Heladería', 'Ice cream'], kiosk: ['Quiosco', 'Kiosk'], newsagent: ['Prensa', 'Newsagent'],
    herbalist: ['Herbolario', 'Herbalist'], organic: ['Ecológico', 'Organic'], cheese: ['Quesería', 'Cheese'], seafood: ['Pescadería', 'Fishmonger'],
    computer: ['Informática', 'Computers'], electronics: ['Electrónica', 'Electronics'], mobile_phone: ['Móviles', 'Phones'],
    games: ['Juegos', 'Games'], video_games: ['Videojuegos', 'Video games'], fabric: ['Telas', 'Fabric'], sewing: ['Mercería', 'Haberdashery'],
    tailor: ['Sastrería', 'Tailor'], restaurant: ['Restaurante', 'Restaurant'], bar: ['Bar', 'Bar'], pub: ['Pub', 'Pub'],
    fast_food: ['Comida rápida', 'Fast food'], marketplace: ['Mercado', 'Market'], arts_centre: ['Centro de arte', 'Arts centre'],
    shoemaker: ['Zapatero', 'Shoemaker'], carpenter: ['Carpintería', 'Carpentry'], jeweller: ['Joyero', 'Jeweller'], pottery: ['Cerámica', 'Pottery'],
    upholsterer: ['Tapicería', 'Upholstery'], key_cutter: ['Cerrajero', 'Key cutter'], watchmaker: ['Relojero', 'Watchmaker'], brewery: ['Cervecera', 'Brewery'], laundry: ['Lavandería', 'Laundry'], dry_cleaning: ['Tintorería', 'Dry cleaning'], perfumery: ['Perfumería', 'Perfumery']
  };

  // Categorías que encajan con el público de Barrio (salen primero y más visibles)
  var FEATURED = /^(marketplace|pottery|jeweller|brewery|shoemaker|cafe|bakery|pastry|books|second_hand|vintage|clothes|music|stationery|florist|gift|art|craft|coffee|tea|antiques|boutique|deli|wine|chocolate|ice_cream|photo|video_games|games|sewing|fabric|cheese|organic|bicycle)$/;

  function label(kind) {
    var l = LABELS[kind];
    var es = window.BarrioApp.state.lang === 'es';
    if (l) return es ? l[0] : l[1];
    var s = (kind || 'shop').replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function isChain(tags) {
    if (tags.brand || tags['brand:wikidata'] || tags['brand:wikipedia']) return true;
    var n = (tags.name || '').toLowerCase().trim();
    return CHAIN_NAMES.some(function (c) { return n === c || n.indexOf(c + ' ') === 0; });
  }

  function key(center, radius) {
    // Rejilla de ~500 m para reutilizar resultados
    return (Math.round(center[0] * 200) / 200).toFixed(3) + ',' + (Math.round(center[1] * 200) / 200).toFixed(3) + '@' + (radius || RADIUS);
  }

  function query(center, radius) {
    var around = '(around:' + (radius || RADIUS) + ',' + center[0].toFixed(5) + ',' + center[1].toFixed(5) + ')';
    return '[out:json][timeout:20];(' +
      'nwr' + around + '["shop"]["name"];' +
      'nwr' + around + '["amenity"~"' + AMENITIES + '"]["name"];' +
      'nwr' + around + '["craft"]["name"];' +
      ');out center tags ' + (radius > 1100 ? 450 : 300) + ';';
  }

  // Una petición cada vez (Overpass limita por IP) y reintentos con espera y servidores alternativos
  var queue = Promise.resolve();
  var cooldownUntil = 0;
  function tryFetch(q, i, attempt) {
    var run = function () { return doFetch(q, i || 0, attempt || 0); };
    var p = queue.then(run, run);
    queue = p.catch(function () {});
    return p;
  }

  function doFetch(q, i, attempt) {
    if (i >= ENDPOINTS.length) {
      if (attempt < 1) {
        // Todos ocupados: espera y vuelve a empezar una vez
        return new Promise(function (r) { setTimeout(r, 4000); }).then(function () { return doFetch(q, 0, attempt + 1); });
      }
      return Promise.reject(new Error('overpass unavailable'));
    }
    var wait = Math.max(0, cooldownUntil - Date.now());
    return new Promise(function (r) { setTimeout(r, wait); }).then(function () {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
      return fetch(ENDPOINTS[i], {
        method: 'POST',
        body: 'data=' + encodeURIComponent(q),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (r) {
        clearTimeout(t);
        if (r.status === 429) cooldownUntil = Date.now() + 2500;
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      }).catch(function () {
        clearTimeout(t);
        return doFetch(q, i + 1, attempt);
      });
    });
  }

  function parse(json) {
    var seen = {};
    var verified = window.BarrioApp.DATA.shops;
    return (json.elements || []).map(function (el) {
      var t = el.tags || {};
      var lat = el.lat || (el.center && el.center.lat);
      var lng = el.lon || (el.center && el.center.lon);
      var kind = t.shop || t.craft || t.amenity;
      var food = !!t.amenity && /^(restaurant|bar|pub|fast_food)$/.test(t.amenity);
      if (!lat || !lng || !t.name || SKIP_TYPES.test(kind)) return null;
      var dedupe = t.name.toLowerCase() + '|' + lat.toFixed(4) + lng.toFixed(4);
      if (seen[dedupe]) return null;
      seen[dedupe] = true;
      // No duplicar las tiendas verificadas de Barrio
      if (verified.some(function (v) { return window.BarrioApp.distM([v.lat, v.lng], [lat, lng]) < 20; })) return null;
      var street = t['addr:street'] ? t['addr:street'] + (t['addr:housenumber'] ? ', ' + t['addr:housenumber'] : '') : null;
      return {
        id: 'osm-' + el.type.charAt(0) + el.id,
        name: t.name,
        lat: lat,
        lng: lng,
        kind: kind,
        chain: isChain(t),
        featured: FEATURED.test(kind) || (kind === 'clothes' && /second|vintage/i.test(t.second_hand || t.clothes || '')),
        hours: t.opening_hours || null,
        address: street,
        website: t.website || t['contact:website'] || null,
        secondHand: t.second_hand === 'yes' || t.second_hand === 'only',
        food: food
      };
    }).filter(Boolean);
  }

  function fetchAround(center, radius) {
    radius = radius || RADIUS;
    var k = key(center, radius);
    if (cache[k]) return Promise.resolve(cache[k]);
    if (inflight[k]) return inflight[k];
    inflight[k] = tryFetch(query(center, radius), 0).then(function (json) {
      var list = parse(json);
      cache[k] = list;
      delete inflight[k];
      return list;
    }).catch(function (e) {
      delete inflight[k];
      throw e;
    });
    return inflight[k];
  }

  // Simplifica el horario de OSM: "Mo-Sa 10:00-20:00" → "L-S 10:00-20:00"
  function prettyHours(h) {
    if (!h) return null;
    if (window.BarrioApp.state.lang !== 'es') return h.replace(/;\s*/g, ' · ');
    var map = { Mo: 'L', Tu: 'M', We: 'X', Th: 'J', Fr: 'V', Sa: 'S', Su: 'D', PH: 'festivos', off: 'cerrado' };
    return h.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off)\b/g, function (m) { return map[m]; }).replace(/;\s*/g, ' · ');
  }

  /* Carga por rejilla: todo lo que se ve en pantalla, pidiendo solo las casillas nuevas */
  function tileId(lat, lng) {
    return Math.floor(lat / TILE) + ':' + Math.floor(lng / TILE);
  }

  // Caché en el navegador (datos abiertos de OSM): 7 días por casilla
  var STORE_DAYS = 7;
  function loadStored(id) {
    try {
      var raw = localStorage.getItem('barrio_osm_' + id);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (Date.now() - o.t > STORE_DAYS * 864e5) { localStorage.removeItem('barrio_osm_' + id); return null; }
      return o.l;
    } catch (e) { return null; }
  }
  function saveStored(id, list) {
    try { localStorage.setItem('barrio_osm_' + id, JSON.stringify({ t: Date.now(), l: list })); }
    catch (e) {
      // Sin espacio: borra casillas antiguas y sigue
      try { Object.keys(localStorage).filter(function (k) { return k.indexOf('barrio_osm_') === 0; }).slice(0, 40).forEach(function (k) { localStorage.removeItem(k); }); } catch (e2) {}
    }
  }

  function fetchChunk(chunk) {
    var la0 = Math.min.apply(null, chunk.map(function (t) { return t[0]; }));
    var la1 = Math.max.apply(null, chunk.map(function (t) { return t[0]; }));
    var lo0 = Math.min.apply(null, chunk.map(function (t) { return t[1]; }));
    var lo1 = Math.max.apply(null, chunk.map(function (t) { return t[1]; }));
    var bb = '(' + (la0 * TILE).toFixed(4) + ',' + (lo0 * TILE).toFixed(4) + ',' + ((la1 + 1) * TILE).toFixed(4) + ',' + ((lo1 + 1) * TILE).toFixed(4) + ')';
    var q = '[out:json][timeout:20];(' +
      'nwr["shop"]["name"]' + bb + ';' +
      'nwr["amenity"~"' + AMENITIES + '"]["name"]' + bb + ';' +
      'nwr["craft"]["name"]' + bb + ';' +
      ');out center tags 1500;';
    var p = tryFetch(q, 0).then(function (json) {
      var list = parse(json);
      var byTile = {};
      chunk.forEach(function (t) { byTile[t[0] + ':' + t[1]] = []; });
      list.forEach(function (r) {
        var id = tileId(r.lat, r.lng);
        if (byTile[id]) byTile[id].push(r);
      });
      Object.keys(byTile).forEach(function (id) {
        tileCache[id] = byTile[id];
        saveStored(id, byTile[id]);
      });
    }).finally(function () {
      chunk.forEach(function (t) { delete tileInflight[t[0] + ':' + t[1]]; });
    });
    chunk.forEach(function (t) { tileInflight[t[0] + ':' + t[1]] = p; });
    return p;
  }

  // onPartial(list) se llama cada vez que llega un trozo, para pintar sin esperar a todo
  function fetchBounds(s, w, n, e, onPartial) {
    var tiles = [];
    for (var la = Math.floor(s / TILE); la <= Math.floor(n / TILE); la++) {
      for (var lo = Math.floor(w / TILE); lo <= Math.floor(e / TILE); lo++) tiles.push([la, lo]);
    }
    if (tiles.length > 36) return Promise.resolve({ list: [], tooBig: true });
    tiles.forEach(function (t) {
      var id = t[0] + ':' + t[1];
      if (!tileCache[id]) { var st = loadStored(id); if (st) tileCache[id] = st; }
    });
    var cLat = (s + n) / 2 / TILE, cLng = (w + e) / 2 / TILE;
    var missing = tiles.filter(function (t) { var id = t[0] + ':' + t[1]; return !tileCache[id] && !tileInflight[id]; })
      .sort(function (a, b) {
        return (Math.pow(a[0] + 0.5 - cLat, 2) + Math.pow(a[1] + 0.5 - cLng, 2)) - (Math.pow(b[0] + 0.5 - cLat, 2) + Math.pow(b[1] + 0.5 - cLng, 2));
      });
    var waiting = tiles.map(function (t) { return tileInflight[t[0] + ':' + t[1]]; }).filter(Boolean);
    if (onPartial && tiles.some(function (t) { return tileCache[t[0] + ':' + t[1]]; })) onPartial(collect(tiles));

    // Trozos pequeños (≤ 4 casillas, ~2 km²): primero el centro de la pantalla
    var chunks = [];
    for (var i = 0; i < missing.length; i += 4) chunks.push(missing.slice(i, i + 4));
    var failed = false;
    var chain = Promise.resolve();
    chunks.forEach(function (ch) {
      chain = chain.then(function () {
        return fetchChunk(ch).then(function () {
          if (onPartial) onPartial(collect(tiles));
        }, function () { failed = true; });
      });
    });
    return Promise.all(waiting.map(function (w2) { return w2.catch(function () {}); }).concat([chain])).then(function () {
      var list = collect(tiles);
      if (failed && !list.length) throw new Error('overpass unavailable');
      return { list: list, tooBig: false };
    });
  }

  function collect(tiles) {
    var out = [];
    tiles.forEach(function (t) { (tileCache[t[0] + ':' + t[1]] || []).forEach(function (r) { out.push(r); }); });
    return out;
  }

  function isChainName(name) { return isChain({ name: name }); }

  return {
    isChainName: isChainName,
    fetchBounds: fetchBounds,
    RADIUS: RADIUS,
    fetchAround: fetchAround,
    label: label,
    prettyHours: prettyHours,
    key: key
  };
})();
