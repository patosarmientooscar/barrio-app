/* ==========================================================================
   Barrio — Configuración
   Pega aquí tu clave de Google Maps (clave de NAVEGADOR, restringida a tu web).
   Si dejas googleMapsKey vacío, la app usa OpenStreetMap como siempre.
   ========================================================================== */
window.BARRIO_CONFIG = {
  googleMapsKey: 'AIzaSyBlYncL7fGdUfojDslgJZP5p1ZmiFxHpug',

  // Crea tu propio Map ID en Google Cloud → Google Maps Platform → Gestión de mapas.
  // 'DEMO_MAP_ID' sirve para probar, pero no deja personalizar el estilo.
  googleMapId: 'DEMO_MAP_ID',

  // Tiendas y fichas de Google (fotos, valoración, horario)
  googlePlaces: true,

  // Topes por navegador y día para no salir de la parte gratuita.
  // Los topes de verdad ponlos también en Google Cloud → Places API (New) → Cuotas.
  dailyLimits: {
    nearby: 120,   // búsquedas de tiendas alrededor
    details: 25,   // fichas abiertas con valoración y horario
    photos: 25     // fotos cargadas
  }
};
