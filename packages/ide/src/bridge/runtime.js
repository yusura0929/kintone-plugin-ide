// 反映先で動く中継(wrap.js が JS の前に入れる)。外の変数を使わないこと。
// ビルドの時に esbuild で縮めて、文字列として本体に入る(build.mjs の virtual:bridge-runtime)
(function runtime(meta) {
  var K = window.kintone, C = window.console;
  var src = (document.currentScript && document.currentScript.src) || '';
  meta.src = src;
  var ch = null;
  try { ch = new BroadcastChannel(meta.channel); } catch (e) { ch = null; }
  var seen = 0, buf = [], reported = typeof WeakSet === 'function' ? new WeakSet() : null;
  var alive = function () { return Date.now() - seen < 30000; };
  var post = function (m) { try { ch && ch.postMessage(m); } catch (e) { /* 送れない値 */ } };
  var send = function (kind, data) {
    var m = { t: kind, project: meta.project, build: meta.build, name: meta.name, src: meta.src, url: location.href, at: Date.now(), data: data };
    if (alive()) post(m); else { buf.push(m); if (buf.length > 50) buf.shift(); }
  };
  var text = function (v) {
    try {
      if (typeof v === 'string') return v;
      if (v instanceof Error) return v.stack || String(v);
      if (v && v.nodeType === 1) return '<' + v.tagName.toLowerCase() + (v.id ? '#' + v.id : '') + (v.className && typeof v.className === 'string' ? '.' + v.className.split(' ').join('.') : '') + '>';
      if (typeof v === 'function') return 'ƒ ' + (v.name || '(anonymous)');
      var s = JSON.stringify(v, function (k, x) { return typeof x === 'bigint' ? x + 'n' : x; });
      return s === undefined ? String(v) : s;
    } catch (e) { return String(v); }
  };
  var report = function (err, where) {
    if (err && typeof err === 'object' && reported) { if (reported.has(err)) return; reported.add(err); }
    send('error', { message: (err && err.message) || String(err), stack: (err && err.stack) || '', where: where });
  };
  if (ch) {
    ch.onmessage = function (e) {
      var m = e.data || {};
      if (m.project !== meta.project) return;
      if (m.t === 'ide') {
        var first = !alive();
        seen = Date.now();
        if (first && buf.length) { var b = buf; buf = []; for (var i = 0; i < b.length; i++) post(b[i]); }
      } else if (m.t === 'reload') {
        // 入力中の画面(追加・編集)は再読み込みしない
        var editing = /\/edit(\?|$)/.test(location.pathname + location.search) || /mode=edit/.test(location.hash);
        post({ t: editing ? 'reload-skipped' : 'reloading', project: meta.project, url: location.href });
        if (!editing) setTimeout(function () { location.reload(); }, 50);
      }
    };
    post({ t: 'hello', project: meta.project });
  }
  if (src) {
    addEventListener('error', function (e) { if (e.filename === src) report(e.error || e.message, 'window'); });
    addEventListener('unhandledrejection', function (e) { var r = e.reason; if (r && r.stack && r.stack.indexOf(src) >= 0) report(r, 'promise'); });
  }
  // kintone.events.on の処理で起きたエラーを拾う(処理の結果と、投げたエラーはそのまま返す)
  var k = K;
  if (K && K.events) {
    var map = typeof WeakMap === 'function' ? new WeakMap() : null;
    var ev = Object.create(K.events);
    ev.on = function (type, h) {
      if (typeof h !== 'function' || !map) return K.events.on(type, h);
      var w = map.get(h);
      if (!w) {
        w = function () {
          try {
            var r = h.apply(this, arguments);
            if (r && typeof r.then === 'function') return r.then(undefined, function (err) { report(err, type); throw err; });
            return r;
          } catch (err) { report(err, type); throw err; }
        };
        map.set(h, w);
      }
      return K.events.on(type, w);
    };
    ev.off = function (type, h) {
      if (h && map && map.has(h)) return K.events.off(type, map.get(h));
      return K.events.off.apply(K.events, arguments);
    };
    k = Object.create(K);
    k.events = ev;
  }
  // console.log などは、元の console にも出したうえで IDE に送る
  var c = Object.create(C);
  ['log', 'info', 'warn', 'error', 'debug'].forEach(function (lv) {
    c[lv] = function () {
      C[lv].apply(C, arguments);
      var parts = [];
      for (var i = 0; i < arguments.length; i++) parts.push(text(arguments[i]).slice(0, 4000));
      send('log', { level: lv, text: parts.join(' '), stack: new Error().stack || '' });
    };
  });
  return { kintone: k, console: c };
});
