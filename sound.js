// おとばこα 音の処理:OTOBAKOsound とイコライザー
'use strict';

/* ========== OTOBAKOsound ==========
   リンクは天井が高く床が硬いので、低め(150〜500Hz)の伸びる音が響き続け、次の音の出だしを隠してしまう。そこで
   1) 低すぎる音を切り、こもる帯域を下げる(固定)
   2) こもる帯域は、音が伸びているあいだだけ さらに下げる(自動)
   3) 音の出だしだけ、2〜5kHz を持ち上げる(自動)
   4) 遠くまで届きにくい高い音を足す(固定)
   5) 音量をもとの聞こえ方に近づけ、割れないように頭をおさえる */
const OS_LEVEL = {lo: 0.6, mid: 1, hi: 1.4};
const osDesign = k => ({
  fixed: [['highpass', 72, 0.7, 0], ['lowshelf', 150, 0, -2.5 * k], ['peaking', 480, 0.9, -1.5 * k], ['highshelf', 7000, 0, 2.5 * k]],
  mud: {f: 270, q: 0.7, base: -2.5 * k, hold: -4.5 * k}, pres: {f: 3000, q: 0.75, base: 2.2 * k, hit: 3 * k}, make: 0.3 * k
});

// 音声用の別スレッドで動く部分。ほかの変数は使えないので、必要な値はすべて受け取る
function osWorklet() {
  class OtobakoSound extends AudioWorkletProcessor {
    constructor(o) {
      super(); this.set(o.processorOptions); this.port.onmessage = e => this.set(e.data);
      this.ch = []; this.f1 = this.s1 = this.f2 = this.s2 = 0; this.g1 = this.g2 = 1; this.lim = 1;
    }
    set(d) {
      const bp = (f, q) => { const w = 2 * Math.PI * f / sampleRate, a = Math.sin(w) / (2 * q), n = 1 + a; return [a / n, -2 * Math.cos(w) / n, (1 - a) / n]; };
      this.d = d; this.c1 = bp(d.mud.f, d.mud.q); this.c2 = bp(d.pres.f, d.pres.q); this.make = Math.pow(10, d.make / 20);
      const k = ms => 1 - Math.exp(-1 / (sampleRate * ms / 1000)); this.k = {a1: k(4), r1: k(70), a2: k(140), r2: k(320), a3: k(1.5), r3: k(35), a4: k(60), r4: k(160), g: k(7), lr: k(80)};
    }
    process(inp, out) {
      const I = inp[0], O = out[0]; if (!I.length) return true;
      const N = O[0].length, C = O.length, k = this.k, d = this.d, [b1, p1, q1] = this.c1, [b2, p2, q2] = this.c2;
      while (this.ch.length < C) this.ch.push([0, 0, 0, 0]);
      const B1 = this.t1 ||= new Float32Array(16), B2 = this.t2 ||= new Float32Array(16);
      for (let i = 0; i < N; i++) {
        let e1 = 0, e2 = 0;
        for (let c = 0; c < C; c++) {
          const x = (I[c] || I[0])[i], z = this.ch[c];
          const y1 = b1 * x + z[0]; z[0] = -p1 * y1 + z[1]; z[1] = -b1 * x - q1 * y1;
          const y2 = b2 * x + z[2]; z[2] = -p2 * y2 + z[3]; z[3] = -b2 * x - q2 * y2;
          B1[c] = y1; B2[c] = y2; e1 += Math.abs(y1); e2 += Math.abs(y2);
        }
        e1 = e1 / C; e2 = e2 / C;
        this.f1 += (e1 - this.f1) * (e1 > this.f1 ? k.a1 : k.r1); this.s1 += (e1 - this.s1) * (e1 > this.s1 ? k.a2 : k.r2);
        this.f2 += (e2 - this.f2) * (e2 > this.f2 ? k.a3 : k.r3); this.s2 += (e2 - this.s2) * (e2 > this.s2 ? k.a4 : k.r4);
        // 0 = 伸びている音、1 = 出だし
        const t1 = Math.max(0, Math.min(1, (this.f1 / (this.s1 + 1e-4) - 1.15) / 0.9)), t2 = Math.max(0, Math.min(1, (this.f2 / (this.s2 + 1e-4) - 1.3) / 1.1));
        const w1 = Math.pow(10, (d.mud.base + d.mud.hold * (1 - t1)) / 20), w2 = Math.pow(10, (d.pres.base + d.pres.hit * t2) / 20);
        this.g1 += (w1 - this.g1) * k.g; this.g2 += (w2 - this.g2) * (w2 > this.g2 ? k.a3 : k.g);
        let pk = 0;
        for (let c = 0; c < C; c++) { const y = ((I[c] || I[0])[i] + (this.g1 - 1) * B1[c] + (this.g2 - 1) * B2[c]) * this.make; O[c][i] = y; const a = Math.abs(y); if (a > pk) pk = a; }
        const need = pk > 0.96 ? 0.96 / pk : 1; this.lim = need < this.lim ? need : this.lim + (1 - this.lim) * k.lr;
        if (this.lim < 0.9999) for (let c = 0; c < C; c++) O[c][i] *= this.lim;
      }
      return true;
    }
  }
  registerProcessor('otobako-sound', OtobakoSound);
}
// 入口と出口を返す。別スレッドが使えない端末では、同じ帯域の固定の調整で代わりをする
async function buildOS(ctx, level) {
  const inp = ctx.createGain(), out = ctx.createGain(), fil = []; let n = inp;
  for (let i = 0; i < 4; i++) { const b = ctx.createBiquadFilter(); fil.push(b); n = n.connect(b); }
  let node = null, alt = null;
  try {
    const u = URL.createObjectURL(new Blob([`(${osWorklet})()`], {type: 'text/javascript'})); await ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u);
    node = new AudioWorkletNode(ctx, 'otobako-sound', {channelCountMode: 'max', outputChannelCount: [2], processorOptions: osDesign(OS_LEVEL[level] || 1)}); n.connect(node).connect(out);
  } catch { alt = [0, 1].map(() => ctx.createBiquadFilter()); alt.forEach(b => { b.type = 'peaking'; }); n.connect(alt[0]).connect(alt[1]).connect(out); }
  const set = lv => {
    const d = osDesign(OS_LEVEL[lv] || 1); d.fixed.forEach(([type, f, q, g], i) => { fil[i].type = type; fil[i].frequency.value = f; if (q) fil[i].Q.value = q; fil[i].gain.value = g; });
    if (node) node.port.postMessage(d); else { alt[0].frequency.value = d.mud.f; alt[0].Q.value = d.mud.q; alt[0].gain.value = d.mud.base + d.mud.hold * 0.6; alt[1].frequency.value = d.pres.f; alt[1].Q.value = d.pres.q; alt[1].gain.value = d.pres.base; }
  };
  set(level); return {inp, out, set, live: !!node};
}

