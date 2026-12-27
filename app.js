(function () {
'use strict';
var REPO = 'drggdtm8104-collab/EventTracker-data', LOCALHOST = location.hostname === '127.0.0.1', API = LOCALHOST ? location.origin + '/api' : 'https://api.github.com';
var store = {
  get: function (k) { try { return localStorage.getItem('et:' + k); } catch (e) { return null; } },
  set: function (k, v) { try { v === null ? localStorage.removeItem('et:' + k) : localStorage.setItem('et:' + k, v); return true; } catch (e) { return false; } }
};
var home = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
var pending = JSON.parse(store.get('ops') || '[]'), jar = JSON.parse(store.get('jar') || '{}');
var snap = null, info = { failed: [] }, cur = '/', calls = {}, seq = 0, worker, live = false, stale = false, dirty = false, badKey = false, busy = false, resize = null;

// ---- 鍵 ----
var m = /^#k=(github_pat_\w{20,200})$/.exec(location.hash);
if (m) { store.set('key', m[1]); if (home) history.replaceState(null, '', location.pathname); }
function key() { return store.get('key'); }

// ---- 部品 ----
var bar = el('div', { id: 'et-bar', hidden: true }), toastBox = el('div', { id: 'et-toast', role: 'status', hidden: true }), toastTimer;
document.documentElement.append(bar, toastBox);
function el(tag, props) {
  var e = document.createElement(tag); Object.assign(e, props || {});
  for (var i = 2; i < arguments.length; i++) e.append(arguments[i]);
  return e;
}
function toast(t) { toastBox.textContent = t; toastBox.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastBox.hidden = true; }, 3500); }
function when(s) { return s ? s.slice(5, 16).replace('-', '/').replace('T', ' ').replace(/^0/, '').replace('/0', '/') : 'まだありません'; }
function call(fn) {
  var args = [].slice.call(arguments, 1), id = ++seq;
  return new Promise(function (ok, no) { calls[id] = [ok, no]; worker.postMessage({ id: id, fn: fn, args: args }); });
}
var chain = Promise.resolve();   // 画面の切り替えと控えの入れ替えを重ねない
function inTurn(f) { var p = chain.then(f); chain = p.catch(function () {}); return p; }

