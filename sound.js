// おとばこα 音の処理:OTOBAKOsound とイコライザー
'use strict';

/* ========== OTOBAKOsound ==========
   音の処理は1つで、モードごとに働かせる部品と量だけを変える。どの部品も、働いていないときは音をまったく変えない形にしてある。
   1) 低すぎて聞こえない音を切る
   2) 低音の番人:低音が強すぎるときだけ、低音だけを下げる。ほかの音は巻きこまない(低音に合わせて全体が揺れるのを防ぐ)
   3) 響きの整理:リンクで響き続ける 180〜850Hz のうち、鳴り続けている帯域だけを下げる(出だしは残す)
   4) 輪郭と空気感:3kHz まわりと、高い音を整える。きつく聞こえるほど多いときは足さない
   5) 左右の広がり
   6) 小さなスピーカー用の低音:出せない低音の代わりに、その倍音を足す(POCKET POWER だけ。ほかのモードでは歪みになるので使わない)
   7) 静かな所をゆっくり持ち上げる
   8) 仕上げの頭おさえ:5ミリ秒先を見て、波の山と山の間も調べ、なめらかに下げる。続くときは全体の音量をゆっくり下げて、おさえる回数そのものを減らす */
const OS_LEVEL = {lo: 0.6, mid: 1, hi: 1.4}, OS_MODES = ['pure', 'rink', 'deep', 'vocal', 'stage', 'pocket'];
const OS_NAME = {pure: 'PURE MASTER', rink: 'RINK CLEAR', deep: 'DEEP DRIVE', vocal: 'VOCAL FOCUS', stage: 'WIDE STAGE', pocket: 'POCKET POWER'};
// 量はすべて dB。hold=鳴り続けた音をさらに下げる量、hit=出だしだけ足す量、thr/ratio=低音の番人が働き始める大きさと強さ
const OS_BASE = {hp: 18, bass: 0, bf: 110, thr: 0.6, ratio: 2.4, mud: [0, 0, 0, 0], hold: [0, 0, 0, 0], pres: 0, hit: 0, pf: 3200, mid: 0, air: 0, width: 0, harm: 0, lift: 0, make: 0};
const OS_SET = {
  pure: {bass: 0.8, mud: [0, -0.9, -0.5, 0], pres: 0.7, air: 1.9, width: 0.3, make: 0.2},
  rink: {hp: 45, bass: -1.6, thr: 0.45, ratio: 3, mud: [-1.2, -1.9, -1.6, -0.4], hold: [-3.4, -4.8, -4.2, -2.2], pres: 2.6, hit: 1.8, air: 2.8, lift: 3.6, make: 2.6},
  deep: {hp: 22, bass: 4.6, bf: 85, thr: 0.62, ratio: 3.2, mud: [-0.6, -1.8, -1, 0], pres: 0.8, air: 1.6, make: -1.2},
  vocal: {hp: 30, bass: -1, mud: [-0.8, -1.8, -0.6, 0], hold: [-1, -1.6, 0, 0], mid: 3, pf: 2600, air: 1.6, width: -0.8, lift: 2, make: 1.2},
  stage: {bass: 0.8, mud: [0, -1, -0.4, 0], pres: 0.6, air: 2.6, width: 3.6, make: -0.2},
  pocket: {hp: 88, bass: 0, thr: 0.5, ratio: 3, mud: [0.6, -0.8, -1, 0], pres: 1.8, hit: 0.8, air: 2.2, harm: 0.62, lift: 3, make: 1.6},
  flat: {hp: 0, thr: 9}
};
function osDesign(mode, level = 'mid') { // 強さをかけた、実際に使う量
  const d = {...OS_BASE, ...(OS_SET[mode] || OS_SET.pure)}, k = OS_LEVEL[level] || 1, m = v => Array.isArray(v) ? v.map(x => x * k) : v * k;
  for (const n of ['bass', 'mud', 'hold', 'pres', 'hit', 'mid', 'air', 'width', 'harm', 'lift', 'make']) d[n] = m(d[n]);
  return d;
}

