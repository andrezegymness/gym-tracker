/* =====================================================================
   ui-polish.js — Andre's Calibrations
   PRESENTATION-ONLY behaviour for the 10 UI/UX rules (see ui-polish.css).

   Hard guarantees:
   • Never reads or writes localStorage / sessionStorage / cookies / Firebase.
   • Never calls or replaces any app function (toggleComplete, render, logPR, ...).
   • Never edits a number, label or program value. It only adds classes, overlays
     and animations, and reads the DOM to know *where* to animate.
   • Everything is wrapped so a failure here can never break the app.
   Remove the <script> tag (and the <link> to ui-polish.css) to switch it all off.
   ===================================================================== */
(function () {
  'use strict';
  if (window.__uiPolishLoaded) return;
  window.__uiPolishLoaded = true;

  /* ---------- helpers ---------- */
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduced() { return !!mqReduce.matches; }
  var hasWAAPI = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function safe(fn) {
    return function () {
      try { return fn.apply(this, arguments); }
      catch (err) { if (window.console && console.warn) console.warn('[ui-polish]', err); }
    };
  }
  function nextFrame(fn) { requestAnimationFrame(safe(fn)); }
  function closest(el, sel) { return el && el.closest ? el.closest(sel) : null; }
  function remove(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }

  /* =====================================================================
     RULE 7 + 10 — instant press feedback (first frame) and iOS :active
     ===================================================================== */
  var PRESS_SEL = 'button, a[href], summary, tr[onclick], td[onclick], .stat-box, .acc-toggle, .close-modal, ' +
    '.gate-btn, [role="menuitem"], .day-header > span[onclick], td span[onclick], h3 > span[onclick], [id^="rpe-badge-"] > span[onclick]';
  var pressed = null, pressedAt = 0;
  function releasePress(immediate) {
    if (!pressed) return;
    var el = pressed; pressed = null;
    var wait = immediate ? 0 : Math.max(0, 90 - (now() - pressedAt)); // keep it visible long enough to be seen
    if (wait) setTimeout(function () { el.classList.remove('ui-pressed'); }, wait);
    else el.classList.remove('ui-pressed');
  }

  var lastTap = null; // where the finger last landed (used to expand sheets from the tapped control)
  function freshTap(maxAge) { return lastTap && (now() - lastTap.t) < (maxAge || 900) ? lastTap : null; }

  document.addEventListener('pointerdown', safe(function (e) {
    var tgt = e.target;
    var src = closest(tgt, 'button, a[href], .stat-box, [onclick], summary') || tgt;
    if (src && src.getBoundingClientRect) {
      var r = src.getBoundingClientRect();
      lastTap = { t: now(), x: e.clientX, y: e.clientY, l: r.left, tp: r.top, r: r.right, b: r.bottom, el: src };
    }
    var el = closest(tgt, PRESS_SEL);
    if (!el || el.disabled) return;
    releasePress(true);
    el.classList.add('ui-pressed');
    pressed = el; pressedAt = now();
  }), { capture: true, passive: true });
  ['pointerup', 'pointercancel', 'dragstart'].forEach(function (ev) {
    document.addEventListener(ev, function () { releasePress(false); }, { capture: true, passive: true });
  });
  document.addEventListener('scroll', function () { releasePress(true); }, { capture: true, passive: true });
  // iOS Safari only applies :active styles when a touchstart listener exists.
  document.addEventListener('touchstart', function () {}, { passive: true });

  /* =====================================================================
     RULE 10 — progress feedback for slow things (navigation, sign-in)
     ===================================================================== */
  function showNavBar() { if (!$('.ui-nav-bar')) { var b = document.createElement('div'); b.className = 'ui-nav-bar'; document.body.appendChild(b); } }
  window.addEventListener('pageshow', function () { $$('.ui-nav-bar').forEach(remove); });
  window.addEventListener('beforeunload', safe(showNavBar));
  window.addEventListener('pagehide', safe(showNavBar));
  document.addEventListener('click', safe(function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    var a = closest(e.target, 'a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var href = a.getAttribute('href') || '';
    if (href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return;
    if (a.origin && a.origin !== location.origin) return;
    showNavBar();
  }));

  var BUSY = { emailLoginBtn: 1, emailSignupBtn: 1, googleLoginBtn: 1 }; // genuinely network-bound actions only
  var busyEl = null, busyTimer = null;
  function clearBusy() {
    if (busyTimer) { clearTimeout(busyTimer); busyTimer = null; }
    if (busyEl) { busyEl.classList.remove('ui-busy'); busyEl.removeAttribute('aria-busy'); busyEl = null; }
  }
  function setBusy(btn) {
    clearBusy();
    btn.classList.add('ui-busy'); btn.setAttribute('aria-busy', 'true'); busyEl = btn;
    busyTimer = setTimeout(clearBusy, 8000); // safety net: a spinner must never hang around
  }
  window.addEventListener('focus', function () { if (busyEl) setTimeout(clearBusy, 300); }); // popup closed

  /* =====================================================================
     RULE 1 — pulse to confirm success
     ===================================================================== */
  function checkSVG() {
    return '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="ring" cx="20" cy="20" r="18"/>' +
      '<circle class="disc" cx="20" cy="20" r="16"/><path class="tick" d="M12.5 20.5l5.2 5.2 10-11"/></svg>';
  }
  function confirmCheck(x, y, opts) {
    opts = opts || {};
    var el = document.createElement('div');
    el.className = 'ui-check' + (opts.big ? ' big' : '') + (opts.gold ? ' gold' : '');
    var size = opts.size || 26;
    el.style.cssText = 'left:' + Math.round(x) + 'px;top:' + Math.round(y) + 'px;width:' + size + 'px;height:' + size + 'px;';
    el.innerHTML = checkSVG();
    document.body.appendChild(el);
    var hold = opts.big ? 650 : 330; // frequent action = brief; rare win = lingers
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { remove(el); }, 190); }, hold);
  }
  function pulseEl(el) {
    if (!hasWAAPI || reduced() || !el.animate) return;
    el.animate([{ transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(48,209,88,.55)' },
                { transform: 'scale(1.05)', boxShadow: '0 0 0 10px rgba(48,209,88,0)' },
                { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(48,209,88,0)' }], { duration: 320, easing: EASE });
  }
  function celebrateDay(day) {
    var hdr = $('.day-header', day) || day, r = hdr.getBoundingClientRect();
    day.classList.remove('ui-day-pulse'); void day.offsetWidth; day.classList.add('ui-day-pulse');
    setTimeout(function () { day.classList.remove('ui-day-pulse'); }, 800);
    confirmCheck(r.left + r.width / 2, r.top + r.height / 2, { big: true, size: 52 });
  }

  // --- a set row was completed (rows are rebuilt by the app, so diff before/after the tap)
  var rowsBefore = null;
  function completedRows() {
    var out = {};
    $$('tr.completed[onclick^="toggleComplete("]').forEach(function (r) { out[r.getAttribute('onclick')] = 1; });
    return out;
  }
  function afterRowTap() {
    var before = rowsBefore; rowsBefore = null; if (!before) return;
    var rows = $$('tr.completed[onclick^="toggleComplete("]');
    for (var i = 0; i < rows.length; i++) {
      if (before[rows[i].getAttribute('onclick')]) continue;
      var row = rows[i], day = closest(row, '.day-container');
      var all = day ? $$('tr[onclick^="toggleComplete("]', day) : [];
      var done = all.length > 1 && all.every(function (r) { return r.classList.contains('completed'); });
      if (done) { celebrateDay(day); return; }               // rare moment → bigger celebration
      var rc = row.getBoundingClientRect();
      confirmCheck(rc.left + 22, rc.top + rc.height / 2, { size: 26 }); // frequent → tiny, 330ms, non-blocking
      return;
    }
  }

  // --- any button that turns itself into "✓ Saved / ✓ Added"
  function watchButtonSuccess(btn) {
    var before = btn.textContent, fired = false;
    var mo = new MutationObserver(function () {
      if (fired) return;
      var t = btn.textContent;
      if (t !== before && /^\s*(✓|✔|✅)|\b(saved|added)\b/i.test(t)) { fired = true; mo.disconnect(); pulseEl(btn); }
    });
    mo.observe(btn, { childList: true, characterData: true, subtree: true });
    setTimeout(function () { mo.disconnect(); }, 4000);
  }

  // --- toasts: masked reveal + drawn check on "saved/logged/added" style confirmations
  var toastObs = null;
  var STARTS_WITH_ICON = /^(?:[\u2300-\u2BFF]|\uD83C|\uD83D|\uD83E|\u2705|\u2713)/;
  var ENDS_WITH_CHECK = /[✓✔✅]\s*$/;
  function prBurst() {
    var s = freshTap(1500), x = innerWidth / 2, y = innerHeight * 0.42;
    if (s) { x = (s.l + s.r) / 2; y = (s.tp + s.b) / 2; }
    confirmCheck(x, y, { big: true, gold: true, size: 60 });
  }
  function enhanceToast(t) {
    if (t.__uiToast) return; t.__uiToast = true;
    clearBusy();
    var txt = (t.textContent || '').trim(), bg = t.style.background || t.style.backgroundColor || '';
    var isError = /198,\s*40,\s*40|c62828/i.test(bg);
    var isOk = /46,\s*125,\s*50|2e7d32/i.test(bg);
    t.classList.add('ui-toast');
    if (/new pr/i.test(txt)) prBurst();
    if (!isError && (isOk || /\b(logged|saved|added|synced|updated|copied)\b/i.test(txt)) &&
        !STARTS_WITH_ICON.test(txt) && !ENDS_WITH_CHECK.test(txt)) {
      var span = document.createElement('span');
      span.className = 'ui-toast-check';
      span.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M7 12.5l3.4 3.4L17 8.6"/></svg>';
      t.insertBefore(span, t.firstChild);
    }
  }
  function watchToasts(container) {
    if (toastObs) toastObs.disconnect();
    toastObs = new MutationObserver(safe(function (recs) {
      recs.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, function (n) { if (n.nodeType === 1) enhanceToast(n); }); });
    }));
    toastObs.observe(container, { childList: true });
    Array.prototype.forEach.call(container.children, enhanceToast);
  }

  /* =====================================================================
     RULE 3 — crossfade icons with blur
     ===================================================================== */
  function ghostOf(el, html, extraStyle) {
    var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    var g = document.createElement('div');
    g.className = 'ui-icon-ghost';
    g.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;' +
      'font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight + ';font-family:' + cs.fontFamily + ';color:' + cs.color + ';' +
      'line-height:' + r.height + 'px;' + (extraStyle || '');
    g.innerHTML = html;
    document.body.appendChild(g);
    setTimeout(function () { remove(g); }, 220);
  }
  function blurIn(el, baseTransform, transparentBg) {
    if (!hasWAAPI || reduced()) return;
    var base = baseTransform || 'none';
    var from = transparentBg
      ? { opacity: 0, filter: 'blur(4px)', transform: (baseTransform ? baseTransform + ' ' : '') + 'scale(.6)' }
      : { filter: 'blur(3px)', transform: base };
    var to = { opacity: 1, filter: 'blur(0px)', transform: base };
    el.animate([from, to], { duration: 160, easing: EASE });
  }
  var SWAP_SEL = '#timerMinBtn, #wuTog, #gcTog, #fastedBtn';
  var swapPending = null;
  function afterSwap() {
    var p = swapPending; swapPending = null; if (!p) return;
    var el = document.getElementById(p.id);
    if (!el || el.textContent === p.old) return;
    if (reduced()) return;
    var transparent = /rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)|transparent/.test(getComputedStyle(el).backgroundColor);
    ghostOf(el, p.old.replace(/</g, '&lt;'));
    blurIn(el, null, transparent);
  }

  // --- accessory panel: chevron reflects state, panel reveals with a mask (only the one you opened)
  var accPending = null;
  function afterAccTap() {
    var p = accPending; accPending = null; if (!p) return;
    var tog = $$('.acc-toggle[onclick^="toggleAcc("]').filter(function (t) { return t.getAttribute('onclick') === p.key; })[0];
    if (!tog) return;
    var content = tog.parentNode && tog.parentNode.querySelector('.acc-content');
    var isOpen = !!(content && content.classList.contains('open'));
    var chev = tog.lastElementChild;
    if (reduced() || !hasWAAPI) return;
    if (chev) {
      var from = p.wasOpen ? 180 : 0, to = isOpen ? 180 : 0;
      ghostOf(chev, '<span style="display:inline-block;transform:rotate(' + from + 'deg)">▼</span>');
      blurIn(chev, 'rotate(' + to + 'deg)', true);
    }
    if (isOpen && content) {
      content.animate([{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-6px)' },
                       { clipPath: 'inset(0 0 0 0)', transform: 'none' }], { duration: 220, easing: EASE });
    }
  }

  /* One capture-phase click hook records "before" state; the app's own handler then runs;
     on the next frame (before paint) we compare and animate only what changed. */
  var WEEK_NAV_SEL = '.week-nav .nav-btn, .mobile-nav button, #prevWeekBtn, #nextWeekBtn';
  var revealArmedAt = 0;
  document.addEventListener('click', safe(function (e) {
    var t = e.target; if (!t || !t.closest) return;
    if (t.closest('tr[onclick^="toggleComplete("]')) { rowsBefore = completedRows(); nextFrame(afterRowTap); }
    var acc = t.closest('.acc-toggle[onclick^="toggleAcc("]');
    if (acc) {
      accPending = { key: acc.getAttribute('onclick'), wasOpen: !!(acc.parentNode && acc.parentNode.querySelector('.acc-content.open')) };
      nextFrame(afterAccTap);
    }
    var sw = t.closest(SWAP_SEL);
    if (sw && sw.id) { swapPending = { id: sw.id, old: sw.textContent }; nextFrame(afterSwap); }
    if (t.closest(WEEK_NAV_SEL)) revealArmedAt = now();
    var btn = t.closest('button');
    if (btn) {
      if (BUSY[btn.id]) setBusy(btn);
      watchButtonSuccess(btn);
    }
  }), true);

  /* =====================================================================
     RULE 5 — masked reveal of freshly rendered cards (week switch / first load only)
     The app rebuilds all cards on every tap, so reveal is gated: it never replays
     for set-taps, typing, or toggles.
     ===================================================================== */
  var initialArm = true;
  function revealChildren(container) {
    if (!container.firstElementChild) return;
    var armed = initialArm || (revealArmedAt && (now() - revealArmedAt) < 1200);
    if (!armed) return;
    initialArm = false; revealArmedAt = 0;
    if (reduced()) return;
    var kids = container.children, n = Math.min(kids.length, 8);
    for (var i = 0; i < n; i++) {
      (function (k, idx) {
        k.style.setProperty('--ui-i', idx);
        k.classList.add('ui-reveal');
        var done = function () { k.classList.remove('ui-reveal'); k.style.removeProperty('--ui-i'); };
        k.addEventListener('animationend', function h(ev) { if (ev.target === k) { k.removeEventListener('animationend', h); done(); } });
        setTimeout(done, 900);
      })(kids[i], i);
    }
  }
  function watchReveal(container) {
    if (!container || container.__uiReveal) return; container.__uiReveal = true;
    new MutationObserver(safe(function () { revealChildren(container); })).observe(container, { childList: true });
    revealChildren(container);
  }

  /* =====================================================================
     RULES 2 + 5 + 6 — sheets: dimmed/blurred backdrop, and the tapped control
     expands into the sheet (shared-element morph) with a masked reveal.
     ===================================================================== */
  var modalOpen = typeof WeakMap === 'function' ? new WeakMap() : null;
  function isDisplayed(el) { return el.isConnected && getComputedStyle(el).display !== 'none'; }
  function sheetOf(el) { return el.querySelector(':scope > .modal-content') || el.firstElementChild; }

  function onSheetOpen(el, dynamic) {
    if (reduced() || !hasWAAPI) return;
    var sheet = sheetOf(el); if (!sheet) return;
    var tap = freshTap(1200);
    if (!tap && !dynamic) return;                       // static modal, no tap origin → CSS entrance handles it
    sheet.getAnimations().forEach(function (a) { a.cancel(); }); // measure the REAL box, not a mid-animation one
    var F = sheet.getBoundingClientRect();
    if (!F.width || !F.height) return;
    if (tap) {
      var MIN = 24;
      var top = clamp(tap.tp - F.top, 0, F.height - MIN);
      var bottom = clamp(F.bottom - tap.b, 0, F.height - MIN - top);
      var left = clamp(tap.l - F.left, 0, F.width - MIN);
      var right = clamp(F.right - tap.r, 0, F.width - MIN - left);
      sheet.animate([
        { clipPath: 'inset(' + top + 'px ' + right + 'px ' + bottom + 'px ' + left + 'px round 14px)', opacity: 0.55 },
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }
      ], { duration: 280, easing: EASE });
    } else {
      sheet.animate([{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(12px)' },
                     { clipPath: 'inset(0 0 0 0)', transform: 'none' }], { duration: 240, easing: EASE });
    }
  }
  function checkModal(el) {
    var open = isDisplayed(el), was = modalOpen ? !!modalOpen.get(el) : false;
    if (modalOpen) modalOpen.set(el, open);
    if (open && !was) onSheetOpen(el, false);
    if (!open && was) clearBusy();
  }
  function watchModal(el) {
    if (el.__uiWatched) return; el.__uiWatched = true;
    if (modalOpen) modalOpen.set(el, isDisplayed(el));
    new MutationObserver(safe(function () { checkModal(el); })).observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  function considerBodyChild(n) {
    if (n.nodeType !== 1) return;
    if (n.id === 'toast-container') { watchToasts(n); return; }
    if (n.classList.contains('modal')) { watchModal(n); return; }
    var cs = getComputedStyle(n);
    if (cs.position === 'fixed' && n.offsetWidth >= innerWidth * 0.9 && n.offsetHeight >= innerHeight * 0.9) {
      n.classList.add('ui-overlay');   // full-screen dynamic overlay (PR tracker, overview, auth gate...) → same staging
      onSheetOpen(n, true);
    }
  }

  /* =====================================================================
     RULE 9 — Hick's law: 3 primary header actions, the rest under "More".
     Originals are NOT moved or removed (the app inserts header buttons by index);
     menu items simply click the original button.
     ===================================================================== */
  function isPrimaryHeaderBtn(b) {
    var oc = b.getAttribute('onclick') || '';
    return b.id === 'missedLiftBtn' || b.id === 'autoAccBtn' || /openTools\(|toolsModal/.test(oc);
  }
  function initHeaderTray() {
    var header = $('header'), actions = header && $('.header-actions', header);
    if (!actions) return;
    var more = null, tray = null, signature = '';
    function setOpen(o) {
      tray.classList.toggle('open', o);
      more.setAttribute('aria-expanded', o ? 'true' : 'false');
    }
    function build() {
      more = document.createElement('button');
      more.type = 'button'; more.className = 'action-btn ui-more-btn';
      more.setAttribute('aria-haspopup', 'menu'); more.setAttribute('aria-expanded', 'false');
      more.innerHTML = 'More <span class="chev">▾</span>';
      actions.appendChild(more);                  // last child: never disturbs the app's index-based inserts
      tray = document.createElement('div');
      tray.className = 'ui-tray'; tray.setAttribute('role', 'menu');
      header.appendChild(tray);
      more.addEventListener('click', function (e) { e.stopPropagation(); setOpen(!tray.classList.contains('open')); });
      document.addEventListener('pointerdown', function (e) {
        if (tray.classList.contains('open') && !tray.contains(e.target) && !more.contains(e.target)) setOpen(false);
      }, true);
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
      tray.addEventListener('click', function (e) {
        var item = closest(e.target, '.ui-tray-item'); if (!item) return;
        var orig = item.__orig; setOpen(false);
        if (orig) orig.click();
      });
    }
    var sync = safe(function () {
      var btns = Array.prototype.filter.call(actions.children, function (c) { return c.tagName === 'BUTTON' && c !== more; });
      var secondary = btns.filter(function (b) { return !isPrimaryHeaderBtn(b); });
      var primaryCount = btns.length - secondary.length;
      if (secondary.length < 2 || primaryCount < 1) {       // not worth a menu → leave the header exactly as it was
        btns.forEach(function (b) { b.classList.remove('ui-secondary'); });
        if (more) { more.style.display = 'none'; tray.classList.remove('open'); }
        return;
      }
      if (!more) build();
      more.style.display = '';
      secondary.forEach(function (b) { b.classList.add('ui-secondary'); });
      btns.filter(isPrimaryHeaderBtn).forEach(function (b) { b.classList.remove('ui-secondary'); });
      var sig = secondary.map(function (b) { return (b.id || '') + '|' + b.textContent.replace(/\s+/g, ' ').trim(); }).join('~');
      if (sig === signature) return;
      signature = sig;
      tray.innerHTML = '';
      secondary.forEach(function (b) {
        var item = document.createElement('button');
        item.type = 'button'; item.className = 'ui-tray-item'; item.setAttribute('role', 'menuitem');
        item.textContent = b.textContent.replace(/\s+/g, ' ').trim();
        item.__orig = b;
        tray.appendChild(item);
      });
    });
    var pending = false;
    new MutationObserver(function () {
      if (pending) return; pending = true;
      requestAnimationFrame(function () { pending = false; sync(); });
    }).observe(actions, { childList: true, subtree: true, characterData: true });
    sync();
  }

  // Home menu: your 3 programs up front, the rest under "More tools".
  var MENU_PRIMARY = ['andre.html', 'base.html', 'custom.html'];
  function initMenuGroup() {
    var gate = $('.gatekeeper'); if (!gate) return;
    var links = Array.prototype.filter.call(gate.children, function (c) { return c.tagName === 'A' && c.classList.contains('gate-btn'); });
    var primary = MENU_PRIMARY.map(function (h) { return links.filter(function (a) { return a.getAttribute('href') === h; })[0]; }).filter(Boolean);
    var rest = links.filter(function (a) { return primary.indexOf(a) < 0; });
    if (primary.length < 2 || rest.length < 2) return;
    var names = rest.filter(function (a) { return a.id !== 'adminBtn'; }).map(function (a) {
      var n = a.firstChild && a.firstChild.nodeType === 3 ? a.firstChild.textContent : a.textContent;
      return n.replace(/\s+/g, ' ').trim();
    });
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'gate-btn ui-more-btn';
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'uiMoreTools');
    btn.innerHTML = 'More tools<span class="sub">' + names.join(' · ') + '</span>';
    var group = document.createElement('div');
    group.id = 'uiMoreTools'; group.className = 'ui-more-group';
    gate.insertBefore(btn, rest[0]);
    primary.forEach(function (a) { gate.insertBefore(a, btn); });
    gate.insertBefore(group, btn.nextSibling);
    rest.forEach(function (a) { group.appendChild(a); });
    btn.addEventListener('click', function () {
      var open = !group.classList.contains('open');
      group.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && hasWAAPI && !reduced()) {
        group.animate([{ clipPath: 'inset(0 0 100% 0)', transform: 'translateY(-8px)' },
                       { clipPath: 'inset(0 0 0 0)', transform: 'none' }], { duration: 260, easing: EASE });
      }
    });
  }

  /* ---------- boot ---------- */
  function init() {
    safe(initMenuGroup)();
    safe(initHeaderTray)();
    $$('.modal').forEach(watchModal);
    ['programContent', 'dashboardGrid'].forEach(function (id) { watchReveal(document.getElementById(id)); });
    var tc = document.getElementById('toast-container'); if (tc) watchToasts(tc);
    new MutationObserver(safe(function (recs) {
      recs.forEach(function (r) { Array.prototype.forEach.call(r.addedNodes, safe(considerBodyChild)); });
    })).observe(document.body, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', safe(init));
  else safe(init)();
})();
