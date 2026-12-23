// おとばこα 音の処理:OTOBAKOsound とイコライザー
'use strict';

/* ========== OTOBAKOsound ==========
   リンクは天井が高く床が硬いので、低め(150〜900Hz)の伸びる音が響き続け、次の音の出だしを隠す。
   小さなスピーカーは低音が出ず、小さな音はリンクの騒音に埋もれる。そこで、次の順に処理する。
   1) こもる帯域を4つに分け、鳴り続けている帯域だけを下げる(出だしは残す)
   2) 音の出だしだけ、2〜5kHz を持ち上げる。きつく聞こえるほど多いときは、持ち上げない
   3) 出せない低音の代わりに、その倍音を短く足す。耳は倍音から元の低音を感じ取る。短いので響きは増えにくい
   4) 静かな所を、曲の中での大きさに合わせてゆっくり持ち上げる
   5) 出せない低すぎる音を切り、高い音を足す(固定)
   6) 4ミリ秒先まで見て音量をなめらかに抑え、割れを防ぐ */
const OS_LEVEL = {lo: 0.6, mid: 1, hi: 1.4};
const osDesign = k => ({
  fixed: [['highpass', 66, 0.7, 0], ['lowshelf', 120, 0, -1.5 * k], ['highshelf', 7000, 0, 2.6 * k]],
  mud: [[165, -1.3, -3.4], [285, -1.9, -4.7], [490, -1.6, -4], [850, -0.3, -1.8]].map(([f, base, hold]) => ({f, q: 1.2, base: base * k, hold: hold * k})),
  pres: {f: 3000, q: 0.75, base: 3 * k, hit: 3 * k}, bass: 0.17 * k, lift: 4.5 * k, make: 0.5 * k
});
// 2次フィルターの係数 [b0, b1, b2, a1, a2]
function biq(type, f0, q, g, sr) {
  const w = 2 * Math.PI * f0 / sr, c = Math.cos(w), s = Math.sin(w), A = Math.pow(10, g / 40); let b, a;
  if (type === 'highpass' || type === 'lowpass') { const al = s / (2 * Math.pow(10, q / 20)), h = type === 'highpass' ? 1 : -1; b = [(1 + h * c) / 2, -h * (1 + h * c), (1 + h * c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'bandpass') { const al = s / (2 * q); b = [al, 0, -al]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'peaking') { const al = s / (2 * q); b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]; }
  else { const al = s / 2 * Math.SQRT2, r = 2 * Math.sqrt(A) * al, h = type === 'highshelf' ? -1 : 1;
    b = [A * (A + 1 - h * (A - 1) * c + r), h * 2 * A * (A - 1 - h * (A + 1) * c), A * (A + 1 - h * (A - 1) * c - r)]; a = [A + 1 + h * (A - 1) * c + r, -h * 2 * (A - 1 + h * (A + 1) * c), A + 1 + h * (A - 1) * c - r]; }
  return [b[0] / a[0], b[1] / a[0], b[2] / a[0], a[1] / a[0], a[2] / a[0]];
}
// 別スレッドへ渡す値(係数まで計算しておく)
const osPack = (d, sr) => ({
  fix: d.fixed.map(([ty, f, q, g]) => biq(ty, f, q, g, sr)), mud: d.mud.map(m => ({c: biq('bandpass', m.f, m.q, 0, sr), base: m.base, hold: m.hold, f: m.f})),
  pres: {c: biq('bandpass', d.pres.f, d.pres.q, 0, sr), base: d.pres.base, hit: d.pres.hit}, bass: d.bass, lift: d.lift, make: Math.pow(10, d.make / 20),
  low: [biq('highpass', 36, 0, 0, sr), biq('lowpass', 135, 0, 0, sr)], harm: [biq('highpass', 135, 0, 0, sr), biq('lowpass', 350, 0, 0, sr)]
});

// 音声用の別スレッドで動く部分。ほかの変数は使えないので、必要な値はすべて受け取る
function osWorklet() {
  class OtobakoSound extends AudioWorkletProcessor {
    constructor(o) {
      super(); this.d = o.processorOptions; this.port.onmessage = e => { this.d = e.data; };
      const k = this.k = ms => 1 - Math.exp(-1 / (sampleRate * ms / 1000));
      this.t = {fa: k(4), fr: k(70), sa: k(140), sr: k(320), pa: k(1.5), pr: k(35), qa: k(60), qr: k(160), g: k(7), ba: k(3), br: k(45), bs: k(90), bd: k(260), rms: k(300), rel: k(120)};
      this.st = [0, 1].map(() => new Float64Array(40)); this.sm = new Float64Array(8); // フィルターの記憶(左右と、低音用)
      this.f = new Float64Array(5); this.s = new Float64Array(5); this.g = new Float64Array(5).fill(1); this.Y = new Float64Array(2);
      this.be = this.bf = this.bs = 0; this.pw = 0; this.ref = -24; this.up = 0; this.upG = 1; this.w = new Float64Array(5).fill(1);
      const D = this.D = Math.round(sampleRate * 0.004); this.dl = [0, 1].map(() => new Float32Array(D)); this.nd = new Float32Array(D).fill(1); this.av = new Float32Array(D).fill(1); this.sum = D; this.p = 0; this.env = 1; this.qv = new Float32Array(D + 2); this.qi = new Float64Array(D + 2); this.qh = this.qt = 0; this.n = 0;
    }
    process(inp, out) {
      const I = inp[0], O = out[0]; if (!I.length) return true;
      const N = O[0].length, C = O.length, {d, t, st, sm, f, s, g, Y, w, D} = this, M = d.mud.length, F = d.fix.length;
      const bq = (c, z, i, x) => { const y = c[0] * x + z[i]; z[i] = c[1] * x - c[3] * y + z[i + 1]; z[i + 1] = c[2] * x - c[4] * y; return y; };
      for (let i = 0; i < N; i++) {
        // 帯域ごとに取り出し、大きさを調べ、決めてある量だけ動かす。順につなぐので、隣の帯域と重なっても引きすぎない
        for (let ch = 0; ch < C; ch++) Y[ch] = (I[ch] || I[0])[i];
        for (let b = 0; b <= M; b++) {
          const c = b < M ? d.mud[b].c : d.pres.c; let e = 0;
          for (let ch = 0; ch < C; ch++) { const y = bq(c, st[ch], b * 2, Y[ch]); Y[ch] += (g[b] - 1) * y; e += Math.abs(y); }
          e /= C; if (b < M) { f[b] += (e - f[b]) * (e > f[b] ? t.fa : t.fr); s[b] += (e - s[b]) * (e > s[b] ? t.sa : t.sr); } else { f[b] += (e - f[b]) * (e > f[b] ? t.pa : t.pr); s[b] += (e - s[b]) * (e > s[b] ? t.qa : t.qr); }
        }
        const m = C > 1 && I[1] ? (I[0][i] + I[1][i]) * 0.5 : I[0][i]; this.pw += (m * m - this.pw) * t.rms;
        // 目標の量は 16 サンプルごとに決めれば足りる
        if ((this.n++ & 15) === 0) {
          for (let b = 0; b < M; b++) { const h = Math.max(0, Math.min(1, (f[b] / (s[b] + 1e-4) - 1.35) / 0.9)); w[b] = Math.pow(10, (d.mud[b].base + d.mud[b].hold * (1 - h)) / 20); }
          const rm = Math.sqrt(this.pw), h = Math.max(0, Math.min(1, (f[M] / (s[M] + 1e-4) - 1.3) / 1.1)), hard = Math.max(0, Math.min(1, (s[M] / (rm + 1e-3) - 0.32) / 0.3));
          w[M] = Math.pow(10, (d.pres.base + d.pres.hit * h) * (1 - hard) / 20);
          const L = 20 * Math.log10(rm + 1e-6), dt = 16 / sampleRate; this.ref += (L - this.ref) * (L > this.ref ? 1 - Math.exp(-dt / 0.8) : 1 - Math.exp(-dt / 25)); if (this.ref < -40) this.ref = -40;
          const lo = this.ref - L, want = Math.min(d.lift, Math.max(0, lo - 3) * 0.45) * Math.max(0, Math.min(1, (34 - lo) / 10)); this.up += (want - this.up) * (want > this.up ? 1 - Math.exp(-dt / 1.1) : 1 - Math.exp(-dt / 0.05)); this.upG = Math.pow(10, this.up / 20) * d.make;
        }
        for (let b = 0; b < M; b++) g[b] += (w[b] - g[b]) * t.g; g[M] += (w[M] - g[M]) * (w[M] > g[M] ? t.pa : t.g);
        // 低音の倍音:大きさをそろえてから2〜4倍の音を作り、元の大きさに戻す
        const lb = bq(d.low[1], sm, 2, bq(d.low[0], sm, 0, m)), ab = Math.abs(lb); this.be += (ab - this.be) * (ab > this.be ? t.ba : t.br); this.bf += (ab - this.bf) * (ab > this.bf ? t.fa : t.fr); this.bs += (ab - this.bs) * (ab > this.bs ? t.bs : t.bd);
        const v = Math.max(-1, Math.min(1, lb / (this.be + 1e-3))), v2 = v * v, hit = Math.max(0, Math.min(1, (this.bf / (this.bs + 1e-4) - 1.0) / 0.8));
        const hm = bq(d.harm[1], sm, 6, bq(d.harm[0], sm, 4, (0.6 * (2 * v2 - 1) + 0.9 * v * (4 * v2 - 3) + 0.6 * (8 * v2 * v2 - 8 * v2 + 1)) * this.be)) * d.bass * (0.3 + 1.1 * hit);
        let pk = 0; const p = this.p;
        for (let ch = 0; ch < C; ch++) {
          let y = Y[ch];
          for (let q = 0; q < F; q++) y = bq(d.fix[q], st[ch], 12 + q * 2, y);
          y = (y + hm) * this.upG; const a = Math.abs(y); if (a > pk) pk = a; const o = this.dl[ch][p]; this.dl[ch][p] = y; O[ch][i] = o;
        }
        // 先読みの頭おさえ:いちばん小さい倍率を 4ミリ秒ぶん先取りし、平均してなめらかに下げる
        const need = pk > 0.95 ? 0.95 / pk : 1; this.env = need < this.env ? need : this.env + (1 - this.env) * t.rel;
        const now = this.n, R = D + 2; while (this.qh !== this.qt && this.qv[(this.qt + R - 1) % R] >= this.env) this.qt = (this.qt + R - 1) % R; this.qv[this.qt] = this.env; this.qi[this.qt] = now; this.qt = (this.qt + 1) % R; while (this.qi[this.qh] <= now - D - 1) this.qh = (this.qh + 1) % R;
        const mn = this.qv[this.qh]; this.sum += mn - this.av[p]; this.av[p] = mn; const G = Math.min(1, this.sum / D);
        for (let ch = 0; ch < C; ch++) O[ch][i] *= G;
        this.p = p + 1 === D ? 0 : p + 1;
      }
      return true;
    }
  }
  registerProcessor('otobako-sound', OtobakoSound);
}
// 入口と出口を返す。別スレッドが使えない端末では、同じ帯域の固定の調整で代わりをする
async function buildOS(ctx, level) {
  const inp = ctx.createGain(), out = ctx.createGain(), D = lv => osDesign(OS_LEVEL[lv] || 1); let node = null, alt = null;
  try {
    const u = URL.createObjectURL(new Blob([`(${osWorklet})()`], {type: 'text/javascript'})); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u);
    node = new AudioWorkletNode(ctx, 'otobako-sound', {channelCountMode: 'max', outputChannelCount: [2], processorOptions: osPack(D(level), ctx.sampleRate)}); inp.connect(node).connect(out);
  } catch { node = null; let n = inp; alt = osFlat(D(level)).map(() => { const b = ctx.createBiquadFilter(); n = n.connect(b); return b; }); n.connect(out); }
  const set = lv => { if (node) node.port.postMessage(osPack(D(lv), ctx.sampleRate)); else osFlat(D(lv)).forEach(([ty, f, q, g], i) => { alt[i].type = ty; alt[i].frequency.value = f; if (q) alt[i].Q.value = q; alt[i].gain.value = g; }); };
  set(level); return {inp, out, set, live: !!node};
}