// 音声用の別スレッドで動く部分。ほかの変数は使えないので、必要な値はすべて受け取る
function osWorklet() {
  const G = db => Math.pow(10, db / 20), dB = v => 20 * Math.log10(v + 1e-9), cl = (x, a, b) => x < a ? a : x > b ? b : x, MF = [180, 295, 490, 850];
  // 2次のフィルター。1回の計算で低い側・中・高い側が同時に出る。値を動かしても雑音が出にくい形。z=[記憶1, 記憶2, 低, 中, 高]
  const co = (f, q, sr) => { const g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr), k = 1 / q, a = 1 / (1 + g * (g + k)); return [a, g * a, g * g * a, k]; };
  const tick = (c, z, x) => { const v3 = x - z[1], b = c[0] * z[0] + c[1] * v3, l = z[1] + c[1] * z[0] + c[2] * v3; z[0] = 2 * b - z[0]; z[1] = 2 * l - z[1]; z[2] = l; z[3] = b; z[4] = x - c[3] * b - l; };
  const Z = n => Array.from({length: n}, () => new Float64Array(5));
  class Core { // 1つのモードぶんの処理。切り替えのときだけ、2つを重ねて動かす
    constructor(d, sr) {
      this.d = d; this.sr = sr; const k = this.k = ms => 1 - Math.exp(-1 / (sr * ms / 1000));
      this.useM = d.mud.some(Boolean) || d.hold.some(Boolean); this.dyn = d.hold.some(Boolean);
      this.cHp = co(d.hp || 10, 0.7071, sr); this.cLo = co(d.bf, 0.7071, sr); this.cM = MF.map(f => co(f, 1.15, sr)); this.cP = co(d.pf, 0.72, sr); this.cV = co(d.pf, 0.6, sr); this.aA = k(1000 / (2 * Math.PI * 7500)); this.aW = k(1000 / (2 * Math.PI * 320));
      this.zHp = Z(2); this.zLo = Z(2); this.zM = [0, 1].map(() => Z(4)); this.zP = Z(2); this.zV = Z(1); this.zA = new Float64Array(2); this.zW = 0;
      this.bg = 1; this.bg1 = 1; this.be = 0; this.bh = 0; this.bHold = Math.round(sr * 0.0135); this.bRel = Math.exp(-1 / (sr * 0.16)); this.kB = k(3.2); this.bs = G(d.bass);
      this.f = new Float64Array(5); this.s = new Float64Array(5); this.g = new Float64Array(5).fill(1); this.w = new Float64Array(5).fill(1);
      if (!this.dyn) for (let b = 0; b < 4; b++) this.w[b] = this.g[b] = G(d.mud[b]);
      this.t = {fa: k(6), fr: k(80), sa: k(150), sr: k(340), pa: k(3), pr: k(45), qa: k(70), qr: k(180), g: k(16), h: k(5), rms: k(300)};
      this.aG = G(d.air) - 1; this.wG = G(d.width) - 1; this.vG = G(d.mid) - 1;
      this.cH = [co(52, 0.9, sr), co(98, 1.1, sr)]; this.zH = Z(2); this.cHo = [co(118, 0.7071, sr), co(430, 0.7071, sr)]; this.zHo = Z(2); this.hv = [0, 0];
      this.pw = 0; this.ref = -24; this.up = 0; this.upG = G(d.make); this.mk = G(d.make); this.n = 0; this.y = new Float64Array(2);
    }
    // 左右1つずつ受け取り、this.y に返す
    step(l, r, C) {
      const {d, t, y, f, s, g, w} = this; y[0] = l; y[1] = r;
      const m0 = C > 1 ? (l + r) * 0.5 : l; this.pw += (m0 * m0 - this.pw) * t.rms;
      if (d.hp) for (let c = 0; c < C; c++) { tick(this.cHp, this.zHp[c], y[c]); y[c] = this.zHp[c][4]; }
      // 低音の番人。山の高さを、低い音の半周期より長くつかんでおくので、波の形はくずれない
      let lo = 0; for (let c = 0; c < C; c++) { const z = this.zLo[c]; tick(this.cLo, z, y[c]); const a = Math.abs(z[2]); if (a > lo) lo = a; }
      lo *= this.bs * this.mk; if (lo >= this.be * 0.98) { if (lo > this.be) this.be = lo; this.bh = this.bHold; } else if (this.bh > 0) this.bh--; else this.be *= this.bRel;
      if ((this.n & 7) === 0) this.bw = this.bs * (this.be > d.thr ? Math.pow(this.be / d.thr, 1 / d.ratio - 1) : 1);
      this.bg1 += (this.bw - this.bg1) * this.kB; this.bg += (this.bg1 - this.bg) * this.kB;
      if (this.bg !== 1) { const A = Math.sqrt(this.bg), k1 = this.cLo[3] * (A - 1), k2 = this.bg - 1; for (let c = 0; c < C; c++) y[c] += k1 * this.zLo[c][3] + k2 * this.zLo[c][2]; }
      // 響きの整理。大きさは「中²−高×低」で調べる。低い音でも波打たないので、音量の揺れ(濁り)にならない
      if (this.useM) for (let b = 0; b < 4; b++) {
        const c0 = this.cM[b], gg = (g[b] - 1) * c0[3]; let e = 0;
        for (let c = 0; c < C; c++) { const z = this.zM[c][b]; tick(c0, z, y[c]); if (this.dyn) e += z[3] * z[3] - z[2] * z[4]; y[c] += gg * z[3]; }
        if (this.dyn) { e = e > 0 ? Math.sqrt(e) : 0; f[b] += (e - f[b]) * (e > f[b] ? t.fa : t.fr); s[b] += (f[b] - s[b]) * (f[b] > s[b] ? t.sa : t.sr); g[b] += (w[b] - g[b]) * t.g; }
      }
      // 輪郭
      if (d.pres || d.hit) {
        const gg = (g[4] - 1) * this.cP[3]; let e = 0; for (let c = 0; c < C; c++) { const z = this.zP[c]; tick(this.cP, z, y[c]); e += z[3] * z[3] - z[2] * z[4]; y[c] += gg * z[3]; }
        e = e > 0 ? Math.sqrt(e / C) : 0; f[4] += (e - f[4]) * (e > f[4] ? t.pa : t.pr); s[4] += (f[4] - s[4]) * (f[4] > s[4] ? t.qa : t.qr); g[4] += (w[4] - g[4]) * (d.hit ? w[4] > g[4] ? t.h : t.g : t.qr);
      }
      if (this.aG) for (let c = 0; c < C; c++) { this.zA[c] += (y[c] - this.zA[c]) * this.aA; y[c] += this.aG * (y[c] - this.zA[c]); }
      if (C > 1) {
        if (this.vG) { const M = (y[0] + y[1]) * 0.5, z = this.zV[0]; tick(this.cV, z, M); const a = this.vG * this.cV[3] * z[3]; y[0] += a; y[1] += a; }
        if (this.wG) { const S = (y[0] - y[1]) * 0.5; this.zW += (S - this.zW) * this.aW; const a = this.wG * (S - this.zW); y[0] += a; y[1] -= a; } // 低い音の左右は動かさない
      } else if (this.vG) { const z = this.zV[0]; tick(this.cV, z, y[0]); y[0] += this.vG * this.cV[3] * z[3]; }
      if (d.harm) { // 音の高さごとに2つに分け、それぞれの倍音だけを作る。混ざった音からは作らないので濁りにくい
        let h = 0; for (let b = 0; b < 2; b++) { const z = this.zH[b]; tick(this.cH[b], z, m0); const e = z[3] * z[3] - z[2] * z[4], A = e > 0 ? Math.sqrt(e) : 0; this.hv[b] += (A - this.hv[b]) * t.h; const c = cl(z[3] / (this.hv[b] + 1e-4), -1, 1), c2 = c * c; const am = this.hv[b] * this.cH[b][3]; h += (am > 0.16 ? Math.sqrt(am * 0.16) : am) * (b ? 0.95 * (2 * c2 - 1) + 0.55 * c * (4 * c2 - 3) : 0.5 * (2 * c2 - 1) + 0.9 * c * (4 * c2 - 3) + 0.6 * (8 * c2 * c2 - 8 * c2 + 1)); }
        tick(this.cHo[0], this.zHo[0], h); tick(this.cHo[1], this.zHo[1], this.zHo[0][4]); const a = this.zHo[1][2] * d.harm; for (let c = 0; c < C; c++) y[c] += a;
      }
      if ((this.n++ & 15) === 0) this.ctrl();
      for (let c = 0; c < C; c++) y[c] *= this.upG;
    }
    ctrl() { // 目標の量は 16 サンプルごとに決めれば足りる
      const {d, f, s, w} = this, rm = Math.sqrt(this.pw);
      if (this.dyn) for (let b = 0; b < 4; b++) { const h = cl((f[b] / (s[b] + 1e-4) - 1.25) / 0.8, 0, 1); w[b] = G(d.mud[b] + d.hold[b] * (1 - h)); }
      if (d.pres || d.hit) { const h = cl((f[4] / (s[4] + 1e-4) - 1.25) / 0.9, 0, 1), hard = cl((s[4] / (rm + 1e-3) - 0.34) / 0.35, 0, 1); w[4] = G((d.pres + d.hit * h) * (1 - hard)); }
      if (d.lift) { const L = dB(rm), dt = 16 / this.sr, q = v => 1 - Math.exp(-dt / v); this.ref = Math.max(-40, this.ref + (L - this.ref) * (L > this.ref ? q(0.8) : q(25))); const x = this.ref - L, want = Math.min(d.lift, Math.max(0, x - 3) * 0.45) * cl((34 - x) / 10, 0, 1); this.up += (want - this.up) * (want > this.up ? q(1.2) : q(0.09)); }
      const tg = this.mk * (d.lift ? G(this.up) : 1); this.upG += (tg - this.upG) * 0.12;
    }
  }
  class OtobakoSound extends AudioWorkletProcessor {
    constructor(o) {
      super(); const sr = this.sr = sampleRate, k = ms => 1 - Math.exp(-1 / (sr * ms / 1000)); this.a = new Core(o.processorOptions, sr); this.b = null; this.x = 0; this.port.onmessage = e => { this.next = e.data; };
      // 仕上げの頭おさえ
      const D = this.D = Math.round(sr * 0.0025) * 2, H = this.H = D / 2, R = this.R = D + Math.round(sr * 0.011) + 2; this.dl = [0, 1].map(() => new Float64Array(D + 4)); this.q1 = new Float64Array(H).fill(1); this.q2 = new Float64Array(H).fill(1); this.s1 = this.s2 = H; this.qv = new Float64Array(R); this.qi = new Float64Array(R); this.qh = this.qt = 0; this.n = 0; this.p = this.ph = 0;
      this.env = 1; this.slow = 1; this.kr = k(85); this.ks = k(260); this.kl = k(1100); this.gr = 0; this.trim = 0; this.tg = 1; this.tp = [0, 1].map(() => new Float64Array(8)); this.quiet = 0;
    }
    process(inp, out) {
      const I = inp[0], O = out[0]; if (!I.length) return true; const N = O[0].length, C = O.length, L = I[0], Rr = I[1] || I[0], {sr, D, H, R} = this;
      // 無音が続く間は計算を休む(止めた後に、ごく小さい数の計算で端末が重くなるのを防ぐ)
      let z = true; for (let i = 0; i < N; i++) if (L[i] !== 0 || Rr[i] !== 0) { z = false; break; }
      if (z) { this.quiet += N; if (this.quiet > sr * 0.6) { if (!this.off) { this.off = true; const c = this.a; this.a = new Core(this.next || c.d, sr); if (!this.next) this.a.ref = c.ref; this.next = this.b = null; this.dl.forEach(d => d.fill(0)); this.tp.forEach(d => d.fill(0)); } for (const o of O) o.fill(0); return true; } } else { this.quiet = 0; this.off = false; }
      if (this.next && !this.b) { this.b = new Core(this.next, sr); this.b.ref = this.a.ref; this.b.pw = this.a.pw; this.next = null; this.x = -0.09 * sr; }
      const len = 0.07 * sr, CE = 0.891;
      for (let i = 0; i < N; i++) {
        this.a.step(L[i], Rr[i], C); let l = this.a.y[0], r = C > 1 ? this.a.y[1] : l;
        if (this.b) { this.b.step(L[i], Rr[i], C); this.x++; if (this.x > 0) { const v = this.x / len, u = v * v * (3 - 2 * v); l += (this.b.y[0] - l) * u; if (C > 1) r += (this.b.y[1] - r) * u; if (this.x >= len) { this.a = this.b; this.b = null; } } }
        l *= this.tg; r *= this.tg; let pk = 0;
        for (let c = 0; c < C; c++) { // 山と山の間(半サンプル先)の高さも調べる
          const v = c ? r : l, q = this.tp[c], j = this.n & 7; q[j] = v; const a = Math.abs(v), e = Math.abs(0.6105 * (q[(j + 5) & 7] + q[(j + 4) & 7]) - 0.1451 * (q[(j + 6) & 7] + q[(j + 3) & 7]) + 0.0408 * (q[(j + 7) & 7] + q[(j + 2) & 7]) - 0.0062 * (q[j] + q[(j + 1) & 7])); if (a > pk) pk = a; if (e > pk) pk = e;
          const dl = this.dl[c], o = dl[this.p]; dl[this.p] = v; O[c][i] = o;
        }
        const need = pk > CE ? CE / pk : 1; this.env = need < this.env ? need : this.env + (1 - this.env) * this.kr; this.slow += (this.env - this.slow) * (this.env < this.slow ? this.ks : this.kl); const want = Math.min(this.env, this.slow > 0.995 ? 1 : this.slow + 0.02);
        const now = this.n++; while (this.qh !== this.qt && this.qv[(this.qt + R - 1) % R] >= want) this.qt = (this.qt + R - 1) % R; this.qv[this.qt] = want; this.qi[this.qt] = now; this.qt = (this.qt + 1) % R; while (this.qi[this.qh] <= now - R + 1) this.qh = (this.qh + 1) % R;
        const mn = this.qv[this.qh], h = this.ph; this.s1 += mn - this.q1[h]; this.q1[h] = mn; const m1 = this.s1 / H; this.s2 += m1 - this.q2[h]; this.q2[h] = m1; this.ph = h + 1 === H ? 0 : h + 1; const g = Math.min(1, this.s2 / H);
        for (let c = 0; c < C; c++) O[c][i] *= g; this.p = this.p + 1 >= D ? 0 : this.p + 1; this.last = g;
      }
      // おさえが続くときは、全体をゆっくり下げておさえを減らす
      const dt = N / sr, gr = -dB(this.last); this.gr += (gr - this.gr) * (1 - Math.exp(-dt / 0.6)); this.trim = cl(this.trim + (this.gr > 0.8 ? -1.6 * (this.gr - 0.8) : 0.12) * dt, -6, 0); this.tg += (G(this.trim) - this.tg) * 0.05;
      return true;
    }
  }
  registerProcessor('otobako-sound', OtobakoSound);
}

