# Barrio — Hyper-Local Indie Discovery Prototype

Interactive mobile-first web app prototype for **Local Commerce in a Digital World** (*Audiovisual Design Thinking and Methodologies of Creativity*).

## Live Demo
Once GitHub Pages is enabled in **Settings → Pages → Deploy from `main` / `/ (root)`**, the prototype opens directly in any browser (desktop smartphone showcase or native fullscreen on mobile):

👉 **https://marcosperezz2116-creator.github.io/Local-commerce-in-a-digital-world/**

---

## Core Features (Based on the Dossier, pp. 34–45)

- **Map-First Visual Hierarchy (`Explore`)**: Highlights independent shops with vibrant price-bracket pins (`€` / `€€`) and traffic-light crowd indicators (*Quiet*, *Lively*, *Crowded*) while muting large commercial chains. Includes campus/home zone switching (*Moncloa*, *Malasaña*, *Majadahonda*) and instant mood/practical filters (`Under €15`, `Student Perk`, `Quiet Now`, `Stroller / Step-Free`).
- **15s Unedited Visual Discovery Feed (`Reels`)**: Short-form vertical storefront clips that expire after 48h, with auto-subtitles (`CC`), live walking distance, and an instant **€ Price Peek** overlay.
- **Price Transparency & Owner Audio Stories**: Upfront prices for signature items with visitor verification, student discounts, accessibility pills, community events/workshops with RSVP, and simulated owner audio intros.
- **3-Stop Neighbourhood Passport & Storefront QR Simulator**: Interactive **Window QR** (preview reels & prices after hours) and **Counter QR** (collect 3/3 stamps to unlock local perks with confetti celebration).
- **Social Routes & Spotify-Style `Route Blend`**: Curated campaign routes (*"3 Hidden Gems Under €15 Near Moncloa"*, *"Original Gifts Without Using Amazon"*, *"Saturday Indie Thrift & Vinyl Crawl"*) plus friend wishlists and blended walking routes rendered on the map.
- **5-Min Merchant Onboarding Demo**: Zero e-commerce setup or editing required—generates a printable Storefront Window & Counter QR Welcome Kit in 3 steps.

## What's new (v3)

- **Real-time location**: tap the locate button (or "Use my current location" in the search box). Live blue dot with accuracy ring, real walking distances that update as you move, and a heads-up when you arrive at a shop (35 m).
- **Search anywhere in Madrid**: metro stations, neighbourhoods (Chamberí, Arapiles…), streets or postal codes, with as-you-type suggestions (Photon/OpenStreetMap), recent searches and an offline fallback for the main areas. Real shops load for the whole visible map area (tile cache), including crafts, markets and an optional bars & restaurants layer.
- **Any Madrid postal code**: geocoded with OpenStreetMap (works offline for the demo codes), animated search with the postal area drawn on the map, recent searches and keyboard navigation.
- **Swipeable shop carousel** synced with the map pins: open/closed status from the real clock, live distance, walking directions in Google Maps. Swipe down to close, up to open the shop.
- **Real shops from OpenStreetMap**: real independent shops around you or the searched postal code (no API key), chains greyed out automatically, real opening hours and address, directions, and an *Invite to Barrio* button that opens merchant onboarding. Tap the legend under the filters to show or hide them.
- **List sorted by distance** and a new **Open now** filter.
- **Reels**: hand-held camera motion, tap to pause, hold to pause, double-tap to like, auto-advance. Add a real clip to any shop with `reel.video: 'assets/reels/<file>.mp4'` in `js/data.js`.

### Visual identity

Colours and type follow the project dossier: lilac `#F1D3EA`, mauve `#B593AE`, chocolate `#4B2A27`, coral `#F2735A`; Alfa Slab One for big titles, Figtree for the interface. For the Google map, create a Map ID and import `map-style-barrio.json` in Google Cloud → Map Styles (hides Google's business icons so chains stay muted and Barrio pins stand out).

### Google Maps mode (optional)

Put a browser API key in `js/config.js` (Maps JavaScript API + Places API (New) enabled, restricted to your site) and the app switches to a Google map with Google shops, photos, ratings and opening hours. Leave the key empty to use OpenStreetMap. Daily per-browser limits live in the same file; set real quotas in Google Cloud too so you stay inside the free tier. If the key fails, the app falls back to OpenStreetMap automatically.

Location needs HTTPS (GitHub Pages) or `localhost`.

---

## Run Locally (Zero Dependencies)

No build tools or servers required—just double-click `index.html` in any browser, or serve locally:

```bash
python -m http.server 8765
```

## Team

- **Nuria Martínez Vázquez**
- **Paula Escudero Rodríguez**
- **Marcos Pérez Sánchez**
- **Óscar Pato Sarmiento**
- **Jazmín Borenstein Storey**