/* 表示用:設定した音質が、各周波数を何dB動かすか */
const osFlat = (d, hit = 0.4) => [...d.fixed, ...d.mud.map(m => ['peaking', m.f, m.q, m.base + m.hold * (1 - hit)]), ['peaking', d.pres.f, d.pres.q, d.pres.base + d.pres.hit * hit]];
function bandDb(type, f0, q, g, f, sr = 48000) {
  const c = biq(type, f0, q, g, sr), u = 2 * Math.PI * f / sr, m = (x, y, z) => { const re = x + y * Math.cos(u) + z * Math.cos(2 * u), im = -(y * Math.sin(u) + z * Math.sin(2 * u)); return re * re + im * im; };
  return 10 * Math.log10(m(c[0], c[1], c[2]) / m(1, c[3], c[4]));
}
function osCurve(level, f, hit = 0) { const d = osDesign(OS_LEVEL[level] || 1); return osFlat(d, hit).reduce((x, [ty, f0, q, g]) => x + bandDb(ty, f0, q, g, f), 0) + d.make; }

/* ========== ロゴ ==========
   形は build/logo.py で作る。横長の O はリンクの形。A の横棒の切れ目と、下に走る線は、刃が氷に残す跡 */
function osLogo(cls = '') {
  return `<svg class="oslogo ${cls}" viewBox="-2 -8 470 104" role="img" aria-label="OTOBAKOsound"><g fill="currentColor"><path transform="translate(0)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/><path transform="translate(69.5)" d="M0 -4.5H50L47.6 3.5H30.2V44.5H19.8V3.5H2.4Z"/><path transform="translate(123)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/><path transform="translate(197.5)" d="M0 -4.5H38.4A11.9 11.9 0 0 1 43.7 18A13.3 13.3 0 0 1 40.2 44.5H0ZM10.4 3.4V14.8H36.6A5.7 5.7 0 0 0 36.6 3.4ZM10.4 22.7V36.6H37.6A6.95 6.95 0 0 0 37.6 22.7Z"/><path transform="translate(254)" d="M0 44.5L23 -4.5H33L56 44.5H44.3L39.9 35H19.3L22.9 27.3H36.3L28 9.4L11.7 44.5Z"/><path transform="translate(316)" d="M0 -4.5H10.4V15.6L35.6 -4.5H51L24.6 16.6L53 44.5H38.6L16.6 22.9L10.4 27.9V44.5H0Z"/><path transform="translate(370)" d="M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"/></g><path class="edge" d="M4 58C130 52.6 292 51.6 401 54.6C427 55.3 448 52 465 40.6C452 57 429 62.2 401 61.2C292 57.6 130 56 4 58Z"/><g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"><path transform="translate(263.1 74) scale(1.2)" d="M16 .2H4.4A3.7 3.7 0 0 0 4.4 7H12.6A3.7 3.7 0 0 1 12.6 14H.4"/><path transform="translate(299.1 74) scale(1.2)" d="M7 0H12A7 7 0 0 1 12 14H7A7 7 0 0 1 7 0Z"/><path transform="translate(337.5 74) scale(1.2)" d="M0 0V7.2A6.8 6.8 0 0 0 6.8 14H11.2A6.8 6.8 0 0 0 18 7.2V0"/><path transform="translate(374.7 74) scale(1.2)" d="M0 14V6.8A6.8 6.8 0 0 1 6.8 0H11.2A6.8 6.8 0 0 1 18 6.8V14"/><path transform="translate(411.9 74) scale(1.2)" d="M18 -8V14H7A7 7 0 0 1 7 0H18"/></g></svg>`;
}
