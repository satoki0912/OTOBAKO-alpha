// おとばこα:オフライン用
// 版を上げるときは、この VERSION と core.js の VERSION、index.html の oba-ver、i18n.js の OBA_I18N_VER を同じ値にする
// 同じ住所にある「おとばこ」は、更新のときに自分のもの以外のキャッシュを消す。巻き込まれないよう、αの本体は Cache ではなく IndexedDB に置く
const VERSION = '1.0.10';
const DB = 'otobaco-alpha-shell', ST = 'f';
const FILES = ['index.html', 'style.css', 'splash.js', 'sound.js', 'core.js', 'ui.js', 'i18n.js', 'manifest.webmanifest', 'icon-note-192.png', 'icon-note-512.png', 'icon-note-mask.png', 'apple-touch-icon.png', 'font-regular.woff2', 'font-bold.woff2', 'qr.js', 'optical.js', 'code.html'];
const CHECK = ['index.html', 'core.js', 'i18n.js']; // 中に同じ版の番号が書いてあるか確かめるファイル
const TYPES = {html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', webmanifest: 'application/manifest+json', png: 'image/png', woff2: 'font/woff2'};
let dbp = null;
const open = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; r.result.onclose = () => { dbp = null; }; res(r.result); };
  r.onerror = () => { dbp = null; rej(r.error); };
});
const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(ST, mode), q = fn(t.objectStore(ST)); t.oncomplete = () => res(q?.result); t.onerror = t.onabort = () => rej(t.error); }); };

self.addEventListener('install', e => e.waitUntil((async () => {
  // 全部そろったときだけ、まとめて1回で入れ替える(新しいファイルと古いファイルが混ざらない)
  const got = await Promise.all(FILES.map(async f => {
    const r = await fetch(new Request(f + '?v=' + VERSION, {cache: 'reload'})); if (!r.ok) throw new Error(f + ' ' + r.status);
    const buf = await r.arrayBuffer();
    if (CHECK.includes(f) && !new TextDecoder().decode(buf).includes(VERSION)) throw new Error('old ' + f);
    return [VERSION + '/' + f, buf];
  }));
  await tx('readwrite', s => { got.forEach(([k, v]) => s.put(v, k)); });
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await tx('readonly', s => s.getAllKeys());
  await tx('readwrite', s => { keys.filter(k => !k.startsWith(VERSION + '/')).forEach(k => s.delete(k)); });
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const f = u.pathname.slice(base.pathname.length) || 'index.html'; if (!FILES.includes(f)) return;
  e.respondWith((async () => {
    let b = null; try { b = await tx('readonly', s => s.get(VERSION + '/' + f)); } catch { dbp = null; }
    if (b) return new Response(b, {headers: {'Content-Type': TYPES[f.split('.').pop()]}});
    return fetch(e.request);
  })());
});