// 入口と出口を返す。別スレッドが使えない端末では、音色の調整だけを標準の部品で代わりに行う
async function buildOS(ctx, mode, level) {
  const inp = ctx.createGain(), out = ctx.createGain(); let node = null, alt = null, key = '';
  try {
    const u = URL.createObjectURL(new Blob([`(${osWorklet})()`], {type: 'text/javascript'})); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u); key = mode + level;
    node = new AudioWorkletNode(ctx, 'otobako-sound', {channelCountMode: 'max', outputChannelCount: [2], processorOptions: osDesign(mode, level)}); inp.connect(node).connect(out);
  } catch { node = null; alt = Array.from({length: 8}, () => ctx.createBiquadFilter()); inp.gain.value = 0.7; alt.reduce((n, b) => n.connect(b), inp).connect(out); }
  const set = (m, lv) => {
    if (m + lv === key) return; key = m + lv; if (node) return node.port.postMessage(osDesign(m, lv));
    const L = osFlat(osDesign(m, lv)); alt.forEach((b, i) => { const [ty, f, q, g] = L[i] || ['peaking', 1000, 1, 0]; b.type = ty; b.frequency.value = f; if (q) b.Q.value = q; b.gain.value = g; });
  };
  if (!node) { key = ''; set(mode, level); } return {inp, out, set, live: !!node};
}

