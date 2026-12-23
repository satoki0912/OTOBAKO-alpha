/* Otobaco 画面コード送受信
 * スマホの画面に色のマス目を次々と表示し、カメラで読み取って曲を送る。Wi-Fi もネットも使わない。
 * 誤り訂正:リード・ソロモン符号(255,215)+消失訂正 / 読み落とし対策:ファウンテン符号 / 帯ごとのパケット
 * このファイルは、画面側の部品と、裏で計算するワーカーの両方を兼ねる。 */
var OPT_SRC = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || 'otobaco-optical.js';
(function () {
'use strict';
// ===== Otobaco 画面コード:共通部分(CRC・誤り訂正・ファウンテン符号・配置) =====
const OPT_VER = 2;
// ---------- CRC32 ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8, s = 0, e = u8.length) { let c = 0xFFFFFFFF; for (let i = s; i < e; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
// ---------- GF(256) とリード・ソロモン符号(255,215):1ブロックで20バイトまで直せる ----------
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
{ let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; }
const gmul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
const gdiv = (a, b) => a ? EXP[(LOG[a] + 255 - LOG[b]) % 255] : 0;
const NSYM = 40, CW = 255, KD = CW - NSYM;
const GEN = (() => { let g = [1]; for (let i = 0; i < NSYM; i++) { const n = new Array(g.length + 1).fill(0); for (let j = 0; j < g.length; j++) { n[j] ^= g[j]; n[j + 1] ^= gmul(g[j], EXP[i]); } g = n; } return Uint8Array.from(g); })();
function rsParity(msg) {
  const r = new Uint8Array(NSYM);
  for (let i = 0; i < msg.length; i++) {
    const f = msg[i] ^ r[0]; r.copyWithin(0, 1); r[NSYM - 1] = 0;
    if (f) { const lf = LOG[f]; for (let j = 0; j < NSYM; j++) { const g = GEN[j + 1]; if (g) r[j] ^= EXP[LOG[g] + lf]; } }
  }
  return r;
}
function rsSyn(c) {
  const s = new Uint8Array(NSYM); let any = 0;
  for (let j = 0; j < NSYM; j++) { let v = 0; const a = EXP[j]; for (let i = 0; i < c.length; i++) v = gmul(v, a) ^ c[i]; s[j] = v; any |= v; }
  return any ? s : null;
}
// 直せたら直した数、直せなければ -1。eras = 自信のないバイトの位置(消失)。誤り e 個と消失 E 個は 2e+E ≤ 40 まで直せる
function polyMulLow(a, b) { const r = new Array(a.length + b.length - 1).fill(0); for (let i = 0; i < a.length; i++) if (a[i]) for (let j = 0; j < b.length; j++) r[i + j] ^= gmul(a[i], b[j]); return r; }
function rsFix(c, eras) {
  const S = rsSyn(c); if (!S) return 0;
  const n = c.length, E = eras ? eras.length : 0;
  if (E > NSYM) return -1;
  // 消失の位置多項式 Γ(x) = Π(1 + X_i x)(低次から)
  let G = [1];
  for (let k = 0; k < E; k++) G = polyMulLow(G, [1, EXP[n - 1 - eras[k]]]);
  // フォーニー症候群 T = S·Γ mod x^NSYM
  const T = polyMulLow(Array.from(S), G).slice(0, NSYM);
  // バーレカンプ・マッシー(消失ぶんを飛ばして始める)
  let C = [1], B = [1], L = 0, m = 1, b = 1;
  for (let k = E; k < NSYM; k++) {
    let d = T[k]; for (let i = 1; i <= L; i++) d ^= gmul(C[i] || 0, T[k - i]);
    if (!d) { m++; continue; }
    const coef = gdiv(d, b), Tc = C.slice(), need = B.length + m;
    while (C.length < need) C.push(0);
    for (let i = 0; i < B.length; i++) C[i + m] ^= gmul(coef, B[i]);
    if (2 * L <= k - E) { L = k - E + 1 - L; B = Tc; b = d; m = 1; } else m++;
  }
  while (C.length > 1 && !C[C.length - 1]) C.pop();
  if (C.length - 1 !== L || 2 * L + E > NSYM) return -1;
  const sig = polyMulLow(C, G); while (sig.length > 1 && !sig[sig.length - 1]) sig.pop();
  const deg = sig.length - 1;
  // 場所(チェン探索)
  const pos = [];
  for (let i = 0; i < n; i++) {
    const xi = (255 - (n - 1 - i)) % 255; let v = 0;
    for (let j = deg; j >= 0; j--) v = gmul(v, EXP[xi]) ^ sig[j];
    if (!v) pos.push(i);
  }
  if (pos.length !== deg) return -1;
  // 大きさ(フォーニー)
  const O = polyMulLow(Array.from(S), sig).slice(0, NSYM);
  for (const i of pos) {
    const p = n - 1 - i, X = EXP[p], Xi = EXP[(255 - p) % 255];
    let om = 0; for (let j = O.length - 1; j >= 0; j--) om = gmul(om, Xi) ^ O[j];
    let dl = 0; for (let j = 1; j <= deg; j += 2) { let t = sig[j]; for (let q = 0; q < j - 1; q++) t = gmul(t, Xi); dl ^= t; }
    if (!dl) return -1;
    c[i] ^= gmul(X, gdiv(om, dl));
  }
  return rsSyn(c) ? -1 : pos.length;
}
// ---------- 乱数(送る側と受ける側で同じ並びを作る) ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// ---------- ファウンテン符号(読み落とした画面があっても、ほかの画面から元に戻せる) ----------
const CDF_CACHE = new Map();
function degCDF(K) {
  if (CDF_CACHE.has(K)) return CDF_CACHE.get(K);
  const c = 0.05, delta = 0.5, R = Math.max(1, c * Math.log(K / delta) * Math.sqrt(K)), spike = Math.max(1, Math.min(K, Math.floor(K / R)));
  const p = new Float64Array(K + 1);
  p[1] = 1 / K; for (let d = 2; d <= K; d++) p[d] = 1 / (d * (d - 1));
  for (let d = 1; d < spike; d++) p[d] += R / (d * K);
  p[spike] += R * Math.log(R / delta) / K;
  let sum = 0; for (let d = 1; d <= K; d++) sum += p[d];
  const cdf = new Float64Array(K + 1); let acc = 0; for (let d = 1; d <= K; d++) { acc += p[d] / sum; cdf[d] = acc; }
  CDF_CACHE.set(K, cdf); return cdf;
}
function repairSet(K, seq, session) {
  // 次数(何個の元データを混ぜるか):小さいものから大きいものまで、まんべんなく
  const r = rng(Math.imul(seq, 0x9E3779B1) ^ Math.imul(session + 1, 0x85EBCA77)), u = r();
  const d = u < 0.15 ? 1 + Math.floor(r() * 3) : Math.floor(Math.exp(r() * Math.log(Math.min(K, 250) + 1)));
  const n = Math.max(1, Math.min(K, d)), set = new Set();
  while (set.size < n) set.add(Math.floor(r() * K));
  return [...set];
}
// ---------- 画面の配置 ----------
// cw = 誤り訂正ブロックの数(2個で1つの帯=1パケット)。logo = 真ん中のロゴの大きさ(マス)
const PRESETS = [
  {id: 'L', name: '粗い', cols: 72, rows: 32, cw: 2, logo: 8},
  {id: 'M', name: 'ふつう', cols: 122, rows: 54, cw: 6, logo: 14},
  {id: 'S', name: '細かい', cols: 151, rows: 72, cw: 10, logo: 18},
  {id: 'X', name: '最細', cols: 206, rows: 94, cw: 18, logo: 24}];
const HOLDS = [{ms: 200, name: 'ゆっくり'}, {ms: 133, name: 'ふつう'}, {ms: 100, name: 'はやい'}, {ms: 80, name: '最速'}];
const RING = 2, GAP = 2, MARG = 3, BRD = RING + GAP;
const PAL = [[0, 0, 0], [255, 0, 0], [0, 255, 255], [255, 255, 255]];
const PLUM = PAL.map(([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b);
const MAGIC = 0xB8, PKT = 2 * KD, HDR = 14, SB = PKT - HDR - 4; // 1パケット 430バイト(中身 412)
// ロゴ(黒い角丸の四角に水色の音符):0..1 の座標で、各マスの色を決める
function logoColor(u, v) {
  const r = 0.2, x = Math.min(u, 1 - u), y = Math.min(v, 1 - v);
  if (x < r && y < r && Math.hypot(r - x, r - y) > r) return 3;
  // 連桁(はた)でつながった2つの八分音符
  const head = (cx, cy) => { const dx = u - cx, dy = v - cy, a = -0.45, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a); return (X / 0.165) ** 2 + (Y / 0.115) ** 2 <= 1; };
  const top = t => 0.19 - (t - 0.4) * 0.12;
  const s1 = u >= 0.4 && u <= 0.49 && v >= top(u) && v <= 0.72;
  const s2 = u >= 0.72 && u <= 0.81 && v >= top(u) && v <= 0.65;
  const beam = u >= 0.4 && u <= 0.81 && v >= top(u) && v <= top(u) + 0.14;
  return head(0.33, 0.73) || head(0.65, 0.66) || s1 || s2 || beam ? 2 : 0;
}
function geom(p) {
  if (p._g) return p._g;
  const lx = Math.floor((p.cols - p.logo) / 2), ly = 1 + Math.floor((p.rows - 2 - p.logo) / 2);
  const isLogo = (r, c) => r >= ly && r < ly + p.logo && c >= lx && c < lx + p.logo;
  const pos = [];
  for (let r = 1; r < p.rows - 1; r++) for (let c = 0; c < p.cols; c++) if (!isLogo(r, c)) pos.push(r * p.cols + c);
  const dataCells = pos.length, NB = p.cw / 2, bandCells = 2 * CW * 4;
  if (NB * bandCells > dataCells) throw new Error('layout ' + p.id);
  const r1 = rng(0x51A7 + p.cols), r2 = rng(0xB07 + p.cols * 7), r3 = rng(0xC0FFEE + p.cols);
  const top = Uint8Array.from({length: p.cols}, () => r1() * 4 | 0), bot = Uint8Array.from({length: p.cols}, () => r2() * 4 | 0);
  for (let i = 0; i < 4; i++) { top[i * 3 + 1] = i; bot[p.cols - 2 - i * 3] = i; }
  const mask = Uint8Array.from({length: dataCells}, () => r3() * 4 | 0);
  const logo = [];
  for (let y = 0; y < p.logo; y++) for (let x = 0; x < p.logo; x++) logo.push([(ly + y) * p.cols + lx + x, logoColor((x + 0.5) / p.logo, (y + 0.5) / p.logo)]);
  return (p._g = {pos, dataCells, NB, bandCells, top, bot, mask, logo, W: p.cols + 2 * (BRD + MARG), H: p.rows + 2 * (BRD + MARG), perFrame: NB * SB});
}
// パケット(430バイト)の並び → 画面のマス(行×列の色番号)
function frameCells(p, packets) {
  const g = geom(p), grid = new Uint8Array(p.cols * p.rows);
  for (let c = 0; c < p.cols; c++) { grid[c] = g.top[c]; grid[(p.rows - 1) * p.cols + c] = g.bot[c]; }
  for (const [i, v] of g.logo) grid[i] = v;
  const cells = new Uint8Array(g.dataCells);
  const r4 = rng(packets.length ? packets[0][6] * 7 + packets[0][7] : 1);
  for (let k = g.NB * g.bandCells; k < g.dataCells; k++) cells[k] = r4() * 4 | 0;
  for (let b = 0; b < g.NB; b++) {
    const pk = packets[b], base = b * g.bandCells;
    for (let j = 0; j < 2; j++) {
      const d = pk.subarray(j * KD, (j + 1) * KD), par = rsParity(d);
      for (let i = 0; i < CW; i++) {
        const v = i < KD ? d[i] : par[i - KD], k = base + 4 * (2 * i + j);
        cells[k] = v >> 6; cells[k + 1] = (v >> 4) & 3; cells[k + 2] = (v >> 2) & 3; cells[k + 3] = v & 3;
      }
    }
  }
  for (let k = 0; k < g.dataCells; k++) grid[g.pos[k]] = cells[k] ^ g.mask[k];
  return grid;
}
// ---------- 束ねる(複数の曲を1つのデータにする) ----------
async function makeBundle(files) {
  const list = [], parts = [];
  for (const f of files) { const b = new Uint8Array(await f.arrayBuffer()); list.push({n: f.name, s: b.length, t: f.type || '', c: crc32(b)}); parts.push(b); }
  const man = new TextEncoder().encode(JSON.stringify({files: list})), len = 8 + man.length + parts.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(len), dv = new DataView(out.buffer);
  out.set([0x4F, 0x42, 0x43, 0x31]); dv.setUint32(4, man.length, true); out.set(man, 8);
  let o = 8 + man.length; for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}
function readManifest(u8) {
  if (u8.length < 8 || u8[0] !== 0x4F || u8[1] !== 0x42 || u8[2] !== 0x43 || u8[3] !== 0x31) return null;
  const n = new DataView(u8.buffer, u8.byteOffset).getUint32(4, true);
  if (u8.length < 8 + n) return null;
  try { return {man: JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + n))), off: 8 + n}; } catch { return null; }
}
// ---------- 送る側:画面を1枚ずつ作る ----------
class Encoder {
  // 同じ曲なら同じ番号になる(設定を変えて表示し直しても、受け取り側は続きから受け取れる)
  constructor(bundle, preset, hold = 133, startId = 0) {
    this.p = preset; this.g = geom(preset); this.b = bundle; this.hold = hold;
    this.pi = PRESETS.indexOf(preset);
    this.K = Math.max(1, Math.ceil(bundle.length / SB));
    this.session = ((crc32(bundle) ^ (bundle.length * 2654435761)) & 0xFFFF) || 1;
    this.seq = Math.ceil(startId / this.g.NB);
  }
  get nextId() { return this.seq * this.g.NB; }
  symbol(id) {
    const out = new Uint8Array(SB), src = i => this.b.subarray(i * SB, Math.min(this.b.length, (i + 1) * SB));
    if (id < this.K) out.set(src(id));
    else for (const i of repairSet(this.K, id, this.session)) { const s = src(i); for (let k = 0; k < s.length; k++) out[k] ^= s[k]; }
    return out;
  }
  packet(id) {
    const pk = new Uint8Array(PKT), dv = new DataView(pk.buffer);
    pk[0] = MAGIC; pk[1] = OPT_VER; pk[2] = this.pi; pk[3] = Math.min(255, Math.round(this.hold / 4));
    dv.setUint16(4, this.session, true); dv.setUint32(6, id, true); dv.setUint32(10, this.b.length, true);
    pk.set(this.symbol(id), HDR); dv.setUint32(PKT - 4, crc32(pk, 0, PKT - 4), true);
    return pk;
  }
  next() { const f = this.seq++, out = []; for (let b = 0; b < this.g.NB; b++) out.push(this.packet(f * this.g.NB + b)); return frameCells(this.p, out); }
}
// 画面の絵(1マス=1画素)
function paint(p, grid, img) {
  const g = geom(p), W = g.W, d = img.data;
  const put = (x, y, v) => { const o = (y * W + x) * 4, c = PAL[v]; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 255; }
  const x0 = MARG, y0 = MARG, x1 = MARG + p.cols + 2 * BRD, y1 = MARG + p.rows + 2 * BRD;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (x < x0 + RING || x >= x1 - RING || y < y0 + RING || y >= y1 - RING) put(x, y, 0);
  const ox = MARG + BRD, oy = MARG + BRD;
  for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) put(ox + c, oy + r, grid[r * p.cols + c]);
}
// ---------- 受ける側:ファウンテン符号を元に戻す ----------
class Collector {
  constructor(session, len, S = SB) {
    this.session = session; this.len = len; this.S = S; this.K = Math.max(1, Math.ceil(len / S));
    this.known = new Array(this.K).fill(null); this.count = 0; this.seen = new Set(); this.wait = new Map(); this.frames = 0; this.ec = 0;
  }
  add(seq, sym) {
    if (this.seen.has(seq) || this.count >= this.K) return false;
    this.seen.add(seq); this.frames++;
    if (seq < this.K) { this.solve(seq, sym); this.maybeElim(); return true; }
    const set = new Set(repairSet(this.K, seq, this.session)), data = sym.slice();
    for (const i of [...set]) if (this.known[i]) { const k = this.known[i]; for (let j = 0; j < data.length; j++) data[j] ^= k[j]; set.delete(i); }
    if (!set.size) return true;
    if (set.size === 1) { this.solve([...set][0], data); return true; }
    const e = {set, data}; for (const i of set) { let a = this.wait.get(i); if (!a) this.wait.set(i, a = []); a.push(e); }
    this.maybeElim();
    return true;
  }
  solve(i0, d0) {
    const q = [[i0, d0]];
    while (q.length) {
      const [i, d] = q.pop(); if (this.known[i]) continue;
      this.known[i] = d; this.count++;
      const ws = this.wait.get(i); if (!ws) continue; this.wait.delete(i);
      for (const e of ws) {
        if (!e.set.has(i)) continue; e.set.delete(i);
        for (let j = 0; j < e.data.length; j++) e.data[j] ^= d[j];
        if (e.set.size === 1) { const r = [...e.set][0]; e.set.clear(); q.push([r, e.data]); }
      }
    }
  }
  maybeElim() { if (this.K - this.count <= 400 && this.frames >= this.K) this.elim(); }
  // 残りが少ないときは、たまった式をまとめて解く(ガウスの消去法)
  elim() {
    const unk = []; for (let i = 0; i < this.K; i++) if (!this.known[i]) unk.push(i);
    const u = unk.length; if (!u || u > 400) return;
    const eqs = new Set(); for (const ws of this.wait.values()) for (const e of ws) if (e.set.size) eqs.add(e);
    if (eqs.size < u || eqs.size < (this.lastEq || 0)) return;
    this.lastEq = eqs.size + Math.max(3, u >> 4);
    const col = new Map(unk.map((v, i) => [v, i])), Wd = (u + 31) >> 5, rows = [];
    for (const e of eqs) { const bits = new Uint32Array(Wd); for (const i of e.set) { const c = col.get(i); bits[c >> 5] |= 1 << (c & 31); } rows.push({bits, data: e.data.slice()}); }
    // まず0と1だけで解けるか確かめる(速い)。解けるときだけ中身を計算する
    {
      const pb = new Array(u).fill(null); let rank = 0;
      for (const row of rows) {
        const bits = row.bits.slice();
        for (let c = 0; c < u; c++) { if (!(bits[c >> 5] >>> (c & 31) & 1)) continue; const p = pb[c]; if (!p) { pb[c] = bits; rank++; break; } for (let k = 0; k < Wd; k++) bits[k] ^= p[k]; }
        if (rank === u) break;
      }
      if (rank < u) return;
    }
    const piv = new Array(u).fill(null);
    for (const row of rows) {
      for (let c = 0; c < u; c++) {
        if (!(row.bits[c >> 5] >>> (c & 31) & 1)) continue;
        const p = piv[c];
        if (!p) { piv[c] = row; break; }
        for (let k = 0; k < Wd; k++) row.bits[k] ^= p.bits[k];
        for (let k = 0; k < row.data.length; k++) row.data[k] ^= p.data[k];
      }
    }
    if (piv.some(p => !p)) return;
    for (let c = u - 1; c >= 0; c--) {
      const p = piv[c];
      for (let c2 = c + 1; c2 < u; c2++) if (p.bits[c2 >> 5] >>> (c2 & 31) & 1) { const q = piv[c2]; for (let k = 0; k < p.data.length; k++) p.data[k] ^= q.data[k]; }
    }
    for (let c = 0; c < u; c++) this.solve(unk[c], piv[c].data);
  }
  done() { return this.count >= this.K; }
  prefix() { let n = 0; while (n < this.K && this.known[n]) n++; const out = new Uint8Array(Math.min(this.len, n * this.S)); for (let i = 0; i * this.S < out.length; i++) out.set(this.known[i].subarray(0, Math.min(this.S, out.length - i * this.S)), i * this.S); return out; }
  bundle() { return this.prefix(); }
}
// ---------- 受ける側:カメラの画像からコードを読む ----------
function homography(src, dst) {
  const A = [], bb = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); bb.push(u);
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); bb.push(v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null;
    [A[c], A[p]] = [A[p], A[c]]; [bb[c], bb[p]] = [bb[p], bb[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) { for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; bb[r] -= f * bb[c]; } }
  }
  return bb.map((v, i) => v / A[i][i]);
}
class Reader {
  constructor() { this.seen = new Set(); }
  alloc(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; const hw = w >> 1, hh = h >> 1; this.hw = hw; this.hh = hh;
    this.gray = new Uint8Array(hw * hh); this.integ = new Uint32Array((hw + 1) * (hh + 1));
    this.lab = new Int32Array(hw * hh); this.stack = new Int32Array(hw * hh);
  }
  // 1枚の画像を読む。hint = 前回見つけた位置({quad, p})
  read(img, hint) {
    const {width: w, height: h, data: d} = img; this.alloc(w, h); this.mean = null;
    if (hint) { const r = this.tryQuad(d, hint.quad, hint.p); if (r && r.ok) return r; }
    const quads = this.find(d); let best = null;
    for (const q of quads) { const r = this.tryQuad(d, q, null); if (r && r.ok) return r; if (r && (!best || r.corr > best.corr)) best = r; }
    return best;
  }
  find(d) {
    const {w, hw, hh, gray, integ, lab, stack} = this;
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
      const o = (2 * y * w + 2 * x) * 4, o2 = o + w * 4;
      gray[y * hw + x] = (d[o] + 2 * d[o + 1] + d[o + 2] + d[o + 4] + 2 * d[o + 5] + d[o + 6] + d[o2] + 2 * d[o2 + 1] + d[o2 + 2] + d[o2 + 4] + 2 * d[o2 + 5] + d[o2 + 6]) >> 4;
    }
    const W1 = hw + 1;
    for (let y = 0; y < hh; y++) { let row = 0; for (let x = 0; x < hw; x++) { row += gray[y * hw + x]; integ[(y + 1) * W1 + x + 1] = integ[y * W1 + x + 1] + row; } }
    const R = Math.max(6, Math.round(Math.min(hw, hh) / 18));
    this.R = R;
    const mean = (x, y) => { const x0 = Math.max(0, x - R), x1 = Math.min(hw, x + R + 1), y0 = Math.max(0, y - R), y1 = Math.min(hh, y + R + 1); return (integ[y1 * W1 + x1] - integ[y0 * W1 + x1] - integ[y1 * W1 + x0] + integ[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0)); };
    this.mean = mean;
    for (let i = 0; i < hw * hh; i++) lab[i] = 0;
    for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const i = y * hw + x, m = mean(x, y); if (gray[i] < m * 0.75 && gray[i] < 150) lab[i] = -1; }
    const comps = []; let id = 0;
    for (let s = 0; s < hw * hh; s++) {
      if (lab[s] !== -1) continue;
      id++; let sp = 0; stack[sp++] = s; lab[s] = id;
      const c = {n: 0, minS: 1e9, maxS: -1e9, minD: 1e9, maxD: -1e9, x0: 1e9, x1: -1, y0: 1e9, y1: -1};
      while (sp) {
        const i = stack[--sp], x = i % hw, y = (i - x) / hw; c.n++;
        const S = x + y, D = x - y;
        if (S < c.minS) { c.minS = S; c.tl = [x, y]; } if (S > c.maxS) { c.maxS = S; c.br = [x, y]; }
        if (D > c.maxD) { c.maxD = D; c.tr = [x, y]; } if (D < c.minD) { c.minD = D; c.bl = [x, y]; }
        if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
        if (x > 0 && lab[i - 1] === -1) { lab[i - 1] = id; stack[sp++] = i - 1; }
        if (x < hw - 1 && lab[i + 1] === -1) { lab[i + 1] = id; stack[sp++] = i + 1; }
        if (y > 0 && lab[i - hw] === -1) { lab[i - hw] = id; stack[sp++] = i - hw; }
        if (y < hh - 1 && lab[i + hw] === -1) { lab[i + hw] = id; stack[sp++] = i + hw; }
      }
      if (c.x1 - c.x0 > hw * 0.12 && c.y1 - c.y0 > hh * 0.12) comps.push(c);
    }
    comps.sort((a, b) => b.n - a.n);
    return comps.slice(0, 4).map(c => [c.tl, c.tr, c.br, c.bl].map(([x, y], k) => this.refine(d, 2 * x + 1, 2 * y + 1, k)));
  }
  // 角の位置を、元の大きさの画像で詰める
  refine(d, cx, cy, k) {
    const {w, h} = this, r = 4, m = this.mean ? this.mean(Math.min(this.hw - 1, cx >> 1), Math.min(this.hh - 1, cy >> 1)) : 128;
    let best = null, bv = -1e9;
    for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) {
      const o = (y * w + x) * 4, l = (d[o] + 2 * d[o + 1] + d[o + 2]) >> 2;
      if (l >= m * 0.75) continue;
      const v = k === 0 ? -(x + y) : k === 1 ? x - y : k === 2 ? x + y : y - x;
      if (v > bv) { bv = v; best = [x + 0.5, y + 0.5]; }
    }
    return best || [cx, cy];
  }
  sampler(d, H) {
    const {w, h} = this, off = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]];
    return (gx, gy, out) => {
      let r = 0, g = 0, b = 0;
      for (const [ox, oy] of off) {
        const X = gx + ox, Y = gy + oy, z = H[6] * X + H[7] * Y + 1;
        const xi = Math.floor((H[0] * X + H[1] * Y + H[2]) / z), yi = Math.floor((H[3] * X + H[4] * Y + H[5]) / z);
        if (xi < 0 || yi < 0 || xi >= w || yi >= h) return false;
        const o = (yi * w + xi) * 4; r += d[o]; g += d[o + 1]; b += d[o + 2];
      }
      out[0] = r / 5; out[1] = g / 5; out[2] = b / 5; return true;
    };
  }
  pilotScore(d, p, Qo) {
    const g = geom(p), Gc = [[-BRD, -BRD], [p.cols + BRD, -BRD], [p.cols + BRD, p.rows + BRD], [-BRD, p.rows + BRD]];
    const H = homography(Gc, Qo); if (!H) return null;
    const smp = this.sampler(d, H), px = [0, 0, 0], meas = [], exp = [];
    for (let c = 0; c < p.cols; c++) {
      if (smp(c + 0.5, 0.5, px)) { meas.push(px.slice()); exp.push(g.top[c]); }
      if (smp(c + 0.5, p.rows - 0.5, px)) { meas.push(px.slice()); exp.push(g.bot[c]); }
    }
    if (meas.length < p.cols) return null;
    const lm = meas.map(([r, gg, b]) => 0.299 * r + 0.587 * gg + 0.114 * b), le = exp.map(v => PLUM[v]);
    const n = lm.length, ma = lm.reduce((a, b) => a + b) / n, mb = le.reduce((a, b) => a + b) / n;
    let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const a = lm[i] - ma, b = le[i] - mb; sab += a * b; saa += a * a; sbb += b * b; }
    return {corr: sab / Math.sqrt(saa * sbb || 1), H, meas, exp};
  }
  align(d, p, Qo, base) {
    let Q = Qo.map(v => v.slice()), best = base;
    const cell = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]) / (p.cols + 2 * BRD);
    for (const s of [cell * 0.5, cell * 0.25, cell * 0.12]) {
      for (let it = 0; it < 2; it++) {
        let moved = false;
        for (let k = 0; k < 4; k++) for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) {
          const T = Q.map(v => v.slice()); T[k][0] += dx; T[k][1] += dy;
          const r = this.pilotScore(d, p, T);
          if (r && r.corr > best.corr + 1e-4) { best = r; Q = T; moved = true; }
        }
        if (!moved) break;
      }
    }
    return {Q, best};
  }
  tryQuad(d, quad, hp) {
    const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const Q = hp ? quad : L(quad[0], quad[1]) >= L(quad[0], quad[3]) ? quad : [quad[1], quad[2], quad[3], quad[0]];
    const syms = [[0, 1, 2, 3], [2, 3, 0, 1], [1, 0, 3, 2], [3, 2, 1, 0]];
    const tries = hp ? [[hp, 0]] : [];
    if (!hp) for (const p of [PRESETS[1], PRESETS[2], PRESETS[3], PRESETS[0]]) for (let o = 0; o < 4; o++) tries.push([p, o]);
    let best = null;
    for (const [p, o] of tries) {
      const Qo = syms[o].map(i => Q[i]), r = this.pilotScore(d, p, Qo);
      if (r && (!best || r.corr > best.corr)) best = {...r, p, Qo};
    }
    if (!best || best.corr < 0.5) return null;
    { const a = this.align(d, best.p, best.Qo, best); best = {...a.best, p: best.p, Qo: a.Q}; }
    const {p, H, meas, exp} = best, g = geom(p), Qo = best.Qo;
    const cellPx = Math.hypot(Qo[1][0] - Qo[0][0], Qo[1][1] - Qo[0][1]) / (p.cols + 2 * BRD);
    const res = {quad: Qo, p, corr: best.corr, cellPx, packets: [], bands: g.NB, okBands: 0, dupBands: 0, conf: 0, ok: false};
    if (best.corr < 0.7) return res;
    // 案内のマスで色の基準を作る(画面の色合いやカメラの色のくせに合わせる)
    const cen = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
    meas.forEach((m, i) => { const c = cen[exp[i]]; c[0] += m[0]; c[1] += m[1]; c[2] += m[2]; c[3]++; });
    if (cen.some(c => !c[3])) return res;
    cen.forEach(c => { c[0] /= c[3]; c[1] /= c[3]; c[2] /= c[3]; });
    const smp = this.sampler(d, H), px = [0, 0, 0];
    // マスの読み取り(色番号と自信の度合い)
    const cellOf = (k, out) => {
      const pos = g.pos[k], r = (pos / p.cols) | 0, c = pos - r * p.cols;
      if (!smp(c + 0.5, r + 0.5, px)) return false;
      let b1 = 0, d1 = 1e18, d2 = 1e18;
      for (let q = 0; q < 4; q++) { const e = cen[q], dd = (px[0] - e[0]) ** 2 + (px[1] - e[1]) ** 2 + (px[2] - e[2]) ** 2; if (dd < d1) { d2 = d1; d1 = dd; b1 = q; } else if (dd < d2) d2 = dd; }
      out.v = b1 ^ g.mask[k]; out.c = 1 - Math.sqrt(d1 / (d2 || 1)); return true;
    };
    const o = {v: 0, c: 0}, bytes = new Uint8Array(2 * CW), conf = new Float32Array(2 * CW);
    let confSum = 0, confN = 0;
    for (let b = 0; b < g.NB; b++) {
      const base = b * g.bandCells;
      // まず頭の部分だけ読んで、もう受け取った帯なら重い計算を飛ばす
      let hv = [];
      for (let i = 0; i < HDR; i++) { let v = 0; for (let q = 0; q < 4; q++) { if (!cellOf(base + 4 * (2 * i) + q, o)) { hv = null; break; } v = (v << 2) | o.v; } if (!hv) break; hv.push(v); }
      if (hv && hv[0] === MAGIC) {
        const sess = hv[4] | hv[5] << 8, id = (hv[6] | hv[7] << 8 | hv[8] << 16 | hv[9] << 24) >>> 0;
        if (this.seen.has(sess + ':' + id)) { res.dupBands++; res.okBands++; continue; }
      }
      let okb = true;
      for (let k = 0; k < 2 * CW; k++) {
        let v = 0, cmin = 1;
        for (let q = 0; q < 4; q++) { if (!cellOf(base + 4 * k + q, o)) { okb = false; break; } v = (v << 2) | o.v; if (o.c < cmin) cmin = o.c; }
        if (!okb) break;
        bytes[k] = v; conf[k] = cmin; confSum += cmin; confN++;
      }
      if (!okb) continue;
      const pk = new Uint8Array(PKT), cw = new Uint8Array(CW);
      for (let j = 0; j < 2 && okb; j++) {
        const cf = new Float32Array(CW);
        for (let i = 0; i < CW; i++) { cw[i] = bytes[2 * i + j]; cf[i] = conf[2 * i + j]; }
        const orig = cw.slice();
        let r = rsFix(cw, null);
        if (r < 0) {
          // 自信のないバイトを「分からない」として直す(消失訂正)
          const order = [...Array(CW).keys()].sort((a, b) => cf[a] - cf[b]);
          for (const n of [12, 24, 36]) { cw.set(orig); r = rsFix(cw, order.slice(0, n)); if (r >= 0) break; }
        }
        if (r < 0) okb = false; else pk.set(cw.subarray(0, KD), j * KD);
      }
      if (!okb) continue;
      const dv = new DataView(pk.buffer);
      if (pk[0] !== MAGIC || pk[1] !== OPT_VER || dv.getUint32(PKT - 4, true) !== crc32(pk, 0, PKT - 4)) continue;
      const sess = dv.getUint16(4, true), id = dv.getUint32(6, true);
      this.seen.add(sess + ':' + id); if (this.seen.size > 200000) this.seen.clear();
      res.okBands++;
      res.packets.push({session: sess, id, len: dv.getUint32(10, true), preset: pk[2], hold: pk[3] * 4, sym: pk.slice(HDR, HDR + SB)});
    }
    res.conf = confN ? confSum / confN : 0;
    res.ok = res.okBands > 0;
    return res;
  }
}
// ---------- 読み取りの段取り:見つけた後はコードの周りだけを、ちょうどよい大きさで解析する ----------
class Proc {
  constructor() { this.reader = new Reader(); this.last = null; this.miss = 0; this.cv = null; this.ctx = null; }
  canvas(w, h) {
    if (!this.cv) { this.cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas'); this.ctx = this.cv.getContext('2d', {willReadFrequently: true}); }
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    return this.ctx;
  }
  // src = ImageBitmap か video。W,H = 元の大きさ
  run(src, W, H) {
    const t0 = performance.now(), L = this.last;
    let sx = 0, sy = 0, sw = W, sh = H, sc = Math.min(1, 1280 / W), hint = null;
    if (L) {
      const xs = L.quad.map(q => q[0]), ys = L.quad.map(q => q[1]), m = (Math.max(...xs) - Math.min(...xs)) * 0.12;
      sx = Math.max(0, Math.floor(Math.min(...xs) - m)); sy = Math.max(0, Math.floor(Math.min(...ys) - m));
      sw = Math.min(W, Math.ceil(Math.max(...xs) + m)) - sx; sh = Math.min(H, Math.ceil(Math.max(...ys) + m)) - sy;
      // マスが大きく写っているときは縮めて計算を軽くする(1マス4.5画素ほどあれば十分読める)
      sc = Math.min(1, Math.max(0.4, Math.round(4.6 / L.cellPx * 20) / 20));
    }
    const cw = Math.max(16, Math.round(sw * sc)), ch = Math.max(16, Math.round(sh * sc)), ctx = this.canvas(cw, ch);
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, cw, ch);
    const img = ctx.getImageData(0, 0, cw, ch), fx = cw / sw, fy = ch / sh;
    if (L) hint = {quad: L.quad.map(([x, y]) => [(x - sx) * fx, (y - sy) * fy]), p: L.p};
    const r = this.reader.read(img, hint);
    const out = {ms: 0, found: false, ok: false, packets: [], okBands: 0, dupBands: 0, bands: 0, conf: 0, cellPx: 0, corr: 0, scale: sc, roi: !!L};
    if (r && r.corr >= 0.7) {
      const quad = r.quad.map(([x, y]) => [x / fx + sx, y / fy + sy]), cellPx = r.cellPx / fx;
      Object.assign(out, {found: true, ok: r.ok, quad, packets: r.packets, okBands: r.okBands, dupBands: r.dupBands, bands: r.bands, conf: r.conf, cellPx, corr: r.corr, preset: PRESETS.indexOf(r.p)});
      this.last = {quad, p: r.p, cellPx}; this.miss = 0;
    } else if (++this.miss > 2) this.last = null;
    out.ms = performance.now() - t0;
    return out;
  }
}
// ワーカー(裏の計算役)として読み込まれたとき
if (typeof window === 'undefined' && typeof importScripts === 'function') {
  const proc = new Proc();
  self.onmessage = e => {
    if (e.data.reset) { proc.last = null; proc.miss = 0; return; }
    const {bmp} = e.data;
    let out;
    try { out = proc.run(bmp, bmp.width, bmp.height); } catch (err) { out = {error: String(err && err.message || err)}; }
    try { bmp.close(); } catch {}
    self.postMessage(out, (out.packets || []).map(p => p.sym.buffer));
  };
}
if (typeof window !== 'undefined') {
// ---------- 受け取り画面(Otobaco 本体で使う。色や形は Otobaco のデザインに合わせる) ----------
const CSS = `
.obo-back{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:12px}
.obo-card{width:min(1060px,100%);max-height:calc(100vh - 24px);overflow:auto;background:light-dark(#ffffff,#1f2127);color:var(--ink,#141a26);border:1px solid var(--line2,#d0d5dd);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.32)}
.obo-h{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,#e3e6eb);position:sticky;top:0;background:inherit;z-index:2}
.obo-h h3{margin:0;font-size:calc(18px*var(--fz,1));flex:1;min-width:0}
.obo-chip{display:inline-flex;align-items:center;gap:6px;max-width:45%;padding:3px 12px;border-radius:99px;background:color-mix(in srgb,var(--acc,#1f6feb) 14%,transparent);color:var(--ink,#141a26);font-size:calc(13px*var(--fz,1));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.obo-chip b{color:var(--acc,#1f6feb)}
.obo-b{padding:14px 16px 18px}
.obo-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:18px;align-items:start}
@media (max-width:760px){.obo-grid{grid-template-columns:1fr}}
.obo-qr{text-align:center}.obo-qr canvas{width:100%;max-width:280px;height:auto;image-rendering:pixelated;border:1px solid var(--line,#e3e6eb);border-radius:10px;background:#fff}
.obo-ol{margin:8px 0;padding-left:1.4em;line-height:1.7;font-size:calc(15px*var(--fz,1))}
.obo-cam{position:relative;background:#111;border-radius:10px;overflow:hidden;aspect-ratio:16/9}
.obo-cam video,.obo-cam canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.obo-cam.mir video,.obo-cam.mir canvas{transform:scaleX(-1)}
.obo-camctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}
.obo-camctl select{flex:1 1 180px;min-width:0;min-height:40px}
.obo-camctl button{min-height:40px;gap:6px}
.obo-af{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:calc(13px*var(--fz,1))}
.obo-af>span{color:var(--sub,#5b6474);font-weight:700}
.obo-af .seg{display:inline-flex}
.obo-af input[type=range]{flex:1 1 160px;accent-color:var(--acc,#1f6feb)}
.obo-af small{color:var(--sub,#5b6474)}
.obo-camctl button[aria-pressed=true]{background:color-mix(in srgb,var(--acc,#1f6feb) 16%,transparent);border-color:var(--acc,#1f6feb);color:var(--ink,#141a26)}
.obo-st{margin:8px 0 0;font-size:calc(14px*var(--fz,1));font-weight:600;min-height:1.5em;color:var(--sub,#5b6474)}
.obo-gauge{display:block;width:100%;max-width:320px;margin:0 auto -6px}
.obo-gnum{font:800 36px/1 system-ui,sans-serif;fill:var(--ink,#141a26);font-variant-numeric:tabular-nums}
.obo-gunit{font:600 13px system-ui,sans-serif;fill:var(--sub,#5b6474)}
.obo-glab{font:700 14px system-ui,sans-serif}
.obo-gtick{font:600 11px system-ui,sans-serif;fill:var(--sub,#5b6474)}
.obo-prog{display:flex;align-items:baseline;gap:10px;margin:6px 0 4px}
.obo-prog b{font-size:calc(26px*var(--fz,1));font-variant-numeric:tabular-nums}
.obo-prog span{color:var(--sub,#5b6474);font-size:calc(14px*var(--fz,1))}
.obo-bar{height:10px;border-radius:5px;background:var(--line,#e3e6eb);overflow:hidden}.obo-bar>i{display:block;height:100%;width:0;background:var(--acc,#1f6feb);transition:width .3s}
.obo-adv{display:flex;gap:10px;align-items:flex-start;margin:12px 0 6px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--c) 12%,transparent);border-left:4px solid var(--c);font-size:calc(14px*var(--fz,1));line-height:1.55}
.obo-adv b{display:block;font-size:calc(15px*var(--fz,1))}
.obo-adv .ic{flex:none;width:22px;height:22px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:800;font-size:14px;margin-top:1px}
.obo-kv{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:8px 0}
.obo-kv div{padding:6px 10px;border-radius:8px;background:color-mix(in srgb,var(--ink,#141a26) 5%,transparent)}
.obo-kv span{display:block;color:var(--sub,#5b6474);font-size:calc(12px*var(--fz,1))}
.obo-kv b{font-variant-numeric:tabular-nums;font-size:calc(15px*var(--fz,1))}
.obo-files{margin:6px 0;padding-left:1.2em;font-size:calc(14px*var(--fz,1));line-height:1.6}
.obo-tip{font-size:calc(13px*var(--fz,1));color:var(--sub,#5b6474);line-height:1.6;margin:8px 0 0}
.obo-err{color:light-dark(#c42b1c,#ff9aa2);font-weight:700}
.obo-done{font-size:calc(26px*var(--fz,1));font-weight:800;margin:4px 0 8px}
`;
function el(tag, attrs, ...kids) { const e = document.createElement(tag); if (attrs) for (const k in attrs) { if (k.startsWith('on')) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); } for (const k of kids) if (k != null) e.append(k.nodeType ? k : document.createTextNode(String(k))); return e; }
const fmtB = b => b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB';
const fmtT = s => { s = Math.max(0, Math.round(s)); return s >= 60 ? `${Math.floor(s / 60)}分${String(s % 60).padStart(2, '0')}秒` : `${s}秒`; };
// ---- 速度ゲージ(半円のメーター) ----
const G_MAX = 50, G_ZONES = [[0, 8, '#e5534b', '遅い'], [8, 20, '#d4a72c', 'ふつう'], [20, G_MAX, null, '速い']];
function gaugeSVG() {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 260 180'); s.setAttribute('class', 'obo-gauge'); s.setAttribute('role', 'img');
  const cx = 130, cy = 116, R = 92;
  const pt = (v, r) => { const a = Math.PI * (1 - Math.min(G_MAX, Math.max(0, v)) / G_MAX); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const arc = (a, b, r) => { const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
  let h = `<path d="${arc(0, G_MAX, R)}" fill="none" stroke="var(--line,#e3e6eb)" stroke-width="14" stroke-linecap="round"/>`;
  for (const [a, b, c] of G_ZONES) h += `<path d="${arc(a + 0.4, b - 0.4, R + 13)}" fill="none" stroke="${c || 'var(--acc,#1f6feb)'}" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
  h += `<path id="gv" d="${arc(0, 0.01, R)}" fill="none" stroke="var(--acc,#1f6feb)" stroke-width="14" stroke-linecap="round"/>`;
  for (const v of [0, 10, 20, 30, 40, 50]) { const [x1, y1] = pt(v, R - 12), [x2, y2] = pt(v, R - 18), [x, y] = pt(v, R - 30); h += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--sub,#5b6474)" stroke-width="2"/><text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" class="obo-gtick">${v}</text>`; }
  h += `<line id="gn" x1="${cx}" y1="${cy}" x2="${cx - R + 40}" y2="${cy}" stroke="var(--ink,#141a26)" stroke-width="3.5" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="7" fill="var(--ink,#141a26)"/>`;
  h += `<text x="${cx}" y="${cy + 44}" text-anchor="middle"><tspan id="gnum" class="obo-gnum">0</tspan><tspan class="obo-gunit" dx="6">KB/秒</tspan></text>`;
  h += `<text id="glab" x="${cx}" y="${cy + 64}" text-anchor="middle" class="obo-glab" fill="var(--sub,#5b6474)">—</text>`;
  s.innerHTML = h;
  s.set = v => {
    const [x, y] = pt(v, R - 40), zone = G_ZONES.find(([a, b]) => v < b) || G_ZONES[2], col = zone[2] || 'var(--acc,#1f6feb)';
    s.querySelector('#gn').setAttribute('x2', x.toFixed(1)); s.querySelector('#gn').setAttribute('y2', y.toFixed(1));
    s.querySelector('#gv').setAttribute('d', arc(0, Math.max(0.01, Math.min(G_MAX, v)), R)); s.querySelector('#gv').setAttribute('stroke', col);
    s.querySelector('#gnum').textContent = v >= 10 ? Math.round(v) : v.toFixed(1);
    const lab = s.querySelector('#glab'); lab.textContent = zone[3]; lab.setAttribute('fill', col);
    s.setAttribute('aria-label', `受け取りの速さ 毎秒${v.toFixed(1)}KB(${zone[3]})`);
  };
  return s;
}
// ---- 状態から、おすすめを考える ----
function advise(m) {
  const P = PRESETS, H = HOLDS, pi = m.preset, hi = H.findIndex(h => Math.abs(h.ms - m.hold) < 8);
  const up = (k, txt) => ({c: 'var(--acc,#1f6feb)', i: '↑', t: '速くできます', d: txt});
  const warn = txt => ({c: '#d4a72c', i: '!', t: '読み取りが不安定です', d: txt});
  const ok = txt => ({c: '#2da44e', i: '✓', t: 'よい状態です', d: txt});
  if (m.age > 2) return warn('コードが見えていません。スマホの画面全体がカメラに写るようにしてください。');
  if (m.ratio >= 0.85) {
    if (pi >= 0 && pi < P.length - 1) {
      const nx = P[pi + 1], need = m.cellPx * geom(P[pi]).W / geom(nx).W;
      if (need >= 3.9) return up(0, `余裕があります。スマホで「マス目の細かさ」を「${nx.name}」に上げると、約${(geom(nx).perFrame / geom(P[pi]).perFrame).toFixed(1)}倍速くなります。`);
    }
    if (hi >= 0 && hi < H.length - 1 && m.proc >= 1.7 * 1000 / H[hi + 1].ms) return up(0, `余裕があります。スマホで「切り替えの速さ」を「${H[hi + 1].name}」に上げると速くなります。`);
    return ok('この端末ではいまの設定がいちばん速い状態です。このまま置いておいてください。');
  }
  if (m.proc < 1.3 * m.disp) return warn(`この端末の処理が追いついていません。${hi > 0 ? `スマホで「切り替えの速さ」を「${H[hi - 1].name}」に下げると、かえって速くなります。` : 'スマホの「マス目の細かさ」を下げてください。'}`);
  if (m.cellPx < 3.9) return warn(`マスが小さく写っています。スマホを近づけるか、${pi > 0 ? `「マス目の細かさ」を「${P[pi - 1].name}」に下げてください。` : '画面の明るさを上げてください。'}`);
  if (m.conf < 0.45) return warn('ぼやけているか、反射しているようです。少し離す・角度を変える・部屋を明るくする、を試してください。');
  if (m.ratio >= 0.5) return ok('順調に読み取れています。');
  return warn('読み落としが多めです。スマホが動かないように立てかけて固定してください。');
}
function openReceive(opt = {}) {
  if (!document.getElementById('obo-css')) document.head.append(el('style', {id: 'obo-css'}, CSS));
  let stream = null, alive = true, col = null, t0 = 0, man = null, finished = false, busy = false, worker = null, proc = null, lastOut = null, gauge = null;
  const st = {cam: 0, procN: 0, bandsOk: 0, bands: 0, conf: 0, confN: 0, cellPx: 0, preset: -1, hold: 133, last: 0, ids: [], cnt: [], win: []};
  const video = el('video', {playsinline: '', muted: '', autoplay: ''}); video.muted = true;
  const ov = el('canvas'), octx = ov.getContext('2d');
  const stTxt = el('p', {class: 'obo-st', 'aria-live': 'polite'}, 'カメラを準備しています…');
  const close = () => { alive = false; try { stream?.getTracks().forEach(t => t.stop()); } catch {} try { worker?.terminate(); } catch {} back.remove(); opt.onClose?.(); };
  const body = el('div', {class: 'obo-b'});
  const back = el('div', {class: 'obo-back'}, el('div', {class: 'obo-card', role: 'dialog', 'aria-modal': 'true'},
    el('div', {class: 'obo-h'}, el('h3', null, '画面のコードで受け取る'),
      opt.destLabel ? el('span', {class: 'obo-chip', title: '受け取った曲を入れる分類'}, '入れる分類 ', el('b', null, opt.destLabel)) : null,
      el('button', {class: 'ic ghost', 'aria-label': '閉じる', onclick: close}, '✕')), body));
  document.body.append(back);
  const cam = el('div', {class: 'obo-cam'}, video, ov);
  // カメラの切り替えと、表示の左右反転(読み取りには関係しない。見やすさのため)
  const CAM_KEY = 'oba.camera';
  let camPref = {}; try { camPref = JSON.parse(localStorage.getItem(CAM_KEY) || '{}'); } catch {}
  const saveCam = () => { try { localStorage.setItem(CAM_KEY, JSON.stringify(camPref)); } catch {} };
  const camSel = el('select', {'aria-label': '使うカメラ'}); camSel.hidden = true;
  const mirBtn = el('button', {class: 'ghost', type: 'button', 'aria-pressed': 'false', title: '表示を左右反転します(読み取りには影響しません)'}, '⇆ 左右反転');
  let curDev = '';
  const setMirror = on => { cam.classList.toggle('mir', on); mirBtn.setAttribute('aria-pressed', String(on)); };
  mirBtn.onclick = () => { const on = !cam.classList.contains('mir'); setMirror(on); (camPref.mir ||= {})[curDev || 'default'] = on; saveCam(); };
  camSel.onchange = () => { camPref.id = camSel.value; saveCam(); startCam(camSel.value); };
  const camCtl = el('div', {class: 'obo-camctl'}, camSel, mirBtn);
  // ピント(オートフォーカス)の扱い:自動/読めたら固定(おすすめ)/手動
  let track = null, afMode = 'lock', afLocked = false, afCap = null, afLostAt = 0;
  const afSeg = el('span', {class: 'seg', role: 'group', 'aria-label': 'ピント'});
  const afSlider = el('input', {type: 'range', 'aria-label': 'ピントの位置'}); afSlider.hidden = true;
  const afNote = el('small');
  const afBox = el('div', {class: 'obo-af'}, el('span', null, 'ピント'), afSeg, afSlider, afNote);
  const AF_MODES = [['auto', '自動'], ['lock', '読めたら固定'], ['manual', '手動']];
  const applyAF = async c => { try { await track?.applyConstraints({advanced: [c]}); return true; } catch { return false; } };
  async function setAF(mode, save = true) {
    afMode = mode; afLocked = false;
    [...afSeg.children].forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    if (save) { (camPref.af ||= {})[curDev || 'default'] = mode; saveCam(); }
    afSlider.hidden = mode !== 'manual' || !afCap?.focusDistance;
    if (!afCap) return;
    if (mode === 'manual' && afCap.focusDistance) {
      const fd = camPref.fd?.[curDev || 'default'] ?? track?.getSettings?.().focusDistance ?? afCap.focusDistance.min;
      afSlider.value = fd; await applyAF({focusMode: 'manual', focusDistance: +fd});
      afNote.textContent = '映像を見ながら、コードがくっきりする位置に合わせてください';
    } else if (afCap.modes.includes('continuous')) { await applyAF({focusMode: 'continuous'}); afNote.textContent = mode === 'lock' ? 'コードが読めた時点でピントを止めます' : ''; }
  }
  // 読めたらピントを止める(ピントが前後に動き続けてぼやけるのを防ぐ)
  async function lockAF() {
    if (!afCap || afLocked) return; afLocked = true;
    const cur = track?.getSettings?.().focusDistance;
    const ok = afCap.modes.includes('manual') ? await applyAF(cur != null ? {focusMode: 'manual', focusDistance: cur} : {focusMode: 'manual'})
      : afCap.modes.includes('single-shot') ? await applyAF({focusMode: 'single-shot'}) : false;
    afNote.textContent = ok ? 'ピントを固定しました' : 'このカメラはピントを固定できません';
  }
  afSlider.oninput = () => { (camPref.fd ||= {})[curDev || 'default'] = +afSlider.value; saveCam(); applyAF({focusMode: 'manual', focusDistance: +afSlider.value}); };
  for (const [m, n] of AF_MODES) afSeg.append(el('button', {type: 'button', 'data-m': m, onclick: () => setAF(m)}, n));
  function setupAF(tr) {
    track = tr; afCap = null;
    const cap = tr.getCapabilities?.() || {}, modes = cap.focusMode || [];
    if (modes.includes('continuous') || modes.includes('manual')) afCap = {modes, focusDistance: cap.focusDistance && cap.focusDistance.max > cap.focusDistance.min ? cap.focusDistance : null};
    if (afCap?.focusDistance) { afSlider.min = afCap.focusDistance.min; afSlider.max = afCap.focusDistance.max; afSlider.step = afCap.focusDistance.step || (afCap.focusDistance.max - afCap.focusDistance.min) / 100; }
    afSeg.hidden = !afCap;
    [...afSeg.children].forEach(b => { if (b.dataset.m === 'manual') b.hidden = !afCap?.focusDistance; });
    if (!afCap) { afSlider.hidden = true; afNote.textContent = 'このカメラはピントの切り替えに対応していません(ピントが固定のカメラかもしれません)'; return; }
    let m = camPref.af?.[curDev || 'default'] || 'lock'; if (m === 'manual' && !afCap.focusDistance) m = 'lock';
    setAF(m, false);
  }
  const qr = opt.url && opt.qr ? opt.qr(opt.url) : null;
  body.append(el('div', {class: 'obo-grid'},
    el('div', null, qr ? el('div', {class: 'obo-qr'}, qr) : null,
      el('ol', {class: 'obo-ol'},
        el('li', null, 'スマホのカメラでQRを読み、出てきたリンクを開く'),
        el('li', null, '開いたページで曲を選び、「コードを表示する」を押す'),
        el('li', null, 'スマホを横向きにして、画面の明るさを最大にする'),
        el('li', null, 'スマホの画面を、このカメラに向けて立てかける'))),
    el('div', null, cam, camCtl, afBox, stTxt, el('p', {class: 'obo-tip'}, '読み取りが始まると、速さのメーターと、もっと速くするためのおすすめが表示されます。'))));
  // 受け取り中の画面
  const pctB = el('b', null, '0%'), pctS = el('span'), bar = el('i'), adv = el('div'), kv = el('div', {class: 'obo-kv'}), files = el('ul', {class: 'obo-files'});
  function showReading() {
    gauge = gaugeSVG();
    body.replaceChildren(el('div', {class: 'obo-grid'},
      el('div', null, gauge, el('div', {class: 'obo-prog'}, pctB, pctS), el('div', {class: 'obo-bar'}, bar), adv, kv, files),
      el('div', null, cam, camCtl, afBox, stTxt, el('p', {class: 'obo-tip'}, '読めない画面があっても、あとの画面で自動的に埋め合わせます。スマホは動かさずにそのままにしてください。'))));
  }
  const kvRow = (k, v) => el('div', null, el('span', null, k), el('b', null, v));
  function updStats() {
    if (!col) return;
    const now = performance.now();
    st.win.push({t: now, cnt: col.count, cam: st.cam, proc: st.procN, ok: st.bandsOk, maxId: st.maxId || 0});
    while (st.win.length > 2 && now - st.win[0].t > 5000) st.win.shift();
    const a = st.win[0], dt = Math.max(0.001, (now - a.t) / 1000), NB = st.preset >= 0 ? geom(PRESETS[st.preset]).NB : 1;
    const rate = (col.count - a.cnt) * SB / 1024 / dt, disp = Math.max(0, ((st.maxId || 0) - a.maxId) / NB / dt);
    const m = {preset: st.preset, hold: st.hold, cellPx: st.cellPx, conf: st.confN ? st.conf / st.confN : 0, cam: (st.cam - a.cam) / dt, proc: (st.procN - a.proc) / dt, disp, age: (now - st.last) / 1000,
      ratio: disp > 0.5 ? Math.min(1, (st.bandsOk - a.ok) / dt / (disp * NB)) : 0};
    st.conf = 0; st.confN = 0;
    const pct = Math.floor(col.count / col.K * 100);
    gauge?.set(dt > 1 ? rate : 0);
    pctB.textContent = pct + '%'; bar.style.width = pct + '%';
    const left = rate > 0.05 ? (col.K - col.count) * SB / 1024 / rate : null;
    pctS.textContent = `${fmtB(Math.min(col.len, col.count * SB))} / ${fmtB(col.len)}` + (left != null && dt > 1.5 ? ` ・ 残り約${fmtT(left * 1.1)}` : '');
    if (dt > 1.5) {
      const a2 = advise(m);
      adv.replaceChildren(el('div', {class: 'obo-adv', style: `--c:${a2.c}`}, el('span', {class: 'ic', 'aria-hidden': 'true'}, a2.i), el('div', null, el('b', null, a2.t), a2.d)));
    }
    const P = PRESETS[st.preset], H = HOLDS.find(h => Math.abs(h.ms - st.hold) < 8);
    kv.replaceChildren(
      kvRow('読めた割合', dt > 1.5 ? Math.round(m.ratio * 100) + '%' : '—'),
      kvRow('スマホの設定', P ? `${P.name}・${H ? H.name : st.hold + 'ms'}` : '—'),
      kvRow('カメラ', `${st.res || '—'}・${m.cam.toFixed(0)}枚/秒`),
      kvRow('計算', `${m.proc.toFixed(1)}枚/秒${worker ? '' : '(簡易)'}`),
      kvRow('マスの大きさ', st.cellPx ? st.cellPx.toFixed(1) + '画素' : '—'),
      kvRow('写りのよさ', m.conf ? Math.round(m.conf * 100) + '%' : '—'),
      kvRow('ピント', !afCap ? '切り替え非対応' : afMode === 'auto' ? '自動' : afMode === 'manual' ? '手動' : afLocked ? '固定中' : '合わせ中'));
    if (!man) { const mm = readManifest(col.prefix()); if (mm) { man = mm.man; files.replaceChildren(...man.files.map(f => el('li', null, `${f.n}(${fmtB(f.s)})`))); } }
  }
  async function finish() {
    finished = true; try { stream?.getTracks().forEach(t => t.stop()); } catch {} try { worker?.terminate(); } catch {}
    const all = col.bundle(), m = readManifest(all), ok = [], bad = [];
    if (m) { let o = m.off; for (const f of m.man.files) { const b = all.slice(o, o + f.s); o += f.s; if (b.length === f.s && crc32(b) === f.c) ok.push(new File([b], f.n, {type: f.t || ''})); else bad.push(f.n); } }
    const secs = (performance.now() - t0) / 1000;
    body.replaceChildren(el('div', null,
      el('div', {class: 'obo-done'}, m ? `${ok.length}曲を受け取りました` : '受け取りに失敗しました'),
      bad.length ? el('p', {class: 'obo-err'}, `壊れていた曲:${bad.join('、')}`) : null,
      el('ul', {class: 'obo-files'}, ...ok.map(f => el('li', null, `${f.name}(${fmtB(f.size)})`))),
      el('p', {class: 'obo-tip'}, `かかった時間 ${fmtT(secs)}・平均 ${(col.len / 1024 / Math.max(1, secs)).toFixed(1)}KB/秒` + (opt.destLabel ? `・分類「${opt.destLabel}」に入れました` : '') + '。スマホの画面をタップして「止める」を押してください。'),
      el('button', {class: 'pri', onclick: close}, '閉じる')));
    for (const f of ok) { try { await opt.onFile?.(f); } catch {} }
    opt.onDone?.({files: ok.length, bad});
  }
  function drawQuad(q, good) {
    if (ov.width !== video.videoWidth) { ov.width = video.videoWidth; ov.height = video.videoHeight; }
    octx.clearRect(0, 0, ov.width, ov.height);
    if (!q) return;
    octx.lineWidth = Math.max(3, ov.width / 300); octx.strokeStyle = good ? '#2da44e' : '#d4a72c';
    octx.beginPath(); q.forEach(([x, y], i) => i ? octx.lineTo(x, y) : octx.moveTo(x, y)); octx.closePath(); octx.stroke();
  }
  function handle(out) {
    busy = false; if (!alive || finished || !out) return;
    st.procN++;
    if (out.error) { stTxt.textContent = '読み取り中にエラーが起きました:' + out.error; return; }
    lastOut = out; drawQuad(out.found ? out.quad : null, out.ok);
    if (out.found) { st.cellPx = out.cellPx; if (out.conf) { st.conf += out.conf; st.confN++; } }
    if (out.ok) {
      st.last = performance.now(); st.bandsOk += out.okBands;
      if (afMode === 'lock' && !afLocked) lockAF();
      for (const pk of out.packets) {
        if (!col || col.session !== pk.session || col.len !== pk.len) {
          if (col) stTxt.textContent = '新しい送信が始まったので、はじめから受け取り直します';
          col = new Collector(pk.session, pk.len, SB); man = null; t0 = performance.now(); st.win = []; st.maxId = 0; showReading();
        }
        st.preset = pk.preset; st.hold = pk.hold; st.maxId = Math.max(st.maxId || 0, pk.id);
        col.add(pk.id, pk.sym);
      }
      stTxt.textContent = 'コードを読み取っています';
      if (col && col.done()) { finish(); return; }
    } else if (performance.now() - st.last > 1500) {
      // 長く読めないときは、ピントの自動調整に戻してから、読めたらまた固定する
      if (afMode === 'lock' && afLocked && st.last && performance.now() - st.last > 6000 && performance.now() - afLostAt > 6000) { afLostAt = performance.now(); setAF('lock', false); }
      stTxt.textContent = out.found ? 'コードは見えています。読める画面を待っています…' : (col ? 'コードが見えません。スマホの位置を確かめてください' : 'スマホのコードを探しています…');
    }
  }
  function onFrame() {
    if (!alive || finished) return;
    st.cam++;
    if (!busy && video.readyState >= 2 && video.videoWidth) {
      busy = true;
      if (worker) createImageBitmap(video).then(bmp => worker.postMessage({bmp}, [bmp])).catch(() => { busy = false; });
      else { let out; try { out = proc.run(video, video.videoWidth, video.videoHeight); } catch (e) { out = {error: String(e?.message || e)}; } handle(out); }
    }
    video.requestVideoFrameCallback ? video.requestVideoFrameCallback(onFrame) : setTimeout(onFrame, 33);
  }
  // 裏で計算する役(使えない端末では画面と同じところで計算する)
  try {
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function' && opt.workerUrl) {
      worker = new Worker(opt.workerUrl); worker.onmessage = e => handle(e.data); worker.onerror = () => { worker = null; proc = new Proc(); busy = false; };
    }
  } catch { worker = null; }
  if (!worker) proc = new Proc();
  const tick = setInterval(() => { if (!alive || finished) return clearInterval(tick); updStats(); }, 600);
  async function startCam(devId) {
    try { stream?.getTracks().forEach(t => t.stop()); } catch {}
    stTxt.textContent = 'カメラを準備しています…';
    try {
      const v = {width: {ideal: 1920}, height: {ideal: 1080}, frameRate: {ideal: 30}};
      if (devId) v.deviceId = {exact: devId};
      try { stream = await navigator.mediaDevices.getUserMedia({audio: false, video: v}); }
      catch (e) { if (!devId) throw e; delete v.deviceId; stream = await navigator.mediaDevices.getUserMedia({audio: false, video: v}); }
      if (!alive || finished) { stream.getTracks().forEach(t => t.stop()); return; }
      const tr = stream.getVideoTracks()[0];
      // ピント・明るさ・色合いを自動で合わせ続けるように頼む(対応しているカメラだけ)
      try {
        const cap = tr.getCapabilities?.() || {}, adv2 = [];
        if (cap.exposureMode?.includes('continuous')) adv2.push({exposureMode: 'continuous'});
        if (cap.whiteBalanceMode?.includes('continuous')) adv2.push({whiteBalanceMode: 'continuous'});
        if (adv2.length) await tr.applyConstraints({advanced: adv2}).catch(() => {});
      } catch {}
      const s2 = tr.getSettings?.() || {}; if (s2.width) st.res = `${s2.width}×${s2.height}`;
      curDev = s2.deviceId || devId || '';
      setupAF(tr);
      // 反転:前に選んだ値。なければ、背面カメラは反転なし・それ以外(パソコンの内蔵カメラなど)は鏡のように反転
      const saved = camPref.mir?.[curDev || 'default'];
      setMirror(saved != null ? saved : s2.facingMode !== 'environment');
      // カメラが2つ以上あれば選べるようにする
      try {
        const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
        camSel.hidden = cams.length < 2;
        camSel.innerHTML = cams.map((d, i) => `<option value="${d.deviceId}">${(d.label || `カメラ ${i + 1}`).replace(/[<&]/g, '')}</option>`).join('');
        camSel.value = curDev;
      } catch {}
      if (worker) worker.postMessage({reset: true}); else if (proc) proc.last = null;
      video.srcObject = stream; await video.play().catch(() => {});
      stTxt.textContent = col ? 'コードを読み取っています' : 'スマホのコードを探しています…';
      if (!started) { started = true; onFrame(); }
    } catch (e) { stTxt.replaceChildren(el('span', {class: 'obo-err'}, 'カメラを使えませんでした。ブラウザのカメラの許可を確認してください。')); }
  }
  let started = false;
  startCam(camPref.id || '');
  return {close};
}
self.OtobacoOptical = {version: '2.2', PRESETS, HOLDS, geom, Encoder, paint, makeBundle, readManifest, Reader, Proc, Collector, crc32, SB, openReceive: o => openReceive({workerUrl: OPT_SRC, ...o})};
}
})();
