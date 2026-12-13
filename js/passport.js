/* ==========================================================================
   Barrio — Apple Wallet Style 3-Stop Passport & QR Simulator Module
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.PassportModule = (function () {
  var selectedQrShopId = 'libreria-nube';

  var SVG_CHECK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  var SVG_QR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>';
  var SVG_CLOSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  function init() {}

  function render() {
    var app = window.BarrioApp;
    var stamps = app.state.stamps;
    var count = stamps.length;
    var unlocked = count >= 3;
    var el = document.getElementById('passport-content');

    var slotsHtml = [0, 1, 2].map(function (idx) {
      var shopId = stamps[idx];
      if (shopId) {
        var shop = app.getShop(shopId);
        return (
          '<div class="stamp-slot stamped">' +
            '<div class="stamp-medallion">' + SVG_CHECK + '</div>' +
            '<div class="stamp-shop-name">' + (shop ? shop.name : shopId) + '</div>' +
          '</div>'
        );
      }
      return (
        '<div class="stamp-slot">' +
          '<div class="stamp-medallion">' + (idx + 1) + '</div>' +
          '<div class="stamp-shop-name">Stop ' + (idx + 1) + '</div>' +
        '</div>'
      );
    }).join('');

    var rewardsHtml = app.DATA.passportRewards.map(function (rw) {
      var isRedeemed = app.state.redeemedRewardId === rw.id;
      return (
        '<button type="button" class="reward-choice-btn ' + (isRedeemed ? 'redeemed' : '') + '" data-reward-id="' + rw.id + '" ' + (!unlocked ? 'disabled' : '') + '>' +
          '<div>' +
            '<div>' + rw.title + '</div>' +
            '<div style="font-size:11.5px;color:#6D6763;font-weight:500;margin-top:2px;">' + rw.venue + '</div>' +
          '</div>' +
          '<span class="reward-status-tag">' + (isRedeemed ? 'Active' : (unlocked ? 'Claim' : 'Locked')) + '</span>' +
        '</button>'
      );
    }).join('');

    el.innerHTML =
      '<div class="section-header">' +
        '<h2>Neighbourhood Passport</h2>' +
        '<p>Visit 3 independent shops and scan their counter QR to unlock a local perk.</p>' +
      '</div>' +

      '<div class="passport-card">' +
        '<div class="passport-card-head">' +
          '<div>' +
            '<h3>Madrid Indie Trail</h3>' +
            '<span style="font-size:12px;color:#6D6763;">Zero purchase required to stamp</span>' +
          '</div>' +
          '<span class="passport-count-pill">' + Math.min(count, 3) + ' of 3</span>' +
        '</div>' +

        '<div class="stamps-row">' + slotsHtml + '</div>' +

        '<button type="button" class="btn-primary" id="btn-pass-scan-qr" style="width:100%;">' + SVG_QR + '<span>Scan Shop QR</span></button>' +
        '<button type="button" class="text-action" id="btn-pass-quick-stamp" style="display:block;margin:10px auto 0;">Simulate next stamp</button>' +
      '</div>' +

      '<div class="surface-card">' +
        '<div style="font-size:13.5px;font-weight:700;margin-bottom:6px;">' +
          (unlocked ? 'Reward unlocked — choose one' : 'Collect ' + (3 - count) + ' more stamp' + (3 - count === 1 ? '' : 's') + ' to unlock') +
        '</div>' +
        '<div>' + rewardsHtml + '</div>' +
        (app.state.redeemedRewardId ? renderVoucherCode(app.state.redeemedRewardId) : '') +
      '</div>' +

      '<div class="surface-card">' +
        '<div class="detail-list">' +
          '<div class="detail-row"><span class="detail-key">Window QR</span><span class="detail-val">Preview 15s reel after hours</span></div>' +
          '<div class="detail-row"><span class="detail-key">Counter QR</span><span class="detail-val">Stamp passport &amp; student perks</span></div>' +
        '</div>' +
      '</div>';

    document.getElementById('btn-pass-scan-qr').addEventListener('click', function () {
      openQrScanner();
    });

    document.getElementById('btn-pass-quick-stamp').addEventListener('click', function () {
      var nextShop = app.DATA.shops.find(function (s) { return app.state.stamps.indexOf(s.id) === -1; });
      if (!nextShop) {
        app.showToast('All 3/3 passport stamps already collected.');
        return;
      }
      stampShop(nextShop.id);
    });

    el.querySelectorAll('.reward-choice-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!unlocked) return;
        app.state.redeemedRewardId = btn.getAttribute('data-reward-id');
        app.saveState();
        app.showToast('Voucher ready to show at the counter.');
        render();
      });
    });
  }

  function renderVoucherCode(rewardId) {
    var rw = window.BarrioApp.DATA.passportRewards.find(function (r) { return r.id === rewardId; });
    if (!rw) return '';
    return (
      '<div style="margin-top:12px;padding:12px;border-radius:12px;background:#1A1716;color:#fff;text-align:center;">' +
        '<div style="font-size:10px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.7;">Show at Counter</div>' +
        '<div style="font-family:monospace;font-size:15px;font-weight:700;margin:4px 0;">' + rw.code + '</div>' +
        '<div style="font-size:11.5px;opacity:0.88;">' + rw.title + '</div>' +
      '</div>'
    );
  }

  function stampShop(shopId) {
    var app = window.BarrioApp;
    var shop = app.getShop(shopId);
    if (!shop) return;

    if (app.state.stamps.indexOf(shopId) !== -1) {
      app.showToast('Already stamped ' + shop.name + '.');
      return;
    }
    if (app.state.stamps.length >= 3) {
      app.showToast('Passport complete (3/3). Claim your reward below.');
      return;
    }

    app.state.stamps.push(shopId);
    app.saveState();
    app.showToast('Stamped ' + shop.name + ' (' + app.state.stamps.length + '/3)');

    if (app.state.stamps.length === 3) {
      app.fireConfetti();
    }
    render();
  }

  function openQrScanner(preselectId) {
    var app = window.BarrioApp;
    if (preselectId) selectedQrShopId = preselectId;
    var modal = document.getElementById('qr-modal');
    var body = document.getElementById('qr-modal-body');

    var shopOptions = app.DATA.shops.map(function (s) {
      return '<option value="' + s.id + '" ' + (s.id === selectedQrShopId ? 'selected' : '') + '>' + s.name + ' (' + s.priceBracket + ')</option>';
    }).join('');

    body.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;">' +
        '<h3 style="margin:0;font-family:var(--font-display);font-size:19px;">Scan Shop QR</h3>' +
        '<button type="button" data-close="qr-modal" style="display:inline-flex;padding:4px;">' + SVG_CLOSE + '</button>' +
      '</div>' +
      '<p style="margin:4px 0 0;font-size:12.5px;color:#6D6763;">Simulate scanning a window or counter sticker.</p>' +

      '<div class="qr-viewfinder">' +
        '<div class="qr-frame-box">' +
          '<div class="qr-laser"></div>' +
          '<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.75)" stroke-width="1.5"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3z"/></svg>' +
        '</div>' +
      '</div>' +

      '<label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;color:#6D6763;margin-bottom:5px;">Select Shop Sticker</label>' +
      '<select id="qr-shop-select" class="merchant-input">' + shopOptions + '</select>' +

      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<button type="button" class="btn-soft" id="btn-sim-window-qr">Window QR<br><small style="font-weight:500;color:#6D6763;">Watch 15s reel</small></button>' +
        '<button type="button" class="btn-primary" id="btn-sim-counter-qr">Counter QR<br><small style="font-weight:500;opacity:0.9;">Stamp passport</small></button>' +
      '</div>';

    modal.classList.remove('hidden');

    body.querySelectorAll('[data-close="qr-modal"]').forEach(function (b) {
      b.addEventListener('click', function () { modal.classList.add('hidden'); });
    });

    var selectEl = document.getElementById('qr-shop-select');
    selectEl.addEventListener('change', function () {
      selectedQrShopId = selectEl.value;
    });

    document.getElementById('btn-sim-window-qr').addEventListener('click', function () {
      var id = selectEl.value;
      modal.classList.add('hidden');
      app.showToast('Window QR scanned — opening 15s preview.');
      app.openReel(id);
    });

    document.getElementById('btn-sim-counter-qr').addEventListener('click', function () {
      var id = selectEl.value;
      modal.classList.add('hidden');
      stampShop(id);
      app.switchTab('passport');
    });
  }

  return {
    init: init,
    render: render,
    openQrScanner: openQrScanner,
    stampShop: stampShop
  };
})();