/* 表示用:設定した音質が、各周波数を何dB動かすか */
// 2次フィルターの係数 [b0, b1, b2, a1, a2]
function biq(type, f0, q, g, sr) {
  const w = 2 * Math.PI * f0 / sr, c = Math.cos(w), s = Math.sin(w), A = Math.pow(10, g / 40); let b, a;
  if (type === 'highpass') { const al = s / (2 * Math.pow(10, q / 20)); b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'peaking') { const al = s / (2 * q); b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]; }
  else { const al = s / 2 * Math.SQRT2, r = 2 * Math.sqrt(A) * al, h = type === 'highshelf' ? -1 : 1;
    b = [A * (A + 1 - h * (A - 1) * c + r), h * 2 * A * (A - 1 - h * (A + 1) * c), A * (A + 1 - h * (A - 1) * c - r)]; a = [A + 1 + h * (A - 1) * c + r, -h * 2 * (A - 1 + h * (A + 1) * c), A + 1 + h * (A - 1) * c - r]; }
  return [b[0] / a[0], b[1] / a[0], b[2] / a[0], a[1] / a[0], a[2] / a[0]];
}
const osFlat = d => [...(d.hp ? [['highpass', d.hp, 0, 0]] : []), ...(d.bass ? [['lowshelf', d.bf, 0, d.bass]] : []), ...[180, 295, 490, 850].map((f, i) => ['peaking', f, 1.15, d.mud[i] + d.hold[i] * 0.6]).filter(x => x[3]), ...(d.pres || d.mid ? [['peaking', d.pf, 0.7, d.pres + d.hit * 0.4 + d.mid]] : []), ...(d.air ? [['highshelf', 6500, 0, d.air]] : [])];
function bandDb(type, f0, q, g, f, sr = 48000) {
  const c = biq(type, f0, q, g, sr), u = 2 * Math.PI * f / sr, m = (x, y, z) => { const re = x + y * Math.cos(u) + z * Math.cos(2 * u), im = -(y * Math.sin(u) + z * Math.sin(2 * u)); return re * re + im * im; };
  return 10 * Math.log10(m(c[0], c[1], c[2]) / m(1, c[3], c[4]));
}
const osCurve = (mode, level, f) => osFlat(osDesign(mode, level)).reduce((x, [ty, f0, q, g]) => x + bandDb(ty, f0, q, g, f), 0);

