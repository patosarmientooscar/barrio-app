/* ==========================================================================
   Barrio — Segmented Social Routes, Route Blend & Saved Spots Module
   ========================================================================== */
window.BarrioApp = window.BarrioApp || {};

window.BarrioApp.SocialModule = (function () {
  var subTab = 'curated';
  var blendedStops = null;
  var blendedFriend = null;
  var blendedScore = 94;

  var SVG_MAP = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/></svg>';

  function init() {}

  function setSubTab(tab) {
    subTab = tab;
    render();
  }

  function computeBlend(friend) {
    var app = window.BarrioApp;
    var userMoods = app.state.userMoods || [];
    var friendMoods = friend.preferredMoods || [];

    var scored = app.DATA.shops.map(function (s) {
      var score = 0;
      if (friend.savedShopIds.indexOf(s.id) !== -1) score += 3;
      if (app.state.savedIds.indexOf(s.id) !== -1) score += 2;
      s.moodTags.forEach(function (tag) {
        if (userMoods.indexOf(tag) !== -1) score += 2;
        if (friendMoods.indexOf(tag) !== -1) score += 2;
      });
      if (userMoods.indexOf('Under €15') !== -1 && s.under15) score += 1;
      return { id: s.id, score: score };
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    blendedStops = scored.slice(0, 3).map(function (x) { return x.id; });
    blendedFriend = friend;
    blendedScore = 91 + (friend.name.length % 7);
  }

  function render() {
    var app = window.BarrioApp;
    var el = document.getElementById('routes-content');

    var segHtml =
      '<div class="segmented-tabs" role="tablist">' +
        '<button type="button" class="seg-btn ' + (subTab === 'curated' ? 'active' : '') + '" data-sub="curated">Curated</button>' +
        '<button type="button" class="seg-btn ' + (subTab === 'blend' ? 'active' : '') + '" data-sub="blend">Route Blend</button>' +
        '<button type="button" class="seg-btn ' + (subTab === 'saved' ? 'active' : '') + '" data-sub="saved">Saved (' + app.state.savedIds.length + ')</button>' +
      '</div>';

    var bodyHtml = '';
    if (subTab === 'curated') bodyHtml = renderCurated(app);
    else if (subTab === 'blend') bodyHtml = renderBlend(app);
    else bodyHtml = renderSaved(app);

    el.innerHTML =
      '<div class="section-header">' +
        '<h2>Routes &amp; Social</h2>' +
        '<p>Walkable indie loops, friend wishlists, and shared blends.</p>' +
      '</div>' +
      segHtml +
      bodyHtml;

    bindEvents(el, app);
  }

  function renderCurated(app) {
    return app.DATA.curatedRoutes.map(function (r) {
      var thumbs = r.stops.map(function (id) {
        var s = app.getShop(id);
        return s ? '<img src="' + s.image + '" alt="' + s.name + '" />' : '';
      }).join('');
      var stopNames = r.stops.map(function (id, idx) {
        var s = app.getShop(id);
        return (idx + 1) + '. ' + (s ? s.name : id);
      }).join('  ·  ');

      return (
        '<article class="route-card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
            '<div class="route-thumbs-stack">' + thumbs + '</div>' +
            '<span style="font-size:11.5px;font-weight:600;color:#6D6763;">' + r.duration + ' · ' + r.budget + '</span>' +
          '</div>' +
          '<h4 style="margin:0 0 4px;font-family:var(--font-display);font-size:16.5px;">' + r.title + '</h4>' +
          '<p style="margin:0;font-size:12.5px;color:#6D6763;line-height:1.45;">' + r.description + '</p>' +
          '<div class="route-stops-line">' + stopNames + '</div>' +
          '<button type="button" class="btn-soft" data-launch-route="' + r.id + '" style="width:100%;">' + SVG_MAP + '<span>View route on map</span></button>' +
        '</article>'
      );
    }).join('');
  }

  function renderBlend(app) {
    var friends = app.DATA.friends;
    var selectedFriend = friends.find(function (f) { return f.id === app.state.selectedFriendId; }) || friends[0];

    var friendsHtml = friends.map(function (f) {
      var active = f.id === selectedFriend.id;
      return (
        '<button type="button" class="friend-pill ' + (active ? 'active' : '') + '" data-friend-id="' + f.id + '">' +
          '<span class="avatar-circle" style="background:' + f.avatarColor + ';">' + f.initials + '</span>' +
          '<span>' + f.name + '</span>' +
        '</button>'
      );
    }).join('');

    var resultHtml = '';
    if (blendedStops && blendedFriend && blendedFriend.id === selectedFriend.id) {
      var rowsHtml = blendedStops.map(function (id, idx) {
        var s = app.getShop(id);
        if (!s) return '';
        return (
          '<div class="saved-shop-row" data-open-shop="' + s.id + '">' +
            '<img src="' + s.image + '" alt="' + s.name + '" />' +
            '<div style="flex:1;min-width:0;">' +
              '<div style="font-size:13px;font-weight:700;">' + (idx + 1) + '. ' + s.name + '</div>' +
              '<div style="font-size:11.5px;color:#6D6763;">' + s.priceBracket + ' · ' + s.avgSpend + ' · ' + window.BarrioApp.walkText(s) + '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      resultHtml =
        '<div class="surface-card">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">' +
            '<strong style="font-size:14px;">Lucas × ' + selectedFriend.name + '</strong>' +
            '<span style="font-size:11.5px;font-weight:700;color:#1F9D68;">' + blendedScore + '% Vibe Match</span>' +
          '</div>' +
          rowsHtml +
          '<button type="button" class="btn-primary" id="btn-launch-blend" style="width:100%;margin-top:12px;">' + SVG_MAP + '<span>Start blended route on map</span></button>' +
        '</div>';
    }

    return (
      '<div class="blend-hero-card">' +
        '<div class="blend-pair-avatars">' +
          '<span class="avatar-circle" style="background:#E05A3A;">L</span>' +
          '<span class="avatar-circle" style="background:' + selectedFriend.avatarColor + ';">' + selectedFriend.initials + '</span>' +
        '</div>' +
        '<h3 style="margin:0 0 4px;font-family:var(--font-display);font-size:19px;">Route Blend</h3>' +
        '<p style="margin:0;font-size:12.5px;color:rgba(255,255,255,0.8);">Merge your vibes with ' + selectedFriend.name + ' (' + selectedFriend.vibe + ').</p>' +
        '<div class="friend-avatar-row">' + friendsHtml + '</div>' +
        '<button type="button" class="btn-primary" id="btn-generate-blend" style="width:100%;">Generate Route Blend</button>' +
      '</div>' +
      resultHtml
    );
  }

  function renderSaved(app) {
    var friends = app.DATA.friends;
    var selectedFriend = friends.find(function (f) { return f.id === app.state.selectedFriendId; }) || friends[0];

    var mySavedRows = app.state.savedIds.length
      ? app.state.savedIds.map(function (id) {
          var s = app.getShop(id);
          if (!s) return '';
          return (
            '<div class="saved-shop-row" data-open-shop="' + s.id + '">' +
              '<img src="' + s.image + '" alt="' + s.name + '" />' +
              '<div style="flex:1;min-width:0;">' +
                '<div style="font-size:13.5px;font-weight:700;">' + s.name + '</div>' +
                '<div style="font-size:12px;color:#6D6763;">' + s.category + ' · ' + s.priceBracket + ' · ' + window.BarrioApp.walkText(s) + '</div>' +
              '</div>' +
              '<span style="font-size:12px;font-weight:600;color:#6D6763;">Open</span>' +
            '</div>'
          );
        }).join('')
      : '<p style="margin:0;font-size:12.5px;color:#6D6763;">Save any shop from the map or 15s reels to build your list.</p>';

    var friendRows = selectedFriend.savedShopIds.map(function (id) {
      var s = app.getShop(id);
      if (!s) return '';
      return (
        '<div class="saved-shop-row" data-open-shop="' + s.id + '">' +
          '<img src="' + s.image + '" alt="' + s.name + '" />' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font-size:13.5px;font-weight:700;">' + s.name + '</div>' +
            '<div style="font-size:12px;color:#6D6763;">' + s.category + ' · ' + s.avgSpend + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="surface-card">' +
        '<div style="font-size:13.5px;font-weight:700;margin-bottom:8px;">Your Saved Spots</div>' +
        mySavedRows +
      '</div>' +
      '<div class="surface-card">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">' +
          '<strong style="font-size:13.5px;">' + selectedFriend.name + '’s Picks</strong>' +
          '<span style="font-size:11.5px;color:#6D6763;">' + selectedFriend.handle + '</span>' +
        '</div>' +
        '<p style="margin:0 0 8px;font-size:12px;color:#6D6763;">' + selectedFriend.note + '</p>' +
        friendRows +
      '</div>'
    );
  }

  function bindEvents(el, app) {
    el.querySelectorAll('.seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        subTab = btn.getAttribute('data-sub');
        render();
      });
    });

    el.querySelectorAll('.friend-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        app.state.selectedFriendId = btn.getAttribute('data-friend-id');
        render();
      });
    });

    var genBtn = document.getElementById('btn-generate-blend');
    if (genBtn) {
      genBtn.addEventListener('click', function () {
        var friend = app.DATA.friends.find(function (f) { return f.id === app.state.selectedFriendId; }) || app.DATA.friends[0];
        computeBlend(friend);
        app.showToast('Blended a 3-stop route with ' + friend.name + '.');
        render();
      });
    }

    var launchBlendBtn = document.getElementById('btn-launch-blend');
    if (launchBlendBtn && blendedFriend) {
      launchBlendBtn.addEventListener('click', function () {
        app.launchRouteOnMap(blendedStops, 'Lucas × ' + blendedFriend.name);
      });
    }

    el.querySelectorAll('[data-launch-route]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rId = btn.getAttribute('data-launch-route');
        var route = app.DATA.curatedRoutes.find(function (x) { return x.id === rId; });
        if (route) app.launchRouteOnMap(route.stops, route.title, route.zone);
      });
    });

    el.querySelectorAll('[data-open-shop]').forEach(function (row) {
      row.addEventListener('click', function () {
        app.openShop(row.getAttribute('data-open-shop'));
      });
    });
  }

  return {
    init: init,
    render: render,
    setSubTab: setSubTab
  };
})();
