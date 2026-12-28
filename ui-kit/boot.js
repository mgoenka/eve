/* generated from app-platform/ui-kit — edit there and re-sync. */
// mg-boot.js (vite-plugin-mg, round 13, reviewer F): a start-up error before the app mounts (a module that throws
// on a damaged saved value, a chunk that fails to load) left only the loading splash, forever, with no message. If
// an error comes and the app has not replaced the splash 4 s later, this shows "Something went wrong" with Reload,
// and "Reset saved data" when the app's vite config names its keys (mgKit({ boot: { resetKeys, keepKeys } }), the
// ErrorBoundary's resetKeys / keepKeys; none or [] = no Reset button). The kit backup hears about the reset on the
// next load (sessionStorage mg:boot-reset) and forgets those keys on this device only, as for ErrorBoundary's Reset.
// A classic script in <head>: it runs before the app's module and needs no inline script (CSP script-src 'self').
(function () {
  var me = document.currentScript;
  var list = function (name) {
    try { var v = JSON.parse((me && me.getAttribute(name)) || 'null'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : null; } catch (e) { return null; }
  };
  var resetKeys = list('data-reset-keys');
  var keepKeys = list('data-keep-keys') || [];
  var match = function (k, pats) {
    for (var i = 0; i < pats.length; i++) { var p = pats[i]; if (p.slice(-1) === '*' ? k.indexOf(p.slice(0, -1)) === 0 : k === p) return true; }
    return false;
  };
  var shown = false, timer = 0;
  var mounted = function () {
    var root = document.getElementById('root');
    return !document.getElementById('mg-boot') && !!root && root.childElementCount > 0;
  };
  var el = function (tag, css, text) {
    var n = document.createElement(tag);
    n.style.cssText = css;
    if (text) n.textContent = text;
    return n;
  };
  var BTN = 'min-height:44px;padding:0 20px;border-radius:12px;font:600 16px system-ui,sans-serif;cursor:pointer;';
  function reset() {
    var erased = [];
    [localStorage, sessionStorage].forEach(function (s) {
      try {
        var all = [];
        for (var i = 0; i < s.length; i++) all.push(s.key(i));
        all.forEach(function (k) { if (k && match(k, resetKeys) && !match(k, keepKeys)) { s.removeItem(k); erased.push(k); } });
      } catch (e) { /* blocked storage */ }
    });
    try { sessionStorage.setItem('mg:boot-reset', JSON.stringify(erased)); } catch (e) { /* ignore */ }
    location.reload();
  }
  function show() {
    if (shown || mounted() || !document.body) return;
    shown = true;
    var box = el('div', 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#0b0d12;color:#fafaf9;font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif');
    box.setAttribute('role', 'alert');
    box.appendChild(el('h1', 'margin:0;font-size:24px;font-weight:700;color:#f5c542', 'Something went wrong'));
    box.appendChild(el('p', 'margin:0;max-width:22rem;color:#a3a3a3', 'The app could not start. Reloading usually fixes it.'));
    var row = el('div', 'display:flex;flex-wrap:wrap;gap:10px;justify-content:center');
    var reload = el('button', BTN + 'border:0;background:#f5c542;color:#0b0d12', 'Reload');
    reload.type = 'button';
    reload.onclick = function () { location.reload(); };
    row.appendChild(reload);
    if (resetKeys && resetKeys.length) {
      var r = el('button', BTN + 'border:1px solid #f87171;background:transparent;color:#fca5a5', 'Reset saved data');
      r.type = 'button';
      r.onclick = function () {
        if (r.getAttribute('data-sure')) return reset();
        r.setAttribute('data-sure', '1');
        r.textContent = 'Tap again to erase and reload';
      };
      row.appendChild(r);
    }
    box.appendChild(row);
    document.body.appendChild(box);
    reload.focus();
    // A slow start that got there after all: take the message away.
    var watch = setInterval(function () { if (mounted()) { clearInterval(watch); box.remove(); shown = false; } }, 500);
  }
  function failed() {
    if (shown || timer) return;
    timer = setTimeout(function () { timer = 0; show(); }, 4000);
  }
  addEventListener('error', function (e) {
    var t = e && e.target;
    if (t && t !== window && t.tagName) { if (t.tagName === 'SCRIPT' || (t.tagName === 'LINK' && t.rel === 'modulepreload')) failed(); return; }
    failed();
  }, true);
  addEventListener('unhandledrejection', failed);
})();