/* ========== ロゴ ==========
   形は build/logo.py で作る。横長の O はリンクの形。A の横棒の切れ目と、下に走る線は、刃が氷に残す跡 */
function osLogo(cls = '') {
  return `<svg class="oslogo ${cls}" viewBox="-2 -8 470 104" role="img" aria-label="OTOBAKOsound"><g fill="currentColor"><path transform="translate(0)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/><path transform="translate(69.5)" d="M0 -4.5H50L47.6 3.5H30.2V44.5H19.8V3.5H2.4Z"/><path transform="translate(123)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/><path transform="translate(197.5)" d="M0 -4.5H38.4A11.9 11.9 0 0 1 43.7 18A13.3 13.3 0 0 1 40.2 44.5H0ZM10.4 3.4V14.8H36.6A5.7 5.7 0 0 0 36.6 3.4ZM10.4 22.7V36.6H37.6A6.95 6.95 0 0 0 37.6 22.7Z"/><path transform="translate(254)" d="M0 44.5L23 -4.5H33L56 44.5H44.3L39.9 35H19.3L22.9 27.3H36.3L28 9.4L11.7 44.5Z"/><path transform="translate(316)" d="M0 -4.5H10.4V15.6L35.6 -4.5H51L24.6 16.6L53 44.5H38.6L16.6 22.9L10.4 27.9V44.5H0Z"/><path transform="translate(370)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/></g><path class="edge" d="M4 58C130 52.6 292 51.6 401 54.6C427 55.3 448 52 465 40.6C452 57 429 62.2 401 61.2C292 57.6 130 56 4 58Z"/><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"><path transform="translate(263.1 74) scale(1.2)" d="M16 .2H4.4A3.7 3.7 0 0 0 4.4 7H12.6A3.7 3.7 0 0 1 12.6 14H.4"/><path transform="translate(299.1 74) scale(1.2)" d="M7 0H12A7 7 0 0 1 12 14H7A7 7 0 0 1 7 0Z"/><path transform="translate(337.5 74) scale(1.2)" d="M0 0V7.2A6.8 6.8 0 0 0 6.8 14H11.2A6.8 6.8 0 0 0 18 7.2V0"/><path transform="translate(374.7 74) scale(1.2)" d="M0 14V6.8A6.8 6.8 0 0 1 6.8 0H11.2A6.8 6.8 0 0 1 18 6.8V14"/><path transform="translate(411.9 74) scale(1.2)" d="M18 -8V14H7A7 7 0 0 1 7 0H18"/></g></svg>`;
}