// ---- 表示 ----
function notes() {
  var out = [], wait = pending.filter(function (x) { return !x.sent; }).length;
  function note(text, label, f, cls) { var n = el('div', { className: 'et-note ' + (cls || '') }, el('span', { textContent: text })); if (label) n.append(el('button', { type: 'button', textContent: label, onclick: f })); out.push(n); }
  if (badKey) note('鍵の期限切れか、無効になっています。' + (wait ? '未送信の操作' + wait + '件は残っています。' : ''), '鍵を入れ直す', setup, 'et-key');
  var ok = JSON.parse(store.get('okfail') || '[]'), bad = info.failed.filter(function (x) { return ok.indexOf(x.name) < 0; });
  if (bad.length) note('記録できなかった操作が' + bad.length + '件あります(' + bad.map(function (x) { return when(x.at) + ' ' + x.label; }).slice(0, 3).join('、') + ')。今の内容を確認してください。', '閉じる', function () {
    store.set('okfail', JSON.stringify(ok.concat(bad.map(function (x) { return x.name; })).slice(-100))); this.parentNode.remove(); });
  if (info.late) note('PCでの公式サイトの確認が ' + when(info.crawled) + ' から止まっています。');
  if (!home && live && !store.get('tip')) note('共有メニューの「ホーム画面に追加」で、アプリのように開けます。', '閉じる', function () { store.set('tip', '1'); this.parentNode.remove(); });
  return out;
}
function status() {   // 未送信があれば、歯車に印を付け、設定の「更新」の欄に件数を書く(ボタンの文字は変えない)
  var wait = pending.filter(function (x) { return !x.sent; }).length, g = document.querySelector('.gear');
  if (g) g.classList.toggle('dot', !!wait);
  var n = document.querySelector('[data-sync-note]'); if (!n) return;
  n.textContent = (wait ? '未送信の操作が' + wait + '件あります。通信できるようになると自動で送ります。' : 'PCからの最新の内容を受け取ります。') +
    ' 公式サイトの確認: ' + when(info.crawled);
}
function getY() { var m = document.querySelector('main.solo'); return m ? m.scrollTop : scrollY; }
function setY(y) { var m = document.querySelector('main.solo'); if (m) m.scrollTop = y || 0; else scrollTo(0, y || 0); }
function draw(html, scroll) {
  var d = new DOMParser().parseFromString(html, 'text/html'), b = document.importNode(d.body, true);
  [].forEach.call(b.querySelectorAll('script'), function (s) { s.remove(); });
  document.title = d.title;
  var h1 = b.querySelector('h1');
  var head = b.querySelector('.head') || h1;   // お知らせはタイトル行の下。更新ボタンは設定の画面の「更新」の欄
  if (head) notes().reverse().forEach(function (n) { head.after(n); });
  var box = b.querySelector('[data-sync]');
  if (box) box.append(el('div', { className: 'btns' }, el('button', { type: 'button', className: 'et-sync main', textContent: '更新 ↻', onclick: function () { refresh(true); } })));
  resize = null; dirty = false;
  document.body.replaceWith(b);
  status(); pushButtons();
  ETpage({
    querySelector: function (q) { return document.querySelector(q); }, querySelectorAll: function (q) { return document.querySelectorAll(q); },
    addEventListener: function (t, f) { b.addEventListener(t, f); }
  }, { replaceState: function (a, t, u) { cur = u; history.replaceState({ path: u }, ''); } }, function (t, f) { resize = f; });
  setY(scroll);
}
addEventListener('resize', function () { if (resize) resize(); });
function cookies() { return Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; '); }
function bake(list) {
  list.forEach(function (c) { var p = /^([^=]+)=([^;]*)/.exec(c); if (/Max-Age=0/.test(c)) delete jar[p[1]]; else jar[p[1]] = p[2]; });
  if (list.length) store.set('jar', JSON.stringify(jar));
}
async function show(path, opt) {
  opt = opt || {};
  var r = await call('get', path, cookies(), opt.from || '');
  bake(r.cookies);
  if (opt.push) { history.replaceState({ path: cur, y: getY() }, ''); history.pushState({ path: path }, ''); } else history.replaceState({ path: path }, '');
  cur = path; draw(r.html, opt.scroll);
  if (path === '/') store.set('html', r.html);
}
async function act(f) {
  if (busy) return;
  busy = true; bar.hidden = false;
  try { await started; await inTurn(f); } catch (e) { toast('表示できませんでした: ' + e.message); } finally { busy = false; bar.hidden = true; }
}
function go(path, opt) { return act(async function () { if (stale) await swap(); await show(path, opt); }); }
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a'); if (!a || e.defaultPrevented || a.target === '_blank') return;
  var u = a.getAttribute('href'); if (!u || u[0] !== '/') return;
  e.preventDefault(); go(u, { push: u !== cur, from: cur });
});
document.addEventListener('submit', function (e) {
  e.preventDefault();
  var f = e.target, data = {}, path = f.getAttribute('action');
  new FormData(f, e.submitter).forEach(function (v, k) { data[k] = String(v); });
  send(path, data);
});
function send(path, data) {
  return act(async function () {
    var name = Date.now() + '-' + Math.random().toString(36).slice(2, 10).padEnd(4, '0');
    var r = await call('post', path, JSON.stringify(data), name, cookies(), cur);
    bake(r.cookies);
    if (r.op) {
      pending.push({ name: name, op: r.op, sent: false });
      if (!store.set('ops', JSON.stringify(pending))) toast('スマホの空き容量が足りず、操作を保存できませんでした');
      flush();
    }
    if (r.status !== 303) { history.replaceState({ path: cur, y: getY() }, ''); history.pushState({ path: cur }, ''); return draw(r.html); }
    var same = r.location === cur;
    await show(r.location, { push: !same, scroll: same ? getY() : 0, from: cur });
  });
}

