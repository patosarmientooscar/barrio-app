/* ==========================================================================
   Barrio — Shop Profile Modal, Lucas Profile & 5-Min Merchant Setup
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.ProfileModule = (function () {
  var audioTimer = null;
  var audioPlaying = false;
  var merchantStep = 1;
  var merchantData = {
    name: 'Taller Sol & Papel',
    priceBracket: '€',
    crowd: 'quiet',
    perk: '15% student discount on prints',
    clipReady: false
  };

  var SVG_CLOSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var SVG_HEART = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
  var SVG_PLAY = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>';

  function init() {}

  function stopAudio() {
    if (audioTimer) {
      clearInterval(audioTimer);
      audioTimer = null;
    }
    audioPlaying = false;
  }

  function openShopModal(shopId) {
    stopAudio();
    var app = window.BarrioApp;
    var shop = app.getShop(shopId);
    if (!shop) return;

    var modal = document.getElementById('shop-modal');
    var body = document.getElementById('shop-modal-body');
    var isSaved = app.state.savedIds.indexOf(shop.id) !== -1;
    var crowdLabel = shop.crowd.charAt(0).toUpperCase() + shop.crowd.slice(1);

    // Los 3 productos del dossier: por lo que son famosos, lo más barato y la recomendación de hoy
    var priceNum = function (p) { var m = String(p.price).replace(',', '.').match(/[\d.]+/); return m ? parseFloat(m[0]) : 999; };
    var prods = shop.featuredProducts.map(function (p, i) { return { p: p, i: i }; });
    var famous = prods[0];
    var cheapest = prods.slice(1).sort(function (a, b) { return priceNum(a.p) - priceNum(b.p); })[0];
    var staff = prods.filter(function (x) { return x !== famous && x !== cheapest; })[0];
    var roles = [[famous, app.t('Por lo que somos famosos', 'What we’re famous for')], [cheapest, app.t('Lo más barato', 'Cheapest find')], [staff, app.t('Recomendación de hoy', 'Today’s staff pick')]]
      .filter(function (r) { return r[0]; });
    var productsHtml = roles.map(function (r) {
      var p = r[0].p, idx = r[0].i;
      var verifiedTag = p.verified
        ? '<span class="verified-chip">Visitor verified</span>'
        : '<button type="button" style="font-size:11px;font-weight:600;color:#f2735a;" data-verify-idx="' + idx + '">Verify price</button>';
      return (
        '<div class="detail-row">' +
          '<div>' +
            '<div class="product-role">' + r[1] + '</div>' +
            '<div style="font-weight:600;color:#4b2a27;">' + p.name + '</div>' +
            '<div style="font-size:11.5px;color:#7a5a5e;margin-top:2px;">' + p.note + ' · ' + verifiedTag + '</div>' +
          '</div>' +
          '<strong style="font-size:14px;color:#4b2a27;white-space:nowrap;">' + p.price + '</strong>' +
        '</div>'
      );
    }).join('');

    var eventsHtml = shop.events.map(function (ev) {
      var rsvped = app.state.rsvpEventIds.indexOf(ev.id) !== -1;
      return (
        '<div class="detail-row">' +
          '<div>' +
            '<div style="font-weight:600;color:#4b2a27;">' + ev.title + '</div>' +
            '<div style="font-size:11.5px;color:#7a5a5e;margin-top:2px;">' + ev.when + ' · ' + ev.price + '</div>' +
          '</div>' +
          '<button type="button" class="' + (rsvped ? 'btn-dark' : 'btn-soft') + '" data-rsvp="' + ev.id + '" style="padding:6px 12px;font-size:11.5px;flex-shrink:0;">' +
            (rsvped ? 'Going' : 'RSVP') +
          '</button>' +
        '</div>'
      );
    }).join('');

    var reviewsHtml = shop.vibeReviews.map(function (rv) {
      return (
        '<div style="padding:10px 0;border-bottom:1px solid rgba(26,23,22,0.08);">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">' +
            '<strong style="font-size:12.5px;">' + rv.author + '</strong>' +
            '<span style="font-size:11px;font-weight:600;color:#7a5a5e;">' + rv.tag + '</span>' +
          '</div>' +
          '<p style="margin:0;font-size:12.5px;color:#7a5a5e;line-height:1.45;">' + rv.text + '</p>' +
        '</div>'
      );
    }).join('');

    body.innerHTML =
      '<div class="shop-hero-wrap">' +
        '<img class="shop-hero-img" src="' + shop.image + '" alt="' + shop.name + '" />' +
        '<div class="shop-hero-overlay"></div>' +
        '<div class="modal-fab-row">' +
          '<button type="button" class="modal-circle-fab" id="btn-modal-save" aria-label="Save shop" style="' + (isSaved ? 'color:#f2735a;' : '') + '">' + SVG_HEART + '</button>' +
          '<button type="button" class="modal-circle-fab" data-close="shop-modal" aria-label="Close">' + SVG_CLOSE + '</button>' +
        '</div>' +
        '<button type="button" class="hero-reel-pill" id="btn-modal-watch-reel">' + SVG_PLAY + '<span>Watch 15s reel</span></button>' +
      '</div>' +

      '<div class="shop-modal-content">' +
        '<h2>' + shop.name + '</h2>' +
        '<div style="font-size:12.5px;color:#7a5a5e;margin-top:4px;">' +
          shop.category + ' · ' + shop.priceBracket + ' (' + shop.avgSpend + ') · ' +
          '<span style="display:inline-flex;align-items:center;gap:4px;"><i class="pin-crowd-dot crowd-' + shop.crowd + '"></i>' + crowdLabel + '</span>' +
        '</div>' +

        '<div class="audio-note-pill" id="audio-story-card">' +
          '<button type="button" class="audio-play-btn" id="btn-play-owner-audio" aria-label="Play owner voice note">' + SVG_PLAY + '</button>' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;margin-bottom:4px;">' +
              '<span>Note from ' + shop.owner.name + '</span>' +
              '<span style="color:#7a5a5e;" id="audio-time-label">' + shop.owner.audioDuration + '</span>' +
            '</div>' +
            '<div class="eq-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
          '</div>' +
        '</div>' +

        '<p style="margin:0 0 14px;font-size:12.5px;color:#7a5a5e;line-height:1.5;">' + shop.owner.audioQuote + '</p>' +

        '<div class="surface-card">' +
          '<div class="detail-list">' +
            '<div class="detail-row"><span class="detail-key">Open today</span><span class="detail-val">' + shop.hoursToday + ' · ' + app.openInfo(shop).label + '</span></div>' +
            '<div class="detail-row"><span class="detail-key">Location</span><span class="detail-val"><span data-dist-for="' + shop.id + '" data-dist-long>' + app.walkText(shop) + '</span>' + (app.metroText([shop.lat, shop.lng]) ? ' · ' + app.metroText([shop.lat, shop.lng]) : ' · ' + shop.landmark) + '</span></div>' +
            (app.promoInfo(shop) ? '<div class="detail-row"><span class="detail-key">' + (shop.promo.type === 'sunset' ? 'Sunset finds' : 'Promo') + '</span><span class="detail-val" style="color:#d4543b;">' + app.promoInfo(shop).text.replace(/^Sunset finds:\s*/i, '') + (app.promoInfo(shop).when ? ' · ' + app.promoInfo(shop).when : '') + '</span></div>' : '') +
            (shop.studentDiscount ? '<div class="detail-row"><span class="detail-key">Student perk</span><span class="detail-val" style="color:#1F9D68;">' + shop.studentDiscount + '</span></div>' : '') +
            '<div class="detail-row"><span class="detail-key">Access</span><span class="detail-val">' + shop.accessibility.slice(0, 3).join(' · ') + '</span></div>' +
          '</div>' +
        '</div>' +

        '<div class="surface-card">' +
          '<div style="font-size:13.5px;font-weight:700;margin-bottom:10px;">Upfront Signature Prices</div>' +
          '<div class="detail-list">' + productsHtml + '</div>' +
        '</div>' +

        '<div class="surface-card">' +
          '<div style="font-size:13.5px;font-weight:700;margin-bottom:8px;">Upcoming Shop Event</div>' +
          eventsHtml +
        '</div>' +

        '<div class="surface-card">' +
          '<div style="font-size:13.5px;font-weight:700;margin-bottom:4px;">Neighbour Vibe Notes</div>' +
          reviewsHtml +
        '</div>' +

        '<div style="display:grid;grid-template-columns:1fr 1.2fr;gap:8px;">' +
          '<button type="button" class="btn-soft" id="btn-modal-qr">Scan Counter QR</button>' +
          '<button type="button" class="btn-primary" id="btn-modal-walk">Walk Here</button>' +
        '</div>' +
      '</div>';

    modal.classList.remove('hidden');

    body.querySelectorAll('[data-close="shop-modal"]').forEach(function (b) {
      b.addEventListener('click', function () {
        stopAudio();
        modal.classList.add('hidden');
      });
    });

    document.getElementById('btn-modal-watch-reel').addEventListener('click', function () {
      stopAudio();
      modal.classList.add('hidden');
      app.openReel(shop.id);
    });

    document.getElementById('btn-modal-save').addEventListener('click', function () {
      app.toggleSave(shop.id);
      openShopModal(shop.id);
    });

    document.getElementById('btn-play-owner-audio').addEventListener('click', function () {
      var card = document.getElementById('audio-story-card');
      var timeEl = document.getElementById('audio-time-label');
      var btn = this;
      if (audioPlaying) {
        stopAudio();
        card.classList.remove('playing');
        btn.innerHTML = SVG_PLAY;
        timeEl.textContent = shop.owner.audioDuration;
        return;
      }
      audioPlaying = true;
      card.classList.add('playing');
      btn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
      var sec = 0;
      audioTimer = setInterval(function () {
        sec += 1;
        if (sec > 14) {
          stopAudio();
          card.classList.remove('playing');
          btn.innerHTML = SVG_PLAY;
          timeEl.textContent = shop.owner.audioDuration;
          return;
        }
        timeEl.textContent = '0:' + (sec < 10 ? '0' + sec : sec) + ' / ' + shop.owner.audioDuration;
      }, 1000);
    });

    body.querySelectorAll('[data-verify-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-verify-idx'), 10);
        shop.featuredProducts[idx].verified = true;
        app.showToast('Price marked visitor-verified.');
        openShopModal(shop.id);
      });
    });

    body.querySelectorAll('[data-rsvp]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        app.toggleRsvp(btn.getAttribute('data-rsvp'));
        openShopModal(shop.id);
      });
    });

    document.getElementById('btn-modal-qr').addEventListener('click', function () {
      stopAudio();
      modal.classList.add('hidden');
      app.openQrModal(shop.id);
    });

    document.getElementById('btn-modal-walk').addEventListener('click', function () {
      stopAudio();
      modal.classList.add('hidden');
      app.state.zone = shop.zone;
      app.state.selectedShopId = shop.id;
      app.state.viewMode = 'map';
      app.switchTab('map');
      app.showToast(app.t('Ruta a pie: ', 'Walking route: ') + app.walkText(shop));
    });
  }

  function render() {
    var app = window.BarrioApp;
    var u = app.DATA.userArchetype;
    var el = document.getElementById('profile-content');

    var allMoods = [
      'Cosy Study Spot', 'Minimalist', 'Y2K & Thrift', 'Vinyl & Indie', 'Handmade Craft',
      'Dark Academia', 'Cozy Grandpa', 'Zero-Waste', 'Dog-Friendly', 'Queer Safe Space',
      'Live DJ Sets', 'Zines & Prints', 'Morning Ritual', 'Active & Local', 'Creative Gifts'
    ];

    var moodChipsHtml = allMoods.map(function (m) {
      var active = app.state.userMoods.indexOf(m) !== -1;
      return '<button type="button" class="mood-pref-chip ' + (active ? 'active' : '') + '" data-user-mood="' + m + '">' + m + '</button>';
    }).join('');

    el.innerHTML =
      '<div class="section-header">' +
        '<h2>Profile</h2>' +
        '<p>Personalised discovery with zero invasive tracking.</p>' +
      '</div>' +

      '<div class="profile-header-card">' +
        '<div class="lucas-avatar">L</div>' +
        '<div>' +
          '<h3 style="margin:0;font-family:var(--font-display);font-size:19px;">' + u.name + ', ' + u.age + '</h3>' +
          '<div style="font-size:12px;color:#7a5a5e;margin-top:2px;">' + u.role + ' · ' + u.city + '</div>' +
        '</div>' +
      '</div>' +

      (u.quote ? '<blockquote class="lucas-quote">“' + u.quote + '”</blockquote>' : '') +

      '<div class="stats-strip">' +
        '<div><strong>' + app.state.stamps.length + '/3</strong><span>Stamps</span></div>' +
        '<div><strong>' + app.state.savedIds.length + '</strong><span>Saved</span></div>' +
        '<div><strong>' + app.state.rsvpEventIds.length + '</strong><span>Events</span></div>' +
      '</div>' +

      '<div class="surface-card">' +
        '<strong style="font-size:13.5px;display:block;margin-bottom:4px;">Your Vibes</strong>' +
        '<p style="margin:0 0 10px;font-size:12px;color:#7a5a5e;">Shapes your Route Blend recommendations.</p>' +
        '<div class="mood-pref-grid">' + moodChipsHtml + '</div>' +
      '</div>' +

      '<div class="surface-card">' +
        '<strong style="font-size:14px;display:block;">Own a local shop?</strong>' +
        '<p style="margin:4px 0 12px;font-size:12.5px;color:#7a5a5e;line-height:1.45;">Join in under 5 minutes with a raw 15s clip and get your storefront QR kit.</p>' +
        '<button type="button" class="btn-dark" id="btn-open-merchant-demo" style="width:100%;">Try 5-Min Merchant Setup</button>' +
      '</div>' +

      '<button type="button" class="text-action" id="btn-reset-app-profile" style="display:block;margin:8px auto 0;">Reset demo state</button>';

    el.querySelectorAll('[data-user-mood]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = btn.getAttribute('data-user-mood');
        var idx = app.state.userMoods.indexOf(m);
        if (idx === -1) app.state.userMoods.push(m);
        else app.state.userMoods.splice(idx, 1);
        app.saveState();
        render();
      });
    });

    document.getElementById('btn-open-merchant-demo').addEventListener('click', function () {
      openMerchantModal();
    });

    document.getElementById('btn-reset-app-profile').addEventListener('click', function () {
      app.resetDemo();
    });
  }

  function openMerchantModal() {
    merchantStep = 1;
    renderMerchantModal();
    document.getElementById('merchant-modal').classList.remove('hidden');
  }

  function renderMerchantModal() {
    var modal = document.getElementById('merchant-modal');
    var body = document.getElementById('merchant-modal-body');

    var stepContent = '';
    if (merchantStep === 1) {
      stepContent =
        '<label style="display:block;font-size:11px;font-weight:700;color:#7a5a5e;margin-bottom:4px;">Shop Name</label>' +
        '<input type="text" class="merchant-input" id="m-shop-name" value="' + merchantData.name + '" />' +
        '<label style="display:block;font-size:11px;font-weight:700;color:#7a5a5e;margin-bottom:4px;">15s Raw Clip (No editing required)</label>' +
        '<div style="background:#4b2a27;color:#fff;border-radius:14px;padding:18px;text-align:center;margin-bottom:12px;">' +
          '<div style="font-size:12px;margin-bottom:10px;opacity:0.86;">' + (merchantData.clipReady ? '15s unedited clip captured with auto-subtitles' : 'Film your counter or new arrivals in 15 seconds') + '</div>' +
          '<button type="button" class="btn-primary" id="btn-m-record">' + (merchantData.clipReady ? 'Re-record 15s Clip' : 'Record 15s Clip') + '</button>' +
        '</div>' +
        '<button type="button" class="btn-dark" id="btn-m-next-1" style="width:100%;">Continue</button>';
    } else if (merchantStep === 2) {
      stepContent =
        '<label style="display:block;font-size:11px;font-weight:700;color:#7a5a5e;margin-bottom:5px;">Price Bracket</label>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px;">' +
          ['€', '€€', '€€€'].map(function (b) {
            return '<button type="button" class="' + (merchantData.priceBracket === b ? 'btn-dark' : 'btn-soft') + '" data-m-price="' + b + '">' + b + '</button>';
          }).join('') +
        '</div>' +
        '<label style="display:block;font-size:11px;font-weight:700;color:#7a5a5e;margin-bottom:5px;">Current Crowd Status</label>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px;">' +
          ['quiet', 'lively', 'crowded'].map(function (c) {
            return '<button type="button" class="' + (merchantData.crowd === c ? 'btn-dark' : 'btn-soft') + '" data-m-crowd="' + c + '">' + c.charAt(0).toUpperCase() + c.slice(1) + '</button>';
          }).join('') +
        '</div>' +
        '<label style="display:block;font-size:11px;font-weight:700;color:#7a5a5e;margin-bottom:4px;">First-Visit / Student Perk</label>' +
        '<input type="text" class="merchant-input" id="m-shop-perk" value="' + merchantData.perk + '" />' +
        '<div style="display:grid;grid-template-columns:1fr 1.6fr;gap:8px;">' +
          '<button type="button" class="btn-soft" id="btn-m-back-2">Back</button>' +
          '<button type="button" class="btn-primary" id="btn-m-next-2">Generate QR Kit</button>' +
        '</div>';
    } else {
      stepContent =
        '<div class="surface-card" style="text-align:center;">' +
          '<div style="font-size:11px;font-weight:700;color:#f2735a;text-transform:uppercase;">Storefront Kit Ready</div>' +
          '<h4 style="margin:4px 0;font-family:var(--font-display);font-size:18px;">' + merchantData.name + '</h4>' +
          '<div style="font-size:12px;color:#7a5a5e;margin-bottom:12px;">' + merchantData.priceBracket + ' · ' + merchantData.perk + '</div>' +
          '<div style="display:inline-flex;padding:12px;background:#fbf1f8;border-radius:14px;border:1px solid rgba(26,23,22,0.08);margin-bottom:10px;">' +
            '<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#4b2a27" stroke-width="1.6"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>' +
          '</div>' +
          '<div style="font-size:12px;font-weight:600;">Window Sticker + Counter Passport QR</div>' +
        '</div>' +
        '<button type="button" class="btn-primary" id="btn-m-finish" style="width:100%;">Publish Shop Profile</button>';
    }

    body.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<div>' +
          '<h3 style="margin:0;font-family:var(--font-display);font-size:19px;">5-Min Merchant Setup</h3>' +
          '<span style="font-size:12px;color:#7a5a5e;">Step ' + merchantStep + ' of 3 · No e-commerce setup</span>' +
        '</div>' +
        '<button type="button" data-close="merchant-modal" style="display:inline-flex;padding:4px;">' + SVG_CLOSE + '</button>' +
      '</div>' +
      '<div class="step-dots">' +
        '<span class="step-dot ' + (merchantStep >= 1 ? 'active' : '') + '"></span>' +
        '<span class="step-dot ' + (merchantStep >= 2 ? 'active' : '') + '"></span>' +
        '<span class="step-dot ' + (merchantStep >= 3 ? 'active' : '') + '"></span>' +
      '</div>' +
      stepContent;

    body.querySelectorAll('[data-close="merchant-modal"]').forEach(function (b) {
      b.addEventListener('click', function () { modal.classList.add('hidden'); });
    });

    if (merchantStep === 1) {
      document.getElementById('btn-m-record').addEventListener('click', function () {
        merchantData.clipReady = true;
        window.BarrioApp.showToast('15s clip recorded with auto-subtitles.');
        renderMerchantModal();
      });
      document.getElementById('btn-m-next-1').addEventListener('click', function () {
        merchantData.name = document.getElementById('m-shop-name').value.trim() || 'Taller Sol & Papel';
        merchantStep = 2;
        renderMerchantModal();
      });
    } else if (merchantStep === 2) {
      body.querySelectorAll('[data-m-price]').forEach(function (b) {
        b.addEventListener('click', function () {
          merchantData.priceBracket = b.getAttribute('data-m-price');
          renderMerchantModal();
        });
      });
      body.querySelectorAll('[data-m-crowd]').forEach(function (b) {
        b.addEventListener('click', function () {
          merchantData.crowd = b.getAttribute('data-m-crowd');
          renderMerchantModal();
        });
      });
      document.getElementById('btn-m-back-2').addEventListener('click', function () {
        merchantStep = 1;
        renderMerchantModal();
      });
      document.getElementById('btn-m-next-2').addEventListener('click', function () {
        merchantData.perk = document.getElementById('m-shop-perk').value.trim() || 'Free sticker on 1st visit';
        merchantStep = 3;
        renderMerchantModal();
      });
    } else {
      document.getElementById('btn-m-finish').addEventListener('click', function () {
        modal.classList.add('hidden');
        window.BarrioApp.showToast(merchantData.name + ' QR Welcome Kit ready.');
      });
    }
  }

  return {
    init: init,
    render: render,
    openShopModal: openShopModal,
    openMerchantModal: openMerchantModal,
    stopAudio: stopAudio
  };
})();