/* 表示用:設定した音質が、各周波数を何dB動かすか */
function bandDb(type, f0, q, g, f, sr = 48000) {
  const w = 2 * Math.PI * f0 / sr, c = Math.cos(w), s = Math.sin(w), A = Math.pow(10, g / 40); let b, a;
  if (type === 'highpass') { const al = s / (2 * Math.pow(10, q / 20)); b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]; }
  else if (type === 'peaking') { const al = s / (2 * q); b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]; }
  else { const al = s / 2 * Math.SQRT2, r = 2 * Math.sqrt(A) * al, h = type === 'highshelf' ? -1 : 1;
    b = [A * (A + 1 - h * (A - 1) * c + r), h * 2 * A * (A - 1 - h * (A + 1) * c), A * (A + 1 - h * (A - 1) * c - r)]; a = [A + 1 + h * (A - 1) * c + r, -h * 2 * (A - 1 + h * (A + 1) * c), A + 1 + h * (A - 1) * c - r]; }
  const u = 2 * Math.PI * f / sr, m = ([x, y, z]) => { const re = x + y * Math.cos(u) + z * Math.cos(2 * u), im = -(y * Math.sin(u) + z * Math.sin(2 * u)); return re * re + im * im; };
  return 10 * Math.log10(m(b) / m(a));
}
function osCurve(level, f, hit = 0) { const d = osDesign(OS_LEVEL[level] || 1); return d.fixed.reduce((x, [ty, f0, q, g]) => x + bandDb(ty, f0, q, g, f), 0) + bandDb('peaking', d.mud.f, d.mud.q, d.mud.base + d.mud.hold * (1 - hit), f) + bandDb('peaking', d.pres.f, d.pres.q, d.pres.base + d.pres.hit * hit, f) + d.make; }

/* ========== ロゴ ==========
   3つの「O」はリンクの形。最後のOからブレードの跡が伸びて sound につながる */
function osLogo(cls = '') {
  const o = x => `<rect x="${x}" y="6" width="40" height="28" rx="13"/>`;
  const y = 65, X = i => 186 + i * 29;
  return `<svg class="oslogo ${cls}" viewBox="0 0 332 84" role="img" aria-label="OTOBAKOsound"><g fill="none" stroke="currentColor" stroke-width="7" stroke-linejoin="round">${o(5)}<path d="M52 6H86M69 6V37.5"/>${o(93)}<path d="M145 6H166A7 7 0 0 1 166 20H145ZM145 20H168A7 7 0 0 1 168 34H145Z"/><path d="M182 37.5L197 6H201L216 37.5M189 26.5H209"/><path d="M227 2.5V37.5M252 3.5L231 20L253 36.5"/>${o(260)}</g>
  <path class="edge" d="M5 52.5C80 47.5 190 47.5 262 49.5C300 50.5 322 46 325 34C329 50 312 56.5 262 55.5C190 54 90 53.5 5 52.5Z"/>
  <g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"><path d="M${X(0) + 17} ${y}H${X(0) + 4}A3.5 3.5 0 0 0 ${X(0) + 4} ${y + 7}H${X(0) + 14}A3.5 3.5 0 0 1 ${X(0) + 14} ${y + 14}H${X(0)}"/><rect x="${X(1)}" y="${y}" width="18" height="14" rx="6"/><path d="M${X(2)} ${y}V${y + 8}A6 6 0 0 0 ${X(2) + 6} ${y + 14}H${X(2) + 12}A6 6 0 0 0 ${X(2) + 18} ${y + 8}V${y}M${X(3)} ${y + 14}V${y + 6}A6 6 0 0 1 ${X(3) + 6} ${y}H${X(3) + 12}A6 6 0 0 1 ${X(3) + 18} ${y + 6}V${y + 14}M${X(4) + 18} ${y - 6}V${y + 14}H${X(4) + 6}A6 6 0 0 1 ${X(4)} ${y + 8}V${y + 6}A6 6 0 0 1 ${X(4) + 6} ${y}H${X(4) + 18}"/></g></svg>`;
}