// ---- 通知の受け取り(ホーム画面のアプリだけ) ----
var canPush = home && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-push]'); if (!b) return;
  e.preventDefault();
  (async function () {
    try {
      var k = snap && JSON.parse(snap).push_key;
      if (!k) return toast('PCの準備ができていません。少し待って「更新」してください');
      if (await Notification.requestPermission() !== 'granted') return toast('通知が許可されていません。iPhoneの設定 > 通知 > EventTracker で許可できます');
      var reg = await navigator.serviceWorker.ready, raw = atob(k.replace(/-/g, '+').replace(/_/g, '/')), key = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);
      var sub = await reg.pushManager.getSubscription();
      if (sub && sub.options && sub.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey).join() !== key.join()) { await sub.unsubscribe(); sub = null; }
      sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      await send('/push', { sub: JSON.stringify(sub), app: location.origin + location.pathname.replace(/[^/]*$/, ''), back: cur });
      toast('登録しました。数分以内にテスト通知が届きます');
    } catch (x) { toast('通知を登録できませんでした: ' + x.message); }
  })();
});
function pushButtons() { if (canPush) [].forEach.call(document.querySelectorAll('[data-push]'), function (b) { b.hidden = false; }); }
document.addEventListener('input', function () { dirty = true; });
addEventListener('popstate', function (e) { if (e.state && e.state.path) go(e.state.path, { scroll: e.state.y }); });

