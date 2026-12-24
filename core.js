// おとばこα 中核(データ・再生・取り込み・バックアップ・変換)。画面は ui.js
'use strict';
const $ = id => document.getElementById(id);
const VERSION = '1.0.10';

/* ========== 設定 ==========
   項目の名前は「おとばこ」と同じ。バックアップをどちらの版でも読めるように、αで使わない項目(skin など)も消さずに持っておく */
const DEF = {
  autoNext: true, fadeIn: false, fadeInSec: 1.5, fadeOut: true, fadeOutSec: 2, seekSec: 10,
  trackVol: false, silence: true, convQ: 'hi', smartSort: true, sortDir: 'asc',
  yomiOn: false, catView: 'list', catIcon: 'm', cdOn: false, cdSec: 5,
  pracLock: true, pracConfirm: true, bkAuto: true, bkRemind: 14, updMode: 'ask',
  eqOn: true, eq: [0, 0, 0, 0, 0], snd: null, osMd: 'pure', osLv: 'mid', // snd: os=OTOBAKOsound / eq=自分で調整 / off=そのまま
  tint: 'ice', op: null, club: '', wvs: 'bar', tm: 'left', // きせかえ。op: full=フル / edge=エッジ / cut=カット / off=なし、wvs: bar=波形 / soft=なめらか / line=線、tm: left=残り / el=経過
  splash: true, wake: true, nextBig: true, speak: false, clock: true, clk: null, // clk: digi=デジタル / rect=角丸のアナログ / round=丸い掛け時計 / none=なし
  marquee: true,
  mode: 'auto', fs: 'm', den: 'normal', rowTime: 'clock',
  keys: null, lang: 'ja'
};
const KEY_DEF = {play: 'Space', next: 'Shift+ArrowRight', prev: 'Shift+ArrowLeft', fwd: 'ArrowRight', back: 'ArrowLeft', volUp: 'ArrowUp', volDown: 'ArrowDown', prog: 'KeyF', stop: 'KeyS'};
// 同じ場所(GitHub Pages の同じ住所)に「おとばこ」もあるので、保存の名前は必ず oba. で始めて混ざらないようにする
const LS = {
  get(k) { try { return localStorage.getItem('oba.' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('oba.' + k, v); } catch {} },
  del(k) { try { localStorage.removeItem('oba.' + k); } catch {} }
};
const TINTS = ['ice', 'aurora', 'sakura', 'twilight', 'noir', 'gold'], logoImg = () => { const v = LS.get('logo') || ''; return /^data:image\/(webp|png);/.test(v) ? v : ''; }; // クラブのロゴは、設定とは別に覚える
let S = {...DEF};
// αの設定がまだ無いときは、「おとばこ」の設定(音質・キー操作など)から始める。その後の設定は別々に覚える
try { Object.assign(S, JSON.parse(LS.get('settings') || localStorage.getItem('otobako-settings') || '{}')); } catch {}
S.keys = {...KEY_DEF, ...(S.keys || {})};
if (!Array.isArray(S.eq) || S.eq.length !== 5) S.eq = [0, 0, 0, 0, 0];
// 音質の初期設定は OTOBAKOsound。以前の「そのまま」は自動で入った値なので、一度だけ切り替える(自分で調整した音は残す)
if (!S.sndV) { if (S.snd !== 'eq' || !S.eq.some(Boolean)) { S.snd = 'os'; S.eqOn = false; } S.sndV = 1; }
if (!['os', 'eq', 'off'].includes(S.snd)) S.snd = 'os'; if (!OS_MODES.includes(S.osMd)) S.osMd = 'pure';
if (!['digi', 'rect', 'round', 'none'].includes(S.clk)) S.clk = S.clock === false ? 'none' : 'digi';
if (!['full', 'edge', 'cut', 'off'].includes(S.op)) S.op = S.splash === false ? 'off' : 'full'; if (!TINTS.includes(S.tint)) S.tint = 'ice'; if (!['bar', 'soft', 'line'].includes(S.wvs)) S.wvs = 'bar'; if (typeof S.club !== 'string') S.club = '';
const saveS = () => LS.set('settings', JSON.stringify(S));
saveS();

/* ========== ことば ========== */
let L = I18N[S.lang] ? S.lang : 'ja';
const t = (k, v) => {
  let s = I18N[L]?.[k] ?? I18N.ja[k] ?? k;
  if (v) for (const [a, b] of Object.entries(v)) s = s.split('{' + a + '}').join(b);
  return s;
};
function applyI18n() {
  document.documentElement.lang = {zht: 'zh-Hant', zhs: 'zh-Hans'}[L] || L;
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  document.querySelectorAll('[data-t-ph]').forEach(el => { el.placeholder = t(el.dataset.tPh); });
  document.querySelectorAll('[data-t-title]').forEach(el => { el.title = t(el.dataset.tTitle); });
  document.querySelectorAll('[data-t-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.tAria)); });
}

const P = {
  play:'<path class="f" d="M7 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.4 0-1.8L8.6 3.9C7.9 3.5 7 4 7 4.8z"/>',
  pause:'<rect class="f" x="6" y="4" width="4" height="16" rx="1.2"/><rect class="f" x="14" y="4" width="4" height="16" rx="1.2"/>',
  fromtop:'<path d="M5 4.5h14"/><path class="f" d="M8.5 9.4v10c0 .7.8 1.1 1.4.8l7.6-5c.5-.3.5-1.1 0-1.5l-7.6-5c-.6-.4-1.4 0-1.4.7z"/>',
  prev:'<path class="f" d="M19 5.2v13.6c0 .8-.9 1.3-1.6.8L8 12.8c-.6-.4-.6-1.2 0-1.6l9.4-6.8c.7-.5 1.6 0 1.6.8z"/><rect class="f" x="5" y="4.5" width="2" height="15" rx="1"/>',
  next:'<path class="f" d="M5 5.2v13.6c0 .8.9 1.3 1.6.8l9.4-6.8c.6-.4.6-1.2 0-1.6L6.6 4.4C5.9 3.9 5 4.4 5 5.2z"/><rect class="f" x="17" y="4.5" width="2" height="15" rx="1"/>',
  shuffle:'<path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21M3 17h3.5c1.4 0 2.4-.5 3.2-1.4M14.3 8.4c.8-.9 1.8-1.4 3.2-1.4H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
  repeat:'<path d="M17 2.5 20 5.5l-3 3M20 5.5H8a4 4 0 0 0-4 4v1M7 21.5l-3-3 3-3M4 18.5h12a4 4 0 0 0 4-4v-1"/>',
  repeat1:'<path d="M17 2.5 20 5.5l-3 3M20 5.5H8a4 4 0 0 0-4 4v1M7 21.5l-3-3 3-3M4 18.5h12a4 4 0 0 0 4-4v-1M11.2 10.2l1.3-.9v5.4"/>',
  trash:'<path d="M4 6.5h16M9.5 6.5V4.8c0-.7.5-1.3 1.2-1.3h2.6c.7 0 1.2.6 1.2 1.3v1.7M6.2 6.5l.9 12.3c.1 1 .9 1.7 1.9 1.7h6c1 0 1.8-.7 1.9-1.7l.9-12.3M10 10.5v6M14 10.5v6"/>',
  add:'<path d="M12 4.5v15M4.5 12h15"/>',
  folder:'<path d="M3.5 7.2c0-1.2 1-2.2 2.2-2.2h3.6l2 2.2h7c1.2 0 2.2 1 2.2 2.2v7.8c0 1.2-1 2.2-2.2 2.2H5.7c-1.2 0-2.2-1-2.2-2.2z"/>',
  note:'<path d="M9 18V6.2l11-2.2v11.8"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="15.8" r="2.5"/>',
  person:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
  grip:'<circle class="f" cx="9" cy="6" r="1.3"/><circle class="f" cx="15" cy="6" r="1.3"/><circle class="f" cx="9" cy="12" r="1.3"/><circle class="f" cx="15" cy="12" r="1.3"/><circle class="f" cx="9" cy="18" r="1.3"/><circle class="f" cx="15" cy="18" r="1.3"/>',
  edit:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  chev:'<path d="m6 9 6 6 6-6"/>', right:'<path d="m9 6 6 6-6 6"/>',
  up:'<path d="m6 15 6-6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>', x:'<path d="m6 6 12 12M18 6 6 18"/>',
  vol:'<path d="M4 9.5h3l4.5-4v13L7 14.5H4z"/><path d="M15 9a4.2 4.2 0 0 1 0 6M17.8 6.5a8 8 0 0 1 0 11"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.6"/>',
  dots:'<circle class="f" cx="5.5" cy="12" r="1.8"/><circle class="f" cx="12" cy="12" r="1.8"/><circle class="f" cx="18.5" cy="12" r="1.8"/>',
  warn:'<path d="M12 3.5 21.5 20h-19z"/><path d="M12 9.5v5M12 17.2v.3"/>',
  cut:'<circle cx="6.5" cy="6.5" r="2.7"/><circle cx="6.5" cy="17.5" r="2.7"/><path d="M8.6 8.3 20 18M8.6 15.7 20 6"/>',
  lib:'<path d="M4 5h4v14H4zM10 5h4v14h-4zM16.2 5.6l3.8-1 3 13.6-3.8 1z"/>',
  eq:'<path d="M5 20v-6M5 10V4M12 20v-9M12 7V4M19 20v-4M19 12V4M2.5 14h5M9.5 7h5M16.5 16h5"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.6-2.1-.5-1.4.3-2.6 1.9-2.6H17a4 4 0 0 0 4-4C21 7 17 3 12 3z"/><circle class="f" cx="7.6" cy="11.6" r="1.15"/><circle class="f" cx="11" cy="7.6" r="1.15"/><circle class="f" cx="15.8" cy="8.8" r="1.15"/>',
  eye:'<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  key:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.5M9.5 10h.5M13 10h.5M16.5 10h1M7 14h10"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9S14.6 18.4 12 21c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/>',
  backup:'<path d="M4 14.5v3.3c0 1.2 1 2.2 2.2 2.2h11.6c1.2 0 2.2-1 2.2-2.2v-3.3"/><path d="M12 4v10.5M7.8 10.3 12 14.5l4.2-4.2"/>',
  convert:'<path d="M4 9h13l-3.5-3.5M20 15H7l3.5 3.5"/>',
  phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M11 18.5h2"/>',
  grid:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h2v2H7zM11 9h2v2h-2zM15 13h2v2h-2zM9 13h2v2H9z"/>',
  share:'<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.3"/>',
  wave:'<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0"/>',
  skate:'<path d="M5 15h11c2 0 3.5 1 3.5 2.5H4.5z"/><path d="M7 15V8l5-1 1 4h3"/><path d="M5 20h15"/>',
  shield:'<path d="M12 3 4.5 6v5.5c0 4.5 3 8 7.5 9.5 4.5-1.5 7.5-5 7.5-9.5V6z"/><path d="m8.8 12 2.4 2.4 4-4.4"/>',
  prac:'<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20M10.5 8.8v3.4l3-1.7z"/>',
  more:'<circle class="f" cx="12" cy="5.5" r="1.8"/><circle class="f" cx="12" cy="12" r="1.8"/><circle class="f" cx="12" cy="18.5" r="1.8"/>',
  clock:'<circle cx="12" cy="12.5" r="8"/><path d="M12 8v4.7l3 2"/>',
  moon:'<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z"/>',
  again:'<path d="M5.2 9.2A7.6 7.6 0 1 1 4.4 13"/><path d="M4.6 4.6v5h5"/>',
  back10:'<path d="M5.2 8.7A8 8 0 1 1 4 13"/><path d="M4.6 4.2v5h5"/><path style="stroke-width:1.7" d="M9.3 11v5.2M12.4 12.6a1.6 1.6 0 0 1 3.2 0v2a1.6 1.6 0 0 1-3.2 0z"/>',
  undo:'<path d="M8.5 5 4.5 9l4 4"/><path d="M4.5 9H14a5.5 5.5 0 0 1 0 11H8.5"/>',
  check:'<path d="m4.5 12.5 5 5 10-11"/>', search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>',
  top:'<path d="M5 4.5h14M12 20V9M6.8 13.7 12 8.5l5.2 5.2"/>', bottom:'<path d="M5 19.5h14M12 4v11M6.8 10.3 12 15.5l5.2-5.2"/>',
  nextup:'<path d="M4 6h9M4 12h6M4 18h9"/><path d="M20 12h-6.5M16.5 9l-3 3 3 3"/>',
  link:'<path d="M9.5 14.5 14.5 9.5M8 11l-2.6 2.6a3.5 3.5 0 0 0 5 5L13 16M11 8l2.6-2.6a3.5 3.5 0 0 1 5 5L16 13"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle class="f" cx="4.5" cy="6" r="1.4"/><circle class="f" cx="4.5" cy="12" r="1.4"/><circle class="f" cx="4.5" cy="18" r="1.4"/>',
  rink:'<rect x="3" y="5" width="18" height="14" rx="6"/><path d="M12 5v14"/>', sort:'<path d="M7 5v14M3.8 15.8 7 19l3.2-3.2M13 6h7M13 12h5M13 18h3"/>',
  book:'<path d="M12 6.5C10 5 7 4.6 3.5 5v13.5c3.500-.4 6.500 0 8.500 1.500 2-1.500 5-1.900 8.500-1.500V5C17 4.600 14 5 12 6.500zM12 6.500V20"/>',
  qa:'<path d="M4 4.500h16v11.500h-8.500L7 20v-4H4z"/><path d="M10 8.700a2 2 0 1 1 2.800 1.800c-.6.3-.8.600-.8 1.100M12 13.400v.1"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M4 7.500l8 6 8-6"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.6v.3"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16"/>',
  tag:'<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H12l8 8-8 8-8-8z"/><circle cx="8.3" cy="8.3" r="1.2"/>',
  tune:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
  stop:'<rect class="f" x="6" y="6" width="12" height="12" rx="2.2"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${(P[n] || '').replace(/class="f"/g,'style="fill:currentColor;stroke:none"')}</svg>`;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = sec => {
  if (!isFinite(sec) || sec < 0) sec = 0;
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
};
const fill = el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%');
const clock = d => `${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|weba|wma|aiff?)$/i;
const jaSort = (a, b) => a.localeCompare(b, 'ja', {numeric: true});
const secTxt = g => t('secN', {n: Number.isInteger(g) ? g : g.toFixed(1)});


/* ========== 異常の記録(診断用。曲名や人名は書かない) ========== */

const scrub = x => String(x ?? '').replace(/[^\s"'\\/]+\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm|mp4|wma|aiff?)/gi, '[file]').slice(0, 160);
function logErr(area, err, info) {
  try {
    const a = readLog();
    a.push({t: new Date().toISOString(), a: area, m: scrub(err?.name ? err.name + ': ' + (err.message || '') : err), i: info ? scrub(info) : undefined, v: VERSION});
    LS.set('log', JSON.stringify(a.slice(-100)));
  } catch {}
}
const readLog = () => { try { return JSON.parse(LS.get('log') || '[]'); } catch { return []; } };
let errToastAt = 0;
const errToast = msg => { if (Date.now() - errToastAt > 4000) { errToastAt = Date.now(); toast(msg, 3500); } };
addEventListener('error', e => { logErr('app', e.error || e.message); });
addEventListener('unhandledrejection', e => { logErr('app', e.reason); if (e.reason?.name !== 'QuotaExceededError') errToast(t('err.generic')); });
// 練習中の操作の履歴(端末の中だけに残る)
let opsLog = []; try { opsLog = JSON.parse(LS.get('ops') || '[]'); } catch {}
function logOp(text) {
  opsLog.push({t: Date.now(), x: String(text).slice(0, 120)}); if (opsLog.length > 60) opsLog.shift();
  LS.set('ops', JSON.stringify(opsLog));
  if (typeof renderOps === 'function') renderOps();
}


/* ========== 保存(IndexedDB) ========== */
// DB_VER=入れ物の版、SCHEMA=中身の形の版。形を変えるときは SCHEMA を上げて migrate() に手順を足す
let db;
// 曲・スケーター・プレイリストは、同じ端末の「おとばこ」と同じ入れ物を使う。形は必ず「おとばこ」に合わせること。
// 「おとばこ」が無い端末では、αが同じ形の入れ物を自分で作るので、αだけでも動く
const DB_NAME = 'otobako', DB_VER = 3, SCHEMA = 4;
const STORES = {tracks: 'id', files: 'id', playlists: 'id', skaters: 'id', kv: null};
const openDB = ver => new Promise((res, rej) => {
  const r = ver === 0 ? indexedDB.open(DB_NAME) : indexedDB.open(DB_NAME, DB_VER);
  r.onupgradeneeded = () => {
    const d = r.result;
    for (const [n, k] of Object.entries(STORES)) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, k ? {keyPath: k} : undefined);
  };
  r.onsuccess = () => { const d = r.result; d.onclose = () => { db = null; }; d.onversionchange = () => { d.close(); db = null; }; res(d); };
  // 「おとばこ」が先に新しい版へ上がっていたら、版を下げずにそのまま開く
  r.onerror = () => r.error?.name === 'VersionError' && ver !== 0 ? openDB(0).then(res, rej) : rej(r.error);
  r.onblocked = () => toast(t('db.blocked'), 5000);
});
const run = (store, mode, fn) => new Promise((res, rej) => {
  const tr = db.transaction(store, mode);
  const out = fn(tr.objectStore(store));
  tr.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
  tr.onerror = e => rej(tr.error || e.target?.error || new Error('write'));
  tr.onabort = () => rej(tr.error || new Error('abort'));
});
// 複数の入れ物をまとめて1回で書く(途中で失敗したら全部なかったことになる)
const runMulti = (stores, mode, fn) => new Promise((res, rej) => {
  const tr = db.transaction(stores, mode);
  let out;
  try { out = fn(...stores.map(n => tr.objectStore(n))); } catch (e) { try { tr.abort(); } catch {} rej(e); return; }
  tr.oncomplete = () => res(out instanceof IDBRequest ? out.result : out);
  tr.onerror = e => rej(tr.error || e.target?.error || new Error('write'));
  tr.onabort = () => rej(tr.error || new Error('abort'));
});
// 人に見せる失敗の理由
const errText = e => e?.name === 'QuotaExceededError' ? t('imp.quota') : /Blob\/File data/.test(e?.message || '') ? t('a.noBlob') : e?.message || String(e ?? '?');
function dbFail(e) { logErr('save', e); if (e?.name === 'QuotaExceededError') errToast(t('saveFail')); }
async function tx(store, mode, fn) {
  for (let a = 0; ; a++) {
    try { if (!db) db = await openDB(); return await run(store, mode, fn); }
    catch (e) { if (a >= 2 || e?.name === 'QuotaExceededError') { dbFail(e); throw e; } db = null; await new Promise(r => setTimeout(r, 200)); }
  }
}
async function txm(stores, mode, fn) {
  for (let a = 0; ; a++) {
    try { if (!db) db = await openDB(); return await runMulti(stores, mode, fn); }
    catch (e) { if (a >= 2 || e?.name === 'QuotaExceededError') { dbFail(e); throw e; } db = null; await new Promise(r => setTimeout(r, 200)); }
  }
}
const getAll = s => tx(s, 'readonly', st => st.getAll());
const put = (s, v, k) => tx(s, 'readwrite', st => { st.put(v, k); });
const del = (s, k) => tx(s, 'readwrite', st => { st.delete(k); });
const getOne = (s, k) => tx(s, 'readonly', st => st.get(k));

/* 分類(1曲が複数の分類に入れる。どれにも入っていない曲は「未分類」) */
const UNC = '__uncat__';
const UNCAT_WORDS = new Set(['未分類', 'Uncategorized', '미분류', '未分类']);
const catsOf = x => x.cats && x.cats.length ? x.cats : [UNC];
const catLabel = c => c === UNC ? t('uncat') : c;
const catText = x => x.cats && x.cats.length ? x.cats.join('・') : t('uncat');
function normTrack(x) {
  if (!Array.isArray(x.cats)) { const c = typeof x.cat === 'string' ? x.cat.trim() : ''; x.cats = c ? [c] : []; }
  x.cats = [...new Set(x.cats.map(v => String(v).trim()).filter(v => v && !UNCAT_WORDS.has(v)))];
  delete x.cat;
  return x;
}
// 古い形のデータを新しい形へ(何度実行しても同じ結果。変えるものはまとめて1回で書く)
async function migrate() {
  const changed = tracks.filter(x => !Array.isArray(x.cats) || 'cat' in x);
  if (changed.length) {
    const next = changed.map(x => normTrack({...x}));
    await txm(['tracks'], 'readwrite', ts => { next.forEach(x => ts.put(x)); });
    next.forEach((n, i) => Object.assign(changed[i], n)); changed.forEach(x => { delete x.cat; });
    logErr('db', 'migrated tracks', String(changed.length));
  }
  if (((await getOne('kv', 'schema')) || 0) < SCHEMA) await put('kv', SCHEMA, 'schema');
}
// データのつじつまの検査(音声の中身は読まないので速い)
async function checkIntegrity() {
  const [fk, trs, sks, pl] = await Promise.all([tx('files', 'readonly', st => st.getAllKeys()), getAll('tracks'), getAll('skaters'), getAll('playlists')]);
  const fset = new Set(fk), tset = new Set(trs.map(x => x.id)), sset = new Set(sks.map(x => x.id));
  const r = {tracks: trs.length, files: fk.length, skaters: sks.length, playlists: pl.length,
    noFile: trs.filter(x => !fset.has(x.id)).map(x => x.id), orphan: fk.filter(k => !tset.has(k)), badSkRef: 0, badPlRef: 0};
  for (const s of sks) for (const id of [...(s.songs || []), s.fp, s.sp].filter(Boolean)) if (!tset.has(id)) r.badSkRef++;
  for (const p of pl) for (const e of p.ids || []) if (typeof e === 'string' && e.startsWith('s:') ? !sset.has(e.slice(2)) : !tset.has(e)) r.badPlRef++;
  r.ok = !r.noFile.length && !r.orphan.length && !r.badSkRef && !r.badPlRef;
  return r;
}
async function repairData() {
  const [trs, sks, pl, fk] = await Promise.all([getAll('tracks'), getAll('skaters'), getAll('playlists'), tx('files', 'readonly', st => st.getAllKeys())]);
  const tset = new Set(trs.map(x => x.id)), sset = new Set(sks.map(x => x.id));
  const fixSk = [], fixPl = [], orphans = fk.filter(k => !tset.has(k));
  for (const s of sks) {
    const songs = (s.songs || []).filter(id => tset.has(id)), fp = tset.has(s.fp) ? s.fp : null, sp = tset.has(s.sp) ? s.sp : null;
    if (songs.length !== (s.songs || []).length || fp !== s.fp || sp !== s.sp) fixSk.push({...s, songs, fp, sp});
  }
  for (const p of pl) {
    const ids = (p.ids || []).filter(e => typeof e === 'string' && e.startsWith('s:') ? sset.has(e.slice(2)) : tset.has(e));
    if (ids.length !== (p.ids || []).length) fixPl.push({...p, ids});
  }
  await txm(['files', 'skaters', 'playlists'], 'readwrite', (fs, ss, ps) => { orphans.forEach(k => fs.delete(k)); fixSk.forEach(x => ss.put(x)); fixPl.forEach(x => ps.put(x)); });
  for (const f of fixSk) Object.assign(skById(f.id) || {}, f);
  for (const f of fixPl) { const p = pls.find(x => x.id === f.id); if (p) p.ids = f.ids; }
  logErr('db', 'repaired', `${orphans.length}/${fixSk.length}/${fixPl.length}`);
  return {orphans: orphans.length, sk: fixSk.length, pl: fixPl.length};
}
async function storageLevel() {
  try { const e = await navigator.storage.estimate(); const free = e.quota - e.usage; return {usage: e.usage, quota: e.quota, free, low: free < Math.max(200e6, e.quota * 0.05)}; } catch { return null; }
}
// 音声の中身を表す指紋(同じ曲かどうかを内容で見分ける)
async function hashBlob(b) {
  try {
    if (self.crypto?.subtle) {
      const d = await crypto.subtle.digest('SHA-256', await b.arrayBuffer());
      return [...new Uint8Array(d)].map(x => x.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  let h = 2166136261 >>> 0; const n = b.size, pick = [0, Math.max(0, (n >> 1) - 32768), Math.max(0, n - 65536)];
  for (const o of pick) { const u = new Uint8Array(await b.slice(o, o + 65536).arrayBuffer()); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0; }
  return 'f:' + n + ':' + h.toString(16);
}

/* ========== 状態 ========== */
let tracks = [];   // {id,title,file,cats:[分類...],dur,size,added,hash, silChecked,silH,silT,silDec, gainDb}
let skaters = [];  // {id,name,club,songs:[trackId],fp,sp}
let pls = [];      // {id,name,ids:[trackId | 's:'+skaterId],prog,round,cycle}
let curPl = null;
const sel = new Set(), skSel = new Set(), plSelSet = new Set(); let pickMode = false; // 選択中の曲・スケーター・順番(番号)と、順番を選ぶモード
let collapsed = new Set();
let queue = [], qi = -1, ctx = null;
let shuffle = false, repeat = 0, order = [];
let gap = 1, gapT = null, gapEnd = 0, limit = 0, volume = 0.9;
const LIMITS = [0, 15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300];
const SIL_H = 1.0, SIL_T = 2.0;
let curUrl = null, libView = 'songs';
const au = $('au');
const byId = id => tracks.find(x => x.id === id);
const skById = id => skaters.find(s => s.id === id);
const curP = () => pls.find(p => p.id === curPl);
const isSk = e => typeof e === 'string' && e.startsWith('s:');
const cycleEnd = p => p ? (p.cycle && p.cycle < p.ids.length ? p.cycle : p.ids.length) : queue.length;
const ctxPl = () => ctx?.type === 'pl' ? ctx.id : null;

/* 曲の長さ(無音カット・時間で次へを反映) */
const silFound = tr => tr && tr.silChecked && ((tr.silH || 0) >= SIL_H || (tr.silT || 0) >= SIL_T);
const trS = tr => tr && tr.silDec === 'cut' && (tr.silH || 0) >= SIL_H ? tr.silH : 0;
const trE = tr => tr && tr.silDec === 'cut' && (tr.silT || 0) >= SIL_T ? tr.silT : 0;
const tLen = tr => tr ? Math.max(0, (tr.dur || 0) - trS(tr) - trE(tr)) : 0;
const effDur = d => limit && d > limit ? limit : d;

function skPick(sk, prog) {
  if (!sk) return {tid: null, prog: null};
  const ok = id => id && byId(id) ? id : null;
  const fp = ok(sk.fp), sp = ok(sk.sp);
  if (prog === 'SP' && sp) return {tid: sp, prog: 'SP'};
  if (fp) return {tid: fp, prog: 'FP'};
  if (sp) return {tid: sp, prog: 'SP'};
  return {tid: null, prog: null};
}
function progOf(plId) { return (pls.find(p => p.id === plId)?.prog) || 'FP'; }
function resolve(e, plId, prog) {
  if (isSk(e)) return skPick(skById(e.slice(2)), prog || progOf(plId)).tid;
  return byId(e) ? e : null;
}
// nowPg:いま読み込んでいる曲が FP か SP か。巡の途中で切り替えても、流れている曲の表示がずれないように別に覚える
let nowPg = null;
const nowTid = () => qi >= 0 ? resolve(queue[qi], ctxPl(), nowPg) : null;

/* ========== 音の通り道(音量・フェード・イコライザー) ========== */
let actx = null, gTrack = null, gFade = null, eqN = [], gDry = null, gOs = null, osN = null, ana = null, osHold = false;
const EQF = [[60, 'lowshelf'], [250, 'peaking'], [1000, 'peaking'], [4000, 'peaking'], [12000, 'highshelf']];
function initAudio() {
  if (actx || !window.AudioContext) return;
  try {
    actx = new AudioContext({latencyHint: 0.06}); // 少し多めにためて、非力な端末でも音が途切れないようにする
    const src = actx.createMediaElementSource(au);
    gTrack = actx.createGain(); gFade = actx.createGain();
    eqN = EQF.map(([f, type]) => { const b = actx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (type === 'peaking') b.Q.value = 0.9; return b; });
    let n = src.connect(gTrack);
    for (const b of eqN) n = n.connect(b);
    // 元の音(＋イコライザー)と OTOBAKOsound の2つの道を作り、切り替えは短く重ねて「プツッ」を防ぐ
    gDry = actx.createGain(); gOs = actx.createGain(); gOs.gain.value = 0; ana = actx.createAnalyser(); ana.fftSize = 8192; ana.smoothingTimeConstant = 0;
    n.connect(gDry).connect(gFade); gOs.connect(gFade); gFade.connect(ana).connect(actx.destination);
    const last = n; buildOS(actx, S.osMd, S.osLv).then(o => { osN = o; last.connect(o.inp); o.out.connect(gOs); applyEq(); }).catch(e => logErr('play', e, 'sound'));
    applyEq(); applyTrackGain(); applyFadeVal();
  } catch { actx = null; gTrack = gFade = gDry = gOs = ana = null; eqN = []; }
}
const master = () => volume;
function applyEq() {
  if (!actx) return; const mode = osHold ? 'off' : S.snd, now = actx.currentTime, on = !!osN && (mode === 'os' || mode === 'eq' && osN.live);
  // 「自分で調整」も仕上げの頭おさえだけは通し、上げすぎによる音割れを防ぐ。「そのまま」は何も通さない
  eqN.forEach((b, i) => b.gain.setTargetAtTime(mode === 'eq' ? S.eq[i] : 0, now, 0.02));
  if (on) osN.set(mode === 'os' ? S.osMd : 'flat', mode === 'os' ? S.osLv : 'mid'); gDry.gain.setTargetAtTime(on ? 0 : 1, now, 0.015); gOs.gain.setTargetAtTime(on ? 1 : 0, now, 0.015);
}
const dbToG = db => Math.pow(10, db / 20);
function applyTrackGain() {
  const g = S.trackVol ? dbToG(byId(nowTid())?.gainDb || 0) : 1;
  if (gTrack) gTrack.gain.value = g;
}
let fadeVal = 1, fadeTimer = null, fadingOut = false;
function applyFadeVal() {
  if (gFade) { gFade.gain.cancelScheduledValues(0); gFade.gain.value = fadeVal; au.volume = master(); }
  else au.volume = Math.max(0, Math.min(1, master() * fadeVal));
}
function ramp(to, sec, done) {
  clearTimeout(fadeTimer); clearInterval(fadeTimer);
  if (gFade && actx) {
    const p = gFade.gain, now = actx.currentTime;
    p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(to, now + sec);
    fadeVal = to;
    fadeTimer = setTimeout(() => { fadeTimer = null; done && done(); }, sec * 1000);
  } else {
    const from = fadeVal, t0 = performance.now(), ms = Math.max(1, sec * 1000);
    fadeTimer = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      fadeVal = from + (to - from) * k; au.volume = Math.max(0, Math.min(1, master() * fadeVal));
      if (k >= 1) { clearInterval(fadeTimer); fadeTimer = null; done && done(); }
    }, 30);
  }
}
let fadeCb = null;
function fadeOutThen(cb) {
  if (fadingOut) { clearTimeout(fadeTimer); clearInterval(fadeTimer); fadingOut = false; fadeCb = null; cb(); return; }
  if (!S.fadeOut || au.paused || !curUrl) { cb(); return; }
  fadingOut = true; fadeCb = cb;
  ramp(0, S.fadeOutSec, () => { fadingOut = false; const f = fadeCb; fadeCb = null; f && f(); });
}
// フェード中に曲が自然に終わったら、頼まれていた操作をすぐ行う
function flushFade() {
  if (!fadingOut) return false;
  clearTimeout(fadeTimer); clearInterval(fadeTimer); fadingOut = false;
  const f = fadeCb; fadeCb = null; f && f(); return true;
}
let pendingFadeIn = false;
function prepFadeIn() { if (S.fadeIn) { fadeVal = 0; applyFadeVal(); pendingFadeIn = true; } else { fadeVal = 1; applyFadeVal(); } }

/* ========== 取り込み ========== */
const getDuration = file => new Promise(res => {
  const a = new Audio(), u = URL.createObjectURL(file);
  let done = false;
  const fin = d => { if (done) return; done = true; URL.revokeObjectURL(u); a.src = ''; res(isFinite(d) ? d : 0); };
  a.preload = 'metadata';
  a.onloadedmetadata = () => {
    if (a.duration === Infinity) { a.currentTime = 1e7; a.ontimeupdate = () => fin(a.duration); }
    else fin(a.duration);
  };
  a.onerror = () => fin(0);
  setTimeout(() => fin(0), 15000);
  a.src = u;
});
let impQ = Promise.resolve(), impStop = false, impBox = null;
function impUI(n, m, name) {
  if (!impBox) {
    impBox = document.createElement('div'); impBox.className = 'cvbox'; impBox.id = 'impBox'; impBox.setAttribute('role', 'status');
    impBox.innerHTML = `<span class="cv-ic">${ic('add')}</span><div class="cv-m"><b class="cv-t"></b><span class="cv-s"></span><i class="cv-bar"><i></i></i></div><button class="ghost cv-x">${t('imp.stop')}</button>`;
    impBox.querySelector('.cv-x').onclick = () => { impStop = true; impBox.querySelector('.cv-x').disabled = true; };
    document.body.appendChild(impBox);
  }
  impBox.querySelector('.cv-t').textContent = t('imp.now', {n, m});
  impBox.querySelector('.cv-s').textContent = name ? t('quote', {x: name}) : '';
  impBox.querySelector('.cv-bar>i').style.width = Math.round(n / m * 100) + '%';
}
const impHide = () => { impBox?.remove(); impBox = null; };
// 取り込みは1つずつ順番に行う(同時に走らせない)。結果 {added:[id], skipped, failed:[{name,why}], warn:[{name,why}], cancelled}
function importFiles(list, opt = {}) {
  list = [...list]; // 入力欄を空にしても失われないよう、先に配列へ写す
  const job = impQ.then(() => importCore(list, opt));
  impQ = job.catch(() => {});
  return job;
}
let impBusy = 0;
async function importCore(list, opt) { impBusy++; try { return await importRun(list, opt); } finally { impBusy--; } }
async function importRun(list, opt) {
  const res = {added: [], skipped: 0, failed: [], warn: [], cancelled: false};
  if (guard()) return res;
  const files = [...list].filter(f => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name));
  const bk = !files.length && [...list].find(f => /\.otobako/i.test(f.name)); if (bk) { openSettings('backup'); bkRestore(bk); return res; }
  if (!files.length) { if (!opt.quiet) toast(t('noAudio')); return res; }
  impStop = false;
  const hashes = new Set(tracks.map(x => x.hash).filter(Boolean));
  const origs = tracks.filter(x => x.conv);
  let n = 0;
  for (const f of files) {
    if (impStop) { res.cancelled = true; break; }
    n++;
    if (!opt.quiet) impUI(n, files.length, f.name);
    try {
      if (!f.size) throw new Error(t('imp.empty'));
      const h = await hashBlob(f);
      // 古いデータは指紋が未計算なので、同じ大きさのものだけ中身を確かめる
      if (!hashes.has(h)) for (const x of tracks) if (!x.hash && x.size === f.size) {
        const xf = await getOne('files', x.id).catch(() => null);
        if (xf?.blob) { x.hash = await hashBlob(xf.blob); hashes.add(x.hash); await put('tracks', x); }
      }
      const wasConv = origs.some(x => x.conv.origHash ? x.conv.origHash === h : x.conv.orig === f.name && x.conv.origSize === f.size);
      if (hashes.has(h) || wasConv) {
        res.skipped++;
        // すでにある曲でも、行先の分類には入れておく
        if (opt.cat) { const ex = tracks.find(x => x.hash === h) || origs.find(x => x.conv.origHash === h || (x.conv.orig === f.name && x.conv.origSize === f.size)); if (ex && !catsOf(ex).includes(opt.cat)) { ex.cats = [...catsOf(ex), opt.cat]; await put('tracks', ex); } }
        continue;
      }
      const parts = (f.webkitRelativePath || '').split('/');
      const folder = parts.length > 1 ? parts[parts.length - 2] : '';
      const dur = await getDuration(f);
      const tr = normTrack({id: uid(), title: f.name.replace(/\.[^.]+$/, ''), file: f.name, cats: opt.cat ? [opt.cat] : folder ? [folder] : [], dur, size: f.size, added: Date.now(), hash: h});
      // 音声と曲の情報は、1回でいっしょに保存する
      await txm(['files', 'tracks'], 'readwrite', (fs, ts) => { fs.put({id: tr.id, blob: f}); ts.put(tr); });
      const back = await getOne('files', tr.id).catch(() => null);
      if (!back?.blob || back.blob.size !== f.size) {
        await txm(['files', 'tracks'], 'readwrite', (fs, ts) => { fs.delete(tr.id); ts.delete(tr.id); }).catch(() => {});
        throw new Error(t('imp.verify'));
      }
      tracks.push(tr); hashes.add(h); res.added.push(tr.id);
      if (tracks.some(x => x !== tr && x.file === f.name)) res.warn.push({name: f.name, why: t('imp.sameName')});
      else if (!dur && !CONV_EXT.test(f.name)) res.warn.push({name: f.name, why: t('imp.unreadable')});
    } catch (e) {
      logErr('save', e, 'import');
      res.failed.push({name: f.name, why: errText(e)});
      if (e?.name === 'QuotaExceededError') break;
    }
    if (n % 5 === 0) renderLib();
    await new Promise(r => setTimeout(r, 0));
  }
  impHide();
  sortTracks(); renderAll(); storage();
  if (res.added.length) logOp(t('op.import', {n: res.added.length}));
  if (opt.quiet) return res;
  toast((res.cancelled ? t('imp.cancelled') + ' ' : '') + t('imported', {n: res.added.length}) + (res.skipped ? t('importedSkip', {n: res.skipped}) : '') + (res.failed.length ? t('imp.failedN', {n: res.failed.length}) : ''), res.failed.length ? 5000 : 2200);
  if (res.failed.length) showImpReport(res);
  if (!res.failed.length && res.warn.length) setTimeout(() => toast(`${res.warn[0].name}: ${res.warn[0].why}${res.warn.length > 1 ? ` (+${res.warn.length - 1})` : ''}`, 5000), 2300);
  storageLevel().then(l => { if (l?.low) toast(t('store.low'), 6000); });
  scanSilence();
  if (res.added.length) setTimeout(() => afterImport(res.added), 300);
  return res;
}
function showImpReport(res) {
  const li = a => a.map(f => `<li><b>${esc(f.name)}</b><span class="muted"> — ${esc(f.why)}</span></li>`).join('');
  openSheet(t('imp.report'), `<p>${t('imp.summary', {a: res.added.length, b: res.skipped, c: res.failed.length})}</p>`
    + (res.failed.length ? `<h4>${t('imp.failedH')}</h4><ul class="sheet-ul">${li(res.failed)}</ul>` : '')
    + (res.warn.length ? `<h4>${t('imp.warnH')}</h4><ul class="sheet-ul">${li(res.warn)}</ul>` : ''));
}
// まだ指紋のない曲に、すいているときに少しずつ指紋をつける
let hashing = false;
async function hashBackfill() {
  if (hashing) return; hashing = true;
  try {
    for (const tr of tracks.filter(x => !x.hash)) {
      while (isPlaying() || pracOn) await new Promise(r => setTimeout(r, 5000));
      const f = await getOne('files', tr.id).catch(() => null);
      if (f?.blob) { tr.hash = await hashBlob(f.blob); await put('tracks', tr).catch(() => {}); }
      await new Promise(r => setTimeout(r, 150));
    }
  } finally { hashing = false; }
}

// 受け取った曲を1曲ずつ順番に取り込み、最後にまとめて知らせる
function receiveSink(cat) {
  const tot = {added: [], skipped: 0, failed: [], warn: []}; let q = Promise.resolve();
  return {
    onFile: f => { q = q.then(() => importFiles([f], {quiet: true, cat})).then(r => { tot.added.push(...r.added); tot.skipped += r.skipped; tot.failed.push(...r.failed); tot.warn.push(...r.warn); }).catch(e => { tot.failed.push({name: f.name, why: String(e?.message || e)}); }); return q; },
    onDone: () => { q.then(() => {
      if (!tot.added.length && !tot.failed.length && !tot.skipped) return;
      toast(t('link.done', {n: tot.added.length}) + (tot.skipped ? t('importedSkip', {n: tot.skipped}) : '') + (tot.failed.length ? t('imp.failedN', {n: tot.failed.length}) : '') + (cat ? t('link.toDest', {c: cat}) : ''), 4500);
      logOp(t('op.import', {n: tot.added.length}));
      if (tot.failed.length) showImpReport(tot);
      scanSilence(); if (tot.added.length) setTimeout(() => afterImport(tot.added), 600);
    }); }
  };
}

/* ========== 並び替え(50音順・スマート) ========== */
const COLL = new Intl.Collator('ja', {numeric: true});
const COLL_B = new Intl.Collator('ja', {sensitivity: 'base'});
const sNorm = x => String(x || '').normalize('NFKC').trim();
const sLead = /^[\s\p{P}\p{S}]+/u;
// 文字列の比較。スマートOFF=頭文字だけ(同じ頭文字は追加順)、ON=頭文字が同じなら違いが出るところまで見る
function kanaCmp(a, b) {
  a = sNorm(a); b = sNorm(b);
  if (S.smartSort) {
    const x = a.replace(sLead, '') || a, y = b.replace(sLead, '') || b;
    return COLL.compare(x, y) || COLL.compare(a, b);
  }
  return COLL_B.compare([...a][0] || '', [...b][0] || '');
}
// 並び順(昇順・降順・追加順)を反映した比較。x,y は {text, id}
function ordCmp(x, y) {
  const byId = x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
  if (S.sortDir === 'added') return byId;
  const k = kanaCmp(x.text, y.text);
  return k ? (S.sortDir === 'desc' ? -k : k) : byId;
}
const trKey = x => ({text: x.title, id: x.id});
const skKey = x => ({text: x.yomi || x.name, id: x.id});
const catKey = c => ({text: catLabel(c), id: catFirstId[c] || ''});
let catFirstId = {};
const catCmp = (a, b) => a === b ? 0 : a === UNC ? 1 : b === UNC ? -1 : ordCmp(catKey(a), catKey(b));
const sortTracks = () => {
  catFirstId = {};
  for (const x of tracks) for (const c of catsOf(x)) if (!catFirstId[c] || x.id < catFirstId[c]) catFirstId[c] = x.id;
  const prim = new Map(tracks.map(x => [x, catsOf(x).slice().sort(catCmp)[0]]));
  tracks.sort((a, b) => catCmp(prim.get(a), prim.get(b)) || ordCmp(trKey(a), trKey(b)));
};
const sortSk = () => skaters.sort((a, b) => ordCmp(skKey(a), skKey(b)));

/* ========== 無音の検出 ========== */
let scanning = false, libSoonT = null;
const renderLibSoon = () => { clearTimeout(libSoonT); libSoonT = setTimeout(() => { renderLib(); renderPl(); }, 300); };
function measureSilence(ab) {
  const th = 0.004, sr = ab.sampleRate, n = ab.length;
  const chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
  let first = n, last = -1;
  a: for (let i = 0; i < n; i += 4) for (const d of chs) if (Math.abs(d[i]) > th) { first = i; break a; }
  b: for (let i = n - 1; i >= 0; i -= 4) for (const d of chs) if (Math.abs(d[i]) > th) { last = i; break b; }
  if (last < 0) return {h: 0, e: 0};
  return {h: Math.max(0, first / sr - 0.05), e: Math.max(0, (n - 1 - last) / sr - 0.05)};
}
async function scanSilence(force) {
  if (scanning || !S.silence || !window.OfflineAudioContext) return;
  scanning = true; updScanInfo();
  try {
    for (const tr of tracks.filter(x => force || !x.silChecked)) {
      if (!S.silence) break;
      const f = await getOne('files', tr.id).catch(() => null);
      if (f) {
        try {
          const oc = new OfflineAudioContext(1, 1, 22050);
          const ab = await oc.decodeAudioData(await f.blob.arrayBuffer());
          const r = measureSilence(ab); tr.silH = Math.round(r.h * 10) / 10; tr.silT = Math.round(r.e * 10) / 10; if (!wvM[tr.id]) saveWave(tr.id, f.blob.size, ab);
        } catch { tr.silH = 0; tr.silT = 0; }
      }
      tr.silChecked = true; await put('tracks', tr).catch(() => {});
      if (silFound(tr)) renderLibSoon();
      updScanInfo();
      await new Promise(r => setTimeout(r, 30));
    }
  } finally { scanning = false; updScanInfo(); }
}
function updScanInfo() { // 設定画面に出す
  const el = document.getElementById('scanInfo'); if (!el) return;
  const left = tracks.filter(x => !x.silChecked).length, found = tracks.filter(x => silFound(x)).length;
  el.textContent = (scanning ? t('scanRunning', {n: left}) + ' ' : '') + t('scanFound', {n: found});
}


/* ========== 曲の波形(シークバー用)==========
   1曲を 240 に分け、それぞれの大きさを1文字(0〜63)で覚える。この端末のαだけが持ち、「おとばこ」と共通のデータには書かない */
const WVN = 240, WVC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; let wvM = {}; try { wvM = JSON.parse(LS.get('wv') || '{}') || {}; } catch {}
const waveOf = id => { const v = id && wvM[id]?.[1]; return v ? Array.from(v, c => WVC.indexOf(c) / 63) : null; };
function saveWave(id, size, ab) {
  const n = ab.length, L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, v = []; let mx = 0;
  for (let k = 0; k < WVN; k++) { const a = Math.floor(k * n / WVN), b = Math.floor((k + 1) * n / WVN), st = Math.max(1, Math.floor((b - a) / 3000)); let e = 0, p = 0, c = 0; for (let i = a; i < b; i += st) { const x = Math.max(Math.abs(L[i]), Math.abs(R[i])); e += x * x; if (x > p) p = x; c++; } v[k] = 0.72 * Math.sqrt(e / (c || 1)) * 1.6 + 0.28 * p; mx = Math.max(mx, v[k]); }
  const live = new Set(tracks.map(x => x.id)); for (const k in wvM) if (!live.has(k)) delete wvM[k];
  wvM[id] = [size, v.map(x => WVC[Math.round(Math.pow(x / (mx || 1), 0.85) * 63)]).join('')]; LS.set('wv', JSON.stringify(wvM));
}
let wvT = null, wvBusy = false;
function wantWave(id, blob) { // 再生のじゃまをしないよう、少し待ってから、1曲ずつ調べる
  clearTimeout(wvT); window.uiWave?.(); if (!id || !window.OfflineAudioContext || wvM[id]?.[0] === blob.size || blob.size > 9e7) return;
  wvT = setTimeout(async () => {
    if (wvBusy) return wantWave(id, blob); if ((au.duration || 0) > 2400) return; wvBusy = true;
    try { const ab = await blob.arrayBuffer(); let d; try { d = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(ab.slice(0)); } catch { d = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(ab); } saveWave(id, blob.size, d); } catch {} // 調べられない曲は、ふつうの線のまま
    wvBusy = false; window.uiWave?.();
  }, 900);
}

/* ========== お休み(今日だけ、順番に残したまま飛ばす)==========
   「おとばこ」と共通のデータには書かず、この端末のαだけが覚える。日付が変わると自動で戻る */
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
let restD = null; try { restD = JSON.parse(LS.get('rest') || 'null'); } catch {}
const restSet = id => restD?.d === dayKey() ? restD.m[id] || [] : [];
const isRest = (id, e) => restSet(id).includes(e);
function setRest(id, ents, on) {
  if (restD?.d !== dayKey()) restD = {d: dayKey(), m: {}};
  const s = new Set(restD.m[id] || []); ents.forEach(e => on ? s.add(e) : s.delete(e)); restD.m[id] = [...s]; LS.set('rest', JSON.stringify(restD));
  if (shuffle && ctx?.type === 'pl' && ctx.id === id) makeOrder();
}
// i から先で、お休みでない最初の場所(無ければ -1)
function openIdx(ids, id, i, end = ids.length, step = 1) { const r = restSet(id); for (; step > 0 ? i < end : i >= 0; i += step) if (!r.includes(ids[i])) return i; return -1; }
const firstIdx = p => Math.max(0, openIdx(p.ids, p.id, 0, cycleEnd(p)));

/* ========== 再生 ========== */
function makeOrder() {
  const lim = ctx?.type === 'pl' ? cycleEnd(pls.find(x => x.id === ctx.id)) : queue.length;
  order = queue.map((_, i) => i).filter(i => i !== qi && i < lim && !(ctx?.type === 'pl' && isRest(ctx.id, queue[i])));
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
}
function startQueue(ids, i, c) {
  cancelGap();
  queue = ids; ctx = c; if (shuffle) { qi = i; makeOrder(); }
  playAt(i < 0 ? 0 : i);
}
const isPlaying = () => !au.paused && !!curUrl;
function userStart(ids, i, c) { if (isPlaying()) fadeOutThen(() => startQueue(ids, i, c)); else { cdArm = Date.now(); startQueue(ids, i, c); } }

// 順番を入れ替えたあと、いま流している場所を見失わないようにする。map: 新しい位置 → 元の位置(-1 は新しく入れたもの)
function remapQueue(p, map) {
  if (ctx?.type !== 'pl' || ctx.id !== p.id) return;
  queue = p.ids.slice();
  const k = map.indexOf(qi); if (qi >= 0 && k >= 0) qi = k;
  if (shuffle) makeOrder();
  put('kv', {queue, qi, ctx}, 'last').catch(() => {});
}
// 曲やスケーターを消したあとの後始末。いまの曲が無くなったら止めて、近くの曲を用意しておく
function pruneQueue() {
  const cur = queue[qi], alive = e => isSk(e) ? !!skById(e.slice(2)) : !!byId(e);
  const gone = qi >= 0 && !alive(cur);
  if (ctx?.type === 'pl') { const p = pls.find(x => x.id === ctx.id); if (!p) ctx = null; }
  const before = queue.slice(0, Math.max(0, qi)).filter(alive).length;
  queue = queue.filter(alive);
  if (gone) {
    wantPlay = false; cancelGap(); try { au.pause(); } catch {}
    if (!queue.length) { qi = -1; clearSrc(); updateNp(); }
    else playAt(Math.min(before, queue.length - 1), false);
  } else if (qi >= 0) qi = before;
  if (shuffle) makeOrder();
}
function clearSrc() { if (curUrl) { URL.revokeObjectURL(curUrl); curUrl = null; } au.removeAttribute('src'); au.load(); }
let loadSeq = 0, wantPlay = false, lastPos = 0, recov = 0, fails = 0, endFired = false, limitHit = false;
let busyHold = false, cdT = null, cdArm = 0, cdLeft = 0, pwShown = false, pwT = null;
function setSrc(blob, pos, autoplay) {
  wantWave(nowTid(), blob);
  clearTimeout(fadeTimer); clearInterval(fadeTimer); fadingOut = false; fadeCb = null;
  endFired = false; limitHit = false;
  const old = curUrl;
  curUrl = URL.createObjectURL(blob);
  au.src = curUrl;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
  const tr = byId(nowTid()), start = Math.max(pos || 0, trS(tr));
  if (start > 0) au.addEventListener('loadedmetadata', () => { try { au.currentTime = start; } catch {} }, {once: true});
  applyTrackGain();
  wantPlay = autoplay;
  if (autoplay) playSafe(); else { fadeVal = 1; applyFadeVal(); }
}
function playSafe() {
  initAudio(); actx?.resume?.().catch(() => {});
  wantPlay = true; prepFadeIn();
  au.play().catch(e => { if (e.name === 'NotAllowedError') { wantPlay = false; if (Date.now() - schFired < 15000) showPlayWarn(t('a.schBlocked')); else toast(t('pressPlay')); } else if (e.name !== 'AbortError') logErr('play', e); });
}
function skipBad() {
  logErr('play', 'skip', String(fails + 1));
  if (++fails >= queue.length) { fails = 0; wantPlay = false; au.pause(); toast(t('nothingPlayable')); return; }
  next(false);
}
async function recover(msg) {
  const tid = nowTid(), tr = byId(tid); if (!tr) return;
  if (++recov > 2) { toast(t('cantPlaySkip', {s: tr.title})); skipBad(); return; }
  const seq = loadSeq;
  const f = await getOne('files', tr.id).catch(() => null);
  if (seq !== loadSeq) return;
  if (!f) { toast(t('noDataSkip', {s: tr.title})); skipBad(); return; }
  setSrc(f.blob, lastPos, wantPlay);
  if (msg) toast(msg);
}
au.onerror = () => {
  if (!curUrl || !au.error) return;
  logErr('play', 'media error ' + au.error.code);
  if (au.error.code === 4 && lastPos === 0) { toast(t('badFormat', {s: byId(nowTid())?.title || ''})); skipBad(); return; }
  recover(t('recovered'));
};
au.onplaying = () => { fails = 0; hidePlayWarn(); if (pendingFadeIn) { pendingFadeIn = false; ramp(1, S.fadeInSec); } };
let lastT = -1, stuck = 0;
setInterval(() => {
  if (wantPlay && !au.paused && !au.ended && curUrl) {
    if (au.currentTime === lastT) { if (++stuck >= 6) { stuck = 0; recover(t('stuckRecovered')); } }
    else stuck = 0;
    lastT = au.currentTime;
  } else stuck = 0;
}, 1000);
/* 読み上げ(試験版) */
function speakName(s, prog) {
  return new Promise(res => {
    if (!('speechSynthesis' in window)) return res();
    let done = false; const fin = () => { if (!done) { done = true; res(); } };
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t(prog === 'SP' ? 'sayShort' : 'sayFree', {n: s.name}));
      u.lang = {ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zht: 'zh-TW', zhs: 'zh-CN'}[L]; u.rate = 0.95;
      const vs = speechSynthesis.getVoices(), v = vs.find(x => x.lang === u.lang) || vs.find(x => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2)));
      if (v) u.voice = v;
      u.onend = fin; u.onerror = fin;
      speechSynthesis.speak(u);
      setTimeout(fin, 7000);
    } catch { fin(); }
  });
}
async function playAt(i, autoplay = true, pg = null) {
  if (i < 0 || i >= queue.length) return;
  cancelGap(); cancelCd(true);
  qi = i; lastPos = 0; recov = 0; nowPg = pg || progOf(ctxPl()); if (isSk(queue[i])) nowPg = skPick(skById(queue[i].slice(2)), nowPg).prog || nowPg; // 実際に流すほうを覚える
  const seq = ++loadSeq;
  const e = queue[i], tid = resolve(e, ctxPl(), nowPg), tr = byId(tid);
  if (!tr) {
    const s = isSk(e) ? skById(e.slice(2)) : null;
    toast(s ? t('skNoSongSkip', {n: s.name}) : t('songMissingSkip'));
    updateNp(); skipBad(); return;
  }
  if (needsConv(tr)) { toast(t('cv.cantPlay', {s: tr.title, k: convExt(tr)}), 4500); updateNp(); skipBad(); return; }
  const f = await getOne('files', tr.id).catch(() => null);
  if (seq !== loadSeq) return;
  if (!f) { toast(t('noDataSkip', {s: tr.title})); skipBad(); return; }
  const sk = isSk(e) ? skById(e.slice(2)) : null;
  const say = autoplay && S.speak && sk;
  const arm = autoplay && S.cdOn && cdArm && Date.now() - cdArm < 4000; cdArm = 0;
  const speakThenPlay = () => { busyHold = true; speakName(sk, skPick(sk, nowPg).prog).then(() => { busyHold = false; if (seq === loadSeq && wantPlay) playSafe(); }); };
  if (arm) { setSrc(f.blob, 0, false); startCountdown(() => { if (seq !== loadSeq) return; if (say) speakThenPlay(); else playSafe(); }); }
  else { setSrc(f.blob, 0, autoplay && !say); if (say) { wantPlay = true; speakThenPlay(); } }
  updateNp();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({title: sk ? `${sk.name}(${skPick(sk, nowPg).prog})` : tr.title, artist: sk ? tr.title : catText(tr), album: t('appName')});
  }
  put('kv', {queue, qi, ctx}, 'last').catch(() => {});
  renderLib(); renderPl(); renderSk();
}
async function next(auto, play = true) {
  cancelGap();
  if (schWait && schGo()) return; // 「いまの曲が終わってから」の予約
  if (!queue.length) return;
  if (qi < 0) { playAt(0, play); return; }
  if (auto && repeat === 2) { try { au.currentTime = trS(byId(nowTid())); } catch {} endFired = false; limitHit = false; if (play) playSafe(); return; }
  const p = ctx?.type === 'pl' ? pls.find(x => x.id === ctx.id) : null;
  if (shuffle) {
    while (order.length && order[0] >= cycleEnd(p)) order.shift();
    if (!order.length) {
      if (p) await nextRound(p);
      if (repeat !== 1 && auto) { stopEnd(); return; }
      makeOrder();
    }
    playAt(order.shift(), play); return;
  }
  const end = p && qi < cycleEnd(p) ? cycleEnd(p) : queue.length, k = p ? openIdx(queue, p.id, qi + 1, end) : qi + 1 < end ? qi + 1 : -1;
  if (k >= 0) { playAt(k, play); return; }
  if (p && openIdx(queue, p.id, 0, cycleEnd(p)) < 0) { fails = 0; wantPlay = false; au.pause(); toast(t('a.allRest'), 4000); return; }
  if (p) await nextRound(p);
  if (repeat === 1 || !auto) playAt(p ? firstIdx(p) : 0, play);
  else stopEnd();
}
function prev() {
  cancelGap();
  if (!queue.length) return;
  const tr = byId(nowTid());
  if (au.currentTime > trS(tr) + 3) {
    au.currentTime = trS(tr); endFired = false; limitHit = false;
    if (!au.paused) { prepFadeIn(); if (pendingFadeIn) { pendingFadeIn = false; ramp(1, S.fadeInSec); } }
    else { fadeVal = 1; applyFadeVal(); }
    return;
  }
  const pid = ctxPl(), k = pid ? openIdx(queue, pid, qi - 1, 0, -1) : qi - 1;
  playAt(k >= 0 ? k : pid ? Math.max(0, openIdx(queue, pid, queue.length - 1, 0, -1)) : queue.length - 1, !au.paused || wantPlay);
}
const goNext = () => { logOp(t('op.next')); if (isPlaying()) fadeOutThen(() => next(false)); else next(false); };
const goPrev = () => { logOp(t('op.prev')); if (isPlaying()) fadeOutThen(prev); else prev(); };
// もう1回:いまの曲を頭から。曲間のあいだに押したら、終わったばかりの人をもう一度
function goAgain() {
  if (qi < 0 || !queue.length) { toggle(); return; } logOp(t('a.again')); const i = qi, pg = nowPg, run = () => playAt(i, true, pg);
  if (cdT) cancelCd(true); if (isPlaying()) fadeOutThen(run); else run();
}
const back10 = () => { if (!curUrl || gapT) return; if (fadingOut) return; seekTo(Math.max(trS(byId(nowTid())), au.currentTime - 10)); uiTime(); };
function stopEnd() {
  wantPlay = false; au.pause();
  toast(t('endReached'));
  const p = ctx?.type === 'pl' && pls.find(x => x.id === ctx.id); playAt(p ? firstIdx(p) : 0, false);
}
function cancelGap() { if (gapT) { clearTimeout(gapT); gapT = null; gapEnd = 0; updateNp(); } }
function toggle() {
  if (cdT) { cancelCd(); return; }
  if (gapT) { next(true); return; }
  if (!au.src) {
    const p = curP();
    cdArm = Date.now();
    if (p && p.ids.length) startQueue(p.ids.slice(), firstIdx(p), {type: 'pl', id: p.id});
    else toast(t('a.needOrder'), 3500);
    return;
  }
  if (au.error) { wantPlay = true; recover(''); return; }
  if (au.paused) {
    const atStart = endFired || au.currentTime <= trS(byId(nowTid())) + 0.5;
    if (endFired) { endFired = false; limitHit = false; try { au.currentTime = trS(byId(nowTid())); } catch {} }
    hidePlayWarn(); logOp(t('op.play'));
    if (S.cdOn && atStart) { wantPlay = true; startCountdown(playSafe); } else playSafe();
  }
  else { wantPlay = false; logOp(t('op.pause')); if (fadingOut) { clearTimeout(fadeTimer); clearInterval(fadeTimer); fadingOut = false; fadeCb = null; } au.pause(); fadeVal = 1; applyFadeVal(); } // 一時停止はフェードせずすぐ止める
}
function onEnded() {
  if (flushFade()) return;
  cancelGap(); endFired = true;
  fadeVal = 1; applyFadeVal();
  if (!S.autoNext && repeat !== 2) { next(true, false).then(() => { if (au.paused) toast(t('readyNext')); }); return; }
  if (gap <= 0) { next(true); return; }
  gapEnd = Date.now() + gap * 1000;
  gapT = setTimeout(() => { gapT = null; next(true); }, gap * 1000);
  updateNp(); renderCalc();
}
au.onended = () => { if (!endFired) onEnded(); };
function endNow() { au.pause(); onEnded(); }

au.onplay = () => { setPP(); renderCalc(); };
au.onpause = () => { setPP(); renderCalc(); watchPause(); };
au.ontimeupdate = () => {
  if (!au.paused && !endFired && curUrl && !fadingOut) {
    const tr = byId(nowTid());
    if (limit && !limitHit && au.currentTime >= trS(tr) + limit) { limitHit = true; fadeOutThen(endNow); }
    else if (trE(tr) && au.duration && au.currentTime >= au.duration - trE(tr)) { endFired = true; endNow(); }
  }
  if (au.currentTime > 0 && !au.seeking) lastPos = au.currentTime;
  uiTime();
};

setInterval(() => { if (!au.paused || gapT) renderCalc(); }, 1000);
function seekTo(sec) { if (au.duration) au.currentTime = Math.max(0, Math.min(au.duration - 0.05, sec)); limitHit = false; endFired = false; renderCalc(); }
const setVol = v => { volume = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); applyFadeVal(); put('kv', volume, 'vol').catch(() => {}); uiVol(); };
const setGap = g => { gap = Math.max(0, Math.min(30, Math.round(g * 2) / 2)); put('kv', gap, 'gap'); uiGaps(); renderPl(); };
const limTxt = l => l ? fmt(l) : t('off');
const setLimit = l => { limit = l; put('kv', limit, 'limit'); limitHit = false; uiGaps(); renderPl(); };
const stepLimit = d => setLimit(LIMITS[Math.max(0, Math.min(LIMITS.length - 1, LIMITS.indexOf(limit) + d))] ?? 0);
const setShuffle = v => { shuffle = v; if (shuffle) makeOrder(); put('kv', shuffle, 'shuffle'); uiGaps(); renderPl(); renderStage(); };
const setRepeat = v => { repeat = v; put('kv', repeat, 'repeat'); uiGaps(); renderStage(); };
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', toggle); ms.setActionHandler('pause', toggle);
  ms.setActionHandler('nexttrack', goNext); ms.setActionHandler('previoustrack', goPrev);
}

/* ========== 再生前のカウントダウン(設定でオンのときだけ。手動で再生を始めたときに限る) ========== */
function startCountdown(then) {
  cancelCd(true);
  cdLeft = S.cdSec; wantPlay = true; busyHold = true; fadeVal = 1; applyFadeVal();
  logOp(t('op.cd', {n: S.cdSec}));
  cdT = setInterval(() => {
    cdLeft--;
    if (cdLeft <= 0) { cancelCd(true); then(); } else renderStage();
  }, 1000);
  setPP(); renderStage();
}
function cancelCd(done) {
  if (!cdT) return;
  clearInterval(cdT); cdT = null; busyHold = false;
  if (!done) { wantPlay = false; logOp(t('op.cdCancel')); toast(t('cd.cancelled')); }
  setPP(); renderStage();
}

/* ========== 緊急停止(すぐ止める。フェードなし) ========== */
function emergencyStop() {
  schWait = null;
  wantPlay = false; cancelCd(true); cancelGap(); busyHold = false;
  clearTimeout(fadeTimer); clearInterval(fadeTimer); fadingOut = false; fadeCb = null; pendingFadeIn = false;
  try { au.pause(); } catch {}
  fadeVal = 1; applyFadeVal(); hidePlayWarn();
  try { speechSynthesis?.cancel?.(); } catch {}
  logOp(t('op.stop')); toast(t('prac.stopped'));
}
/* ========== 再生が思わず止まったときの見張り(出力先の切断・他アプリの割り込みなど) ========== */
function showPlayWarn(msg) {
  pwShown = true; $('playWarn').hidden = false; $('pwMsg').textContent = msg || t('pw.paused');
}
function hidePlayWarn() { pwShown = false; $('playWarn').hidden = true; }
function watchPause() {
  clearTimeout(pwT);
  pwT = setTimeout(() => {
    if (wantPlay && au.paused && !au.ended && !endFired && !gapT && !cdT && !busyHold && curUrl && !fadingOut && !au.seeking && !au.error) {
      logErr('play', 'unexpected pause'); showPlayWarn();
    }
  }, 1100);
}
function resumeFromWarn() { hidePlayWarn(); wantPlay = true; playSafe(); }
try {
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    logErr('play', 'devicechange');
    if (wantPlay || isPlaying()) { toast(t('pw.dev'), 3500); watchPause(); }
    if (pwShown) setTimeout(() => { if (wantPlay && au.paused) playSafe(); }, 1200);
  });
} catch {}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (wantPlay) { actx?.resume?.().catch(() => {}); watchPause(); }
});
addEventListener('pageshow', () => { if (wantPlay) watchPause(); });


/* このあと流れる順(最大 max 件)。{e, prog, round, wrap, i}。wrap=次の巡に入ってから */
function upcoming(max) {
  const out = []; if (!queue.length || qi < 0) return out;
  const p = ctx?.type === 'pl' ? pls.find(x => x.id === ctx.id) : null;
  let prog = p?.prog || 'FP', round = p?.round || 1, wrap = false;
  if (repeat === 2) return [{e: queue[qi], prog, round, wrap, i: qi}];
  if (shuffle) {
    for (const i of order) if (i < queue.length && (!p || i < cycleEnd(p)) && out.length < max) out.push({e: queue[i], prog, round, wrap, i});
    return out;
  }
  const end = p && qi < cycleEnd(p) ? cycleEnd(p) : queue.length;
  let i = qi;
  while (out.length < max) {
    i++;
    const lim = wrap ? (p ? cycleEnd(p) : queue.length) : end;
    if (i >= lim) { if (wrap && out.length >= lim) break; i = 0; if (p) { prog = prog === 'FP' ? 'SP' : 'FP'; round++; } if (wrap) break; wrap = true; }
    if (p && isRest(p.id, queue[i])) continue;
    out.push({e: queue[i], prog, round, wrap, i});
  }
  return out;
}

/* ========== バックアップと復元 ========== */
// ファイルの形: "OTBK" + 見出しの長さ(4バイト) + 見出し(JSON) + 音声ファイルを順につなげたもの
// fmt:2 では、音声ごとに指紋(h)を入れ、復元の前にファイルが壊れていないか確かめる
// 「おとばこ」と同じ形なので、どちらで作ったファイルも、どちらでも復元できる
const BK_MAGIC = 'OTBK', BK_EXT = '.otobako', BK_FMT = 2;
let bkFile = null, bkBusy = false, bkStop = false, bkMode = 'restore';
const bkMB = x => x >= 1e9 ? (x / 1e9).toFixed(2) + 'GB' : x >= 1e6 ? (x / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(x / 1e3)) + 'KB';
const kvAll = () => tx('kv', 'readonly', st => { const out = []; st.openCursor().onsuccess = e => { const c = e.target.result; if (c) { out.push([c.key, c.value]); c.continue(); } }; return out; });
const bkCanShare = () => { try { return !!navigator.canShare?.({files: [new File(['x'], 'a' + BK_EXT, {type: 'application/octet-stream'})]}); } catch { return false; } };
function bkStamp(d = new Date()) { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }
// 進み具合と結果。最初の画面と設定の両方に置き場所があるので、どちらにも同じものを出す
const bkSt = {m: '', e: false, p: null};
function bkPaint() {
  document.querySelectorAll('.bkmsg').forEach(el => { el.textContent = bkSt.m; el.classList.toggle('err', bkSt.e); });
  document.querySelectorAll('.bkprog').forEach(el => { el.hidden = bkSt.p == null; }); document.querySelectorAll('.bkbar>i').forEach(el => { el.style.width = Math.round(Math.min(1, bkSt.p || 0) * 100) + '%'; });
}
function bkSet(msg, err) { bkSt.m = msg || ''; bkSt.e = !!err; bkPaint(); }
function bkProg(msg, p) { bkSt.p = p; bkSet(msg); }
// 中身が同じなので、「おとばこ」で保存したバックアップも数える
const lastBk = () => { let o = 0; try { o = +localStorage.getItem('otobaco-lastbk') || 0; } catch {} return Math.max(+LS.get('lastbk') || 0, o); };
const bkMarkDone = () => LS.set('lastbk', String(Date.now()));
function bkLastText() {
  const v = lastBk();
  if (!v) return t('bk.never');
  const d = Math.floor((Date.now() - v) / 86400000);
  return t('bk.last', {d: new Date(v).toLocaleString(L === 'ja' ? 'ja-JP' : undefined), n: d});
}
async function bkMake(onProg) {
  const files = await getAll('files'), kv = await kvAll();
  const ls = {'otobako-settings': JSON.stringify(S), 'otobako-tut': '1'}; if (logoImg()) ls['oba.logo'] = logoImg(); // 設定は「おとばこ」の名前で入れる
  const hmap = new Map(tracks.map(x => [x.id, x.hash]));
  let off = 0, i = 0; const parts = [], fl = [];
  for (const f of files) {
    if (!f?.blob) continue;
    onProg?.(++i, files.length);
    const h = hmap.get(f.id) || await hashBlob(f.blob);
    fl.push({id: f.id, off, size: f.blob.size, type: f.blob.type || '', name: f.blob.name || '', h});
    parts.push(f.blob); off += f.blob.size;
  }
  const head = {app: 'otobako', fmt: BK_FMT, schema: SCHEMA, ver: 'alpha-' + VERSION, date: new Date().toISOString(),
    tracks: await getAll('tracks'), playlists: await getAll('playlists'), skaters: await getAll('skaters'), kv, ls, files: fl, total: off};
  const hb = new TextEncoder().encode(JSON.stringify(head));
  const pre = new Uint8Array(8); pre.set(new TextEncoder().encode(BK_MAGIC)); new DataView(pre.buffer).setUint32(4, hb.length, true);
  return new File([pre, hb, ...parts], `otobaco-alpha-backup-${bkStamp()}${BK_EXT}`, {type: 'application/octet-stream'});
}
async function bkExport(share) {
  if (bkBusy) return;
  if (!tracks.length && !skaters.length && !pls.length) return bkSet(t('bk.empty'), true);
  bkBusy = true; bkSet(t('bk.making'));
  try {
    if (!bkFile) bkFile = await bkMake((i, n) => bkProg(t('bk.making') + ` ${i}/${n}`, i / n));
    bkProg('', null);
    if (share) {
      try { await navigator.share({files: [bkFile], title: bkFile.name}); bkMarkDone(); bkSet(t('bk.sent', {f: bkFile.name})); }
      catch (e) { if (e?.name !== 'AbortError') { bkDownload(bkFile); bkMarkDone(); bkSet(t('bk.shareNo'), true); } else bkSet(''); }
    } else { bkDownload(bkFile); bkMarkDone(); bkSet(t('bk.saved', {f: bkFile.name, d: bkMB(bkFile.size)})); }
  } catch (e) { logErr('save', e, 'backup'); bkProg('', null); bkSet(t('bk.fail', {e: e?.message || e}), true); }
  bkBusy = false;
  setTimeout(() => { bkFile = null; }, 120000);
}
function bkDownload(f) {
  const u = URL.createObjectURL(f), a = document.createElement('a');
  a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function bkReadHead(file) {
  if (file.size < 8) throw 0;
  const pre = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (new TextDecoder().decode(pre.slice(0, 4)) !== BK_MAGIC) throw 0;
  const n = new DataView(pre.buffer).getUint32(4, true);
  if (n <= 0 || 8 + n > file.size) throw 0;
  const head = JSON.parse(new TextDecoder().decode(await file.slice(8, 8 + n).arrayBuffer()));
  if (head.app !== 'otobako' || !Array.isArray(head.tracks) || !Array.isArray(head.files)) throw 0;
  if ((head.fmt || 1) > BK_FMT) throw 'new';
  if (8 + n + (head.total || 0) > file.size) throw 0;
  head.base = 8 + n;
  return head;
}
/* Safari(iPhone・iPad)は、大きなファイルから切り出した一部を保存すると、切り出す前のファイル全体を保存してしまう。
   1.0.9 までの復元では、1曲ごとにバックアップ全体が入り、音が出なくなっていた。
   ・切り出したものは、必ず中身を読み出して、新しいファイルにしてから保存する(solid)
   ・すでにそうなったものは、中のバックアップからその曲を取り出して直す(bkUnwrap, healFiles) */
const solid = async (b, name, type) => new File([await b.arrayBuffer()], name || 'audio', {type: type || b.type || ''});
const isBk = async b => b.size > 8 && new TextDecoder().decode(await b.slice(0, 4).arrayBuffer()) === BK_MAGIC;
async function bkUnwrap(b, id) {
  for (let k = 0; k < 8; k++) {
    if (!(await isBk(b))) return k ? b : null;
    let h; try { h = await bkReadHead(b); } catch { return null; }
    const f = h.files.find(x => x.id === id); if (!f) return null; b = b.slice(h.base + f.off, h.base + f.off + f.size, f.type);
  }
  return null;
}
async function healFiles() {
  if (bkBusy || impBusy) return; const bad = [];
  for (const f of await getAll('files')) { const tr = byId(f.id); if (tr?.size && f.blob && f.blob.size !== tr.size && await isBk(f.blob)) bad.push(f); }
  if (!bad.length) return; bkBusy = true; let ok = 0;
  try {
    for (const [i, f] of bad.entries()) {
      toast(t('a.healing', {n: i + 1, m: bad.length}), 20000); const tr = byId(f.id);
      try { const u = await bkUnwrap(f.blob, f.id); if (!u || u.size !== tr.size) continue; const n = await solid(u, f.blob.name || tr.file, u.type || f.blob.type); await put('files', {...f, blob: n}); ok++; }
      catch (e) { logErr('save', e, 'heal'); if (e?.name === 'QuotaExceededError') break; }
    }
  } finally { bkBusy = false; }
  logErr('save', 'healed', `${ok}/${bad.length}`);
  if (qi >= 0 && bad.some(f => f.id === nowTid()) && !isPlaying() && !wantPlay) playAt(qi, false);
  toast(ok ? t('a.healed', {n: ok}) : t('a.healNg', {n: bad.length}), 7000); storage();
}
// バックアップファイルが壊れていないか確かめる(書き込みはしない)。deep=音声の指紋まで照らし合わせる
async function bkVerify(file, opt = {}) {
  const head = await bkReadHead(file);
  const problems = [], warns = [], ids = new Set(); let sum = 0;
  for (const f of head.files) {
    if (!f || typeof f.id !== 'string' || !(f.size >= 0) || !(f.off >= 0) || f.off + f.size > (head.total || 0)) { problems.push(t('bk.v.layout')); break; }
    if (ids.has(f.id)) { problems.push(t('bk.v.dup')); break; }
    ids.add(f.id); sum += f.size;
  }
  if (!problems.length && sum !== (head.total || 0)) problems.push(t('bk.v.total'));
  for (const k of ['playlists', 'skaters']) if (head[k] != null && !Array.isArray(head[k])) problems.push(t('bk.v.layout'));
  if (head.kv != null && !Array.isArray(head.kv)) problems.push(t('bk.v.layout'));
  const noFile = head.tracks.filter(x => !ids.has(x.id)).length;
  if (noFile) warns.push(t('bk.v.noFile', {n: noFile}));
  if (!problems.length && opt.deep) {
    let i = 0, bad = 0, fixed = 0;
    for (const f of head.files) {
      if (opt.stop?.()) throw 'stop';
      opt.onProgress?.(++i, head.files.length);
      const part = file.slice(head.base + f.off, head.base + f.off + f.size);
      if (await isBk(part)) { // 音が出なくなった端末で作ったバックアップ。中から取り出せるなら、それを使う
        const u = await bkUnwrap(part, f.id), sz = head.tracks.find(x => x.id === f.id)?.size; if (u && (!sz || u.size === sz)) { f.fix = true; f.real = u.size; fixed++; } else bad++; continue;
      }
      if (!f.h) continue;
      const h2 = await hashBlob(part);
      if (h2.startsWith('f:') === String(f.h).startsWith('f:') && h2 !== f.h) bad++;
      if (i % 4 === 0) await new Promise(r => setTimeout(r, 0));
    }
    if (bad) problems.push(t('bk.v.hash', {n: bad})); if (fixed) warns.push(t('a.bkFixed', {n: fixed}));
  }
  return {head, problems, warns};
}
async function bkCheckOnly(file) {
  if (bkBusy || !file) return;
  bkBusy = true; bkStop = false;
  try {
    const v = await bkVerify(file, {deep: true, onProgress: (i, n) => bkProg(t('bk.verifying', {n: i, m: n}), i / n), stop: () => bkStop});
    bkProg('', null);
    if (v.problems.length) bkSet(t('bk.invalid', {x: v.problems.join(' / ')}), true);
    else bkSet(t('bk.valid', {a: v.head.tracks.length, b: v.head.skaters?.length || 0, c: v.head.playlists?.length || 0}) + (v.warns.length ? ' ' + v.warns.join(' ') : ''));
  } catch (e) { bkProg('', null); bkSet(e === 'stop' ? t('bk.cancelled') : t(e === 'new' ? 'bk.newer' : 'bk.bad'), true); }
  bkBusy = false;
}
async function bkRestore(file) {
  if (guard()) return;
  if (bkBusy || !file) return;
  bkBusy = true; bkStop = false;
  try { await bkRestoreCore(file); } finally { bkBusy = false; }
}
async function bkRestoreCore(file) {
  try {
    // 1) ファイル全体を先に検査する(まだ今のデータには触らない)
    let v;
    try { v = await bkVerify(file, {deep: true, onProgress: (i, n) => bkProg(t('bk.verifying', {n: i, m: n}), i / n), stop: () => bkStop}); }
    catch (e) { bkProg('', null); return bkSet(e === 'stop' ? t('bk.cancelled') : t(e === 'new' ? 'bk.newer' : 'bk.bad'), true); }
    bkProg('', null);
    if (v.problems.length) return bkSet(t('bk.invalid', {x: v.problems.join(' / ')}), true);
    const head = v.head, d = new Date(head.date);
    const q = t('bk.confirm2', {date: isNaN(d) ? '?' : d.toLocaleString(L === 'ja' ? 'ja-JP' : undefined), a: head.tracks.length, b: head.skaters?.length || 0, c: head.playlists?.length || 0,
      A: tracks.length, B: skaters.length, C: pls.length}) + (S.bkAuto && (tracks.length || skaters.length || pls.length) ? '\n\n' + t('bk.autoNote') : '') + (v.warns.length ? '\n\n' + v.warns.join('\n') : '');
    if (!(await askBox(q + (hasOrig() ? '\n\n' + t('a.sharedRestore') : ''), {ok: t('a.restore')}))) return bkSet('');
    const have = new Map((await getAll('files')).map(f => [f.id, f.blob?.size])); for (const f of head.files) f.keep = !f.fix && !!f.h && have.get(f.id) === f.size && byId(f.id)?.hash === f.h && byId(f.id)?.size === f.size;
    const need = head.files.reduce((x, f) => x + (f.keep ? 0 : (f.real || f.size) * 1.1), 0), l = await storageLevel();
    if (l && l.free < need && !(await askBox(t('bk.space', {d: bkMB(need)})))) return bkSet('');
    const pre = await bkPre(); if (!pre) return;
    await replaceAll({head, file, pre, tracks: head.tracks, playlists: head.playlists, skaters: head.skaters, kv: head.kv, settings: head.ls?.['otobako-settings'], own: String(head.ver || '').startsWith('alpha-'), logo: head.ls?.['oba.logo']});
  } catch (e) { logErr('save', e, 'restore'); bkProg('', null); if (e === 'stop') bkSet(t('bk.cancelled')); else bkSet(t('bk.failSafe', {e: errText(e)}), true); }
}
// 置き換える前に、いまのデータをファイルに保存する(設定でオンのとき)
async function bkPre() {
  if (!S.bkAuto || !(tracks.length || skaters.length || pls.length)) return true;
  try { bkProg(t('bk.autoMaking'), 0); const f = await bkMake((i, n) => bkProg(t('bk.autoMaking') + ` ${i}/${n}`, i / n)); bkDownload(f); bkMarkDone(); return f.name; }
  catch (e) { logErr('save', e, 'prebackup'); bkProg('', null); bkSet(t('bk.autoFail'), true); return false; }
}
/* 復元の書き込み。①まだ無い曲の音声を、1曲ずつ書いて確かめる(曲の一覧にはまだ出ないので、いまのデータはそのまま)
   ②曲・スケーター・順番と、中身が変わる音声を、1回で入れ替える。途中で失敗したら①で足した分を消して、元のままにする。
   Safari は、保存してある音声を別の場所へ写して元を消すと読めなくなることがあるので、写さずに必ず新しいファイルから書く */
async function rstClean() { // ①の途中で閉じられたときの残り
  let L; try { L = JSON.parse(LS.get('rst') || '[]'); } catch { L = []; } const has = new Set(tracks.map(x => x.id)), del = L.filter(id => !has.has(id)); if (del.length) await tx('files', 'readwrite', st => { del.forEach(k => st.delete(k)); }); LS.del('rst');
}
const LOOKS = ['snd', 'sndV', 'osMd', 'osLv', 'tint', 'op', 'club', 'wvs', 'tm', 'clk', 'splash', 'wake']; // αだけの設定
async function replaceAll(src) {
  wantPlay = false; try { au.pause(); } catch {}
  const {head, file} = src, trs = src.tracks.map(x => normTrack({...x})), before = {t: tracks.length, s: skaters.length, p: pls.length}, todo = head.files.filter(f => !f.keep), size = new Map(head.files.map(f => [f.id, f.real || f.size]));
  const piece = async f => { let p = file.slice(head.base + f.off, head.base + f.off + f.size, f.type); if (f.fix) p = await bkUnwrap(p, f.id); return solid(p, f.name || f.id, f.type || p.type); };
  const keys = await tx('files', 'readonly', st => st.getAllKeys()), had = new Set(keys), fresh = todo.filter(f => !had.has(f.id)), over = todo.filter(f => had.has(f.id));
  bkProg(t('bk.writing'), 0); LS.set('rst', JSON.stringify(fresh.map(f => f.id))); let i = 0;
  try {
    for (const f of fresh) {
      if (bkStop) throw 'stop'; bkProg(t('a.writing', {n: ++i, m: todo.length}), i / todo.length);
      const blob = await piece(f); await put('files', {id: f.id, blob}); const back = await getOne('files', f.id); if (back?.blob?.size !== size.get(f.id) || await isBk(back.blob)) throw new Error(t('imp.verify'));
    }
    const recs = []; for (const f of over) { if (bkStop) throw 'stop'; bkProg(t('a.writing', {n: ++i, m: todo.length}), i / todo.length); recs.push({id: f.id, blob: await piece(f)}); }
    bkProg(t('bk.writing'), 1);
    await txm(Object.keys(STORES), 'readwrite', (ts, fs, ps, ss, kv) => {
      ts.clear(); ps.clear(); ss.clear(); kv.clear(); keys.filter(k => !size.has(k)).forEach(k => fs.delete(k));
      trs.forEach(x => ts.put(x)); recs.forEach(x => fs.put(x));
      (src.playlists || []).forEach(x => ps.put(x)); (src.skaters || []).forEach(x => ss.put(x));
      (src.kv || []).forEach(([k, val]) => kv.put(val, k));
    });
  } catch (e) { await rstClean().catch(() => {}); throw e; }
  LS.del('rst');
  const chk = await checkIntegrity(), wrong = (await getAll('files')).filter(f => f.blob?.size !== size.get(f.id)).length;
  if (src.settings) { try { const o = JSON.parse(src.settings); if (!src.own) for (const k of LOOKS) o[k] = S[k]; LS.set('settings', JSON.stringify(o)); if (src.logo) LS.set('logo', src.logo); } catch {} } // 「おとばこ」のバックアップでは、αだけの設定を残す
  LS.set('seen', '1'); LS.del('wv');
  bkProg('', null);
  const sks = (src.skaters || []).length, pl = (src.playlists || []).length;
  const same = !wrong && chk.tracks === trs.length && chk.files === head.files.length && chk.skaters === sks && chk.playlists === pl;
  const msg = (wrong ? t('bk.v.hash', {n: wrong}) + ' ' : '') + t(same ? 'bk.done2' : 'bk.doneDiff', {a: before.t, b: chk.tracks, c: before.s, d: chk.skaters, e: before.p, f: chk.playlists}) + (chk.noFile.length ? ' ' + t('bk.v.noFile', {n: chk.noFile.length}) : '');
  bkSet(msg, !same); logErr('save', 'restored', `${chk.tracks}/${chk.files}/${wrong}`);
  const go = () => { try { sessionStorage.setItem('oba.noSplash', '1'); sessionStorage.setItem('oba.restored', msg); } catch {} leaveOk = true; location.reload(); };
  // 復元前のデータを保存しているときは、保存の途中で画面を切り替えないよう、押してもらってから開き直す
  if (typeof src.pre === 'string') openLayer('ask', `<p><b>${esc(msg)}</b></p><p>${esc(t('a.rstPre', {f: src.pre}))}</p><div class="sf"><button class="pri" data-x autofocus>OK</button></div>`, {back: 'mid', onClose: go}); else setTimeout(go, 1800);
  return true;
}

/* ========== 「おとばこ」と同じデータを使う ========== */
// この端末で「おとばこ」も使っているか(消すときなどの注意書きに使う)
const hasOrig = () => { try { return Object.keys(localStorage).some(k => /^(otobako-|otobaco-)/.test(k)); } catch { return false; } };
const skNorm = s => ({club: '', songs: [], fp: null, sp: null, ...s}), plNorm = p => ({prog: 'FP', round: 1, cycle: 0, ...p});
const recSig = o => JSON.stringify(Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => [k, o[k]]));
// プレイリストの一部だけを書く。並びなどを、古い内容で上書きしないため
async function patchPl(p, f) {
  Object.assign(p, f);
  await tx('playlists', 'readwrite', st => { const g = st.get(p.id); g.onsuccess = () => { if (g.result) st.put({...g.result, ...f}); }; });
}
let syncP = null;
// 「おとばこ」側で変わったところを読み直す。変わっていたら true
function syncShared() {
  if (syncP) return syncP;
  if (!db || impBusy || bkBusy) return Promise.resolve(false);
  return syncP = (async () => {
    try {
      const [T, K, P] = await Promise.all([getAll('tracks'), getAll('skaters'), getAll('playlists')]);
      if (impBusy || bkBusy) return false;
      let ch = false;
      const merge = (cur, now, fix, hold) => {
        const m = new Map(cur.map(x => [x.id, x])), out = now.map(fix).map(n => {
          const c = m.get(n.id); if (!c) { ch = true; return n; }
          if (hold?.(c, n) || recSig(c) === recSig(n)) return c;
          ch = true; for (const k of Object.keys(c)) if (!(k in n)) delete c[k]; return Object.assign(c, n); // 同じものを書き換える(開いている画面とずれない)
        });
        if (out.length !== cur.length || cur.some(x => !out.includes(x))) ch = true;
        return out;
      };
      // 流している順番が変わっていたら、いまの人の場所を新しい並びの中で探す
      const live = ctx?.type === 'pl' && qi >= 0 ? pls.find(x => x.id === ctx.id) : null, cur = queue[qi];
      const nth = live ? queue.slice(0, qi + 1).filter(e => e === cur).length : 0;
      const place = ids => { let c = 0; return ids.findIndex(e => e === cur && ++c === nth); };
      const old = live ? recSig(live) : '', oldIds = live ? live.ids.join() : '';
      tracks = merge(tracks, T, x => normTrack({...x})); skaters = merge(skaters, K, skNorm);
      pls = merge(pls, P, plNorm, (c, n) => c === live && (isPlaying() || wantPlay) && place(n.ids) < 0); // いまの人が外された並びは、止まってから取り入れる
      if (!ch) return false;
      if (live && pls.includes(live) && live.ids.join() !== oldIds) { const k = place(live.ids); queue = live.ids.slice(); if (k >= 0) qi = k; else qi = Math.min(qi, queue.length - 1); if (shuffle) makeOrder(); if (k < 0) { if (qi >= 0) playAt(qi, false); else clearSrc(); } }
      if (!pls.some(p => p.id === curPl)) curPl = pls[0]?.id || null;
      sortTracks(); sortSk(); afterSync();
      return true;
    } catch (e) { logErr('db', e, 'sync'); return false; } finally { syncP = null; }
  })();
}

/* 前のα(1.1.0まで)は別の入れ物に保存していた。そこにしかない分を、いまのデータに加える */
const OLD_DB = 'otobaco-alpha';
const idbRead = (d, store, fn) => new Promise((res, rej) => { const r = fn(d.transaction(store, 'readonly').objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function oldOpen() {
  try { if (indexedDB.databases) { const l = await indexedDB.databases(); if (!l.some(d => d.name === OLD_DB)) return null; } } catch {}
  return new Promise(res => {
    let r; try { r = indexedDB.open(OLD_DB); } catch { return res(null); }
    r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} };
    r.onerror = e => { e.preventDefault?.(); res(null); };
    r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); if (!Object.keys(STORES).every(n => d.objectStoreNames.contains(n))) { d.close(); return res(null); } res(d); };
  });
}
// 加えるものを調べる(書き込みはしない)
async function oldPlan(d) {
  const [T, K, P] = await Promise.all([idbRead(d, 'tracks', s => s.getAll()), idbRead(d, 'skaters', s => s.getAll()), idbRead(d, 'playlists', s => s.getAll())]);
  const nm = x => String(x || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase(), tid = new Map(), sid = new Map(), addT = [], putS = new Map(), addP = [];
  for (const x of T) { const same = byId(x.id) || (x.hash && tracks.find(y => y.hash === x.hash)); if (same) tid.set(x.id, same.id); else { tid.set(x.id, x.id); addT.push(normTrack({...x})); } }
  let nS = 0;
  for (const raw of K) {
    const s = skNorm(raw), mp = id => tid.get(id) || null, songs = s.songs.map(mp).filter(Boolean), fp = mp(s.fp), sp = mp(s.sp);
    const ex = skById(s.id) || skaters.find(y => nm(y.name) === nm(s.name) && nm(y.club) === nm(s.club));
    if (!ex) { sid.set(s.id, s.id); putS.set(s.id, {...s, songs, fp, sp}); nS++; continue; }
    sid.set(s.id, ex.id); const b = putS.get(ex.id) || ex, u = {...b, songs: [...new Set([...b.songs, ...songs])]};
    if (!u.fp && fp && fp !== u.sp) u.fp = fp; if (!u.sp && sp && sp !== u.fp) u.sp = sp;
    if (recSig(u) !== recSig(b)) putS.set(ex.id, u);
  }
  for (const raw of P) {
    const p = plNorm(raw), ids = p.ids.map(e => isSk(e) ? (sid.get(e.slice(2)) ? 's:' + sid.get(e.slice(2)) : null) : tid.get(e)).filter(Boolean), ex = pls.find(y => y.id === p.id);
    if (!ids.length || (ex && ex.ids.join() === ids.join()) || pls.some(y => y.name === p.name + ' (α)' && y.ids.join() === ids.join())) continue;
    const dup = ex || pls.some(y => y.name === p.name); addP.push({...p, ids, id: ex ? uid() : p.id, name: dup ? p.name + ' (α)' : p.name, cycle: p.cycle < ids.length ? p.cycle : 0});
  }
  return {addT, putS: [...putS.values()], addP, nS, any: addT.length + putS.size + addP.length > 0};
}
async function oldInfo() { const d = await oldOpen(); if (!d) return null; try { const p = await oldPlan(d); return {a: p.addT.length, b: p.nS, c: p.addP.length, any: p.any, size: p.addT.reduce((x, y) => x + (y.size || 0), 0)}; } catch (e) { logErr('db', e, 'old'); return null; } finally { d.close(); } }
async function oldMerge() {
  const d = await oldOpen(); if (!d) return false;
  bkBusy = true; let done = false;
  try {
    const p = await oldPlan(d), files = [];
    for (const x of p.addT) { const f = await idbRead(d, 'files', s => s.get(x.id)); if (f?.blob) files.push({...f, blob: await solid(f.blob, f.blob.name)}); }
    const has = new Set(files.map(f => f.id));
    await txm(['tracks', 'files', 'skaters', 'playlists'], 'readwrite', (ts, fs, ss, ps) => { p.addT.filter(x => has.has(x.id)).forEach(x => ts.put(x)); files.forEach(f => fs.put(f)); p.putS.forEach(x => ss.put(x)); p.addP.forEach(x => ps.put(x)); });
    done = true;
  } catch (e) { logErr('save', e, 'oldmerge'); toast(t('bk.failSafe', {e: errText(e)}), 7000); }
  finally { d.close(); bkBusy = false; }
  if (done) { await syncShared(); toast(t('a.oldDone'), 4000); }
  return done;
}
const oldDrop = () => new Promise(res => { const q = indexedDB.deleteDatabase(OLD_DB); q.onsuccess = q.onerror = q.onblocked = res; });

/* ========== 変換(WMA・AIFF → MP3)========== */
// 変換部品(ffmpeg.wasm)はアプリに同梱。ネットにつながっているときに端末へ取り込んで保存し、以後はオフラインで使う
const FF_VER = '0.12.10', FF_JS = 'converter.js', FF_WASM = 'converter.wasm.gz';
const FF_SIZE = 10334000; // 取り込む大きさ(進み具合の表示用)
const CONV_EXT = /\.(wma|aiff?)$/i;
const needsConv = tr => !!tr && CONV_EXT.test(tr.file || '') && !tr.conv;
const convExt = tr => ((tr.file || '').match(/\.([^.]+)$/)?.[1] || '').toUpperCase();
// 変換部品の置き場所。アプリの版を上げても取り直さなくてよいように、専用の入れ物に分けておく
const FFDB = 'otobaco-alpha-converter';
function ffStore(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(FFDB, 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onerror = () => rej(r.error);
    r.onsuccess = () => { const d = r.result, tr = d.transaction('p', mode), q = fn(tr.objectStore('p')); tr.oncomplete = () => { d.close(); res(q?.result); }; tr.onerror = tr.onabort = () => { d.close(); rej(tr.error); }; };
  });
}
async function gunzip(buf) {
  const h = new Uint8Array(buf, 0, 2); if (h[0] !== 0x1f || h[1] !== 0x8b) return buf; // サーバーが先に広げてくれた場合
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
let ffState = 'none', ffGot = 0, ffPrepP = null, ffWorker = null, ffReadyP = null;
let cvQueue = [], cvBusy = false, cvStop = false, cvCur = null, cvDone = 0, cvTotal = 0, cvFail = [], cvRej = null, cvCancelled = 0, cvBefore = 0, cvAfter = 0;
async function ffHas() { try { return (await ffStore('readonly', st => st.getKey('wasm@' + FF_VER))) !== undefined; } catch { return false; } }
function ffPrepare() {
  if (ffPrepP) return ffPrepP;
  ffPrepP = (async () => {
    try {
      if (await ffHas()) { ffState = 'ready'; return true; }
      if (!navigator.onLine) { ffState = 'none'; return false; }
      ffState = 'loading'; ffGot = 0; updConvUI();
      const get = async f => {
        const r = await fetch(f + '?v=' + FF_VER, {cache: 'no-store'}); if (!r.ok) throw new Error(f + ' ' + r.status);
        const rd = r.body.getReader(), parts = []; for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); ffGot += value.length; updConvUI(); }
        return new Blob(parts).arrayBuffer();
      };
      const js = await get(FF_JS), gz = await get(FF_WASM), w = new Uint8Array(await gunzip(gz));
      if (js.byteLength < 50000 || w[0] !== 0 || w[1] !== 0x61 || w[2] !== 0x73 || w[3] !== 0x6d || w.length < 3e7) throw new Error('size'); // 途中で切れていないか
      await ffStore('readwrite', st => { st.clear(); st.put(js, 'js@' + FF_VER); st.put(gz, 'wasm@' + FF_VER); });
      ffState = 'ready'; return true;
    } catch (e) { logErr('convert', e, 'prepare'); ffState = 'error'; return false; }
    finally { ffPrepP = null; updConvUI(); }
  })();
  return ffPrepP;
}
async function ffStart() {
  if (ffReadyP) return ffReadyP;
  ffReadyP = (async () => {
    const js = await ffStore('readonly', st => st.get('js@' + FF_VER)), gz = await ffStore('readonly', st => st.get('wasm@' + FF_VER)); if (!js || !gz) throw new Error('nofile');
    const wasm = await gunzip(gz), url = URL.createObjectURL(new Blob([js], {type: 'text/javascript'}));
    ffWorker = new Worker(url);
    await new Promise((ok, ng) => {
      ffWorker.onmessage = e => { if (e.data.type === 'ready') ok(); else if (e.data.type === 'err') ng(new Error(e.data.log)); };
      ffWorker.onerror = e => ng(new Error(e.message || 'worker'));
      ffWorker.postMessage({type: 'load', wasm}, [wasm]);
    });
    URL.revokeObjectURL(url);
    return ffWorker;
  })();
  ffReadyP.catch(() => { ffReadyP = null; try { ffWorker?.terminate(); } catch {} ffWorker = null; });
  return ffReadyP;
}
function ffStop() { try { ffWorker?.terminate(); } catch {} ffWorker = null; ffReadyP = null; }
function ffConvOne(tr, data) {
  return new Promise((ok, ng) => {
    const id = tr.id, dur = tr.dur || 0;
    cvRej = ng;
    ffWorker.onmessage = e => {
      const m = e.data; if (m.id !== id) return;
      if (m.type === 'prog') { let p = m.p; if (!(p >= 0 && p <= 1) && dur && m.t > 0) p = m.t / 1e6 / dur; cvCur.p = Math.max(0, Math.min(1, p || 0)); updConvBox(); }
      if (m.type === 'done') ok(m.out);
      if (m.type === 'err') ng(new Error(m.log || 'convert'));
    };
    ffWorker.onerror = e => ng(new Error(e.message || 'worker'));
    ffWorker.postMessage({type: 'conv', id, data, ext: convExt(tr).toLowerCase(), br: S.convQ === 'lo' ? '128k' : '256k'}, [data]);
  });
}
async function convert(ids) {
  if (guard()) return;
  ids = ids.filter(id => needsConv(byId(id)) && !cvQueue.includes(id) && cvCur?.id !== id);
  if (!ids.length) return;
  cvQueue.push(...ids); cvTotal += ids.length; updConvBox();
  if (cvBusy) return;
  cvBusy = true; cvStop = false;
  try {
    if (!(await ffHas())) {
      cvCur = {id: null, prep: true, p: 0}; updConvBox();
      if (!navigator.onLine || !(await ffPrepare())) { toast(t('cv.noFF')); cvQueue = []; return; }
    }
    cvCur = {id: null, start: true, p: 0}; updConvBox();
    try { await ffStart(); } catch (e) { toast(t('cv.fail', {s: '', e: e.message})); cvQueue = []; return; }
    while (cvQueue.length && !cvStop) {
      const id = cvQueue.shift(), tr = byId(id);
      if (!needsConv(tr)) { cvDone++; continue; }
      cvCur = {id, title: tr.title, p: 0}; updConvBox();
      try {
        const f = await getOne('files', id);
        if (!f?.blob) throw new Error(t('noDataSkip', {s: tr.title}));
        if (f.blob.size > 400e6) throw new Error(t('cv.tooBig'));
        const origHash = tr.hash || await hashBlob(f.blob);
        const out = await ffConvOne(tr, await f.blob.arrayBuffer());
        const name = tr.file.replace(/\.[^.]+$/, '') + '.mp3';
        const file = new File([out], name, {type: 'audio/mpeg'});
        const dur = await getDuration(file);
        if (!dur) throw new Error('decode');
        // 変換後の音声が最後まで読めるか確かめてから、元のファイルと入れ替える
        if (dur < 1800 && window.OfflineAudioContext) { try { await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await file.arrayBuffer()); } catch { throw new Error('decode'); } }
        const nt = {...tr, conv: {from: convExt(tr), q: S.convQ, orig: tr.file, origSize: tr.size, origHash}, file: name, size: file.size, dur};
        delete nt.silChecked; delete nt.silH; delete nt.silT; delete nt.silDec; delete nt.hash;
        await txm(['files', 'tracks'], 'readwrite', (fs, ts) => { fs.put({id, blob: file}); ts.put(nt); });
        cvBefore += tr.size || 0; cvAfter += file.size;
        for (const k of ['silChecked', 'silH', 'silT', 'silDec', 'hash']) delete tr[k];
        Object.assign(tr, nt);
        if (nowTid() === id && au.paused) { setSrc(file, 0, false); updateNp(); }
      } catch (e) {
        if (cvStop) cvCancelled++;
        else { cvFail.push(tr.title); logErr('convert', e); }
        ffStop(); if (!cvStop) { try { await ffStart(); } catch {} }
      }
      cvDone++; renderLibSoon(); updConvBox();
    }
  } finally {
    const ok = cvDone - cvFail.length - cvCancelled, failed = cvFail.slice(), sz = cvBefore ? ' ' + t('cv.sizes', {a: bkMB(cvBefore), b: bkMB(cvAfter)}) : '', cancelled = cvCancelled;
    cvBusy = false; cvCur = null; cvQueue = []; cvDone = 0; cvTotal = 0; cvFail = []; cvCancelled = 0; cvBefore = 0; cvAfter = 0; cvRej = null;
    ffStop(); updConvBox(); renderAll(); storage(); updConvUI();
    if (cancelled) toast(t('cv.cancelled', {n: cancelled}), 4000);
    else if (ok > 0) toast(t('cv.done', {n: ok}) + sz + (failed.length ? ' ' + t('cv.failN', {n: failed.length, s: failed.slice(0, 3).join('、')}) : ''), 6000);
    else if (failed.length) toast(t('cv.failN', {n: failed.length, s: failed.slice(0, 3).join('、')}), 6000);
    if (ok > 0) scanSilence();
  }
}
function updConvBox() {
  let b = document.getElementById('cvBox');
  if (!cvBusy && !cvCur) { b?.remove(); return; }
  if (!b) {
    b = document.createElement('div'); b.id = 'cvBox'; b.className = 'cvbox'; b.setAttribute('role', 'status');
    b.innerHTML = `<span class="cv-ic">${ic('convert')}</span><div class="cv-m"><b class="cv-t"></b><span class="cv-s"></span><i class="cv-bar"><i></i></i></div><button class="ghost cv-x">${t('cv.stop')}</button>`;
    b.querySelector('.cv-x').onclick = () => { cvStop = true; cvQueue = []; b.querySelector('.cv-x').disabled = true; if (cvCur?.id) { ffStop(); cvRej?.(new Error('cancel')); } };
    document.body.appendChild(b);
  }
  const c = cvCur || {};
  b.querySelector('.cv-t').textContent = c.prep ? t('cv.prep', {p: Math.round(ffGot / FF_SIZE * 100)}) : c.start ? t('cv.starting') : t('cv.now', {n: Math.min(cvDone + 1, cvTotal), m: cvTotal});
  b.querySelector('.cv-s').textContent = c.title ? t('quote', {x: c.title}) + ' ' + Math.round((c.p || 0) * 100) + '%' : '';
  const p = c.prep ? ffGot / FF_SIZE : cvTotal ? (cvDone + (c.p || 0)) / cvTotal : 0;
  b.querySelector('.cv-bar>i').style.width = Math.round(Math.min(1, p) * 100) + '%';
}
function updConvUI() {
  updConvBox();
  const el = document.getElementById('ffInfo'); if (!el) return;
  const n = tracks.filter(needsConv).length;
  el.innerHTML = `<span class="ffst ${ffState}">${ffState === 'ready' ? t('cv.st.ready') : ffState === 'loading' ? t('cv.st.loading', {p: Math.round(ffGot / FF_SIZE * 100)}) : ffState === 'error' ? t('cv.st.error') : t('cv.st.none')}</span>`
    + (ffState === 'none' || ffState === 'error' ? `<button data-act="ffPrep">${t('cv.prepNow')}</button>` : '')
    + `<span class="ffneed">${n ? t('cv.need', {n}) : t('cv.needNone')}</span>`
    + (n ? `<button class="pri" data-act="convAll">${ic('convert')}${t('cv.convAll', {n})}</button>` : '');
}
// 取り込んだ直後に聞く
async function askConvert(newIds) {
  const ids = newIds.filter(id => needsConv(byId(id)));
  if (!ids.length) return;
  const kinds = [...new Set(ids.map(id => convExt(byId(id))))].join('・');
  if (await askBox(t('cv.ask', {n: ids.length, k: kinds, q: t('opt.convQ.' + (S.convQ || 'hi'))}), {ok: t('a.convert')})) convert(ids);
  else toast(t('cv.later'), 5000);
}
// ネットのないリンクでも変換できるように、つながっているときに一度だけ取り込んでおく(再生のじゃまをしないよう、止まっているときに)
async function ffIdle() {
  if (await ffHas()) { ffState = 'ready'; updConvUI(); return; }
  if (navigator.onLine && isPlaying()) { setTimeout(ffIdle, 30000); return; }
  if (navigator.onLine) ffPrepare();
}
setTimeout(ffIdle, 6000);
addEventListener('online', () => { if (ffState !== 'ready') ffIdle(); });
