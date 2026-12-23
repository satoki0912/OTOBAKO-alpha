// おとばこα 起動の演出
// 暗いリンクを、ブレードが一筆で滑る。青(FP)と赤(SP)の2本のエッジが名前の下を通り、傾いて1本になり、α を描いて止まる。
// 音は出さない(リンクのスピーカーにつながったまま開くことがあるため)。押すかキーでいつでも飛ばせる。
(function () {
  // 「OTOBAKO」の字。O はリンクの形(OTOBAKOsound のロゴと同じ仲間)。[左端, 形]。高さは -4.5〜44.5。build/logo.py で作る
  const GL = [[0, "M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"], [69.5, "M0 -4.5H50L47.6 3.5H30.2V44.5H19.8V3.5H2.4Z"], [123.0, "M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"], [197.5, "M0 -4.5H38.4A11.9 11.9 0 0 1 43.7 18A13.3 13.3 0 0 1 40.2 44.5H0ZM10.4 3.4V14.8H36.6A5.7 5.7 0 0 0 36.6 3.4ZM10.4 22.7V36.6H37.6A6.95 6.95 0 0 0 37.6 22.7Z"], [254.0, "M0 44.5L23 -4.5H33L56 44.5H44.3L39.9 35H19.3L22.9 27.3H36.3L28 9.4L11.7 44.5Z"], [316.0, "M0 -4.5H10.4V15.6L35.6 -4.5H51L24.6 16.6L53 44.5H38.6L16.6 22.9L10.4 27.9V44.5H0Z"], [370.0, "M21.5 -4.5H44.5A21.5 21.5 0 0 1 66 17V23A21.5 21.5 0 0 1 44.5 44.5H21.5A21.5 21.5 0 0 1 0 23V17A21.5 21.5 0 0 1 21.5 -4.5ZM23 3.4A12.6 13.4 0 0 0 10.4 16.8V23.2A12.6 13.4 0 0 0 23 36.6H43A12.6 13.4 0 0 0 55.6 23.2V16.8A12.6 13.4 0 0 0 43 3.4Z"]], NW = 436.0, VW = 628;
  // 「powered by」の字。OTOBAKOsound の sound と同じ細い丸ゴシック。[幅, 線の道]
  const PB = [[18, "M0 21V6A6 6 0 0 1 6 0H12A6 6 0 0 1 18 6V8A6 6 0 0 1 12 14H0"], [18, "M6 0H12A6 6 0 0 1 18 6V8A6 6 0 0 1 12 14H6A6 6 0 0 1 0 8V6A6 6 0 0 1 6 0Z"], [24, "M0 0V8A6 6 0 0 0 12 8V0M12 8A6 6 0 0 0 24 8V0"], [16, "M0 7H17V6A6 6 0 0 0 11 0H6A6 6 0 0 0 0 6V8A6 6 0 0 0 6 14H15.5"], [8, "M0 14V6A6 6 0 0 1 6 0H9"], [16, "M0 7H17V6A6 6 0 0 0 11 0H6A6 6 0 0 0 0 6V8A6 6 0 0 0 6 14H15.5"], [18, "M18 -8V14H6A6 6 0 0 1 0 8V6A6 6 0 0 1 6 0H18"], [4], [18, "M0 -8V14H12A6 6 0 0 0 18 8V6A6 6 0 0 0 12 0H0"], [18, "M0 0V8A6 6 0 0 0 6 14H18M18 0V15A6 6 0 0 1 12 21H3"]];
  // 「sound」と、下を走るエッジ(OTOBAKOsound のロゴと同じ形)
  const SD = [[263.1, "M16 .2H4.4A3.7 3.7 0 0 0 4.4 7H12.6A3.7 3.7 0 0 1 12.6 14H.4"], [299.1, "M7 0H12A7 7 0 0 1 12 14H7A7 7 0 0 1 7 0Z"], [337.5, "M0 0V7.2A6.8 6.8 0 0 0 6.8 14H11.2A6.8 6.8 0 0 0 18 7.2V0"], [374.7, "M0 14V6.8A6.8 6.8 0 0 1 6.8 0H11.2A6.8 6.8 0 0 1 18 6.8V14"], [411.9, "M18 -8V14H7A7 7 0 0 1 7 0H18"]], SS = 1.2;
  const EDGE = "M4 58C130 52.6 292 51.6 401 54.6C427 55.3 448 52 465 40.6C452 57 429 62.2 401 61.2C292 57.6 130 56 4 58Z";
  const DRAW = 1500, HOLD = 380, OUT = 360, CREDIT = 1980;
  const E = document.documentElement, out3 = x => 1 - Math.pow(1 - x, 3), cl = x => Math.max(0, Math.min(1, x));

  // 1本の道。横長の画面では名前の右に、縦長では名前の上に α を置く
  function route(tall, x0) {
    const m = tall ? 1.52 : 1, A = tall ? (x, y) => [55 + (x - 414) * m, -286 + (y + 34) * m] : (x, y) => [x + 154, y];
    const p = [[x0, 176], [x0 * .45, 150], [-70, 134], [110, 132]];
    if (tall) p.push([230, 130], [292, 134], [340, 134], [430, 134], [456, 88], [456, 30], [456, 4], [449, -36], A(664, 117));
    else p.push([360, 130], [622, 143], [748, 143], [804, 143], [838, 139], A(664, 117));
    p.push(A(620, 68), A(540, -30), A(486, -30), A(440, -30), A(411, 6), A(411, 46), A(411, 87), A(438, 117), A(482, 117), A(546, 117), A(602, 38), A(638, -58));
    return {p, box: tall ? [-14, -312, 474, 146] : [-4, -64, 834, 152], aFrom: A(664, 117)};
  }
  // 等間隔の点に直し、曲がり具合(=傾き)と、そこを通る時刻を求める
  function sample(P) {
    const q = [], S = 90; for (let i = 0; i + 3 < P.length; i += 3) for (let k = i ? 1 : 0; k <= S; k++) { const t = k / S, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; q.push([0, 1].map(j => a * P[i][j] + b * P[i + 1][j] + c * P[i + 2][j] + d * P[i + 3][j])); }
    const pts = [q[0]]; let need = 1.6, prev = q[0];
    for (let i = 1; i < q.length; i++) { let [x, y] = prev, dx = q[i][0] - x, dy = q[i][1] - y, L = Math.hypot(dx, dy); while (L >= need) { x += dx / L * need; y += dy / L * need; pts.push([x, y]); dx = q[i][0] - x; dy = q[i][1] - y; L = Math.hypot(dx, dy); need = 1.6; } prev = [x, y]; if (L > 0) { need -= L; prev = q[i]; } if (need <= 0) need = 1.6; }
    const n = pts.length, X = new Float32Array(n), Y = new Float32Array(n), NX = new Float32Array(n), NY = new Float32Array(n), K = new Float32Array(n), T = new Float32Array(n);
    for (let i = 0; i < n; i++) { X[i] = pts[i][0]; Y[i] = pts[i][1]; const a = pts[Math.max(0, i - 3)], b = pts[Math.min(n - 1, i + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; NX[i] = -(b[1] - a[1]) / l; NY[i] = (b[0] - a[0]) / l; }
    const R = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 5), b = Math.min(n - 1, i + 5); R[i] = (NX[a] * NY[b] - NY[a] * NX[b]) / ((b - a) * 1.6) * 80; }
    for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 22); j <= Math.min(n - 1, i + 22); j++) { s += R[j]; c++; } K[i] = Math.max(-1, Math.min(1, s / c)); }
    let s = 0; for (let i = 0; i < n; i++) { s += .72 + Math.abs(K[i]) * .95 - (i > n - 90 ? .5 * (i - n + 90) / 90 : 0); T[i] = s; } for (let i = 0; i < n; i++) T[i] /= s;
    return {n, X, Y, NX, NY, K, T};
  }

  function play(done) {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1), tall = W / H < .95;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const box = route(tall, -100).box, bw = box[2] - box[0], bh = box[3] - box[1], z = Math.min(W * (tall ? .82 : .8) / bw, H * .62 / bh), ox = W / 2 - (box[0] + bw / 2) * z, oy = H * .49 - (box[1] + bh / 2) * z;
    const r = route(tall, -ox / z - 60), C = sample(r.p), n = C.n;
    const root = document.createElement('div'); root.id = 'splash'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="ice"></div><div class="dim"></div><div class="lk"><canvas></canvas><canvas></canvas></div>';
    document.body.appendChild(root); const [ice, dim, lk] = root.children, [ca, cb] = lk.children, a = ca.getContext('2d'), b = cb.getContext('2d');
    for (const c of [ca, cb]) { c.width = W * dpr; c.height = H * dpr; }
    const st = z * dpr, unit = g => g.setTransform(st, 0, 0, st, ox * dpr, oy * dpr); unit(a); unit(b); a.lineCap = b.lineCap = 'round'; a.lineJoin = 'round';
    const glyph = GL.map(d => new Path2D(d[1])), ns = (tall ? 408 : 540) / NW, ny = 104 - 44.5 * ns, D = Math.max(W, H) * 2.6; dim.style.cssText = `width:${D}px;height:${D}px`;
    const face = b.createLinearGradient(0, -5, 0, 46); face.addColorStop(0, '#ffffff'); face.addColorStop(.62, '#eef7ff'); face.addColorStop(1, '#a9cdec');
    // 前の人たちの滑り跡。照明の当たる所だけ見える
    { const g = document.createElement('canvas'); g.width = W; g.height = H; const c = g.getContext('2d'); let s = 7; const rn = () => (s = s * 16807 % 2147483647) / 2147483647; c.strokeStyle = '#d8ecff'; for (let i = 0; i < 46; i++) { const x = rn() * W, y = rn() * H, R = 60 + rn() * Math.max(W, H) * .5, q = rn() * 6.3; c.globalAlpha = .05 + rn() * .13; c.lineWidth = .6 + rn() * .9; c.beginPath(); c.arc(x, y, R, q, q + .4 + rn() * 1.3); c.stroke(); } ice.appendChild(g); }

    const MP = 520, px = new Float32Array(MP), py = new Float32Array(MP), vx = new Float32Array(MP), vy = new Float32Array(MP), lf = new Float32Array(MP), ml = new Float32Array(MP), sz = new Float32Array(MP); let pi = 0;
    const spray = (x, y, dx, dy, sp, s) => { const i = pi++ % MP; px[i] = x; py[i] = y; vx[i] = dx * sp; vy[i] = dy * sp; ml[i] = lf[i] = .22 + Math.random() * .42; sz[i] = s; };
    const snow = i => { // 傾いた側の外へ、削れた氷が残る
      const k = C.K[i], w = Math.abs(k); if (w < .25 || Math.random() > .8) return; const o = -Math.sign(k) * (8 + Math.random() * Math.random() * 16); a.fillStyle = '#e6f4ff'; a.globalAlpha = .18 + Math.random() * .4; const q = .3 + Math.random() * .75; a.beginPath(); a.arc(C.X[i] + C.NX[i] * o, C.Y[i] + C.NY[i] * o, q, 0, 7); a.fill(); a.globalAlpha = 1;
    };
    const seg = (i, o, w, col) => { a.strokeStyle = col; a.lineWidth = w; a.beginPath(); a.moveTo(C.X[i - 1] + C.NX[i - 1] * o, C.Y[i - 1] + C.NY[i - 1] * o); a.lineTo(C.X[i] + C.NX[i] * o, C.Y[i] + C.NY[i] * o); a.stroke(); };
    // U字に返す所で2本が1本になり、そこから先は深い1本のまま
    let fuse = 0; for (let i = 0, m = 1e9; i < n; i++) { const d = Math.hypot(C.X[i] - r.aFrom[0], C.Y[i] - r.aFrom[1]); if (d < m) { m = d; fuse = i; } }
    const deep = i => { const l = cl((i - fuse + 44) / 40); return l * l * (3 - 2 * l); }, wid = i => deep(i) * (.16 + .84 * Math.sqrt(cl((n - 1 - i) / 60))) * (.86 + .34 * Math.abs(C.K[i]));
    const carve = (f, e) => { // 影・青・白を分けて重ね、継ぎ目を出さない
      const f2 = Math.max(1, f - 7);
      for (let i = f; i < e; i++) { const d = deep(i), of = 3.1 * (1 - d); if (d < 1) { a.globalAlpha = 1 - d * d; seg(i, -of, 1.8, '#5aa8ff'); seg(i, of, 1.8, '#ff5470'); a.globalAlpha = 1; } if (d) seg(i, 2.8, 15 * wid(i), 'rgba(2,10,24,.075)'); }
      for (let i = f2; i < e; i++) if (deep(i)) seg(i, 0, 13 * wid(i), '#86c2f6');
      for (let i = Math.max(1, f - 15); i < e; i++) if (deep(i)) seg(i, -.8, 9.8 * wid(i), '#ffffff');
      for (let i = Math.max(1, f - 22); i < e; i++) if (deep(i) > .6) seg(i, 1.5 * wid(i), .8, '#8fc3ef'); // 刃の溝
      for (let i = f; i < e; i++) snow(i);
    };
    // 名前は、ブレードが下を通った瞬間に氷の切れ目から立ち上がる
    const hit = GL.map((_, k) => { let i = 0; while (i < n && !(C.X[i] > (GL[k][0] + 28) * ns)) i++; return C.T[Math.min(n - 1, i)]; });
    const letters = (g, tm, shine) => GL.forEach(([gx], k) => {
      const q = (tm - hit[k] * DRAW) / 330; if (q <= 0) return; const e = 1 - Math.pow(1 - cl(q), 4), ink = c => { g.fillStyle = c; g.fill(glyph[k]); };
      g.save(); g.beginPath(); g.rect(-20, -60, 900, 186); g.clip(); g.translate(gx * ns, ny + (1 - e) * 92); g.scale(ns, ns); ink(face);
      if (q < 1.6) { g.globalAlpha = 1 - cl(q / 1.6); ink('#7dbcff'); g.globalAlpha = 1; }
      if (shine > 0 && shine < 1) { const x = -120 + shine * 720 - gx, s = g.createLinearGradient(x, 0, x + 90, 30); s.addColorStop(0, '#5aa8ff00'); s.addColorStop(.5, '#4a9dff'); s.addColorStop(1, '#5aa8ff00'); ink(s); }
      g.restore();
    });

    // 締めの一枚:いったん暗転し、刃が真ん中を一直線に切る。切れ目が青と赤に分かれて開き、OTOBAKO が現れ、下をエッジが走って sound が付く
    const pz = Math.min(W * (tall ? .73 : .5), H * 1.05) / NW, py0 = H * .5 - 9 * pz, sdg = SD.map(d => new Path2D(d[1])), edg = new Path2D(EDGE), pbg = PB.map(d => d[1] && new Path2D(d[1])), PG = 9, pbw = PB.reduce((v, d) => v + d[0] + PG, -PG), pk = pz * (tall ? .6 : .5);
    const pface = b.createLinearGradient(0, -5, 0, 46); pface.addColorStop(0, '#ffffff'); pface.addColorStop(.6, '#eef7ff'); pface.addColorStop(1, '#a9cdec');
    const px0 = () => b.setTransform(dpr, 0, 0, dpr, 0, 0);
    const credit = pw => {
      px0(); const hx = W * (-.08 + 1.2 * cl((pw - 190) / 230)), o = 1 - Math.pow(1 - cl((pw - 330) / 400), 4), full = 34 * pz, hh = o * full, push = 1 + .035 * cl((pw - 330) / (CREDIT - 330));
      const dk = .8 * cl(pw / 190) * (1 - cl((pw - 340) / 460)); if (dk > 0) { b.fillStyle = `rgba(3,10,21,${dk})`; b.fillRect(0, 0, W, H); }
      if (o > 0) {
        b.save(); b.beginPath(); b.rect(0, py0 - hh, W, hh * 2); b.clip(); b.translate(W / 2, py0); b.scale(pz * push, pz * push); b.translate(-NW / 2, -20);
        const sh = (pw - 1120) / 460; GL.forEach(([gx], k) => {
          b.save(); b.translate(gx, 0); b.fillStyle = pface; b.fill(glyph[k]); const hot = 1 - cl((pw - 380) / 420); if (hot > 0) { b.globalAlpha = hot; b.fillStyle = '#7dbcff'; b.fill(glyph[k]); b.globalAlpha = 1; }
          if (sh > 0 && sh < 1) { const x = -120 + sh * 720 - gx, g = b.createLinearGradient(x, 0, x + 90, 30); g.addColorStop(0, '#5aa8ff00'); g.addColorStop(.5, '#4a9dff'); g.addColorStop(1, '#5aa8ff00'); b.fillStyle = g; b.fill(glyph[k]); } b.restore();
        }); b.restore();
        const la = 1 - cl((pw - 420) / 330); if (la > 0) for (const [sg, c] of [[-1, '90,168,255'], [1, '255,84,112']]) { const g = b.createLinearGradient(0, 0, W, 0); g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(.25, `rgba(${c},${la})`); g.addColorStop(.75, `rgba(${c},${la})`); g.addColorStop(1, `rgba(${c},0)`); b.fillStyle = g; b.fillRect(0, py0 + sg * hh - 1, W, 2); }
      }
      if (pw > 190 && o < .5) { const tr = W * .75, g = b.createLinearGradient(hx - tr, 0, hx, 0), k = 1 - o * 2; g.addColorStop(0, '#5aa8ff00'); g.addColorStop(.6, '#8cc6f7'); g.addColorStop(1, '#ffffff'); b.globalAlpha = k; b.fillStyle = g; b.beginPath(); b.moveTo(hx - tr, py0); b.lineTo(hx, py0 - 2.2); b.lineTo(hx, py0 + 2.2); b.fill(); const R = 46, q = b.createRadialGradient(hx, py0, 0, hx, py0, R); q.addColorStop(0, '#ffffff'); q.addColorStop(.16, '#d6ecffcc'); q.addColorStop(.5, '#6db4ff33'); q.addColorStop(1, '#6db4ff00'); b.fillStyle = q; b.fillRect(hx - R, py0 - R, R * 2, R * 2); b.globalAlpha = 1; }
      if (pw > 640) { // エッジと sound
        const e = cl((pw - 640) / 380), v = e < .5 ? 2 * e * e : 1 - 2 * (1 - e) * (1 - e), X = v * (NW + 34); b.save(); b.translate(W / 2, py0); b.scale(pz * push, pz * push); b.translate(-NW / 2, -20);
        b.save(); b.beginPath(); b.rect(0, 36, X, 34); b.clip(); b.fillStyle = '#e6b450'; b.fill(edg); b.restore();
        if (e < 1) { const y = 57 - (X > NW - 10 ? (X - NW + 10) * .4 : 0), R = 30, q = b.createRadialGradient(X, y, 0, X, y, R); q.addColorStop(0, '#ffffff'); q.addColorStop(.16, '#ffe9bbcc'); q.addColorStop(.5, '#e6b45044'); q.addColorStop(1, '#e6b45000'); b.fillStyle = q; b.fillRect(X - R, y - R, R * 2, R * 2); }
        b.lineWidth = 3.6; b.lineCap = b.lineJoin = 'round'; b.strokeStyle = '#ffffff'; sdg.forEach((d, k) => { const o3 = out3(cl((pw - 880 - k * 45) / 300)); if (o3 <= 0) return; b.save(); b.globalAlpha = o3; b.translate(SD[k][0], 74 - (1 - o3) * 9); b.scale(SS, SS); b.stroke(d); b.restore(); }); b.restore();
      }
      if (pw > 560) { // powered by:左から1字ずつ、にじむように
        b.save(); b.translate(W / 2, py0 - 30 * pz * push); b.scale(pk * push, pk * push); b.lineWidth = 3.1; b.lineCap = b.lineJoin = 'round'; b.strokeStyle = '#bfe0ff'; let x = -pbw / 2;
        PB.forEach(([w], k) => { const e = out3(cl((pw - 560 - k * 26) / 300)); if (pbg[k] && e > 0) { b.save(); b.globalAlpha = e; b.translate(x + (1 - e) * 14, -36); b.stroke(pbg[k]); b.restore(); } x += w + PG; }); b.restore();
      }
    };
    let phase = 1, hs = 0;
    let tm = 0, last = 0, at = 1, burst = false, stop = false, lx = null, ly = null, leaving = 0, raf = 0;
    const light = (x, y, s) => { dim.style.transform = `translate(${x - D / 2}px,${y - D / 2}px) scale(${s})`; };
    const finish = () => { if (stop) return; stop = true; cancelAnimationFrame(raf); removeEventListener('keydown', skip, true); root.remove(); done && done(); };
    const leave = () => {
      if (leaving) return; leaving = 1; root.classList.add('go'); root.style.pointerEvents = 'none'; removeEventListener('keydown', skip, true);
      // 場内の照明がつき、名前は画面左上のいつもの場所へ収まる
      const br = document.querySelector('#brand .wm'), q = br && br.getBoundingClientRect();
      if (q && q.width > 8 && !tall && !calm) { const k = q.width / (bw * z), cx = ox + (box[0] + bw / 2) * z, cy = oy + 44 * z; if (phase === 2) { // 英字だけを、ロゴの英字の位置へ
          const nw = q.width * NW / VW, tx = q.left + q.width * 3 / VW + nw / 2 - W / 2, ty = q.top + q.height * 106 / 136 - py0; lk.style.transformOrigin = `${W / 2}px ${py0}px`; lk.style.transform = `translate(${tx}px,${ty}px) scale(${nw / (NW * pz * 1.035)})`; } else {
        lk.style.transformOrigin = `${cx}px ${cy}px`; lk.style.transform = `translate(${q.left + q.width / 2 - cx}px,${q.top + q.height / 2 - cy}px) scale(${k})`; } } else { root.classList.add('near'); lk.style.transform = 'scale(1.06)'; }
      setTimeout(finish, OUT + 40);
    };
    const skip = () => { if (!leaving) leave(); };
    root.addEventListener('pointerdown', skip); addEventListener('keydown', skip, true);
    if (calm) { carve(1, n); letters(b, 9e9, 0); light(W / 2, H / 2, 1.6); setTimeout(() => { if (leaving || stop) return; phase = 2; ca.style.opacity = 0; b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, cb.width, cb.height); credit(CREDIT); setTimeout(leave, 900); }, 700); return; }

    const frame = now => {
      if (stop) return; const dt = last ? Math.min(34, now - last) : 0; last = now; tm += dt; const u = cl(tm / DRAW); // 起動の処理で少し詰まっても、動きは飛ばさない
      let e = at; while (e < n && C.T[e] <= u) e++;
      if (e > at) carve(at, e); for (let i = at; i < e; i++) for (let k = i > fuse - 40 ? 2 : 1; k--;) { const w = Math.abs(C.K[i]); if (Math.random() < .12 + w * .8) { const s = -Math.sign(C.K[i] || 1), j = Math.random(); spray(C.X[i], C.Y[i], C.NX[i] * s * (.35 + w * j) + C.NY[i] * (.2 + j * .5), C.NY[i] * s * (.35 + w * j) - C.NX[i] * (.2 + j * .5), 70 + 330 * w * Math.random(), .5 + Math.random() * 1.3); } }
      at = e; const i = Math.min(n - 1, at), x = C.X[i], y = C.Y[i], tx = C.NY[i], ty = -C.NX[i];
      if (u >= 1 && !burst) { burst = true; for (let k = 0; k < 230; k++) { const q = (Math.random() - .5) * 1.9, c = Math.cos(q), s = Math.sin(q); spray(x, y, tx * c - ty * s, tx * s + ty * c, 40 + 820 * Math.pow(Math.random(), 1.6), .5 + Math.random() * 1.9); } }
      b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, cb.width, cb.height); unit(b);
      const af = tm - DRAW, pw = af - HOLD; if (pw > 0 && !leaving) phase = 2;
      if (pw < 200) letters(b, tm, af > 0 ? af / 430 : 0);
      if (phase === 2) { const q = cl(pw / 190); ca.style.opacity = 1 - q; if (q < 1) { b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'destination-out'; b.fillStyle = `rgba(0,0,0,${q})`; b.fillRect(0, 0, cb.width, cb.height); b.globalCompositeOperation = 'source-over'; } credit(Math.min(CREDIT, pw)); unit(b);
        const h2 = W * (-.08 + 1.2 * cl((pw - 190) / 230)); if (h2 > hs && pw < 420) for (let k = 0; k < 9; k++) { const d = Math.random() < .5 ? -1 : 1; spray((hs + (h2 - hs) * Math.random() - ox) / z, (py0 - oy) / z, .25 + Math.random() * .7, d * Math.random() * .8, 60 + 260 * Math.random(), .4 + Math.random() * 1.1); } hs = h2; }
      const ds = dt / 1000, dr = Math.pow(.02, ds); b.fillStyle = '#f4faff';
      for (let k = 0; k < MP; k++) if (lf[k] > 0) { lf[k] -= ds; px[k] += vx[k] * ds; py[k] += vy[k] * ds; vx[k] *= dr; vy[k] *= dr; const q = cl(lf[k] / ml[k]); b.globalAlpha = q; b.beginPath(); b.arc(px[k], py[k], sz[k] * (.6 + .4 * q), 0, 7); b.fill(); }
      const gl = u < 1 ? 1 : 1 - cl(af / 260); if (gl > 0) { const R = 26 + (u >= 1 ? 40 * (1 - gl) : 0), g = b.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, '#ffffff'); g.addColorStop(.14, '#d6ecffcc'); g.addColorStop(.45, '#6db4ff33'); g.addColorStop(1, '#6db4ff00'); b.globalAlpha = gl; b.fillStyle = g; b.fillRect(x - R, y - R, R * 2, R * 2); }
      b.globalAlpha = 1;
      if (phase === 2) { const o2 = out3(cl((pw - 300) / 520)), dn = cl(pw / 200); light(W / 2, H / 2 + (py0 - H / 2) * dn, pw < 300 ? 1.7 - 1.2 * dn : .5 + .75 * o2); if (!leaving) lk.style.transform = 'none'; if (pw > CREDIT && !leaving && (document.body.classList.contains('ready') || tm > 8000)) leave(); raf = requestAnimationFrame(frame); return; }
      // 照明は滑りを少し遅れて追い、止まると全体へ広がる
      const gx = ox + x * z, gy = oy + y * z, o = out3(cl(af / 380)), wx = gx + (W / 2 - gx) * o, wy = gy + (H / 2 - gy) * o; if (lx === null) { lx = wx; ly = wy; } const f = 1 - Math.pow(.0009, ds); lx += (wx - lx) * f; ly += (wy - ly) * f; light(lx, ly, 1 + .7 * o);
      if (af > 0 && !leaving) { const q = cl(af / 260); lk.style.transform = `scale(${1 + .018 * Math.sin(q * Math.PI)})`; lk.style.transformOrigin = `${W / 2}px ${H / 2}px`; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  self.playSplash = play;
  let s = {}; try { s = JSON.parse(localStorage.getItem('oba.settings') || '{}'); } catch (e) {}
  let no = s.splash === false; try { if (sessionStorage.getItem('oba.noSplash')) { sessionStorage.removeItem('oba.noSplash'); no = true; } const p = JSON.parse(localStorage.getItem('oba.prac') || 'null'); if (p && p.t0) no = true; } catch (e) {} // 練習中の開き直しと、更新での読み直しでは出さない
  if (!no && !document.hidden) play();
})();