// ---- PCとの受け渡し(GitHub の非公開リポジトリ) ----
async function api(path, opt) {
  opt = opt || {};
  var r = await fetch(API + '/repos/' + REPO + '/' + path, { method: opt.method || 'GET', cache: 'no-store', body: opt.body, signal: AbortSignal.timeout(20000), headers: {
    Authorization: 'Bearer ' + key(), 'X-GitHub-Api-Version': '2022-11-28', Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' } });
  if (r.status === 401 || (r.status === 403 && r.headers.get('x-ratelimit-remaining') !== '0') || (r.status === 404 && path === 'contents/snapshot.json?ref=main')) { badKey = true; throw Error('鍵が使えません'); }
  return r;
}
var flushing = null;
function flush() {
  if (flushing) return flushing;
  var p = flushing = (async function () {
    await null;
    try {
      for (var x; (x = pending.find(function (p) { return !p.sent; }));) {
        var text = btoa(String.fromCharCode.apply(null, new TextEncoder().encode(JSON.stringify(x.op)).reduce(function (a, b) { a.push(b); return a; }, [])));
        for (var i = 0, r; i < 4; i++) {
          r = await api('contents/ops/' + x.name + '.json', { method: 'PUT', body: JSON.stringify({ message: 'op', content: text, branch: 'ops' }) });
          if (r.status !== 409) break;
          await new Promise(function (f) { setTimeout(f, 600 * (i + 1)); });
        }
        if (!r.ok && r.status !== 422) throw Error('送信できません(' + r.status + ')');   // 422 = 送信済み
        x.sent = true; store.set('ops', JSON.stringify(pending)); status();
      }
      return true;
    } catch (e) { status(); return false; }
  })();
  p.then(function () { flushing = null; });
  return p;
}
async function swap() {   // 届いた控えに入れ替える
  stale = false;
  info = await call('load', snap, JSON.stringify(pending.map(function (p) { return [p.name, p.op]; })));
}
var refreshing = null;
function refresh(asked) {
  if (refreshing) return refreshing;
  bar.hidden = false;
  return (refreshing = (async function () {
    try {
      await started;
      var sent = await flush(), r = await api('contents/snapshot.json?ref=main', { raw: true });
      if (!r.ok) throw Error('GitHub ' + r.status);
      var text = await r.text(), s = JSON.parse(text), change = !snap || JSON.parse(snap).id !== s.id;
      var l = await api('contents/ops?ref=ops'), names = l.ok ? (await l.json()).map(function (x) { return x.name.replace(/\.json$/, ''); }) : [];
      for (var n of names) if (/^\d{13}-[0-9a-z]{4,12}$/.test(n) && s.applied.indexOf(n) < 0 && !pending.some(function (p) { return p.name === n; })) {
        var o = await api('contents/ops/' + n + '.json?ref=ops', { raw: true });
        if (o.ok) { pending.push({ name: n, op: JSON.parse(await o.text()), sent: true }); change = true; }
      }
      badKey = false;
      if (change) {
        await inTurn(async function () {
          pending = pending.filter(function (p) { return s.applied.indexOf(p.name) < 0; });
          store.set('ops', JSON.stringify(pending));
          snap = text; stale = true;
          try { await (await caches.open('et-data')).put('snapshot', new Response(text)); } catch (e) {}
          var first = !live; live = true;
          // 入力中や詳細を開いているときは、次に画面を移ったときに入れ替える
          if (first || !(dirty || document.querySelector('details[open]'))) {
            var y = getY(); if (!first) document.body.dispatchEvent(new CustomEvent('keep'));
            await swap(); await show(cur, { scroll: y });
          }
        });
      }
      if (asked) toast(!sent ? '送信できていない操作があります' : '最新です。公式サイトの確認 ' + when(info.crawled));
    } catch (e) {
      if (badKey && !live) return setup('この鍵ではデータを読めませんでした。');
      if (badKey) { if (asked) toast('鍵が使えません'); if (!document.querySelector('.et-key') && !dirty) inTurn(function () { return show(cur, { scroll: getY() }); }); }
      else if (asked || !live) toast(e instanceof TypeError || e.name === 'TimeoutError' ? '通信できません。前回の内容を表示しています' : e.message);
    } finally { refreshing = null; bar.hidden = true; status(); }
  })());
}

// ---- 最初の設定 ----
function setup(message) {
  var input = el('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…', name: 'k' }), b = el('body', {});
  input.setAttribute('aria-label', '鍵');
  b.append(el('h1', { textContent: '鍵を登録' }), el('p', { className: 'sub', textContent: typeof message === 'string' ? message : 'PCの画面に出ているQRコードをカメラで読むか、鍵を貼り付けてください。' }), input,
    el('div', { className: 'btns' }, el('button', { type: 'button', className: 'main', textContent: '登録', onclick: function () {
      var k = input.value.trim(); if (!/^github_pat_\w{20,200}$/.test(k)) return toast('鍵の形が正しくありません');
      store.set('key', k); badKey = false; location.reload(); } })));
  document.body.replaceWith(b);
}

// ---- 起動 ----
var started;
if (!key()) { started = new Promise(function () {}); setup(); }
else {
  var last = store.get('html');
  if (last) draw(last);      // 前回の画面を先に出す
  bar.hidden = false;
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = function (e) { var c = calls[e.data.id]; delete calls[e.data.id]; e.data.error ? c[1](Error(e.data.error)) : c[0](e.data.ok); };
  worker.onerror = function () { toast('このブラウザでは動かせませんでした。iOSを更新して試してください'); bar.hidden = true; };
  started = (async function () {
    try { var c = await (await caches.open('et-data')).match('snapshot'); if (c) snap = await c.text(); } catch (e) {}
    if (snap) { await swap(); live = true; await show('/'); }
  })();
  started.then(function () { refresh(); }, function (e) { toast('起動できませんでした: ' + e.message); });
  addEventListener('online', function () { refresh(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
  setInterval(function () { if (!document.hidden) refresh(); }, 300000);
}
// アプリ本体の更新: 新しい版が届いたら、その場で読み込み直す(立ち上げ直しを2回しなくてよいように)。
// 入力中なら、画面を離れたときに読み込み直す。アプリに戻ったときにも新しい版がないか確かめる
if ('serviceWorker' in navigator) {
  var hadWorker = !!navigator.serviceWorker.controller, reloading = false;
  var renew = function () { if (reloading) return; if (dirty && !document.hidden) return; reloading = true; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadWorker) { hadWorker = true; return; }   // 初めて入れたときは読み込み直さない
    renew(); if (!reloading) document.addEventListener('visibilitychange', function () { if (document.hidden) renew(); });
  });
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
  }).catch(function () {});
}
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
})();
