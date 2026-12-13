/* ==========================================================================
   Barrio — Modo Google Maps
   1) Carga la API de Google Maps si hay clave en js/config.js
   2) Sustituye a Leaflet (window.L) por un adaptador con la misma forma,
      así el resto de la app funciona igual sobre el mapa de Google.
   3) Si Google falla (clave, cuota, sin red), vuelve a OpenStreetMap.
   ========================================================================== */
(function () {
  var cfg = window.BARRIO_CONFIG || {};
  var disabled = false;
  try { disabled = sessionStorage.getItem('barrio_gm_off') === '1'; } catch (e) {}

  if (!cfg.googleMapsKey || disabled) {
    window.BarrioGoogleReady = Promise.resolve(false);
    return;
  }

  // Si la clave falla (restricciones, facturación…), Google llama a esta función
  window.gm_authFailure = function () {
    try { sessionStorage.setItem('barrio_gm_off', '1'); } catch (e) {}
    location.reload();
  };

  window.BarrioGoogleReady = new Promise(function (resolve) {
    var done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      if (ok) installAdapter();
      resolve(ok);
    }
    window.__barrioGmReady = function () { finish(!!(window.google && google.maps && google.maps.marker)); };
    var lang = 'en';
    try { lang = (JSON.parse(localStorage.getItem('barrio_proto_v2') || '{}').lang) || 'en'; } catch (e) {}
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://maps.googleapis.com/maps/api/js?key=' + encodeURIComponent(cfg.googleMapsKey) +
      '&v=weekly&libraries=marker,places&loading=async&region=ES&language=' + (lang === 'es' ? 'es' : 'en') +
      '&callback=__barrioGmReady';
    s.onerror = function () { finish(false); };
    document.head.appendChild(s);
    setTimeout(function () { finish(false); }, 9000);
  });

  /* ---------------- Adaptador con forma de Leaflet ---------------- */
  function installAdapter() {
    var gm = google.maps;
    window.LeafletL = window.L;
    var TILE = 256;

    function toLL(a, b) {
      if (Array.isArray(a)) return { lat: +a[0], lng: +a[1] };
      if (a && typeof a.lat === 'function') return { lat: a.lat(), lng: a.lng() };
      if (a && a.lat !== undefined) return { lat: +a.lat, lng: +a.lng };
      return { lat: +a, lng: +b };
    }

    function project(ll, z) {
      ll = toLL(ll);
      var scale = TILE * Math.pow(2, z);
      var siny = Math.min(Math.max(Math.sin(ll.lat * Math.PI / 180), -0.9999), 0.9999);
      return {
        x: scale * (0.5 + ll.lng / 360),
        y: scale * (0.5 - Math.log((1 + siny) / (1 - siny)) / (4 * Math.PI))
      };
    }
    function unproject(pt, z) {
      var scale = TILE * Math.pow(2, z);
      var lng = (pt.x / scale - 0.5) * 360;
      var n = Math.PI - 2 * Math.PI * (pt.y / scale);
      var lat = 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
      return { lat: lat, lng: lng };
    }

    function Bounds(s, w, n, e) {
      this.s = s; this.w = w; this.n = n; this.e = e;
    }
    Bounds.prototype.getSouth = function () { return this.s; };
    Bounds.prototype.getWest = function () { return this.w; };
    Bounds.prototype.getNorth = function () { return this.n; };
    Bounds.prototype.getEast = function () { return this.e; };
    Bounds.prototype.pad = function (r) {
      var dl = (this.n - this.s) * r, dg = (this.e - this.w) * r;
      return new Bounds(this.s - dl, this.w - dg, this.n + dl, this.e + dg);
    };
    Bounds.prototype.contains = function (p) {
      p = toLL(p);
      return p.lat >= this.s && p.lat <= this.n && p.lng >= this.w && p.lng <= this.e;
    };

    /* ---- Mapa ---- */
    function MapW(el, opts) {
      var c = toLL(opts.center);
      this.el = el;
      this.g = new gm.Map(el, {
        center: c,
        zoom: opts.zoom,
        mapId: cfg.googleMapId || 'DEMO_MAP_ID',
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: 'greedy',
        keyboardShortcuts: false,
        minZoom: opts.minZoom,
        maxZoom: opts.maxZoom,
        isFractionalZoomEnabled: true
      });
      this.attributionControl = { setPrefix: function () {} };
      this._anim = null;
      el.classList.add('is-google-map');
    }
    MapW.prototype.on = function (ev, fn) {
      var g = this.g;
      if (ev === 'moveend') g.addListener('idle', fn);
      else if (ev === 'zoomend') {
        var last = null;
        g.addListener('idle', function () { var z = g.getZoom(); if (z !== last) { last = z; fn(); } });
      } else if (ev === 'click') g.addListener('click', function (e) { fn(e); });
      else g.addListener(ev, fn);
      return this;
    };
    MapW.prototype.getCenter = function () { return toLL(this.g.getCenter()); };
    MapW.prototype.getZoom = function () { return this.g.getZoom(); };
    MapW.prototype.getSize = function () { return { x: this.el.clientWidth || 360, y: this.el.clientHeight || 640 }; };
    MapW.prototype.getBounds = function () {
      var b = this.g.getBounds();
      if (b) {
        var ne = b.getNorthEast(), sw = b.getSouthWest();
        return new Bounds(sw.lat(), sw.lng(), ne.lat(), ne.lng());
      }
      var size = this.getSize(), z = this.getZoom(), c = project(this.getCenter(), z);
      var nw = unproject({ x: c.x - size.x / 2, y: c.y - size.y / 2 }, z);
      var se = unproject({ x: c.x + size.x / 2, y: c.y + size.y / 2 }, z);
      return new Bounds(se.lat, nw.lng, nw.lat, se.lng);
    };
    MapW.prototype.project = function (ll, z) { return project(ll, z === undefined ? this.getZoom() : z); };
    MapW.prototype.unproject = function (pt, z) { return unproject(pt, z === undefined ? this.getZoom() : z); };
    MapW.prototype.setView = function (c, z) {
      this._stop();
      this.g.moveCamera({ center: toLL(c), zoom: z === undefined ? this.getZoom() : z });
      return this;
    };
    MapW.prototype._stop = function () { if (this._anim) cancelAnimationFrame(this._anim); this._anim = null; };
    // Vuelo suave interpolando en coordenadas proyectadas
    MapW.prototype.flyTo = function (c, z, opts) {
      var self = this;
      self._stop();
      var to = toLL(c);
      var z0 = self.getZoom(), z1 = z === undefined ? z0 : z;
      var from = self.getCenter();
      var dur = ((opts && opts.duration) || 0.6) * 1000;
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) dur = Math.min(dur, 200);
      var p0 = project(from, 0), p1 = project(to, 0);
      // Si el salto es largo, se aleja un poco a mitad del vuelo
      var dist = Math.sqrt(Math.pow((p1.x - p0.x) * Math.pow(2, z0), 2) + Math.pow((p1.y - p0.y) * Math.pow(2, z0), 2));
      var hop = dist > 1200 ? Math.min(3, Math.log2(dist / 600)) : 0;
      var t0 = performance.now();
      function step(now) {
        var t = Math.min(1, (now - t0) / dur);
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        var zz = z0 + (z1 - z0) * e - hop * Math.sin(Math.PI * e);
        var pt = { x: p0.x + (p1.x - p0.x) * e, y: p0.y + (p1.y - p0.y) * e };
        self.g.moveCamera({ center: unproject(pt, 0), zoom: zz });
        if (t < 1) self._anim = requestAnimationFrame(step);
        else self._anim = null;
      }
      self._anim = requestAnimationFrame(step);
      return self;
    };
    MapW.prototype.panTo = function (c, opts) { return this.flyTo(c, this.getZoom(), { duration: (opts && opts.duration) || 0.35 }); };
    MapW.prototype.zoomIn = function () { return this.flyTo(this.getCenter(), Math.min(20, Math.round(this.getZoom()) + 1), { duration: 0.3 }); };
    MapW.prototype.zoomOut = function () { return this.flyTo(this.getCenter(), Math.max(3, Math.round(this.getZoom()) - 1), { duration: 0.3 }); };
    MapW.prototype._fitTarget = function (pts, opts) {
      opts = opts || {};
      var tl = opts.paddingTopLeft || [opts.padding || 20, opts.padding || 20];
      var br = opts.paddingBottomRight || [opts.padding || 20, opts.padding || 20];
      var lls = pts.map(function (p) { return toLL(p); });
      var s = Math.min.apply(null, lls.map(function (p) { return p.lat; }));
      var n = Math.max.apply(null, lls.map(function (p) { return p.lat; }));
      var w = Math.min.apply(null, lls.map(function (p) { return p.lng; }));
      var e = Math.max.apply(null, lls.map(function (p) { return p.lng; }));
      var size = this.getSize();
      var availX = Math.max(40, size.x - tl[0] - br[0]);
      var availY = Math.max(40, size.y - tl[1] - br[1]);
      var a = project({ lat: n, lng: w }, 0), b = project({ lat: s, lng: e }, 0);
      var zx = Math.log2(availX / Math.max(1e-9, b.x - a.x));
      var zy = Math.log2(availY / Math.max(1e-9, b.y - a.y));
      var z = Math.min(zx, zy, opts.maxZoom || 18);
      z = Math.floor(z * 4) / 4;
      // Centro desplazado según el padding
      var cx = (a.x + b.x) / 2 * Math.pow(2, z), cy = (a.y + b.y) / 2 * Math.pow(2, z);
      cx += (br[0] - tl[0]) / 2;
      cy += (br[1] - tl[1]) / 2;
      return { center: unproject({ x: cx, y: cy }, z), zoom: z };
    };
    MapW.prototype.flyToBounds = function (pts, opts) {
      var t = this._fitTarget(pts, opts);
      return this.flyTo(t.center, t.zoom, { duration: (opts && opts.duration) || 0.8 });
    };
    MapW.prototype.fitBounds = function (pts, opts) {
      var t = this._fitTarget(pts, opts);
      if (opts && opts.animate === false) return this.setView(t.center, t.zoom);
      return this.flyTo(t.center, t.zoom, { duration: 0.6 });
    };
    MapW.prototype.invalidateSize = function () { return this; };

    /* ---- Capas ---- */
    function Group() { this.items = []; this.mapW = null; }
    Group.prototype.addTo = function (m) { this.mapW = m; var self = this; this.items.forEach(function (l) { l._attach(self.mapW); }); return this; };
    Group.prototype.addLayer = function (l) { this.items.push(l); if (this.mapW) l._attach(this.mapW); return this; };
    Group.prototype.clearLayers = function () { this.items.forEach(function (l) { l._attach(null); }); this.items = []; return this; };
    Group.prototype.eachLayer = function (fn) { this.items.slice().forEach(fn); return this; };

    function attachTo(layer, target) {
      if (target instanceof Group) target.addLayer(layer);
      else layer._attach(target);
      return layer;
    }

    /* ---- Marcadores HTML (equivalen a divIcon) ---- */
    function Marker(ll, opts) {
      this.ll = toLL(ll);
      this.opts = opts || {};
      this.handlers = [];
      this.gm = null;
      this.el = null;
    }
    Marker.prototype._build = function () {
      var icon = this.opts.icon || {};
      var outer = document.createElement('div');
      outer.className = 'gm-icon-anchor ' + (icon.className || '');
      outer.style.cssText = 'position:relative;width:0;height:0;overflow:visible;';
      var inner = document.createElement('div');
      var size = icon.iconSize || [0, 0];
      var anchor = icon.iconAnchor || [size[0] / 2, size[1] / 2];
      inner.style.cssText = 'position:absolute;left:' + (-anchor[0]) + 'px;top:' + (-anchor[1]) + 'px;' +
        (size[0] ? 'width:' + size[0] + 'px;height:' + size[1] + 'px;' : '');
      inner.innerHTML = icon.html || '';
      outer.appendChild(inner);
      if (this.opts.interactive === false) outer.style.pointerEvents = 'none';
      var self = this;
      outer.addEventListener('click', function (e) {
        self.handlers.forEach(function (fn) { fn({ originalEvent: e, stopPropagation: function () { e.stopPropagation(); } }); });
      });
      this.el = outer;
      return outer;
    };
    Marker.prototype._attach = function (mapW) {
      if (!mapW) {
        if (this.gm) this.gm.map = null;
        return;
      }
      if (!this.gm) {
        this.gm = new gm.marker.AdvancedMarkerElement({
          position: this.ll,
          content: this._build(),
          zIndex: this.opts.zIndexOffset || 0,
          gmpClickable: this.opts.interactive !== false
        });
      }
      this.gm.map = mapW.g;
    };
    Marker.prototype.addTo = function (t) { return attachTo(this, t); };
    Marker.prototype.on = function (ev, fn) { if (ev === 'click') this.handlers.push(fn); return this; };
    Marker.prototype.getElement = function () { return this.el; };
    Marker.prototype.getLatLng = function () { return { lat: this.ll.lat, lng: this.ll.lng }; };
    Marker.prototype.setLatLng = function (ll) { this.ll = toLL(ll); if (this.gm) this.gm.position = this.ll; return this; };
    Marker.prototype.setZIndexOffset = function (z) { this.opts.zIndexOffset = z; if (this.gm) this.gm.zIndex = z; return this; };

    /* ---- Círculos y líneas ---- */
    function Shape(kind, data, opts) { this.kind = kind; this.data = data; this.opts = opts || {}; this.g = null; }
    Shape.prototype._attach = function (mapW) {
      if (!mapW) { if (this.g) this.g.setMap(null); return; }
      if (!this.g) {
        var o = this.opts;
        if (this.kind === 'circle') {
          this.g = new gm.Circle({
            center: toLL(this.data), radius: o.radius || 100, clickable: false,
            strokeColor: o.color || '#3388ff', strokeOpacity: o.opacity === undefined ? 1 : o.opacity, strokeWeight: o.weight === undefined ? 3 : o.weight,
            fillColor: o.fillColor || o.color || '#3388ff', fillOpacity: o.fillOpacity === undefined ? 0.2 : o.fillOpacity
          });
        } else {
          var line = {
            path: this.data.map(function (p) { return toLL(p); }), clickable: false,
            strokeColor: o.color || '#3388ff', strokeWeight: o.weight || 3, strokeOpacity: o.opacity === undefined ? 1 : o.opacity
          };
          if (o.dashArray) {
            line.strokeOpacity = 0;
            line.icons = [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: o.opacity || 1, strokeColor: o.color, scale: (o.weight || 3) * 0.9 }, offset: '0', repeat: '13px' }];
          }
          this.g = new gm.Polyline(line);
        }
      }
      this.g.setMap(mapW.g);
    };
    Shape.prototype.addTo = function (t) { return attachTo(this, t); };
    Shape.prototype.setLatLng = function (ll) { this.data = ll; if (this.g && this.g.setCenter) this.g.setCenter(toLL(ll)); return this; };
    Shape.prototype.setRadius = function (r) { this.opts.radius = r; if (this.g && this.g.setRadius) this.g.setRadius(r); return this; };

    window.L = {
      map: function (el, opts) { return new MapW(el, opts || {}); },
      tileLayer: function () { return { addTo: function () { return this; } }; },
      layerGroup: function () { return new Group(); },
      divIcon: function (o) { return o; },
      marker: function (ll, o) { return new Marker(ll, o); },
      circle: function (ll, o) { return new Shape('circle', ll, o); },
      polyline: function (pts, o) { return new Shape('line', pts, o); },
      latLng: function (a, b) { return toLL(a, b); },
      DomEvent: { stopPropagation: function (e) { if (e && e.stopPropagation) e.stopPropagation(); } },
      isGoogle: true
    };
  }
})();
