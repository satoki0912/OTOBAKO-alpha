// おとばこα 画面
'use strict';

/* ========== 道具 ========== */
const el = (cls, html) => { const d = document.createElement('div'); d.className = cls; if (html != null) d.innerHTML = html; return d; };
const pad2 = n => String(n).padStart(2, '0');
const norm = x => String(x || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/\s+/g, '');
const pgTag = p => p ? `<span class="pg ${p}">${p}</span>` : '';
const clubTag = c => c ? `<span class="club">${esc(c)}</span>` : '';
// 「さくら_FP_白鳥の湖」のような曲名から、すぐ横に出ている名前と FP/SP を除いて「白鳥の湖」と見せる(保存している曲名は変えない)
function songName(tr, s) {
  if (!tr) return ''; if (!s?.name) return tr.title;
  const sep = '[\\s_\\-‐–—・、,.()()\\[\\]「」【】]', parts = tr.title.split(new RegExp(sep + '+')).filter(Boolean), nm = s.name.split(/[\s ]+/).map(norm);
  const drop = x => { const n = norm(x); return n === norm(s.name) || nm.includes(n) || /^(fp|sp|fs|free|short|ふりー|しょーと)$/.test(n); };
  let a = 0, b = parts.length; while (a < b && drop(parts[a])) a++; while (b > a && drop(parts[b - 1])) b--;
  if (a === b || (!a && b === parts.length)) return tr.title;
  const from = tr.title.indexOf(parts[a], parts.slice(0, a).reduce((p, x) => tr.title.indexOf(x, p) + x.length, 0)), end = b === parts.length ? tr.title.length : tr.title.lastIndexOf(parts[b - 1]) + parts[b - 1].length;
  return tr.title.slice(from, end).trim() || tr.title;
}
const wide = () => innerWidth >= 900;
const entName = e => isSk(e) ? skById(e.slice(2))?.name || t('deletedSk') : byId(e)?.title || t('deletedSong');
document.querySelectorAll('[data-ic]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.ic)));

/* 知らせ(ボタンを1つ付けられる) */
let toastEl = null, toastT = null;
function toast(msg, ms = 2400, act) {
  if (!toastEl) { toastEl = el('toast'); toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
  toastEl.innerHTML = `<span></span>${act ? `<button>${esc(act.label)}</button>` : ''}`;
  toastEl.firstChild.textContent = msg;
  if (act) toastEl.querySelector('button').onclick = () => { hide(); act.run(); };
  const hide = () => toastEl.classList.remove('on');
  document.body.style.setProperty('--tt', $('top').getBoundingClientRect().bottom + (wide() ? 20 : 8) + 'px'); // 練習モードでは、上の時刻や「戻す」を隠さない
  toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(hide, act ? Math.max(ms, 6000) : ms);
}

/* 重ねて出す画面。閉じるときは閉じるボタン・外側・Esc */
const layers = [];
function openLayer(cls, html, opt = {}) {
  const back = el('back ' + (opt.back || '')), box = el(cls, html), from = document.activeElement;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.tabIndex = -1;
  back.appendChild(box); document.body.appendChild(back);
  const L0 = {back, box, close(v) {
    const i = layers.indexOf(L0); if (i < 0) return; layers.splice(i, 1); back.remove();
    opt.onClose?.(v); try { from?.focus?.({preventScroll: true}); } catch {}
  }};
  layers.push(L0);
  back.addEventListener('pointerdown', e => { if (e.target === back) back.dataset.d = '1'; });
  back.addEventListener('click', e => { if ((e.target === back && back.dataset.d) || e.target.closest('[data-x]')) L0.close(); delete back.dataset.d; });
  (box.querySelector('[autofocus]') || box).focus({preventScroll: true});
  return L0;
}
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || keyCap || !layers.length || document.querySelector('.obo-back')) return;
  e.preventDefault(); e.stopPropagation(); layers[layers.length - 1].close();
}, true);
const sheetHtml = (title, body, foot) => `<div class="sh"><h2>${esc(title)}</h2><button class="ib" data-x aria-label="${esc(t('close'))}">${ic('x')}</button></div><div class="sb">${body}</div>${foot ? `<div class="sf">${foot}</div>` : ''}`;
function openSheet(title, body, opt = {}) { return openLayer('sheet ' + (opt.cls || ''), sheetHtml(title, body, opt.foot), opt); }

/* 確認と文字入力 */
function askBox(msg, o = {}) {
  return new Promise(res => {
    const L1 = openLayer('ask', `<p>${esc(msg).replace(/\n/g, '<br>')}</p><div class="sf"><button class="q" data-x>${esc(o.no || t('a.cancel'))}</button><button class="pri" data-ok autofocus>${esc(o.ok || 'OK')}</button></div>`, {back: 'mid', onClose: v => res(v === true)});
    L1.box.querySelector('[data-ok]').onclick = () => L1.close(true);
  });
}
function askText(title, val = '', o = {}) {
  return new Promise(res => {
    const L1 = openLayer('ask', `<label class="fld"><span>${esc(title)}</span><input type="text" autofocus ${o.list ? `list="${o.list}"` : ''}></label><div class="sf"><button class="q" data-x>${t('a.cancel')}</button><button class="pri" data-ok>${esc(o.ok || t('a.save'))}</button></div>`, {back: 'mid', onClose: v => res(typeof v === 'string' ? v : null)});
    const i = L1.box.querySelector('input'); i.value = val; i.select();
    const ok = () => { const v = i.value.trim(); if (v) L1.close(v); };
    L1.box.querySelector('[data-ok]').onclick = ok;
    i.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) ok(); };
  });
}

/* 小さな吹き出し(メニュー) */
let pop = null, popFrom = null;
function closePop() { if (!pop) return; pop.remove(); pop = null; popFrom?.setAttribute('aria-expanded', 'false'); popFrom = null; removeEventListener('pointerdown', popOut, true); }
function popOut(e) { if (pop && !pop.contains(e.target) && !popFrom?.contains(e.target)) closePop(); }
function openPop(anchor, html, bind, cls = '') {
  if (pop && popFrom === anchor) { closePop(); return null; }
  closePop();
  pop = el('pop ' + cls, html); popFrom = anchor; document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 < innerWidth / 2 ? r.left : r.right - w)) + 'px';
  pop.style.top = (r.bottom + h + 8 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - h - 6)) + 'px';
  anchor.setAttribute('aria-expanded', 'true'); bind?.(pop);
  setTimeout(() => addEventListener('pointerdown', popOut, true), 0);
  return pop;
}
addEventListener('keydown', e => { if (e.key === 'Escape' && pop) { e.stopImmediatePropagation(); closePop(); } }, true);
// items: [{ic,label,sub,on,run} | '-' | {head}]
function openMenu(anchor, items) {
  items = items.filter(Boolean);
  openPop(anchor, items.map((m, i) => m === '-' ? '<hr>' : m.head ? `<h5>${esc(m.head)}</h5>` : `<button data-i="${i}" class="mi${m.on ? ' on' : ''}" ${m.off ? 'disabled' : ''}>${m.ic ? ic(m.ic) : '<i class="i"></i>'}<span>${esc(m.label)}${m.sub ? `<small>${esc(m.sub)}</small>` : ''}</span>${m.on ? ic('check') : ''}</button>`).join(''), p => {
    p.setAttribute('role', 'menu');
    p.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; closePop(); items[+b.dataset.i].run(); };
  }, 'menu');
}

/* 一覧から1つ選ぶ。items:[{v,label,sub,group}] extra:先頭に出す選択肢 */
function openPicker(title, items, o = {}) { // o.multi: いくつでも選べて、配列で返す
  return new Promise(res => {
    const got = new Set(), L1 = openLayer('sheet pick', sheetHtml(title, `<label class="find"><span>${ic('search')}</span><input type="search" ${wide() ? 'autofocus' : ''} placeholder="${esc(t('osel.search'))}"></label><div class="pl"></div>`, o.multi ? `<button class="q" data-x>${t('a.cancel')}</button><button class="pri" data-go disabled></button>` : ''), {onClose: v => res(v && 'v' in v ? v.v : undefined)});
    const q = L1.box.querySelector('input'), list = L1.box.querySelector('.pl'), go = L1.box.querySelector('[data-go]');
    const all = [...(o.extra || []).map(x => ({...x, act: true})), ...items], isOn = x => o.multi ? got.has(x.v) : x.v === o.cur;
    const row = (x, k) => `<button data-k="${k}" class="pr${isOn(x) ? ' on' : ''}${x.act ? ' act' : ''}">${o.multi ? `<i class="ck">${ic('check')}</i>` : ''}<span>${esc(x.label)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>${!o.multi && isOn(x) ? ic('check') : ''}</button>`;
    const draw = () => {
      const f = norm(q.value), top = list.scrollTop; let h = '', g = null;
      all.forEach((x, k) => {
        if (f && !x.act && !norm(x.label + ' ' + (x.sub || '') + ' ' + (x.group || '')).includes(f)) return;
        if (!x.act && x.group != null && x.group !== g) { g = x.group; h += `<h5>${esc(g)}</h5>`; }
        h += row(x, k);
      });
      list.innerHTML = h || `<p class="none">${t('osel.none')}</p>`; list.scrollTop = top; if (go) { go.disabled = !got.size; go.textContent = o.go(got.size); }
    };
    q.oninput = draw; draw();
    q.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { const b = list.querySelector('.pr:not(.act)') || list.querySelector('.pr'); if (b && q.value) b.click(); } };
    list.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; const v = all[+b.dataset.k].v; if (!o.multi) return L1.close({v}); got.has(v) ? got.delete(v) : got.add(v); draw(); };
    if (go) go.onclick = () => L1.close({v: [...got]});
    list.querySelector('.on')?.scrollIntoView({block: 'center'});
  });
}
const pickTrack = (title, o = {}) => {
  const out = [];
  for (const c of [...new Set(tracks.flatMap(catsOf))].sort(catCmp)) for (const x of tracks) if (catsOf(x).includes(c)) out.push({v: x.id, label: x.title, sub: [fmt(tLen(x)), ownersOf(x.id).join('、')].filter(Boolean).join('  '), group: catLabel(c)});
  return openPicker(title, out, o);
};
const pickSkater = (title, o = {}) => openPicker(title, skaters.map(s => ({v: s.id, label: s.name, sub: s.club})), o);

function guard() { if (locked()) { toast(t('prac.locked')); return true; } return false; }

/* ========== 画面の切り替え ========== */
let view = 'rink';
function setView(v) {
  if (locked() && v !== 'rink' && v !== 'order') { toast(t('prac.locked')); return; }
  if (wide() && v === 'order') v = 'rink';
  view = v; document.body.dataset.view = v; placeClock();
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'songs' || v === 'sk') { libView = v; put('kv', v, 'libView').catch(() => {}); $('q').value = libQ[v]; renderLibHead(); renderLib(); renderSk(); }
  renderPl(); renderStage(); requestAnimationFrame(() => { sizeRink(); marquee(); });
}
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
$('mini').onclick = () => setView('rink');
addEventListener('resize', () => { if (wide() && view === 'order') setView('rink'); sizeRink(); marquee(); });
new ResizeObserver(() => sizeRink()).observe($('rink'));
const libOpen = () => view === 'songs' || view === 'sk';

function applyLook() {
  const h = document.documentElement.dataset; h.mode = S.mode; h.fs = S.fs; h.den = S.den; h.tint = S.tint; placeClock();
  const c = $('clb'), i = c.querySelector('img'), l = logoImg(); c.hidden = !S.club.trim() && !l; i.hidden = !l; if (l) i.src = l; else i.removeAttribute('src'); c.querySelector('b').textContent = S.club.trim();
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = getComputedStyle(document.body).backgroundColor; });
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => applyLook());
function renderAll() { renderLibHead(); renderLib(); renderSk(); renderPl(); renderStage(); }

/* ========== リンク(いま流れている人)==========
   画面の枠をリンクのフェンスに見立て、曲の進みがフェンスを1周する */
function sizeRink() {
  const r = $('rink').getBoundingClientRect(); if (!r.width) return;
  const p = 7, w = r.width - p * 2, h = r.height - p * 2, R = Math.min(h * 0.3, w * 0.3, 150), cx = p + w / 2;
  const d = `M${cx} ${p}H${p + w - R}a${R} ${R} 0 0 1 ${R} ${R}V${p + h - R}a${R} ${R} 0 0 1 ${-R} ${R}H${p + R}a${R} ${R} 0 0 1 ${-R} ${-R}V${p + R}a${R} ${R} 0 0 1 ${R} ${-R}Z`;
  $('boards').setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
  for (const id of ['bdT', 'bdP']) { $(id).setAttribute('d', d); $(id).setAttribute('pathLength', '1000'); }
  $('rink').style.setProperty('--rr', (R + p) + 'px');
  // 氷に残ったトレース(飾り。1度だけ描く)
  const s = Math.min(w, h * 1.7) / 1000, X = cx, Y = p + h / 2;
  $('etch').setAttribute('transform', `translate(${X} ${Y}) scale(${s})`);
  if (!$('etch').childElementCount) {
    let a = ''; const loop = (r0, k, ph) => { let q = ''; for (let i = 0; i <= 220; i++) { const u = i / 220 * Math.PI * 2, rr = r0 * Math.sin(u) ; const x = Math.cos(u * k + ph) * (430 + rr * .22), y = Math.sin(u * 2 * k + ph) * 150 + Math.sin(u * 3 + ph) * r0 * .28; q += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); } return `<path d="${q}"/>`; };
    a += loop(170, 1, 0) + loop(130, 1, .06) + loop(210, 1, .13);
    $('etch').innerHTML = a;
  }
  fitName(); placeClock();
}
function fitName() {
  const n = $('now').querySelector('.nn'); if (!n) return;
  n.style.fontSize = '';
  const max = parseFloat(getComputedStyle(n).fontSize), w = n.scrollWidth, cw = n.clientWidth;
  if (w > cw) n.style.fontSize = Math.max(26, Math.floor(max * cw / w)) + 'px';
}
function entView(e, prog) {
  if (isSk(e)) { const s = skById(e.slice(2)), pk = skPick(s, prog), x = byId(pk.tid); return {name: s?.name || t('deletedSk'), club: s?.club || '', pg: pk.prog, song: x ? songName(x, s) : t('noSong'), tr: x}; }
  const x = byId(e); return {name: x ? x.title : t('deletedSong'), club: '', pg: null, song: x && x.cats.length ? catText(x) : '', tr: x};
}
// いまの人の FP と SP を並べ、押せばその人の曲だけ切り替わる
function duo(cur, v) {
  const s = isSk(cur.e) ? skById(cur.e.slice(2)) : null, F = s && byId(s.fp), P = s && byId(s.sp);
  if (!F || !P || gapT || cdT) return `<div class="nm">${pgTag(v.pg)}<em>${esc(v.song)}</em></div>`;
  return `<div class="duo" role="group" aria-label="${esc(t('a.duoT', {n: s.name}))}">${[['FP', F], ['SP', P]].map(([k, x]) => `<button class="${k}${v.pg === k ? ' on' : ''}" data-duo="${k}" aria-pressed="${v.pg === k}" title="${esc(t('a.duoT', {n: s.name}))}">${pgTag(k)}<em class="lb">${esc(songName(x, s))}</em></button>`).join('')}</div>`;
}
async function switchNow(pg) {
  const p = curP(); if (qi < 0) { if (!p?.ids.length) return; queue = p.ids.slice(); ctx = {type: 'pl', id: p.id}; if (shuffle) makeOrder(); await playAt(0, false, pg); }
  else { const on = isPlaying() || wantPlay; if (on) await new Promise(r => fadeOutThen(r)); await playAt(qi, on, pg); }
  const s = skById(queue[qi]?.slice(2)); if (s) toast(t('a.duoDone', {n: s.name, p: t(pg === 'FP' ? 'a.free' : 'a.short')}));
}
let old = null; // 前のαに残っているデータ
function renderStage() {
  const now = $('now'), after = $('after'), p = curP(), empty = !tracks.length && !skaters.length;
  setPP();
  if (empty) {
    now.className = 'first'; after.innerHTML = ''; $('rink').dataset.pg = ''; $('stage').classList.add('solo');
    now.innerHTML = `<h1>${t('a.firstT')}</h1><p>${t('a.firstD')}</p><div class="fb"><button class="pri big" data-a="files">${ic('add')}${t('a.impFiles')}</button>
      <button class="q big" data-a="restore">${ic('backup')}${t('a.fromBackup')}</button></div><p class="bkmsg" aria-live="polite"></p><div class="bkprog" hidden><i class="bkbar"><i></i></i></div>`; bkPaint();
    return;
  }
  let up = upcoming(3), cur = null, lab = '', idle = false;
  const cp = ctx?.type === 'pl' ? pls.find(x => x.id === ctx.id) : null;
  if (qi >= 0 && queue[qi] != null) cur = {e: queue[qi], prog: nowPg || cp?.prog || 'FP', round: cp?.round || 1, i: qi, pl: cp};
  else if (p?.ids.length) { const f = firstIdx(p); cur = {e: p.ids[f], prog: p.prog || 'FP', round: p.round || 1, i: f, pl: p}; idle = true; up = p.ids.slice(f + 1).filter(e => !isRest(p.id, e)).slice(0, 2).map(e => ({e, prog: p.prog || 'FP', round: p.round || 1})); }
  if (!cur) {
    now.className = 'first'; after.innerHTML = ''; $('rink').dataset.pg = ''; $('stage').classList.add('solo');
    now.innerHTML = `<h1>${t('a.noOrderT')}</h1><p>${t('a.noOrderD')}</p><div class="fb"><button class="pri big" data-a="sk">${ic('person')}${t('a.pickSk')}</button><button class="q big" data-a="songs">${ic('note')}${t('a.pickSong')}</button></div>`;
    return;
  }
  // 曲間のあいだは、次に流れる人をリンクに上げておく
  if (gapT && up.length) { const n = up.shift(); cur = {...n, pl: cp}; lab = t('nextSoon'); }
  const v = entView(cur.e, cur.prog), n = cur.pl ? cycleEnd(cur.pl) : queue.length;
  const cv = cdT ? cdLeft : schNear();
  if (!lab) lab = cv ? t('a.starting') : idle || (au.paused && au.currentTime <= trS(v.tr) + 0.5) ? t('a.ready') : au.paused ? t('a.paused') : t('a.playing');
  $('rink').dataset.pg = v.pg || ''; $('stage').classList.toggle('solo', !S.nextBig);
  now.className = cv ? 'cd' : '';
  now.innerHTML = `<div class="ns"><span class="st">${lab}</span>${cur.pl ? `<span>${t('roundN', {n: cur.round})}</span>` : ''}<span>${t('a.posOf', {n: cur.i + 1, m: n})}</span>${clubTag(v.club)}</div>
    ${cv ? `<div class="cdn n" role="status">${cv}</div>` : ''}<div class="nn">${esc(v.name)}</div>
    ${duo(cur, v)}
    <div class="nr"><b class="n" id="nRest"></b><span id="nRestL"></span></div>`;
  after.innerHTML = !S.nextBig ? '' : up.length ? up.slice(0, 2).map((u, k) => {
    const w = entView(u.e, u.prog);
    return `<div class="af a${k}"><span class="al">${k ? t('a.then') : t('nextLabel')}</span><div class="ab"><b>${esc(w.name)}</b><div class="am">${pgTag(w.pg)}<em>${esc(w.song)}</em>${u.wrap && ctx?.type === 'pl' ? `<span class="wr">${t('roundN', {n: u.round})}</span>` : ''}</div></div></div>`;
  }).join('') : `<div class="af a0"><span class="al">${t('nextLabel')}</span><div class="ab"><b class="dim">${t('a.lastOne')}</b></div></div>`;
  fitName(); uiTime();
  $('mini').innerHTML = `${pgTag(v.pg)}<b>${esc(v.name)}</b>`;
}
const updNextBar = () => renderStage();
$('now').onclick = e => {
  const d = e.target.closest('[data-duo]'); if (d) { if (!d.classList.contains('on')) withConfirm(d, () => switchNow(d.dataset.duo)); return; }
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
  if (a === 'files') $('fFiles').click();
  if (a === 'restore') { bkMode = 'restore'; $('fBk').click(); }
  if (a === 'sk' || a === 'songs') setView(a);
};
function updateNp() {
  const e = qi >= 0 ? queue[qi] : null;
  if (e != null) { const v = entView(e, nowPg || progOf(ctxPl())); document.title = `${v.name}${v.pg ? ' ' + v.pg : ''} - ${t('appName')}`; }
  else document.title = t('appName');
  renderStage();
}

/* 進み具合(再生中は1秒に数回よばれるので軽く) */
let seeking = false, lastP = 0;
function uiTime() {
  const tr = byId(nowTid()), s0 = trS(tr), end = curEndAt(), cur = au.currentTime || 0, live = !!curUrl && !gapT;
  const prog = live && end > s0 ? Math.max(0, Math.min(1, (cur - s0) / (end - s0))) : 0;
  const b = $('bdP'); b.classList.toggle('jump', Math.abs(prog - lastP) > 0.03); lastP = prog;
  b.style.strokeDasharray = `${prog * 1000} 1000`; b.style.opacity = prog > 0.001 ? 1 : 0;
  if (!seeking) { $('tCur').textContent = fmt(cur); if (au.duration) { $('seek').value = cur / au.duration * 1000; fill($('seek')); drawWv(); } }
  $('tDur').textContent = fmt(au.duration || byId(nowTid())?.dur || byId(resolve(curP()?.ids[0] || '', curPl))?.dur || 0);
  const r = $('nRest'); if (!r) return;
  if (gapT) { r.textContent = Math.max(0, Math.ceil((gapEnd - Date.now()) / 1000)); $('nRestL').textContent = t('a.secTo'); }
  else if (live && qi >= 0) { const el = S.tm === 'el'; r.textContent = fmt(Math.max(0, el ? cur - s0 : end - cur)); $('nRestL').textContent = t(el ? 'opt.tm.el' : 'a.left'); }
  else { const p = curP(); r.textContent = p?.ids.length ? fmt(entryDur(p.ids[firstIdx(p)], p.id)) : ''; $('nRestL').textContent = t('a.length'); }
}
setInterval(() => { if (gapT) uiTime(); }, 250);
/* 曲の波形。流し終えた所は明るく、流さない所(無音カット・曲切りの先)はごく薄く描く */
let wvV = null, wvId = null, wvAt = 0, wvKey = '';
window.uiWave = again => { const id = nowTid(), v = S.wvs === 'line' ? null : waveOf(id); if (!again && id === wvId && !!v === !!wvV) return; wvId = id; wvV = v; wvKey = ''; $('wvB').classList.toggle('has', !!v); if (v) { wvAt = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : performance.now(); (function grow() { drawWv(); if (performance.now() - wvAt < 460) requestAnimationFrame(grow); })(); } };
// 波形を描く。a0〜a1 が流す範囲、at が今の位置(どれも左からの長さ)、k は現れるときの進み(0〜1)
function paintWave(g, v, W, H, style, at, a0, a1, k, cols = ['#fff', '#ffffff59', '#ffffff21']) {
  const m = H / 2, L = v.length, lv = (i, n) => { const p = Math.floor(i / n * L), q = Math.max(p + 1, Math.floor((i + 1) / n * L)); let x = 0; for (let j = p; j < q && j < L; j++) x = Math.max(x, v[j]); return x; }, ez = u => 1 - Math.pow(1 - Math.max(0, Math.min(1, k * 1.9 - u * 0.9)), 3);
  if (style === 'soft') { // 1本のなめらかな帯
    const n = Math.max(8, Math.floor(W / 7)), h = []; for (let i = 0; i <= n; i++) h.push(lv(Math.min(i, n - 1), n)); const s = h.map((x, i) => (h[Math.max(0, i - 1)] + 2 * x + h[Math.min(n, i + 1)]) / 4), y = i => Math.max(0.8, s[i] * (m - 1) * ez(i / n)), P = new Path2D(); P.moveTo(0, m - y(0));
    for (let i = 0; i < n; i++) P.quadraticCurveTo(i / n * W, m - y(i), (i + 0.5) / n * W, m - (y(i) + y(i + 1)) / 2); P.lineTo(W, m - y(n)); P.lineTo(W, m + y(n)); for (let i = n; i > 0; i--) P.quadraticCurveTo(i / n * W, m + y(i), (i - 0.5) / n * W, m + (y(i) + y(i - 1)) / 2); P.lineTo(0, m + y(0)); P.closePath();
    for (const [x0, x1, c] of [[0, a0, 2], [a0, Math.max(a0, Math.min(at, a1)), 0], [Math.max(a0, Math.min(at, a1)), a1, 1], [a1, W, 2]]) if (x1 > x0) { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip(); g.fillStyle = cols[c]; g.fill(P); g.restore(); } return;
  }
  const P = W < 260 ? 3 : 4, n = Math.floor(W / P), S3 = [new Path2D(), new Path2D(), new Path2D()]; g.lineWidth = P / 2; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const x = i * P + P / 2, h = Math.max(0.6, lv(i, n) * (m - 1.5) * ez(i / n)), l = S3[x < a0 || x > a1 ? 2 : x <= at ? 0 : 1]; l.moveTo(x, m - h); l.lineTo(x, m + h); }
  for (const c of [1, 2, 0]) { g.strokeStyle = cols[c]; g.stroke(S3[c]); }
}
function drawWv() {
  if (!wvV) return; const cv = $('wv'), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  const dpr = devicePixelRatio || 1, tr = byId(wvId), full = au.duration || tr?.dur || 0, at = $('seek').value / 1000 * W, a0 = full ? trS(tr) / full * W : 0, a1 = full && nowTid() === wvId ? curEndAt() / full * W : W, k = Math.min(1, (performance.now() - wvAt) / 420), key = [W, H, dpr, Math.round(at * dpr), a0 | 0, a1 | 0, k, S.wvs].join();
  if (key === wvKey) return; wvKey = key; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); paintWave(g, wvV, W, H, S.wvs, at, a0, a1, k);
}
new ResizeObserver(() => { wvKey = ''; drawWv(); }).observe($('wv'));
function curEndAt() { // 今の曲がどこで終わるか(秒)
  const tr = byId(nowTid()); if (!tr) return au.duration || 0;
  const full = au.duration || tr.dur || 0; let end = full - trE(tr);
  if (limit) end = Math.min(end, trS(tr) + limit);
  return end;
}

/* ========== 下の操作 ========== */
function setPP() {
  const on = !!cdT || !au.paused;
  $('bPP').innerHTML = `${ic(on ? 'pause' : 'play')}<span class="lb">${cdT ? t('prac.cancelCd') : on ? t('prac.pause') : t('prac.play')}</span>`;
  $('bPP').classList.toggle('on', on); document.body.classList.toggle('playing', on);
}
const withConfirm = (btn, fn) => { if (pracOn) tapConfirm(btn, () => { snap(); fn(); }); else fn(); };
$('bPP').onclick = () => { toggle(); renderStage(); };
$('bNext').onclick = () => withConfirm($('bNext'), goNext);
$('bPrev').onclick = () => withConfirm($('bPrev'), goPrev);
$('bStop').onclick = () => { emergencyStop(); renderStage(); };
$('bAgain').onclick = () => withConfirm($('bAgain'), goAgain); $('bBack10').onclick = back10;
au.addEventListener('emptied', () => setPP());
au.addEventListener('playing', () => { const l = S.snd === 'os' && au.currentTime < trS(byId(nowTid())) + 1 && $('bSnd').querySelector('.oslogo'); if (l) { l.classList.remove('run'); void l.getBoundingClientRect(); l.classList.add('run'); } });
$('seek').oninput = () => { seeking = true; fill($('seek')); drawWv(); $('tCur').textContent = fmt($('seek').value / 1000 * (au.duration || 0)); };
$('seek').onchange = () => { seeking = false; seekTo($('seek').value / 1000 * (au.duration || 0)); };
$('vol').oninput = () => setVol(+$('vol').value);
function uiVol() { $('vol').value = volume; fill($('vol')); }
$('pwGo').onclick = resumeFromWarn; $('pwX').onclick = hidePlayWarn;
function uiGaps() {
  $('bTune').innerHTML = `${ic('tune')}<span><small>${t('gap')}</small><b>${secTxt(gap)}</b></span><span><small>${t('limit')}</small><b>${limTxt(limit)}</b></span>${shuffle ? ic('shuffle') : ''}${repeat ? ic(repeat === 2 ? 'repeat1' : 'repeat') : ''}`;
}
const stepper = (k, v) => `<span class="stp"><button data-s="${k}-" aria-label="−">−</button><b>${v}</b><button data-s="${k}+" aria-label="＋">+</button></span>`;
$('bTune').onclick = () => {
  const body = () => `<div class="tr"><span>${t('gap')}<small>${t('gapT')}</small></span>${stepper('g', secTxt(gap))}</div>
    <div class="tr"><span>${t('limit')}<small>${t('a.limitD')}</small></span>${stepper('l', limTxt(limit))}</div>
    <div class="tr"><span>${t('set.autoNext')}</span>${swHtml('autoNext')}</div>
    <div class="tr"><span>${t('shuffle')}</span><button class="sw${shuffle ? ' on' : ''}" data-s="sh" role="switch" aria-checked="${shuffle}" aria-label="${t('shuffle')}"><i></i></button></div>
    <div class="tr"><span>${t('a.repeat')}</span><span class="seg">${[0, 1, 2].map(i => `<button data-s="r${i}" class="${repeat === i ? 'on' : ''}">${t('a.rep' + i)}</button>`).join('')}</span></div>`;
  openPop($('bTune'), body(), p => {
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const s = b.dataset.s;
      if (b.dataset.sw) { S.autoNext = !S.autoNext; saveS(); renderStage(); }
      else if (s === 'g-') setGap(gap - 0.5); else if (s === 'g+') setGap(gap + 0.5);
      else if (s === 'l-') stepLimit(-1); else if (s === 'l+') stepLimit(1);
      else if (s === 'sh') setShuffle(!shuffle); else if (s?.[0] === 'r') setRepeat(+s[1]);
      p.innerHTML = body();
    };
  }, 'tunep');
};

/* ========== 「おとばこ」と行き来したとき ========== */
const shareNote = () => hasOrig() ? '\n\n' + t('a.sharedDel') : '';
function afterSync() { dropUndo(); for (const [set, get] of [[sel, byId], [skSel, skById]]) for (const x of [...set]) if (!get(x)) set.delete(x); pruneQueue(); if (qi >= 0 && curUrl && au.paused && !gapT && !wantPlay && au.currentTime < 1) playAt(qi, false); renderAll(); updateNp(); storage(); }
// 読み直しの最中なら待つ。並びが変わっていたら、番号がずれるのでその操作はやめて知らせる
async function changedNow() { if (syncP && await syncP) { toast(t('a.synced'), 3500); return true; } return false; }
const syncSoon = () => { if (!document.hidden && !dg) syncShared().then(c => { if (c) toast(t('a.synced'), 3500); }); };
addEventListener('focus', syncSoon); document.addEventListener('visibilitychange', syncSoon);
async function oldAdd(now) {
  if (guard()) return; const l = await storageLevel();
  if (l && l.free < (old?.size || 0) * 1.1 && !(await askBox(t('bk.space', {d: bkMB(old.size)})))) return;
  if (await oldMerge()) { old = await oldInfo(); renderSetBody(); }
}
async function oldDel() { if (guard() || !(await askBox(t(old?.any ? 'a.oldDelQ2' : 'a.oldDelQ'), {ok: t('a.del')}))) return; await oldDrop(); old = null; renderSetBody(); storage(); toast(t('a.oldDeleted')); }

/* ========== 順番(右の一覧) ========== */
async function newPl(name) {
  const p = {id: uid(), name, ids: [], prog: 'FP', round: 1, cycle: 0};
  pls.push(p); await put('playlists', p); await selectPl(p.id); return p;
}
async function selectPl(id) { curPl = id; insAt = null; pickOff(); undoBtn(); await put('kv', curPl, 'curPl'); renderPl(); renderStage(); }
async function setProg(pg) {
  const p = curP(); if (!p || p.prog === pg) return;
  const here = ctxPl() === p.id && qi >= 0, busy = isPlaying() || wantPlay || !!gapT;
  await patchPl(p, {prog: pg}); logOp(t('op.prog', {p: pg}));
  if (here && !busy && isSk(queue[qi])) await playAt(qi, false); // 止まっているときは、いまの人の曲もその場で入れ替える
  renderPl(); renderSk(); updateNp(); toast(t(here && busy && !gapT ? 'a.progNext' : 'a.progAll', {p: t(pg === 'FP' ? 'a.free' : 'a.short')}));
}
async function nextRound(p) {
  await patchPl(p, {round: (p.round || 1) + 1, prog: (p.prog || 'FP') === 'FP' ? 'SP' : 'FP'}); logOp(t('op.round', {n: p.round, p: p.prog})); toast(t('roundNext', {n: p.round, p: p.prog}));
}
async function setCycle(n) {
  const p = curP(); if (!p) return;
  p.cycle = n >= p.ids.length || n <= 0 ? 0 : n; await put('playlists', p);
  if (shuffle && ctxPl() === p.id) makeOrder(); renderPl(); renderStage(); toast(p.cycle ? t('cycleSet', {n: p.cycle}) : t('cycleAll'));
}
const entryDur = (e, plId) => effDur(tLen(byId(resolve(e, plId))));
// いまから何秒後に始まるか。{at:[秒|null], end:秒, total:秒, playing}
function plan(p) {
  const ce = cycleEnd(p), playing = ctxPl() === p.id && qi >= 0 && !shuffle, at = [], cum = []; let c = 0, total = 0;
  const off = p.ids.map(e => isRest(p.id, e)); let any = false;
  p.ids.forEach((e, i) => { if (!off[i]) { c += entryDur(e, p.id) + (any ? gap : 0); any = true; } cum.push(c); if (i < ce) total = c; });
  let x = 0, from = 0;
  if (playing) { from = qi + 1; x = gapT ? Math.max(0, (gapEnd - Date.now()) / 1000) : Math.max(0, curEndAt() - (au.currentTime || 0)) + gap; for (let i = 0; i <= qi; i++) at.push(null); }
  let end = playing ? Math.max(0, x - gap) : 0;
  const ends = []; if (playing) ends[qi] = end;
  for (let i = from; i < p.ids.length; i++) { if (off[i]) { at.push(null); continue; } at.push(x); x += entryDur(p.ids[i], p.id); ends[i] = x; if (i < ce) end = x; x += gap; }
  return {at, cum, end, ends, total, playing, ce};
}
let lastNow = ''; let insAt = null; // 追加する場所(null は最後)
// この巡で流すプログラム。全員の曲が一度に入れ替わる
let lastProg = '';
function progSw(p, prog) {
  const sk = (p?.ids || []).filter(isSk).map(e => skById(e.slice(2))).filter(Boolean), box = $('progSeg'); box.dataset.on = prog;
  for (const b of box.querySelectorAll('button')) { const k = b.dataset.p, on = k === prog; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('small').textContent = sk.length ? t('a.nReg', {n: sk.filter(s => byId(s[k.toLowerCase()])).length, m: sk.length}) : ''; }
  const key = (p?.id || '') + prog; if (lastProg && lastProg !== key && lastProg.slice(0, -2) === p?.id) { const l = $('ordList'); l.classList.remove('flip'); void l.offsetWidth; l.classList.add('flip'); setTimeout(() => l.classList.remove('flip'), 900); } lastProg = key;
}
function renderPl() {
  if (dg?.on) return;
  const p = curP(), list = $('ordList');
  $('plName').querySelector('b').textContent = p ? p.name : t('a.noPlName');
  const prog = p?.prog || 'FP';
  progSw(p, prog);
  const none = !p?.ids.length; $('rndN').textContent = none ? '' : t('roundN', {n: p.round || 1}); $('progSeg').hidden = none;
  for (const i of [...plSelSet]) if (!p || i >= p.ids.length) plSelSet.delete(i);
  if (none || locked()) pickMode = false;
  if (!p || !p.ids.length) { list.innerHTML = `<div class="empty"><p>${libOpen() ? t('a.emptyOrdLib') : t('a.emptyOrd')}</p></div>`; $('cSum').textContent = ''; ordBar(); return; }
  if (insAt != null && insAt >= p.ids.length) insAt = null;
  const ce = cycleEnd(p), playing = ctxPl() === p.id ? qi : -1, showIns = libOpen() && !locked(), top = list.scrollTop;
  const marker = i => showIns && (insAt == null ? p.ids.length : insAt) === i ? `<div class="ins on"><span>${t('a.insHere')}</span></div>` : showIns ? `<button class="ins" data-ins="${i}" aria-label="${t('a.insHere')}"></button>` : '';
  list.innerHTML = p.ids.map((e, i) => {
    const rest = isRest(p.id, e), v = entView(e, i === playing && nowPg ? nowPg : prog), lack = isSk(e) && v.tr && v.pg !== prog && !byId(skById(e.slice(2))?.[prog.toLowerCase()]);
    return `${i === ce && ce < p.ids.length ? `<div class="cyc"><span>${t('a.cycLine', {n: ce})}</span><button data-cyc>${t('a.cycOff')}</button></div>` : ''}${marker(i)}<div class="oi${i === playing ? ' now' : ''}${playing >= 0 && i < playing && !shuffle ? ' done' : ''}${i >= ce ? ' offc' : ''}${plSelSet.has(i) ? ' sel' : ''}${v.tr ? '' : ' bad'}${rest ? ' rest' : ''}" style="--n:${Math.min(i, 14)}" data-i="${i}" role="option" aria-selected="${plSelSet.has(i)}" tabindex="0">
      ${locked() ? `<span class="on n">${i === playing ? ic(au.paused ? 'pause' : 'play') : i + 1}</span>` : `<button class="on n" data-pick="${i}" tabindex="-1" title="${t('a.pickT')}" aria-label="${esc(t('a.pickOne', {n: i + 1, x: v.name}))}">${i === playing ? ic(au.paused ? 'pause' : 'play') : `<span class="num">${i + 1}</span>`}<i class="cb">${ic('check')}</i></button>`}
      <div class="om"><div class="ot">${esc(v.name)}${clubTag(v.club)}</div><div class="os">${pgTag(v.pg)}<em>${esc(v.tr || !isSk(e) ? v.song : t('noSongReg'))}</em>${lack ? `<span class="lack">${t('a.lack', {p: prog})}</span>` : ''}</div></div>
      ${rest ? `<button class="rs is" data-rest="${i}" title="${t('a.restOff')}"><span class="lb">${t('a.rest1')}</span>${ic('x')}</button>` : `<div class="oq"><b class="n" data-at></b><small class="n">${v.tr ? fmt(entryDur(e, p.id)) : '—'}</small></div>`}${locked() ? rest ? '' : `<button class="rs" data-rest="${i}" title="${t('a.restT')}"><span class="lb">${t('a.restS')}</span></button>` : `<span class="gr" title="${t('dragTitle')}">${ic('grip')}</span>`}</div>`;
  }).join('') + marker(p.ids.length);
  list.scrollTop = top;
  // 次の人に変わったら、その行が見えるところまで一覧を送る
  const nk = p.id + playing; if (nk !== lastNow && list.clientHeight) { lastNow = nk; const r = list.querySelector('.oi.now'); if (r) list.scrollTop = Math.max(0, r.offsetTop - r.offsetHeight * 1.2); }
  renderCalc(); ordBar(); marquee();
}
function renderCalc() {
  const p = curP(); if (!p || !p.ids.length) { $('cSum').textContent = ''; prTimes(null); return; }
  const pl = plan(p), nowMs = Date.now(), hm = s => clock(new Date(nowMs + s * 1000));
  document.querySelectorAll('#ordList .oi').forEach(r => {
    const i = +r.dataset.i, b = r.querySelector('[data-at]'); if (!b) return;
    b.textContent = shuffle && ctxPl() === p.id ? '' : S.rowTime === 'cum' ? fmt(pl.cum[i]) : pl.at[i] == null || i >= pl.ce ? '' : hm(pl.at[i]);
  });
  let h = '';
  if (shuffle && ctxPl() === p.id) h = t('shuffling');
  else {
    const two = (l, d, e) => `<span>${l}<b class="n">${fmt(d)}</b></span><span><b class="n end">${hm(e)}</b>${t('a.ends')}</span>`;
    const one = plSelSet.size === 1 ? [...plSelSet][0] : -1;
    if (one >= 0 && (!pl.playing || one >= qi) && pl.ends[one] != null) h = two(t('a.toN', {n: one + 1}), pl.ends[one], pl.ends[one]);
    else h = two(pl.playing ? t('a.rest') : t('a.total'), pl.playing ? pl.end : pl.total, pl.end);
  }
  $('cSum').innerHTML = h; prTimes(pl);
}

/* 順番の変更はすべてここを通す(いま流している人を見失わない・元に戻せる) */
const undoS = [];
const undoBtn = () => { $('bUndo').disabled = !undoS.some(u => u.id === curPl) || locked(); };
async function setOrder(p, items, o = {}) { // items:[{e, from}] from=-1 は新しく入れたもの
  const here = ctx?.type === 'pl' && ctx.id === p.id && qi >= 0, map = items.map(x => x.from);
  if (here && !map.includes(qi)) {
    if (isPlaying() || wantPlay || gapT) { toast(t('a.nowKeep')); return false; }
    const before = map.filter(f => f >= 0 && f < qi).length;
    record(); p.ids = items.map(x => x.e); queue = p.ids.slice(); if (o.cycle != null) p.cycle = o.cycle; fixCyc();
    await put('playlists', p);
    if (queue.length) playAt(Math.min(before, queue.length - 1), false); else { qi = -1; clearSrc(); }
    renderPl(); updateNp(); undoBtn(); return true;
  }
  record(); p.ids = items.map(x => x.e); remapQueue(p, map); if (o.cycle != null) p.cycle = o.cycle; fixCyc();
  await put('playlists', p); renderPl(); renderLib(); renderSk(); updateNp(); undoBtn(); return true;
  function fixCyc() { if (!p.cycle || p.cycle >= p.ids.length) p.cycle = 0; }
  function record() { if (o.undo) return; undoS.push({id: p.id, ids: p.ids.slice(), cycle: p.cycle || 0, map: map.slice()}); if (undoS.length > 40) undoS.shift(); }
}
const asItems = p => p.ids.map((e, i) => ({e, from: i}));
async function undoOrder() {
  if (guard()) return;
  let k = undoS.length - 1; while (k >= 0 && undoS[k].id !== curPl) k--;
  if (k < 0) return; const u = undoS[k], p = curP();
  const alive = e => isSk(e) ? skById(e.slice(2)) : byId(e);
  const items = u.ids.map((e, i) => ({e, from: u.map.indexOf(i)})).filter(x => alive(x.e));
  plSelSet.clear(); insAt = null;
  if (await setOrder(p, items, {undo: true, cycle: u.cycle})) { undoS.splice(k, 1); undoBtn(); toast(t('a.undone')); }
}
$('bUndo').onclick = undoOrder;
const undoAct = () => ({label: t('a.undo'), run: undoOrder});
async function addEntries(entries, label, at) {
  if (!entries.length || guard()) return; await syncP;
  const p = curP() || await newPl(t('plDefault', {n: 1}));
  const pos = at ?? insAt ?? p.ids.length, items = asItems(p);
  items.splice(pos, 0, ...entries.map(e => ({e, from: -1})));
  const cyc = p.cycle && pos < p.cycle ? p.cycle + entries.length : p.cycle || 0, keep = insAt;
  if (!(await setOrder(p, items, {cycle: cyc}))) return;
  if (at == null && keep != null) insAt = keep + entries.length; else if (at != null && keep != null) insAt = keep >= at ? keep + entries.length : keep;
  pickOff(); renderPl(); renderLib(); renderSk();
  const rows = $('ordList').querySelectorAll('.oi');
  for (let i = pos; i < pos + entries.length; i++) rows[i]?.classList.add('flash');
  rows[pos + entries.length - 1]?.scrollIntoView({block: 'nearest'});
  toast(entries.length > 1 ? t('a.addedMany', {n: entries.length, a: pos + 1, b: pos + entries.length}) : t('a.added', {x: label, n: pos + 1}), 2600, undoAct());
}
async function moveRows(idx, to) { // to:入れたい場所(いまの並びでの すき間の番号)
  if (guard() || await changedNow()) return; const p = curP(); if (!p) return;
  idx = [...idx].sort((a, b) => a - b); const set = new Set(idx), all = asItems(p);
  const head = all.slice(0, to).filter(x => !set.has(x.from)), mv = idx.map(i => all[i]), tail = all.slice(to).filter(x => !set.has(x.from));
  const items = [...head, ...mv, ...tail]; if (items.every((x, i) => x.from === i)) return;
  const had = new Set(plSelSet); if (!(await setOrder(p, items))) return;
  plSelSet.clear(); if (pickMode) items.forEach((x, k) => { if (had.has(x.from)) plSelSet.add(k); });
  insAt = null; renderPl(); renderLib(); renderSk(); const now = $('ordList').querySelectorAll('.oi');
  now[head.length + mv.length - 1]?.scrollIntoView({block: 'nearest'}); now[head.length]?.scrollIntoView({block: 'nearest'}); if (!keepSel) for (let i = 0; i < mv.length; i++) now[head.length + i]?.classList.add('flash');
  if (!keepSel) toast(idx.length > 1 ? t('a.movedMany', {n: idx.length, b: head.length + 1}) : t('moved', {a: idx[0] + 1, b: head.length + 1}), 2400, undoAct());
}
let keepSel = false;
async function removeRows(idx) {
  if (guard() || await changedNow()) return; const p = curP(); if (!p) return;
  const set = new Set(idx), items = asItems(p).filter(x => !set.has(x.from)), cut = p.cycle ? [...set].filter(i => i < p.cycle).length : 0;
  if (!(await setOrder(p, items, {cycle: p.cycle ? p.cycle - cut : 0}))) return;
  if (insAt != null) insAt -= [...set].filter(i => i < insAt).length;
  pickOff(); renderPl(); renderLib(); renderSk(); toast(t('a.removed', {n: set.size}), 2400, undoAct());
}
// お休み:順番に残したまま飛ばす。いま流れている人なら、次の人へ進む
async function restRows(idx, on) {
  const p = curP(); if (!p) return; const ents = [...new Set(idx.map(i => p.ids[i]))], cur = ctxPl() === p.id && qi >= 0 ? queue[qi] : null, live = isPlaying() || wantPlay || !!gapT;
  setRest(p.id, ents, on); pickOff(); logOp(t(on ? 'a.restLog' : 'a.restLogOff', {n: ents.map(e => entView(e).name).join('、')}));
  if (on && ents.includes(cur)) { if (gapT) {} else if (live) goNext(); else { const k = openIdx(queue, p.id, qi + 1, cycleEnd(p)), j = k >= 0 ? k : openIdx(queue, p.id, 0, cycleEnd(p)); if (j >= 0) await playAt(j, false); } }
  renderPl(); updateNp();
  toast(on ? t('a.restDone', {n: ents.length > 1 ? t('a.nPeople', {n: ents.length}) : entView(ents[0]).name}) : t('a.restBack', {n: ents.length > 1 ? t('a.nPeople', {n: ents.length}) : entView(ents[0]).name}), 2600, on ? {label: t('a.back'), run: () => restRows(p.ids.map((e, i) => ents.includes(e) ? i : -1).filter(i => i >= 0), false)} : null);
}
const playFrom = i => { const p = curP(); if (p && i >= 0 && isRest(p.id, p.ids[i])) setRest(p.id, [p.ids[i]], false); if (p) userStart(p.ids.slice(), i, {type: 'pl', id: p.id}); };
// 選ぶモード:番号を押すと、全員の番号がチェックボックスに変わる。まとめて動かす・外すボタンは、この間だけ下に出す
function pickOff() { pickMode = false; plSelSet.clear(); }
function setPick(on) { if (on) pickMode = true; else pickOff(); paintPick(); }
function paintPick() { // 描き直すと続けて押す操作が切れるので、印だけ変える
  document.querySelectorAll('#ordList .oi').forEach(x => { const on = plSelSet.has(+x.dataset.i); x.classList.toggle('sel', on); x.setAttribute('aria-selected', on); });
  ordBar(); renderCalc();
}
function pickTap(i, range) {
  const from = pickMode; pickMode = true;
  if (range && plSelSet.size) { const a = Math.min(...plSelSet, i), b = Math.max(...plSelSet, i); for (let k = a; k <= b; k++) plSelSet.add(k); }
  else plSelSet.has(i) ? plSelSet.delete(i) : plSelSet.add(i);
  paintPick(); if (!from) { $('ordList').querySelector(`.oi[data-i="${i}"]`)?.scrollIntoView({block: 'nearest'}); $('order').classList.add('pickin'); setTimeout(() => $('order').classList.remove('pickin'), 320); }
}
function ordBar() {
  const b = $('ordBar'), n = plSelSet.size; b.hidden = !pickMode || locked(); $('order').classList.toggle('picking', !b.hidden);
  if (b.hidden) return;
  const p = curP(), one = n === 1, here = ctxPl() === p?.id && qi >= 0, all = n === p.ids.length;
  const btn = (a, i, l, off) => `<button data-a="${a}" ${off || !n ? 'disabled' : ''}>${ic(i)}<span>${l}</span></button>`;
  b.innerHTML = `<div class="obh"><b aria-live="polite">${n ? t('a.pickN', {n}) : t('a.pick0')}</b><button class="q" data-a="all">${t(all ? 'a.unpick' : 'a.pickAll')}</button><button class="pri" data-a="done">${t('a.done')}</button></div><div class="obg">` + btn('next', 'nextup', t('a.toNext'), !here || shuffle) + btn('top', 'top', t('a.toTop')) + btn('up', 'up', t('moveUp')) + btn('dn', 'down', t('moveDown')) + btn('end', 'bottom', t('a.toEnd')) + btn('rest', 'moon', n && [...plSelSet].every(i => isRest(p.id, p.ids[i])) ? t('a.restOff') : t('a.rest1')) + btn('rm', 'x', t('a.takeOff')) + btn('more', 'more', t('a.more'), !one) + '</div>';
}
$('ordBar').onclick = async e => {
  const b = e.target.closest('button'), a = b?.dataset.a, p = curP(); if (!a || !p) return;
  if (a === 'done') return setPick(false); if (a === 'all') { const all = plSelSet.size === p.ids.length; plSelSet.clear(); if (!all) p.ids.forEach((_, k) => plSelSet.add(k)); return paintPick(); }
  const idx = [...plSelSet].sort((x, y) => x - y), i = idx[0];
  keepSel = true;
  try {
    if (a === 'next') await moveRows(idx.filter(x => x !== qi), qi + 1);
    if (a === 'top') await moveRows(idx, 0);
    if (a === 'end') await moveRows(idx, p.ids.length);
    if (a === 'up' && i > 0) await moveRows(idx, i - 1);
    if (a === 'dn' && idx[idx.length - 1] < p.ids.length - 1) await moveRows(idx, idx[idx.length - 1] + 2);
  } finally { keepSel = false; }
  if (a === 'rest') restRows(idx, !idx.every(x => isRest(p.id, p.ids[x])));
  if (a === 'rm') removeRows(idx);
  if (a === 'more') {
    const ent = p.ids[i], s = isSk(ent) ? skById(ent.slice(2)) : null;
    openMenu(b, [
      {ic: 'play', label: t('a.playFrom'), run: () => { pickOff(); playFrom(i); renderPl(); }},
      {ic: 'repeat', label: t('a.cycHere', {n: i + 1}), run: () => setCycle(i + 1), off: i + 1 === p.ids.length && !p.cycle},
      {ic: 'add', label: t('a.insBelow'), run: () => { insAt = i + 1 >= p.ids.length ? null : i + 1; pickOff(); if (!libOpen()) setView(libView === 'songs' ? 'songs' : 'sk'); else renderPl(); }},
      '-', s ? {ic: 'edit', label: t('a.editSk'), run: () => openSkater(s.id)} : {ic: 'edit', label: t('editTitle'), run: () => renameDlg(ent)}]);
  }
};
$('ordList').onclick = e => {
  if (Date.now() - dgEnd < 60) return;
  const rb = e.target.closest('[data-rest]'); if (rb) { const i = +rb.dataset.rest, p = curP(), on = !isRest(p.id, p.ids[i]), live = ctxPl() === p.id && i === qi && (isPlaying() || wantPlay); on && live ? withConfirm(rb, () => restRows([i], true)) : restRows([i], on); return; }
  const ins = e.target.closest('[data-ins]'); if (ins) { const i = +ins.dataset.ins; insAt = i >= (curP()?.ids.length || 0) ? null : i; renderPl(); return; }
  if (e.target.closest('[data-cyc]')) { if (!guard()) setCycle(0); return; }
  const r = e.target.closest('.oi'); if (!r || locked()) return; const i = +r.dataset.i;
  if (e.target.closest('[data-pick]') || pickMode) return pickTap(i, e.shiftKey);
  // 名前を1回押しただけのとき。使い方が変わったので、はじめの3回だけ案内する(2回続けて押したときは出さない)
  clearTimeout(tipT); const k = +(LS.get('pickTip') || 0); if (k < 3 && e.detail < 2) tipT = setTimeout(() => { LS.set('pickTip', String(k + 1)); toast(t('a.pickTip'), 4200); }, 420);
};
let tipT = null;
$('ordList').ondblclick = e => { const r = e.target.closest('.oi'); clearTimeout(tipT); if (!r || e.target.closest('button') || pickMode) return; if (locked()) return void tapPlay(r); playFrom(+r.dataset.i); };
// 最初から再生:いつでも押せる。途中で押したときは、元の場所へ戻れるようにしておく
function fromTop() {
  if (!curP()?.ids.length) { toast(t('a.needOrder'), 3500); return; }
  const was = curUrl && qi >= 0 && (qi > 0 || au.currentTime > 5) ? {q: queue.slice(), c: ctx, i: qi, s: au.currentTime, pg: nowPg, on: isPlaying() || wantPlay} : null;
  pickOff(); playFrom(firstIdx(curP())); logOp(t('playFromTop'));
  toast(t('a.topDone'), 2400, was && !pracOn ? {label: t('a.back'), run: async () => { cancelGap(); if (cdT) cancelCd(); queue = was.q; ctx = was.c; if (shuffle) { qi = was.i; makeOrder(); } await playAt(was.i, was.on, was.pg); const go = () => seekTo(was.s); au.readyState ? go() : au.addEventListener('loadedmetadata', go, {once: true}); renderAll(); }} : null);
}
$('bTop').onclick = () => withConfirm($('bTop'), fromTop); $('bTopS').onclick = () => withConfirm($('bTopS'), fromTop);
const tapPlay = r => { snap(); playFrom(+r.dataset.i); };
$('ordList').onkeydown = e => {
  const r = e.target.closest('.oi'); if (!r) return;
  if (e.key === 'Enter' && !locked() && !e.target.closest('button:not([data-pick])')) { e.preventDefault(); pickTap(+r.dataset.i, e.shiftKey); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && plSelSet.size) { e.preventDefault(); removeRows([...plSelSet]); }
};
addEventListener('keydown', async e => {
  if (layers.length || e.target.closest?.('input,select,textarea')) return;
  if (e.key === 'Escape' && pickMode && !pop && !dg?.on) { e.preventDefault(); e.stopPropagation(); return setPick(false); }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undoOrder(); }
  if (e.altKey && plSelSet.size && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); $('ordBar').querySelector(`[data-a=${e.key === 'ArrowUp' ? 'up' : 'dn'}]`)?.click(); }
}, true);
$('progSeg').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.p !== (curP()?.prog || 'FP')) withConfirm(b, () => setProg(b.dataset.p)); };
$('plName').onclick = () => openMenu($('plName'), [
  ...pls.map(p => ({ic: 'list', label: p.name, sub: t('a.nItems', {n: p.ids.length}), on: p.id === curPl, run: () => selectPl(p.id)})), pls.length ? '-' : null,
  {ic: 'add', label: t('newPlT'), run: async () => { if (guard()) return; const n = await askText(t('newPlQ'), t('plDefault', {n: pls.length + 1}), {ok: t('a.make')}); if (n) newPl(n); }}]);
$('bPlMenu').onclick = () => {
  const p = curP(), has = !!p?.ids.length;
  openMenu($('bPlMenu'), [
    {ic: 'repeat', label: t('a.round1'), off: !p, run: async () => { await patchPl(p, {prog: 'FP', round: 1}); renderPl(); updateNp(); toast(t('roundResetDone')); }},
    '-', {ic: 'edit', label: t('rename'), off: !p, run: async () => { if (guard()) return; const n = await askText(t('renPlQ'), p.name); if (n) { await patchPl(p, {name: n}); renderPl(); } }},
    {ic: 'copy', label: t('a.dup'), off: !p, run: async () => { if (guard()) return; const q = {...p, id: uid(), name: t('a.dupName', {n: p.name}), ids: p.ids.slice(), prog: 'FP', round: 1}; pls.push(q); await put('playlists', q); await selectPl(q.id); toast(t('a.duped')); }},
    '-', {ic: 'x', label: t('a.clearAll'), off: !has, run: () => removeRows(p.ids.map((_, i) => i))},
    {ic: 'trash', label: t('delPlT'), off: !p, run: async () => {
      if (guard() || !(await askBox(t('delPlQ', {n: p.name}) + shareNote(), {ok: t('a.del')}))) return;
      await del('playlists', p.id); pls = pls.filter(x => x !== p); if (ctx?.id === p.id) { ctx = null; }
      await selectPl(pls[0]?.id || null); updateNp();
    }}]);
};

/* ========== つかんで動かす(順番の並び替え・曲やスケーターからの追加) ========== */
// 順番の行は、名前から右のどこでもつかめる。マウスはすぐ、指は少し長押し(一覧を指で送る動きと分けるため)。
// 時刻と点々のところ、または一覧が1画面に収まっているときは、指でもすぐ動く
let dg = null, dgEnd = 0;
document.addEventListener('pointerdown', e => {
  if (e.button > 0 || dg || locked()) return;
  const r = e.target.closest('#ordList .oi, #libList .lr, #libList .tile'); if (!r) return;
  const own = r.classList.contains('oi'), touch = e.pointerType !== 'mouse', grip = !!e.target.closest('.gr');
  if (e.target.closest('button,input,select,label')) return;
  if (!own && !wide()) return;
  const L0 = $('ordList'), imm = !touch || own && (grip || !!e.target.closest('.oq') || L0.scrollHeight <= L0.clientHeight + 1);
  dg = {r, own, touch, imm, sx: e.clientX, sy: e.clientY, id: e.pointerId, on: false, to: -1};
  if (grip) e.preventDefault();
  if (!imm) dg.timer = setTimeout(() => { if (dg && !dg.on) { dg.armed = true; r.classList.add('hold'); try { navigator.vibrate?.(15); } catch {} } }, own ? 230 : 300);
});
function dgLoad(r) {
  if (r.classList.contains('oi')) { const i = +r.dataset.i, idx = plSelSet.has(i) ? [...plSelSet].sort((a, b) => a - b) : [i]; return {idx, n: idx.length, name: entName(curP().ids[i])}; }
  if (r.classList.contains('tile')) { const ids = visibleTracks().filter(x => catsOf(x).includes(r.dataset.cat)).map(x => x.id); return {ents: ids, n: ids.length, name: catLabel(r.dataset.cat)}; }
  const id = r.dataset.id, sk = r.classList.contains('skr'), set = sk ? skSel : sel;
  const ids = set.has(id) && set.size > 1 ? pickedIds(sk) : [id];
  return {ents: sk ? ids.map(x => 's:' + x) : ids, n: ids.length, name: sk ? skById(id)?.name : byId(id)?.title};
}
function dgBegin(e) {
  const d = dg; d.on = true; clearTimeout(d.timer); d.r.classList.remove('hold'); Object.assign(d, dgLoad(d.r)); closePop();
  if (d.own) return dgOwn(d);
  d.g = el('dgh', `<b></b>${d.n > 1 ? `<i>${d.n}</i>` : ''}<span></span>`); d.g.firstChild.textContent = d.name; document.body.appendChild(d.g);
  d.line = el('dline'); document.body.classList.add('dragging');
  $('order').classList.add('drop'); dgLoop(d);
}
function dgLoop(d) {
  const loop = () => { if (dg !== d) return; if (d.scr) { $('ordList').scrollTop += d.scr; dgMove(d.x, d.y); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
// 並び替え:つかんだ行が指について動き、ほかの行がよけて、入る場所を空けて見せる
function dgOwn(d) {
  const list = $('ordList'), rows = d.rows = [...list.querySelectorAll('.oi')], lt = list.getBoundingClientRect(), b = d.r.getBoundingClientRect();
  d.S = rows.map(r => r.getBoundingClientRect().top - lt.top + list.scrollTop); d.dy = d.sy - b.top; d.gi = d.idx.indexOf(+d.r.dataset.i); d.un = rows.map((_, i) => i).filter(i => !d.idx.includes(i)); d.st = -1;
  const g = d.g = d.r.cloneNode(true); g.className = d.r.className.replace(/\b(sel|done|hold|flash|offc)\b/g, '') + ' dgr' + ($('order').classList.contains('picking') ? ' pk' : '') + (d.idx.length > 1 ? ' many' : ''); g.style.cssText = `left:${b.left}px;width:${b.width}px;height:${b.height}px`; g.setAttribute('aria-hidden', 'true');
  if (d.n > 1) g.appendChild(el('dgn', String(d.n))); document.body.appendChild(g); d.line = el('dline'); list.classList.add('reord'); document.body.classList.add('dragging'); d.idx.forEach(i => rows[i].classList.add('lift')); dgLoop(d);
}
function dgSlide(y) {
  const d = dg, list = $('ordList'), lr = list.getBoundingClientRect(), n = d.rows.length, top = y - d.dy; d.y = y; d.g.style.transform = `translateY(${Math.max(lr.top - 26, Math.min(lr.bottom - 26, top))}px) scale(1.02)`;
  const at = top - lr.top + list.scrollTop; let j = 0; for (let k = 1; k < n; k++) if (Math.abs(d.S[k] - at) < Math.abs(d.S[j] - at)) j = k;
  const st = Math.max(0, Math.min(n - d.idx.length, j - d.gi)), k = 56; d.scr = y < lr.top + k ? -Math.ceil((lr.top + k - y) / 5) : y > lr.bottom - k ? Math.ceil((y - lr.bottom + k) / 5) : 0; if (st === d.st) return; d.st = st;
  [...d.un.slice(0, st), ...d.idx, ...d.un.slice(st)].forEach((o, q) => { const r = d.rows[o]; r.style.transform = q === o ? '' : `translateY(${d.S[q] - d.S[o]}px)`; const num = r.querySelector('.num'); if (num) num.textContent = q + 1; if (o === d.idx[d.gi]) { const gn = d.g.querySelector('.num'); if (gn) gn.textContent = q + 1; } });
  d.to = st < d.un.length ? d.un[st] : n;
}
function dgMove(x, y) {
  if (dg.own) { dg.x = x; return dgSlide(y); } const d = dg, list = $('ordList'); d.x = x; d.y = y;
  d.g.style.transform = `translate(${x + 14}px,${y - (d.touch ? 62 : 20)}px)`;
  const o = $('order').getBoundingClientRect(), inside = (x >= o.left && x <= o.right && y >= o.top && y <= o.bottom), lab = d.g.querySelector('span');
  d.g.classList.toggle('ok', inside);
  if (!inside) { d.to = -1; d.scr = 0; d.line.remove(); lab.textContent = t('a.dropHint'); return; }
  const rows = [...list.querySelectorAll('.oi')]; let before = null;
  for (const r of rows) { const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { before = r; break; } }
  if (before) list.insertBefore(d.line, before); else list.appendChild(d.line);
  d.to = before ? rows.indexOf(before) : rows.length;
  lab.textContent = t('a.toNum', {n: d.to + 1});
  const lr = list.getBoundingClientRect(), k = 52;
  d.scr = y < lr.top + k ? -Math.ceil((lr.top + k - y) / 4) : y > lr.bottom - k ? Math.ceil((y - lr.bottom + k) / 4) : 0;
}
addEventListener('pointermove', e => {
  if (!dg || e.pointerId !== dg.id) return;
  if (!dg.on) {
    const m = Math.hypot(e.clientX - dg.sx, e.clientY - dg.sy);
    if (!dg.imm && !dg.armed) { if (m > 10) dgStop(); return; }
    if (m < 6) return; dgBegin(e);
  }
  e.preventDefault(); dgMove(e.clientX, e.clientY);
}, {passive: false});
addEventListener('touchmove', e => { if (dg && (dg.on || dg.armed || dg.own && dg.imm)) e.preventDefault(); }, {passive: false});
addEventListener('contextmenu', e => { if (dg?.touch) e.preventDefault(); });
function dgStop() {
  const d = dg; dg = null; if (!d) return null; clearTimeout(d.timer); d.r.classList.remove('hold'); if (!d.on) { if (d.armed) dgEnd = Date.now(); return null; }
  dgEnd = Date.now(); $('ordList').classList.remove('reord'); d.g.remove(); d.line.remove(); document.body.classList.remove('dragging'); $('order').classList.remove('drop');
  document.querySelectorAll('.lift').forEach(x => x.classList.remove('lift')); return d;
}
addEventListener('pointerup', async e => {
  if (!dg || e.pointerId !== dg.id) return; const d = dgStop(); if (!d) return; /* 動かしていなければ、ただのクリック */ if (d.to < 0) return renderPl();
  if (d.own) await moveRows(d.idx, d.to); else { await addEntries(d.ents, d.name, d.to); if (d.n > 1) clearPicked(); }
  renderPl();
});
addEventListener('pointercancel', e => { if (dg && e.pointerId === dg.id) { dgStop(); renderPl(); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && dg?.on) { e.stopPropagation(); dgStop(); renderPl(); } }, true);
addEventListener('click', e => { if (dgEnd && Date.now() - dgEnd < 60) { e.stopPropagation(); e.preventDefault(); } }, true);

/* ========== 曲とスケーターの一覧(左)========== */
const NOONE = '\u0001', libQ = {songs: '', sk: ''}, libF = {songs: '', sk: ''};
const ownersOf = id => skaters.filter(s => s.songs.includes(id)).map(s => s.name);
const unassigned = () => { const has = new Set(skaters.flatMap(s => s.songs)); return tracks.filter(x => !has.has(x.id)); };
const clubs = () => [...new Set(skaters.map(s => s.club).filter(Boolean))].sort((a, b) => ordCmp({text: a, id: a}, {text: b, id: b}));
function visibleTracks() {
  const q = norm(libQ.songs), c = libF.songs, un = c === NOONE ? new Set(unassigned()) : null;
  return tracks.filter(x => (!c || (un ? un.has(x) : catsOf(x).includes(c))) && (!q || norm(x.title + ' ' + x.file + ' ' + ownersOf(x.id).join(' ')).includes(q)));
}
function visibleSk() {
  const q = norm(libQ.sk), c = libF.sk;
  return skaters.filter(s => (!c || (c === NOONE ? !s.club : s.club === c)) && (!q || norm(s.name + ' ' + (s.yomi || '') + ' ' + s.club).includes(q)));
}
const pickedIds = sk => { const set = sk ? skSel : sel, vis = (sk ? visibleSk() : visibleTracks()).map(x => x.id).filter(x => set.has(x)); return vis.concat([...set].filter(x => !vis.includes(x))); };
function clearPicked() { sel.clear(); skSel.clear(); renderLib(); renderSk(); }
// いまの順番の何番目に入っているか
function spots() {
  const m = new Map(); (curP()?.ids || []).forEach((e, i) => { (m.get(e) || m.set(e, []).get(e)).push(i + 1); }); return m;
}
const spotTag = a => `<span class="spot">${a ? `<i title="${t('a.inOrder')}">${t('a.nth', {n: a.slice(0, 2).join('・') + (a.length > 2 ? '…' : '')})}</i>` : ''}</span>`;
function renderLibHead() {
  $('nSongs').textContent = tracks.length || ''; $('nSk').textContent = skaters.length || '';
  const sk = libView === 'sk';
  $('q').placeholder = t(sk ? 'a.findSk' : 'a.findSong'); $('sortL').textContent = t('sort.' + S.sortDir);
  $('bAddSrc').innerHTML = `${ic('add')}<span>${t(sk ? 'a.newSk' : 'a.import')}</span>`;
  $('clubList').innerHTML = clubs().map(c => `<option value="${esc(c)}">`).join('');
  let ch;
  if (sk) {
    const cl = clubs(); if (libF.sk && libF.sk !== NOONE && !cl.includes(libF.sk)) libF.sk = '';
    ch = [['', t('all'), skaters.length], ...cl.map(c => [c, c, skaters.filter(s => s.club === c).length])];
    if (cl.length && skaters.some(s => !s.club)) ch.push([NOONE, t('noClub'), skaters.filter(s => !s.club).length]);
  } else {
    const cs = [...new Set(tracks.flatMap(catsOf))].sort(catCmp), un = unassigned().length; if (libF.songs && libF.songs !== NOONE && !cs.includes(libF.songs)) libF.songs = '';
    if (libF.songs === NOONE && !un) libF.songs = '';
    ch = [['', t('all'), tracks.length]]; if (un) ch.push([NOONE, t('a.unassigned'), un]);
    if (cs.length > 1 || cs[0] !== UNC) ch.push(...cs.map(c => [c, catLabel(c), tracks.filter(x => catsOf(x).includes(c)).length]));
  }
  const f = libF[libView], n = sk ? visibleSk().length : visibleTracks().length;
  $('chips').innerHTML = (sk ? skaters : tracks).length ? `<div class="chs">${ch.map(([v, l, c]) => `<button data-f="${esc(v)}" class="${v === f ? 'on' : ''}${v === NOONE && !sk ? ' un' : ''}">${esc(l)}<i>${c}</i></button>`).join('')}</div>${n ? `<button class="tx" data-all>${t('selectAll')}</button>` : ''}` : '';
}
$('chips').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const sk = libView === 'sk';
  if ('all' in b.dataset) { const v = sk ? visibleSk() : visibleTracks(), set = sk ? skSel : sel, all = v.every(x => set.has(x.id)); v.forEach(x => all ? set.delete(x.id) : set.add(x.id)); }
  else { libF[libView] = b.dataset.f; $('libList').scrollTop = 0; }
  const sx = $('chips').querySelector('.chs')?.scrollLeft || 0; renderLibHead(); const c2 = $('chips').querySelector('.chs'); if (c2) c2.scrollLeft = sx; renderLib(); renderSk();
};
$('q').oninput = () => { libQ[libView] = $('q').value; renderLibHead(); renderLib(); renderSk(); };
$('bSort').onclick = () => openMenu($('bSort'), ['asc', 'desc', 'added'].map(v => ({label: t('sort.' + v), on: S.sortDir === v, run: () => { S.sortDir = v; saveS(); sortTracks(); renderAll(); }})));
$('bAddSrc').onclick = () => {
  if (guard()) return;
  if (libView === 'sk') return openSkater(null);
  openMenu($('bAddSrc'), [{ic: 'note', label: t('a.impFiles'), sub: t('a.impFilesD'), run: () => $('fFiles').click()}, {ic: 'folder', label: t('importDir'), sub: t('a.impDirD'), run: () => $('fDir').click()}, {ic: 'phone', label: t('link.choose'), sub: t('a.impPhoneD'), run: receiveDlg}, '-', {ic: 'backup', label: t('a.fromBackup'), sub: t('a.fromBackupD'), run: () => { openSettings('backup'); bkMode = 'restore'; $('fBk').click(); }}]);
};
$('fFiles').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
$('fDir').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
$('fBk').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (bkMode === 'check') bkCheckOnly(f); else bkRestore(f); };

function flagsOf(tr) {
  let h = '';
  if (needsConv(tr)) h += `<button class="flag" data-a="conv">${ic('convert')}${t('cv.row', {k: convExt(tr)})}</button>`;
  if (S.silence && silFound(tr) && tr.silDec !== 'keep') h += tr.silDec === 'cut' ? `<button class="flag cut" data-a="sil">${ic('cut')}${t('silCutShort')}</button>` : `<button class="flag" data-a="sil">${ic('wave')}${t('silShort', {s: Math.max(tr.silH || 0, tr.silT || 0).toFixed(1)})}</button>`;
  if (S.trackVol && tr.gainDb) h += `<button class="flag cut" data-a="vol">${tr.gainDb > 0 ? '+' : ''}${tr.gainDb}dB</button>`;
  return h;
}
function songRow(x, sp, now) {
  const own = skaters.filter(s => s.songs.includes(x.id)).map(s => `<span class="own">${s.fp === x.id ? pgTag('FP') : s.sp === x.id ? pgTag('SP') : ''}${esc(s.name)}</span>`).join('');
  return `<div class="lr${sel.has(x.id) ? ' sel' : ''}${x.id === now ? ' now' : ''}" data-id="${x.id}" role="option" aria-selected="${sel.has(x.id)}" tabindex="0"><span class="ck">${ic('check')}</span>
    <div class="lm"><div class="lt">${esc(x.title)}</div>${own || flagsOf(x) ? `<div class="ls">${flagsOf(x)}${own}</div>` : ''}</div>${spotTag(sp.get(x.id))}
    <span class="ld n">${x.dur ? fmt(tLen(x)) : t('unplayable')}</span><button class="ib" data-a="menu" aria-label="${t('a.more')}">${ic('more')}</button><button class="ib" data-a="play" title="${t('playThis')}" aria-label="${t('playThis')}">${ic('play')}</button><button class="plus" data-a="add" title="${t('a.addOrder')}" aria-label="${t('a.addOrder')}">${ic('add')}</button></div>`;
}
function renderLib() {
  if (dg?.on) return; if (libView !== 'songs') return; renderBar(); if (view !== 'songs') return;
  renderLibHead();
  const list = $('libList'), v = visibleTracks(), now = nowTid(), sp = spots(), top = list.scrollTop; list.className = 'list';
  if (!v.length) { list.innerHTML = `<div class="empty">${tracks.length ? `<p>${t('noMatchSong')}</p>` : `<p>${t('a.emptySongs')}</p><button class="pri" data-a="imp">${ic('add')}${t('a.impFiles')}</button>`}</div>`; return; }
  const groups = {}; if (libF.songs) groups[libF.songs] = v; else for (const x of v) for (const c of catsOf(x)) (groups[c] ||= []).push(x);
  const keys = Object.keys(groups).sort(catCmp), plain = libF.songs || (keys.length === 1 && keys[0] === UNC);
  const sum = a => t('countSongs', {n: a.length, d: fmt(a.reduce((s, x) => s + tLen(x), 0))});
  if (S.catView === 'icon' && !plain && !libQ.songs) {
    list.innerHTML = `<div class="tiles s-${S.catIcon}">${keys.map(c => `<div class="tile" data-cat="${esc(c)}" role="button" tabindex="0">${ic('folder')}<b>${esc(catLabel(c))}</b><small>${t('nSongs', {n: groups[c].length})}</small></div>`).join('')}</div>`; return;
  }
  list.innerHTML = (libF.songs === NOONE ? `<div class="hint"><span>${t('a.unassignedD')}</span><button class="pri" data-a="assignAll">${ic('person')}${t('a.assignGo')}</button></div>` : '') + keys.map(c => {
    const a = groups[c], shut = !plain && collapsed.has(c) && !libQ.songs;
    return plain ? a.map(x => songRow(x, sp, now)).join('') : `<div class="gh${shut ? ' shut' : ''}" data-cat="${esc(c)}"><button data-a="fold" aria-expanded="${!shut}">${ic('chev')}<b>${esc(catLabel(c))}</b><small>${sum(a)}</small></button><button class="tx" data-a="pickCat">${t('a.pick')}</button></div>${shut ? '' : a.map(x => songRow(x, sp, now)).join('')}`;
  }).join('');
  list.scrollTop = top; marquee();
}
const openSk = new Set(); // 開いているカード
/* 登録した曲の一覧。曲ごとに FP / SP を押して決める(カードと登録画面で共通) */
function skSongs(s) {
  const a = s.songs.map(byId).filter(Boolean);
  return `<div class="sgs">${a.length ? a.map(x => `<div class="sg" data-tid="${x.id}"><button class="ib" data-a="play" aria-label="${t('playThis')}" title="${t('playThis')}">${ic('play')}</button><div class="sgt"><b>${esc(songName(x, s))}</b><small class="n">${fmt(tLen(x))}</small></div>${['FP', 'SP'].map(k => `<button class="tg ${k}${s[k.toLowerCase()] === x.id ? ' on' : ''}" data-a="tg" data-k="${k}" aria-pressed="${s[k.toLowerCase()] === x.id}" title="${t(k === 'FP' ? 'a.asFP' : 'a.asSP')}">${k}</button>`).join('')}<button class="ib" data-a="rmSong" aria-label="${t('removeFromSk')}" title="${t('removeFromSk')}">${ic('x')}</button></div>`).join('') : `<p class="mut">${t('a.noSongYet')}</p>`}
    <button class="q reg" data-a="reg">${ic('add')}${t('a.regSong')}</button>${a.length && !byId(s.sp) ? `<span class="mut">${t('a.spHint')}</span>` : ''}</div>`;
}
const skFields = (s, isNew) => `<label class="fld"><span>${t('name')}</span><input type="text" data-f="name" value="${esc(s.name)}" ${isNew ? 'autofocus' : ''}></label><label class="fld"><span>${t('club')}</span><input type="text" data-f="club" list="clubList" value="${esc(s.club)}" placeholder="${t('clubEx')}"></label>${S.yomiOn ? `<label class="fld"><span>${t('yomi')}</span><input type="text" data-f="yomi" value="${esc(s.yomi || '')}"></label>` : ''}`;
// 曲をまとめて登録する。FP/SP は曲名の印から、無ければ空いているほうへ
async function regSongs(s) {
  const has = new Set(s.songs), nm = norm(s.name), un = new Set(unassigned().map(x => x.id)), out = [], put1 = (x, g) => { if (!has.has(x.id)) { has.add(x.id); out.push({v: x.id, label: x.title, sub: [fmt(tLen(x)), ownersOf(x.id).join('、')].filter(Boolean).join('  '), group: g}); } };
  if (nm) for (const x of tracks) if (norm(x.title).includes(nm)) put1(x, t('a.gMatch')); for (const x of tracks) if (un.has(x.id)) put1(x, t('a.unassigned')); for (const x of tracks) put1(x, t('a.gRest'));
  if (!out.length) { toast(t('a.noMoreSong'), 3500); return false; }
  const ids = await openPicker(t('a.regFor', {n: s.name || t('a.newSk')}), out, {multi: true, go: n => t('a.regGo', {n})}); if (!ids?.length) return false;
  const g = ids.map(id => [id, PG_RE.find(([, r]) => r.test(byId(id).title.normalize('NFKC')))?.[0]]);
  for (const [id] of g) if (!s.songs.includes(id)) s.songs.push(id);
  for (const [id, k] of g) if (k && !byId(s[k.toLowerCase()])) setSlot(s, k.toLowerCase(), id);
  for (const [id] of g) if (s.fp !== id && s.sp !== id && !PG_RE.some(([, r]) => r.test(byId(id).title.normalize('NFKC')))) { if (!byId(s.fp)) setSlot(s, 'fp', id); else if (!byId(s.sp)) setSlot(s, 'sp', id); }
  return true;
}
// 曲の一覧で押されたボタン。中身が変わったら true
async function skAct(s, b) {
  const a = b.dataset.a, id = b.closest('[data-tid]')?.dataset.tid;
  if (a === 'play') { playPreview(id); return false; }
  if (a === 'reg') return regSongs(s);
  if (a === 'tg') { const k = b.dataset.k.toLowerCase(); setSlot(s, k, s[k] === id ? null : id); return true; }
  if (a === 'rmSong') { s.songs = s.songs.filter(x => x !== id); if (s.fp === id) s.fp = null; if (s.sp === id) s.sp = null; return true; }
  return false;
}
function renderSk() {
  if (dg?.on) return; if (libView !== 'sk') return; renderBar(); if (view !== 'sk') return;
  sortSk(); renderLibHead();
  const list = $('libList'), v = visibleSk(), sp = spots(), nowE = qi >= 0 ? queue[qi] : null, top = list.scrollTop; list.className = 'list';
  if (!v.length) { list.innerHTML = `<div class="empty">${skaters.length ? `<p>${t('noMatchSk')}</p>` : `<p>${t('a.emptySk')}</p><button class="pri" data-a="newSk">${ic('add')}${t('a.newSk')}</button>${unassigned().length ? `<button class="q" data-a="assignAll">${ic('link')}${t('a.fromSongs')}</button>` : ''}`}</div>`; return; }
  const pg = curP()?.prog || 'FP';
  const slot = (s, k) => { const x = byId(s[k.toLowerCase()]); return `<button class="slot ${k}${x ? '' : ' no'}${k === pg ? ' cur' : ''}" data-a="${x ? 'open' : 'reg'}" title="${x ? esc(x.title) : t('a.regSong')}">${pgTag(k)}<em>${x ? esc(songName(x, s)) : t('a.notReg')}</em></button>`; };
  list.innerHTML = v.map(s => { const op = openSk.has(s.id); return `<div class="skw${op ? ' open' : ''}" data-id="${s.id}"><div class="lr skr${skSel.has(s.id) ? ' sel' : ''}${nowE === 's:' + s.id ? ' now' : ''}" data-id="${s.id}" role="option" aria-selected="${skSel.has(s.id)}" tabindex="0"><span class="ck">${ic('check')}</span>
    <div class="lm"><div class="lt">${esc(s.name)}${clubTag(s.club)}</div></div><div class="slots">${slot(s, 'FP')}${slot(s, 'SP')}</div>${spotTag(sp.get('s:' + s.id))}<button class="ib opn" data-a="open" aria-expanded="${op}" title="${t('a.editSk')}" aria-label="${t('a.editSk')}">${ic('chev')}</button><button class="plus" data-a="add" title="${t('a.addOrder')}" aria-label="${t('a.addOrder')}">${ic('add')}</button></div>
    ${op ? `<div class="skx">${skSongs(s)}<div class="skf">${skFields(s)}<button class="q sm" data-a="delSk">${ic('trash')}${t('delSk')}</button></div></div>` : ''}</div>`; }).join('');
  list.scrollTop = top; marquee();
}
function renderBar() {
  const sk = libView === 'sk', n = sk ? skSel.size : sel.size, b = $('libBar'); b.hidden = !n; if (!n) return;
  b.innerHTML = `<span class="cnt">${t(sk ? 'selSk' : 'selSongs', {n})}</span><button class="pri" data-a="add">${ic('add')}<span>${t('a.addOrder')}</span></button>${sk ? '' : `<button data-a="assign">${ic('person')}<span>${t('a.assign')}</span></button><button data-a="cat">${ic('tag')}<span>${t('a.cat')}</span></button>`}<button data-a="del">${ic('trash')}<span>${t('a.del')}</span></button><button class="ib" data-a="clr" aria-label="${t('clearSel')}" title="${t('clearSel')}">${ic('x')}</button>`;
}
$('libBar').onclick = async e => {
  const a = e.target.closest('[data-a]')?.dataset.a, sk = libView === 'sk'; if (!a) return;
  if (a === 'clr') return clearPicked();
  if (guard()) return;
  const ids = pickedIds(sk);
  if (a === 'add') { await addEntries(sk ? ids.map(x => 's:' + x) : ids, sk ? skById(ids[0])?.name : byId(ids[0])?.title); clearPicked(); }
  if (a === 'assign') openAssign(ids);
  if (a === 'cat') openCats(ids);
  if (a === 'del') sk ? delSkaters(ids) : delSongs(ids);
};
const listPick = (id, sk) => { const s = sk ? skSel : sel; s.has(id) ? s.delete(id) : s.add(id); const r = $('libList').querySelectorAll(`.lr[data-id="${id}"]`); r.forEach(x => { x.classList.toggle('sel', s.has(id)); x.setAttribute('aria-selected', s.has(id)); }); renderBar(); };
$('libList').onclick = async e => {
  const b = e.target.closest('[data-a]'), a = b?.dataset.a, sk = libView === 'sk';
  const tile = e.target.closest('.tile'); if (tile) { libF.songs = tile.dataset.cat; $('libList').scrollTop = 0; renderLibHead(); renderLib(); return; }
  if (a === 'imp') return $('fFiles').click(); if (a === 'newSk') return openSkater(null); if (a === 'assignAll') return guard() || openAssign(unassigned().map(x => x.id));
  const g = e.target.closest('.gh');
  if (g) { const c = g.dataset.cat;
    if (a === 'fold') { collapsed.has(c) ? collapsed.delete(c) : collapsed.add(c); put('kv', [...collapsed], 'collapsed'); }
    if (a === 'pickCat') { const v = visibleTracks().filter(x => catsOf(x).includes(c)), all = v.every(x => sel.has(x.id)); v.forEach(x => all ? sel.delete(x.id) : sel.add(x.id)); }
    renderLib(); return; }
  const box = e.target.closest('.skx');
  if (box) { if (!b || guard()) return; const s = skById(box.parentElement.dataset.id); if (a === 'delSk') { await delSkaters([s.id]); return; } if (await skAct(s, b)) await saveSk(s); return; }
  const r = e.target.closest('.lr'); if (!r) return; const id = r.dataset.id;
  if (!a) return listPick(id, sk);
  if (sk) {
    const s = skById(id);
    if (a === 'add') return addEntries(['s:' + id], s.name);
    if (a === 'open') { openSk.has(id) ? openSk.delete(id) : openSk.add(id); renderSk(); $('libList').querySelector(`.skw[data-id="${id}"]`)?.scrollIntoView({block: 'nearest'}); return; }
    if (a === 'reg') { if (guard()) return; if (await regSongs(s)) { openSk.add(id); await saveSk(s); } return; }
    return;
  }
  const tr = byId(id); if (!tr) return;
  if (a === 'add') return addEntries([id], tr.title);
  if (a === 'play') return playPreview(id);
  if (a === 'conv') return convert([id]); if (a === 'sil') return silPop(b, tr); if (a === 'vol') return volPop(b, tr);
  if (a === 'menu') openMenu(b, [
    {ic: 'edit', label: t('editTitle'), run: () => renameDlg(id)}, {ic: 'person', label: t('a.assignTo'), run: () => guard() || openAssign([id])}, {ic: 'tag', label: t('a.cat'), run: () => guard() || openCats([id])},
    S.trackVol ? {ic: 'vol', label: t('trackVolT'), run: () => volPop(b, tr)} : null, silFound(tr) ? {ic: 'wave', label: t('a.silence'), run: () => silPop(b, tr)} : null, needsConv(tr) ? {ic: 'convert', label: t('cv.row', {k: convExt(tr)}), run: () => convert([id])} : null,
    '-', {ic: 'trash', label: t('a.delSong'), run: () => guard() || delSongs([id])}]);
};
// 曲かけの途中で試し聞きすると順番が止まるので、流れているときは確かめる
async function playPreview(id) {
  if (ctx?.type === 'pl' && (isPlaying() || gapT) && !(await askBox(t('a.previewQ', {n: entName(queue[qi])}), {ok: t('playThis')}))) return;
  userStart([id], 0, {type: 'lib'});
}
$('libList').ondblclick = e => { const r = e.target.closest('.lr'); if (!r || e.target.closest('button') || libView === 'sk') return; playPreview(r.dataset.id); };
$('libList').addEventListener('change', async e => { const f = e.target.dataset?.f, w = e.target.closest('.skw'); if (!f || !w) return; const s = skById(w.dataset.id), v = e.target.value.trim(); if (locked() || (f === 'name' && !v)) { e.target.value = s[f] || ''; return; } s[f] = v; await saveSk(s); });
$('libList').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.f && !e.isComposing) e.target.blur(); });
$('libList').onkeydown = e => { if (e.target.matches('.lr,.tile') && e.key === 'Enter') { e.preventDefault(); e.target.click(); } };

async function renameDlg(id) {
  if (guard()) return; const tr = byId(id); if (!tr) return;
  const v = await askText(t('editTitle'), tr.title); if (!v) return;
  tr.title = v; await put('tracks', tr); sortTracks(); renderAll(); updateNp(); toast(t('renamed', {v}));
}
function silPop(anchor, tr) {
  openPop(anchor, `<b>${esc(tr.title)}</b><p>${t('silMsg', {h: (tr.silH || 0).toFixed(1), e: (tr.silT || 0).toFixed(1)})}</p><p class="mut">${tr.silDec === 'cut' ? t('silNowCut') : t('silAsk')}</p><div class="row"><button class="q" data-a="keep">${t('silKeep')}</button><button class="pri" data-a="cut">${t('silCut')}</button></div>`, p => {
    p.onclick = async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; tr.silDec = a; await put('tracks', tr); closePop(); renderAll(); toast(a === 'cut' ? t('silCutDone') : t('silKeepDone')); };
  }, 'msg');
}
function volPop(anchor, tr) {
  const v = tr.gainDb || 0, db = x => `${x > 0 ? '+' : ''}${x} dB`;
  openPop(anchor, `<b>${esc(tr.title)}</b><p class="mut">${t('trackVolT')}</p><div class="row"><input type="range" min="-12" max="12" step="1" value="${v}"><b class="n" style="min-width:4em;text-align:right">${db(v)}</b></div><div class="row"><button class="q" data-a="reset">${t('reset')}</button><button class="pri" data-a="ok">OK</button></div>`, p => {
    const r = p.querySelector('input'); fill(r);
    r.oninput = () => { fill(r); tr.gainDb = +r.value; p.querySelector('.n').textContent = db(tr.gainDb); if (nowTid() === tr.id) applyTrackGain(); };
    r.onchange = () => { put('tracks', tr); renderLibSoon(); };
    p.onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'reset') { r.value = 0; r.oninput(); r.onchange(); } if (a === 'ok') closePop(); };
  }, 'msg');
}
/* 分類:選んだ曲をどの分類に入れるか。1曲が複数の分類に入れる */
function openCats(ids) {
  const list = ids.map(byId).filter(Boolean);
  const L1 = openSheet(t('a.catT', {n: list.length}), `<p class="mut">${t('a.catD')}</p><div class="pl"></div><button class="q" data-a="new">${ic('add')}${t('a.newCat')}</button>`, {cls: 'pick', foot: `<button class="pri" data-x>${t('a.done')}</button>`, onClose: () => { sel.clear(); renderAll(); }});
  const pl = L1.box.querySelector('.pl');
  const draw = () => {
    const cs = [...new Set(tracks.flatMap(x => x.cats))].sort(catCmp);
    pl.innerHTML = cs.map(c => { const n = list.filter(x => x.cats.includes(c)).length; return `<button class="pr${n === list.length ? ' on' : ''}" data-c="${esc(c)}"><span>${esc(c)}${n && n < list.length ? `<small>${t('a.someIn', {n})}</small>` : ''}</span>${n === list.length ? ic('check') : ''}</button>`; }).join('');
  };
  const set = async (c, add) => {
    const upd = list.map(x => normTrack({...x, cats: add ? [...x.cats.filter(v => v !== c), c] : x.cats.filter(v => v !== c)}));
    await txm(['tracks'], 'readwrite', ts => { upd.forEach(x => ts.put(x)); }); upd.forEach(u => Object.assign(byId(u.id), u)); sortTracks(); draw();
  };
  L1.box.addEventListener('click', async e => {
    const c = e.target.closest('[data-c]')?.dataset.c; if (c != null) return set(c, !list.every(x => x.cats.includes(c)));
    if (e.target.closest('[data-a=new]')) { const v = sNorm(await askText(t('catName'), '', {ok: t('a.make')}) || ''); if (v && !UNCAT_WORDS.has(v)) set(v, true); }
  });
  draw();
}
async function delSongs(ids) {
  const hit = nowTid() && ids.includes(nowTid()) && (isPlaying() || wantPlay);
  if (!(await askBox(t('delSongsQ', {n: ids.length}) + (hit ? '\n\n' + t('delPlaying') : '') + shareNote(), {ok: t('a.del')}))) return;
  const gone = new Set(ids), plUp = pls.filter(p => p.ids.some(x => gone.has(x))).map(p => ({...p, ids: p.ids.filter(x => !gone.has(x))}));
  const skUp = skaters.filter(s => s.songs.some(x => gone.has(x)) || gone.has(s.fp) || gone.has(s.sp)).map(s => ({...s, songs: s.songs.filter(x => !gone.has(x)), fp: gone.has(s.fp) ? null : s.fp, sp: gone.has(s.sp) ? null : s.sp}));
  try { await txm(['tracks', 'files', 'playlists', 'skaters'], 'readwrite', (ts, fs, ps, ss) => { ids.forEach(id => { ts.delete(id); fs.delete(id); }); plUp.forEach(p => ps.put(p)); skUp.forEach(x => ss.put(x)); }); } catch { return toast(t('saveFail')); }
  const wasNow = nowTid();
  tracks = tracks.filter(x => !gone.has(x.id)); plUp.forEach(u => Object.assign(pls.find(p => p.id === u.id), u)); skUp.forEach(u => Object.assign(skById(u.id), u));
  dropUndo(); logOp(t('op.delSongs', {n: ids.length})); sel.clear(); pruneQueue();
  if (wasNow && gone.has(wasNow) && qi >= 0 && isSk(queue[qi])) { wantPlay = false; try { au.pause(); } catch {} if (nowTid()) playAt(qi, false); else clearSrc(); }
  renderAll(); updateNp(); storage();
}
async function delSkaters(ids) {
  if (!(await askBox((ids.length > 1 ? t('a.delSksQ', {n: ids.length}) : t('delSkQ', {n: skById(ids[0])?.name})) + shareNote(), {ok: t('a.del')}))) return false;
  const gone = new Set(ids.map(x => 's:' + x)), plUp = pls.filter(p => p.ids.some(x => gone.has(x))).map(p => ({...p, ids: p.ids.filter(x => !gone.has(x))}));
  await txm(['skaters', 'playlists'], 'readwrite', (ss, ps) => { ids.forEach(id => ss.delete(id)); plUp.forEach(p => ps.put(p)); });
  skaters = skaters.filter(s => !ids.includes(s.id)); plUp.forEach(u => Object.assign(pls.find(p => p.id === u.id), u)); ids.forEach(i => skSel.delete(i));
  dropUndo(); pruneQueue(); renderAll(); updateNp(); return true;
}
const dropUndo = () => { undoS.length = 0; pickOff(); insAt = null; for (const p of pls) if (p.cycle >= p.ids.length) p.cycle = 0; undoBtn(); };

/* ========== スケーターの登録・編集 ========== */
const saveSk = async s => { await put('skaters', s); sortSk(); renderAll(); if (curUrl && au.paused && qi >= 0 && queue[qi] === 's:' + s.id && au.currentTime < 1) playAt(qi, false); };
function setSlot(s, k, id) {
  const o = k === 'fp' ? 'sp' : 'fp'; s[k] = id || null;
  if (id) { if (!s.songs.includes(id)) s.songs.push(id); if (s[o] === id) s[o] = null; }
}
function openSkater(id) {
  if (guard()) return;
  let s = id ? skById(id) : {id: uid(), name: '', club: libF.sk && libF.sk !== NOONE ? libF.sk : '', songs: [], fp: null, sp: null}, isNew = !id; if (!s) return;
  const L1 = openSheet(isNew ? t('a.newSk') : t('a.editSk'), '', {foot: `${isNew ? '' : `<button class="q" data-a="del">${ic('trash')}${t('delSk')}</button>`}<span class="sp"></span>${isNew ? `<button class="q" data-a="again">${t('a.saveNext')}</button>` : ''}<button class="pri" data-a="ok">${isNew ? t('a.regist') : t('a.done')}</button>`});
  const body = L1.box.querySelector('.sb');
  const read = () => { for (const f of ['name', 'club', 'yomi']) { const i = body.querySelector(`[data-f=${f}]`); if (i) s[f] = i.value.trim(); } };
  const draw = () => {
    body.innerHTML = `<div class="two">${skFields(s, isNew)}</div><h3>${t('a.regdSongs')}</h3><p class="mut">${t('a.regdD')}</p>${skSongs(s)}`;
  };
  draw(); if (isNew) body.querySelector('input').focus();
  const commit = async () => { read(); if (!s.name) { if (isNew) { toast(t('a.needName')); body.querySelector('input').focus(); return false; } s.name = skById(id).name || t('skDefault', {n: 1}); } if (isNew) { skaters.push(s); isNew = false; } await saveSk(s); return true; };
  body.onchange = async e => { if (e.target.dataset.f && id) { const old = s.name; read(); if (!s.name) { s.name = old; e.target.value = old; } await saveSk(s); } };
  body.onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.f && !e.isComposing) e.target.blur(); };
  L1.box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, k = b.dataset.k; read();
    if (a === 'ok') { if (await commit()) L1.close(); return; }
    if (a === 'again') { if (await commit()) { toast(t('a.registered', {n: s.name})); s = {id: uid(), name: '', club: s.club, songs: [], fp: null, sp: null}; isNew = true; draw(); body.querySelector('input').focus(); } return; }
    if (a === 'del') { if (await delSkaters([s.id])) L1.close(); return; }
    if (!(await skAct(s, b))) return;
    draw(); if (!isNew) await saveSk(s);
  });
}

/* ========== 曲をスケーターに割り当てる(ファイル名から見当をつける)========== */
const PG_RE = [['SP', /(^|[^a-z])(sp|short)([^a-z]|$)|ショート|しょーと/i], ['FP', /(^|[^a-z])(fp|fs|free)([^a-z]|$)|フリー|ふりー/i]];
function guessOf(tr) {
  const src = tr.title.normalize('NFKC'), pg = PG_RE.find(([, r]) => r.test(src))?.[0] || null;
  const hit = skaters.filter(s => s.name && norm(src).includes(norm(s.name))).sort((a, b) => b.name.length - a.name.length)[0];
  if (hit) return {sk: hit.id, pg};
  const parts = src.replace(/(^|[^A-Za-z])(SP|FP|FS|short|free)(?=[^A-Za-z]|$)/gi, '$1 ').replace(/ショート|フリー/g, ' ').split(/[\s_\-‐–—・、,.()[\]{}「」【】]+/).filter(x => x && !/^\d+$/.test(x));
  // FP/SP の印か区切りがあるときだけ、名前らしい部分を新しいスケーターの候補にする
  if (!parts.length || (!pg && parts.length < 2)) return {sk: '', pg};
  return {sk: '', pg, name: parts.find(x => /^[ぁ-んー]{2,8}$/.test(x)) || (pg ? parts[0] : '')};
}
function openAssign(ids) {
  const rows = ids.map(byId).filter(Boolean).map(tr => { const g = guessOf(tr); return {tr, sk: g.sk, name: g.name || '', pg: g.pg}; });
  if (!rows.length) return;
  // 同じ人の2曲目以降は、空いているほうに入れる
  const used = {}; for (const r of rows) { const k = r.sk || (r.name && 'n:' + r.name); if (!k) { r.pg ||= 'FP'; continue; } const s = skById(r.sk), u = used[k] ||= {FP: s?.fp, SP: s?.sp}; if (!r.pg) r.pg = !u.FP ? 'FP' : !u.SP ? 'SP' : ''; if (r.pg) u[r.pg] = r.tr.id; }
  const L1 = openSheet(t('a.assignT'), `<p class="mut">${t('a.assignD')}</p><div class="asl"></div>`, {cls: 'wide', foot: `<label class="fld inl" data-nc hidden><span>${t('a.newClub')}</span><input type="text" list="clubList" data-club></label><span class="sp"></span><button class="q" data-x>${t('a.later')}</button><button class="pri" data-a="ok"></button>`});
  const list = L1.box.querySelector('.asl'), okB = L1.box.querySelector('[data-a=ok]');
  const who = r => r.sk ? skById(r.sk)?.name : r.name;
  const draw = () => {
    list.innerHTML = rows.map((r, i) => `<div class="asr${who(r) ? '' : ' none'}" data-i="${i}"><div class="as1"><b>${esc(r.tr.title)}</b><small class="n">${fmt(tLen(r.tr))}</small></div>
      <button class="pickb${who(r) ? '' : ' no'}" data-a="who"><span>${who(r) ? esc(who(r)) : t('a.noOne')}</span>${!r.sk && r.name ? `<small>${t('a.newTag')}</small>` : ''}</button>
      <span class="seg">${['FP', 'SP', ''].map(p => `<button data-a="pg" data-p="${p}" class="${r.pg === p ? 'on' : ''}">${p || t('a.other')}</button>`).join('')}</span></div>`).join('');
    const n = rows.filter(who).length; okB.disabled = !n; okB.textContent = t('a.assignN', {n}); L1.box.querySelector('[data-nc]').hidden = !rows.some(r => !r.sk && r.name);
  };
  draw();
  L1.box.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const r = rows[b.closest('.asr')?.dataset.i];
    if (b.dataset.a === 'pg') { r.pg = b.dataset.p; draw(); }
    if (b.dataset.a === 'who') {
      const v = await pickSkater(t('a.whoFor', {s: r.tr.title}), {cur: r.sk || undefined, extra: [{v: '+', label: t('a.newSkName')}, ...[...new Set(rows.filter(x => !x.sk && x.name && x !== r).map(x => x.name))].map(n => ({v: 'n:' + n, label: n, sub: t('a.newTag')})), {v: '', label: t('a.noOne')}]});
      if (v === undefined) return;
      if (v === '+') { const n = await askText(t('a.newSkName'), r.name || '', {ok: t('a.decide')}); if (!n) return; const ex = skaters.find(s => norm(s.name) === norm(n)); r.sk = ex ? ex.id : ''; r.name = ex ? '' : n; }
      else if (v.startsWith('n:')) { r.sk = ''; r.name = v.slice(2); } else { r.sk = v; r.name = ''; }
      draw();
    }
    if (b.dataset.a === 'ok') {
      const club = L1.box.querySelector('[data-club]').value.trim(), made = {}, touched = new Set(); let n = 0;
      for (const r of rows) {
        let s = r.sk ? skById(r.sk) : null;
        if (!s && r.name) { s = made[norm(r.name)] ||= {id: uid(), name: r.name, club, songs: [], fp: null, sp: null}; if (!skaters.includes(s)) skaters.push(s); }
        if (!s) continue; n++;
        if (r.pg) setSlot(s, r.pg.toLowerCase(), r.tr.id); else if (!s.songs.includes(r.tr.id)) s.songs.push(r.tr.id);
        touched.add(s);
      }
      await txm(['skaters'], 'readwrite', ss => { touched.forEach(s => ss.put(s)); });
      sel.clear(); L1.close(); sortSk(); renderAll(); updateNp();
      const list = [...touched]; toast(t('a.assigned', {n, m: list.length}), 6000, {label: t('a.toOrderAll'), run: () => { const inn = new Set(curP()?.ids || []); const add = list.filter(s => !inn.has('s:' + s.id)); add.length ? addEntries(add.map(s => 's:' + s.id), add[0].name) : toast(t('a.allIn')); }});
    }
  });
}
async function afterImport(ids) { await askConvert(ids); ids = ids.filter(byId); if (ids.length && !locked() && !layers.length) openAssign(ids); }

/* ========== スマホから受け取る(画面のコード)========== */
const loaded = {};
const loadJs = (src, ok) => ok() ? Promise.resolve(true) : (loaded[src] ||= new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(!!ok()); s.onerror = () => { delete loaded[src]; s.remove(); res(false); }; document.head.appendChild(s); }));
async function receiveDlg() {
  if (guard()) return;
  const cs = [...new Set(tracks.flatMap(x => x.cats))].sort(catCmp), last = LS.get('dest') || '';
  let cat = await openPicker(t('a.destT'), cs.map(c => ({v: c, label: c})), {cur: last || UNC, extra: [{v: UNC, label: t('uncat')}, {v: '+', label: t('a.newCat')}]});
  if (cat === undefined) return;
  if (cat === '+') { cat = sNorm(await askText(t('link.destNewQ'), '', {ok: t('a.decide')}) || ''); if (!cat) return; }
  if (cat === UNC || UNCAT_WORDS.has(cat)) cat = '';
  LS.set('dest', cat);
  if (!(await loadJs('optical.js', () => window.OtobacoOptical))) return toast(t('link.noMod'), 4500);
  await loadJs('qr.js', () => window.OBA_QR);
  const sink = receiveSink(cat);
  window.OtobacoOptical.openReceive({url: new URL('code.html', location.href).href.split('#')[0].split('?')[0], qr: window.OBA_QR, destLabel: catLabel(cat || UNC), onFile: sink.onFile, onDone: sink.onDone});
}
let dropN = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { dropN++; $('drop').classList.add('on'); } });
addEventListener('dragleave', () => { if (--dropN <= 0) { dropN = 0; $('drop').classList.remove('on'); } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dropN = 0; $('drop').classList.remove('on'); const f = [...(e.dataTransfer?.files || [])]; if (!f.length) return; if (f.length === 1 && f[0].name.endsWith(BK_EXT)) { openSettings('backup'); bkRestore(f[0]); } else importFiles(f); });

/* ========== 見切れた文字を流して表示 ========== */
const MQ_SEL = '#ordList .oi.now .os em, #now .nm em, #after .am em';
let mqT = 0;
function marquee() {
  cancelAnimationFrame(mqT); mqT = requestAnimationFrame(() => {
    for (const x of document.querySelectorAll(MQ_SEL)) {
      const o = x.firstElementChild; if (o?.classList.contains('mq')) o.replaceWith(...o.childNodes); x.classList.remove('mqon');
      const over = x.scrollWidth - x.clientWidth; if (!S.marquee || over <= 3) continue;
      const w = document.createElement('span'); w.className = 'mq'; w.append(...x.childNodes); x.appendChild(w); x.classList.add('mqon');
      w.style.setProperty('--d', `-${over + 6}px`); w.style.setProperty('--t', `${Math.max(5, over / 28 + 3).toFixed(1)}s`);
    }
  });
}

/* ========== 時計 ========== */
const LOCALE = {ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zht: 'zh-TW', zhs: 'zh-CN'};
/* 文字盤。rect:角の丸い長方形(目盛りも角丸の枠に沿う) / round:昔ながらの丸い掛け時計 */
function face(k) {
  let m = ''; const P = Math.PI;
  if (k === 'rect') {
    // 中心から伸ばした線が、角丸の枠(半幅 a・半高 b・角 r)とぶつかる所を探す
    const hit = (th, a, b, r) => { const x = Math.sin(th), y = -Math.cos(th), ins = s => { const X = Math.abs(x * s), Y = Math.abs(y * s); if (X > a || Y > b) return false; const u = X - (a - r), v = Y - (b - r); return u <= 0 || v <= 0 || u * u + v * v <= r * r; }; let lo = 0, hi = 90; for (let i = 0; i < 22; i++) { const s = (lo + hi) / 2; ins(s) ? lo = s : hi = s; } return [x * lo, y * lo]; };
    for (let i = 0; i < 60; i++) { const th = i * P / 30, h = i % 5 === 0, q = i % 15 === 0, A = hit(th, 54, 40, 21), d = h ? (q ? 0 : 9) : 0; if (h && !q) { const l = Math.hypot(...A), f = (l - d) / l; m += `<path class="tk" d="M${A[0].toFixed(2)} ${A[1].toFixed(2)}L${(A[0] * f).toFixed(2)} ${(A[1] * f).toFixed(2)}"/>`; } else if (!h) m += `<circle class="dt" cx="${A[0].toFixed(2)}" cy="${A[1].toFixed(2)}" r=".95"/>`; }
    m += [['12', 0, -27.5], ['3', 47, 5.6], ['6', 0, 38.6], ['9', -47, 5.6]].map(([n, x, y]) => `<text x="${x}" y="${y}">${n}</text>`).join('');
    return `<svg class="ck-rect" viewBox="-64 -50 128 100" aria-hidden="true"><rect class="rim" x="-62" y="-48" width="124" height="96" rx="29"/><rect class="fc" x="-59" y="-45" width="118" height="90" rx="26"/>${m}<g data-h="h"><path class="hd" d="M0 5V-21"/></g><g data-h="m"><path class="hd mn" d="M0 5V-33"/></g><g data-h="s"><path class="sc" d="M0 9V-36"/></g><circle class="pin" r="3.1"/><circle class="pin2" r="1.2"/></svg>`;
  }
  for (let i = 0; i < 60; i++) { const a = i * P / 30, h = i % 5 === 0, s = Math.sin(a), c = -Math.cos(a), r1 = 41.5, r2 = h ? 36.6 : 38.8; m += `<path class="${h ? 'tk' : 'tm'}" d="M${(s * r1).toFixed(2)} ${(c * r1).toFixed(2)}L${(s * r2).toFixed(2)} ${(c * r2).toFixed(2)}"/>`; }
  for (let i = 1; i <= 12; i++) { const a = i * P / 6; m += `<text class="${i % 3 ? 'nx' : ''}" x="${(Math.sin(a) * 28.6).toFixed(2)}" y="${(-Math.cos(a) * 28.6 + 4).toFixed(2)}">${i}</text>`; }
  return `<svg class="ck-round" viewBox="-50 -50 100 100" aria-hidden="true"><circle class="rim" r="49"/><circle class="rim2" r="45.4"/><circle class="fc" r="43.6"/>${m}<g data-h="h"><path class="hd" d="M-1.9 7L-2.7 -13L0 -23.5L2.7 -13L1.9 7Z"/></g><g data-h="m"><path class="hd" d="M-1.5 8L-2 -20L0 -36L2 -20L1.5 8Z"/></g><g data-h="s"><path class="sc" d="M0 13V-37"/><circle class="sd" cy="9" r="2.6"/></g><circle class="pin" r="2.7"/><circle class="pin2" r="1"/></svg>`;
}
const setHands = d => { const s = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); document.querySelectorAll('.ana [data-h]').forEach(g => { const k = g.dataset.h; g.style.transform = `rotate(${k === 's' ? s * 6 : k === 'm' ? s / 10 : s / 120}deg)`; }); };
// 広い画面の曲かけでは、リンクの右上の角(空いている所)に大きく掛ける。ほかの画面では上の帯に小さく出す
let clkNow = '';
function placeClock() {
  const an = S.clk === 'rect' || S.clk === 'round', r = an && wide() && view === 'rink' ? $('rink').getBoundingClientRect() : null, big = !!r?.width && r.height > 260, key = S.clk + big;
  $('clock').hidden = S.clk === 'none'; $('clkT').hidden = an; $('clkS').hidden = !an || big; $('clkB').hidden = !big;
  if (big) { const s = Math.max(84, Math.min(124, r.height * .235)), w = S.clk === 'rect' ? s * 1.18 : s; $('clkB').style.cssText = `width:${w}px;left:${r.right - w + 6}px;top:${r.top - s * .36}px`; }
  if (key !== clkNow) { clkNow = key; $('clkS').innerHTML = an && !big ? face(S.clk) : ''; $('clkB').innerHTML = big ? face(S.clk) : ''; setHands(new Date()); }
}
function tickClock() {
  const d = new Date(); $('clkT').innerHTML = `${pad2(d.getHours())}:${pad2(d.getMinutes())}<i>${pad2(d.getSeconds())}</i>`;
  try { $('clkD').textContent = d.toLocaleDateString(LOCALE[L], {month: 'numeric', day: 'numeric', weekday: 'short'}); } catch {}
  setHands(d); schTick(); wakeTick();
  if (pracOn) $('prEl').textContent = fmt((Date.now() - pracT0) / 1000);
  if (d.getSeconds() === 0 && au.paused) renderCalc();
  setTimeout(tickClock, 1005 - d.getMilliseconds());
}

/* ========== 予約再生 ==========
   決めた時刻に、プレイリストを1番から流す。アプリを開いている間だけ働く。予約はこの端末のαだけが覚える
   {id, pl:プレイリスト, at:時刻(ミリ秒), prog:'FP'|'SP', how:'after'=いまの曲が終わってから / 'now'=すぐ} */
let sched = [], schWait = null, schFired = 0, schPrep = '', schW = null, schAsk = false, leaveOk = false;
const schRead = () => { try { return (JSON.parse(LS.get('sched') || '[]') || []).filter(x => x?.id && x.pl && x.at > 0); } catch { return []; } };
const schSave = () => { sched.sort((a, b) => a.at - b.at); LS.set('sched', JSON.stringify(sched)); schUi(); };
const schPl = n => pls.find(x => x.id === n.pl);
const schBusy = () => isPlaying() || wantPlay || !!gapT || !!cdT;
// ブラウザは、開いてから一度も触られていないページの音を止める。触られたかどうかを調べる
const schArmed = () => !!navigator.userActivation?.hasBeenActive || actx?.state === 'running';
const hms = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600); return h ? `${h}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}` : `${Math.floor(s / 60)}:${pad2(s % 60)}`; };
const schNear = () => { const n = sched[0]; if (!n || schBusy()) return 0; const s = Math.ceil((n.at - Date.now()) / 1000); return s > 0 && s <= 10 ? s : 0; };
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// 押された瞬間に音の準備をしておく。iPhone は、一度でも押して鳴らした部品しか自動で鳴らせない
let primed = false;
function schPrime() {
  initAudio(); actx?.resume?.().catch(() => {}); if (primed || !isIOS || isPlaying()) return; primed = true;
  if (!curUrl) return; const at = au.currentTime; au.muted = true; au.play().then(() => { if (!wantPlay) { au.pause(); try { au.currentTime = at; } catch {} } au.muted = false; }).catch(() => { au.muted = false; primed = false; });
}
addEventListener('pointerdown', () => { if (sched.length) { schPrime(); setTimeout(schUi, 50); } }, true);
addEventListener('beforeunload', e => { if (sched.length && !leaveOk) e.preventDefault(); });
function schTick() {
  if (!document.body.classList.contains('ready')) return; const n = sched[0]; if (!n) return;
  const left = (n.at - Date.now()) / 1000; if (left <= 0) { schFire(n); return; }
  if (left <= 10.5) { if (schPrep !== n.id && !schBusy() && !layers.length) { schPrep = n.id; schReady(n); } renderStage(); }
  schUi();
}
// 10秒前に、最初の人の曲を用意して画面に出しておく
async function schReady(n) { const p = schPl(n); if (!p?.ids.length) return; await selectPl(p.id); if (p.prog !== n.prog) await patchPl(p, {prog: n.prog}); if (schBusy()) return; queue = p.ids.slice(); ctx = {type: 'pl', id: p.id}; if (shuffle) { qi = firstIdx(p); makeOrder(); } await playAt(firstIdx(p), false); renderPl(); }
async function schFire(n) {
  if (schAsk) return; const mine = schRead().some(x => x.id === n.id); sched = sched.filter(x => x !== n); if (!mine) { schUi(); return; } // 別の画面が先に始めた
  schSave(); const p = schPl(n), late = Date.now() - n.at; if (!p?.ids.length) { toast(t('a.schGone'), 7000); return; }
  if (late > 60000) { // 端末が眠っていたなど。急に鳴らさず、確かめる
    if (late > 6 * 3600e3) return; schAsk = true; const go = await askBox(t('a.schLate', {h: clock(new Date(n.at)), n: p.name}), {ok: t('a.schLateGo')}); schAsk = false; if (!go) return; n = {...n, how: 'now'};
  }
  const same = ctxPl() === p.id;
  if (schBusy() && same) { toast(t('a.schSame', {n: p.name}), 5000); return; }
  if (schBusy() && n.how !== 'now') { schWait = n; toast(t('a.schAfter', {n: p.name}), 5000); schUi(); return; }
  isPlaying() ? fadeOutThen(() => schRun(n)) : schRun(n);
}
function schGo() { const n = schWait; schWait = null; if (!n || !schPl(n)?.ids.length) { schUi(); return false; } schRun(n); return true; }
async function schRun(n) {
  const p = schPl(n); schFired = Date.now(); schWait = null; cancelCd(true); cancelGap(); hidePlayWarn(); limitHit = false;
  await selectPl(p.id); if (p.prog !== n.prog) await patchPl(p, {prog: n.prog}); logOp(t('a.schLog', {n: p.name}));
  if (openIdx(p.ids, p.id, 0, cycleEnd(p)) < 0) { toast(t('a.allRest'), 5000); return; }
  if (!locked() && !layers.length && libOpen()) setView('rink'); cdArm = 0; startQueue(p.ids.slice(), firstIdx(p), {type: 'pl', id: p.id}); toast(t('a.schStart', {n: p.name}), 4000); renderPl(); schUi();
}
function schCancel(id) {
  if (schWait) { schWait = null; schUi(); toast(t('a.schOff')); return; }
  const n = sched.find(x => x.id === id); if (!n) return; sched = sched.filter(x => x !== n); schSave(); renderStage();
  toast(t('a.schOff'), 2600, {label: t('a.back'), run: () => { if (n.at > Date.now()) { sched.push(n); schSave(); } }});
}
let schKey = '';
function schUi() {
  const n = schWait || sched[0], box = $('schP'); $('bSched').classList.toggle('has', !!n);
  // 裏に回ったときや画面が隠れたときも、時刻どおりに動かすための刻み
  if (sched.length && !schW) { try { schW = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),500)'], {type: 'text/javascript'}))); schW.onmessage = () => { if (document.hidden) schTick(); }; } catch {} } else if (!sched.length && schW) { schW.terminate(); schW = null; }
  const p = n && schPl(n); if (!p || (!curP()?.ids.length && !p)) { box.hidden = true; schKey = ''; return; }
  const arm = schArmed(), key = [n.id, !!schWait, arm, sched.length, L, p.name].join(); box.hidden = false;
  if (key !== schKey) { schKey = key; box.className = arm || schWait ? '' : 'warn'; box.innerHTML = schWait ? `${ic('clock')}<span>${esc(t('a.schAfterS', {n: p.name}))}</span><button data-c>${t('a.schCancel')}</button>` : !arm ? `${ic('clock')}<b class="n">${clock(new Date(n.at))}</b><span>${t('a.schTap')}</span>` : `${ic('clock')}<b class="n">${clock(new Date(n.at))}</b><span class="nm">${esc(p.name)}</span><span class="lf">${t('a.schIn')} <b class="n"></b></span><button data-c>${t('a.schCancel')}</button>`; }
  const l = box.querySelector('.lf b'); if (l) l.textContent = hms((n.at - Date.now()) / 1000);
}
$('schP').onclick = e => { const n = schWait || sched[0]; if (e.target.closest('[data-c]')) return schCancel(n?.id); if (!schWait) openSched(); };
$('bSched').onclick = () => openSched();
function openSched() {
  const p0 = curP()?.ids.length ? curP() : pls.find(x => x.ids.length); if (!p0) return toast(t('a.needOrder'), 3500); closePop();
  const d0 = new Date(Date.now() + 6 * 60000); d0.setMinutes(Math.ceil(d0.getMinutes() / 5) * 5, 0, 0);
  const tv = d => pad2(d.getHours()) + ':' + pad2(d.getMinutes()), f = {pl: p0.id, time: tv(d0), prog: p0.prog || 'FP', how: 'after'}, L1 = openSheet(t('a.schT'), '', {cls: 'schs', foot: `<button class="q" data-x>${t('a.cancel')}</button><button class="pri" data-ok>${t('a.schOk')}</button>`}), b = L1.box.querySelector('.sb');
  const at = () => { const m = /^(\d\d?):(\d\d)/.exec(f.time); if (!m) return 0; const d = new Date(); d.setHours(+m[1], +m[2], 0, 0); if (d <= Date.now()) d.setDate(d.getDate() + 1); return +d; };
  const sum = () => {
    const x = at(), p = pls.find(y => y.id === f.pl), o = b.querySelector('.schsum'); if (!x) { o.textContent = ''; return; }
    const tom = new Date(x).getDate() !== new Date().getDate(), k = firstIdx(p), pl = {...p, prog: f.prog}, live = p.ids.slice(0, cycleEnd(p)).filter(e => !isRest(p.id, e)), tot = live.reduce((s, e) => s + effDur(tLen(byId(resolve(e, p.id, f.prog)))), 0) + Math.max(0, live.length - 1) * gap;
    o.innerHTML = `<b>${t(tom ? 'a.schTom' : 'a.schToday')} ${clock(new Date(x))}</b><span>${t('a.schIn')} <b class="n">${hms((x - Date.now()) / 1000)}</b></span><span>${esc(t('a.schSum', {a: entView(p.ids[k], f.prog).name, n: live.length, e: clock(new Date(x + tot * 1000))}))}</span>`;
  };
  const seg = (k, o) => `<span class="seg" data-k="${k}">${o.map(([v, l]) => `<button data-v="${v}" class="${f[k] === v ? 'on' : ''}">${l}</button>`).join('')}</span>`;
  const draw = () => {
    b.innerHTML = `${sched.length ? `<div class="schl">${sched.map(n => `<div><b class="n">${clock(new Date(n.at))}</b><span>${esc(schPl(n)?.name || '')}</span>${pgTag(n.prog)}<button class="q sm" data-del="${n.id}">${t('a.schCancel')}</button></div>`).join('')}</div>` : ''}
      <div class="scht"><input type="time" value="${f.time}" aria-label="${esc(t('a.schTime'))}" autofocus><div class="chs wrapc">${[5, 10, 30, 60].map(m => `<button data-m="${m}">${t('a.schM', {n: m})}</button>`).join('')}</div></div><div class="schsum" aria-live="polite"></div>
      <div class="set-r"><div class="set-l"><b>${t('playlist')}</b></div><select>${pls.filter(x => x.ids.length).map(x => `<option value="${x.id}" ${x.id === f.pl ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="set-r"><div class="set-l"><b>${t('a.schProg')}</b></div>${seg('prog', [['FP', 'FP'], ['SP', 'SP']])}</div>
      <div class="set-r"><div class="set-l"><b>${t('a.schHow')}</b></div>${seg('how', [['after', t('a.schHowA')], ['now', t('a.schHowN')]])}</div><p class="set-d">${t('a.schNote')}</p>`; sum();
  };
  draw(); const iv = setInterval(() => { if (!b.isConnected) clearInterval(iv); else sum(); }, 1000);
  b.oninput = e => { if (e.target.type === 'time') { f.time = e.target.value; sum(); } if (e.target.tagName === 'SELECT') { f.pl = e.target.value; f.prog = pls.find(x => x.id === f.pl).prog || 'FP'; draw(); } };
  b.onclick = e => { const x = e.target.closest('button'); if (!x) return; if (x.dataset.m) { const d = new Date(Date.now() + x.dataset.m * 60000 + 59999); f.time = tv(d); draw(); } if (x.dataset.v) { f[x.parentElement.dataset.k] = x.dataset.v; draw(); } if (x.dataset.del) { const n = sched.find(y => y.id === x.dataset.del); sched = sched.filter(y => y !== n); schSave(); draw(); } };
  L1.box.querySelector('[data-ok]').onclick = () => {
    const x = at(); if (!x) return toast(t('a.schBad')); if (sched.some(n => n.at === x)) return toast(t('a.schDup'), 4000);
    schPrime(); sched.push({id: uid(), pl: f.pl, at: x, prog: f.prog, how: f.how}); schSave(); wakeTick(); const p = pls.find(y => y.id === f.pl); logOp(t('a.schSetLog', {h: clock(new Date(x)), n: p.name})); L1.close(); renderStage(); toast(t('a.schSet', {h: clock(new Date(x)), n: p.name}), 4000);
  };
}

/* ========== 画面をつけたままにする(再生中・練習モード・予約があるとき)========== */
let wl = null, wlT = 0;
async function wakeTick() {
  const need = S.wake && !document.hidden && (pracOn || schBusy() || !!schWait || sched.length > 0);
  if (need && !wl && navigator.wakeLock && Date.now() > wlT) { wlT = Date.now() + 10000; try { const w = await navigator.wakeLock.request('screen'); wl = w; w.addEventListener('release', () => { if (wl === w) { wl = null; wlT = 0; } }); } catch {} }
  else if (!need && wl) { const w = wl; wl = null; wlT = 0; w.release().catch(() => {}); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wlT = 0; wakeTick(); schTick(); } });

/* ========== 練習モード(誤操作を防ぎ、大きなボタンで運営する)========== */
let pracOn = false, pracT0 = 0, prSnap = null;
const locked = () => pracOn && S.pracLock;
const readSessions = () => { try { return JSON.parse(LS.get('sessions') || '[]'); } catch { return []; } };
function pracLook() { document.body.classList.toggle('prac', pracOn); document.body.classList.toggle('locked', locked()); if (locked() && libOpen()) setView('rink'); renderPl(); renderStage(); undoBtn(); requestAnimationFrame(sizeRink); }
function openPrac() {
  const p = curP(); if (!p?.ids.length) return toast(t('a.needOrder'), 3500);
  closePop(); layers.slice().forEach(x => x.close()); pracOn = true; pracT0 = Date.now(); prSnap = null; pickOff();
  LS.set('prac', JSON.stringify({t0: pracT0})); logOp(t('op.pracStart', {p: p.name})); pracLook(); toast(t(S.pracLock ? 'a.pracOnLock' : 'a.pracOn'), 3500);
}
async function pracEnd() {
  if (!(await askBox(t('prac.endQ'), {ok: t('a.pracEnd')}))) return;
  const s = readSessions(); s.push({t0: pracT0, t1: Date.now(), ops: opsLog.filter(o => o.t >= pracT0).length}); LS.set('sessions', JSON.stringify(s.slice(-20))); LS.del('prac');
  logOp(t('op.pracEnd')); pracOn = false; pracLook(); toast(t('prac.ended', {m: Math.round((Date.now() - pracT0) / 60000)}), 3500);
}
function tapConfirm(btn, fn) {
  if (!S.pracConfirm) return fn();
  const lab = btn.querySelector('.lb');
  if (btn.dataset.arm) { clearTimeout(+btn.dataset.arm); delete btn.dataset.arm; btn.classList.remove('arm'); lab.textContent = btn.dataset.lab; fn(); return; }
  btn.dataset.lab = lab.textContent; btn.classList.add('arm'); lab.textContent = t('prac.again');
  btn.dataset.arm = String(setTimeout(() => { delete btn.dataset.arm; btn.classList.remove('arm'); lab.textContent = btn.dataset.lab; }, 3000));
}
function snap() { const p = curP(); prSnap = {pl: ctxPl(), qi, prog: p?.prog, round: p?.round}; }
async function undoNav() {
  const s = prSnap; if (!s) return toast(t('prac.noUndo')); const p = pls.find(x => x.id === s.pl) || curP(); if (!p) return;
  await patchPl(p, {prog: s.prog || 'FP', round: s.round || 1});
  if (ctx?.type === 'pl' && ctx.id === p.id && s.qi >= 0 && s.qi < queue.length) { cancelGap(); playAt(s.qi, false); }
  renderPl(); updateNp(); logOp(t('op.undo')); prSnap = null; toast(t('a.wentBack'), 3500);
}
function prTimes(pl) { $('prEnd').textContent = pl && !shuffle ? clock(new Date(Date.now() + pl.end * 1000)) : '--:--'; }
const opsHtml = () => opsLog.slice(-40).reverse().map(o => { const d = new Date(o.t); return `<li><b class="n">${pad2(d.getHours())}:${pad2(d.getMinutes())}</b><span>${esc(o.x)}</span></li>`; }).join('') || `<li>${t('a.noLog')}</li>`;
function renderOps() { const x = document.getElementById('opsUl'); if (x) x.innerHTML = opsHtml(); }
$('bPrac').onclick = openPrac; $('prExit').onclick = pracEnd; $('prUndo').onclick = undoNav;
$('prLog').onclick = () => openPop($('prLog'), `<ol class="ops" id="opsUl">${opsHtml()}</ol>`, null, 'msg');

/* ========== キーボード ========== */
const comboOf = e => (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + e.code;
const keyLabel = c => c.split('+').map(x => ({ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space'})[x] || x.replace(/^Key/, '').replace(/^Digit/, '')).join(' + ');
const ACTIONS = {
  play: () => { toggle(); renderStage(); }, next: goNext, prev: goPrev,
  fwd: () => { if (curUrl) seekTo(au.currentTime + S.seekSec); }, back: () => { if (curUrl) seekTo(au.currentTime - S.seekSec); },
  volUp: () => setVol(volume + 0.05), volDown: () => setVol(volume - 0.05),
  prog: () => { const p = curP(); if (p) setProg((p.prog || 'FP') === 'FP' ? 'SP' : 'FP'); }, stop: () => { emergencyStop(); renderStage(); }
};
let keyCap = null;
addEventListener('keydown', e => {
  if (keyCap) {
    e.preventDefault(); e.stopPropagation(); if (/^(Shift|Control|Alt|Meta)/.test(e.code)) return;
    if (e.code !== 'Escape') { const c = comboOf(e); for (const k in S.keys) if (S.keys[k] === c) S.keys[k] = ''; S.keys[keyCap] = c; saveS(); }
    keyCap = null; renderSetBody(); return;
  }
  if (e.defaultPrevented || layers.length || document.querySelector('.obo-back') || e.target.closest?.('input:not([type=range]),select,textarea')) return;
  const c = comboOf(e), a = Object.keys(S.keys).find(k => S.keys[k] === c);
  if (a) { e.preventDefault(); e.stopPropagation(); if (e.repeat && !['fwd', 'back', 'volUp', 'volDown'].includes(a)) return; ACTIONS[a](); }
}, true);

/* ========== 設定 ========== */
const EQ_PRESETS = {flat: [0, 0, 0, 0, 0], bass: [6, 3, 0, 0, 1], vocal: [-2, 0, 3, 4, 2], rink: [-3, -2, 0, 2, 3], small: [4, 2, 0, 1, 2]};
const SET = [
  {id: 'play', icon: 'play', items: [{type: 'join'}, {k: 'autoNext', type: 'sw'}, {k: 'cdOn', type: 'sw', extra: 'cd'}, {k: 'seekSec', type: 'seg', opts: [5, 10, 15]}, {k: 'speak', type: 'sw', extra: 'speakTest'}]},
  {id: 'look', icon: 'palette', items: [{type: 'tint'}, {k: 'mode', type: 'seg', opts: ['auto', 'light', 'dark']}, {type: 'club'}, {k: 'op', type: 'seg', opts: ['full', 'edge', 'cut', 'off'], act: ['splashNow', 'a.look'], hide: () => S.op === 'off'}, {type: 'wvs'}, {type: 'clk'}, {k: 'tm', type: 'seg', opts: ['left', 'el']}, {type: 'lookRes'}]},
  {id: 'prac', icon: 'prac', items: [{k: 'pracLock', type: 'sw'}, {k: 'pracConfirm', type: 'sw'}, {type: 'prac'}]},
  {id: 'tracks', icon: 'note', items: [{k: 'silence', type: 'sw', extra: 'scan'}, {k: 'trackVol', type: 'sw'}, {k: 'smartSort', type: 'sw'}, {k: 'yomiOn', type: 'sw'}, {k: 'convQ', type: 'seg', opts: ['hi', 'lo'], extra: 'conv'}]},
  {id: 'sound', icon: 'eq', items: [{type: 'sound'}]},
  {id: 'display', icon: 'eye', items: [{k: 'fs', type: 'seg', opts: ['s', 'm', 'l', 'xl']}, {k: 'den', type: 'seg', opts: ['compact', 'normal', 'comfy']}, {k: 'wake', type: 'sw'}, {k: 'nextBig', type: 'sw'}, {k: 'rowTime', type: 'seg', opts: ['clock', 'cum']}, {k: 'catView', type: 'seg', opts: ['list', 'icon']}, {k: 'catIcon', type: 'seg', opts: ['s', 'm', 'l'], when: () => S.catView === 'icon'}, {k: 'marquee', type: 'sw'}]},
  {id: 'backup', icon: 'backup', items: [{type: 'backup'}, {k: 'bkAuto', type: 'sw'}, {k: 'bkRemind', type: 'seg', opts: [0, 7, 14, 30]}]},
  {id: 'keys', icon: 'key', items: [{type: 'keys'}]},
  {id: 'lang', icon: 'globe', items: [{k: 'lang', type: 'seg', opts: ['ja', 'en', 'ko', 'zht', 'zhs']}]},
  {id: 'diag', icon: 'shield', items: [{type: 'diag'}]},
  {id: 'about', icon: 'info', items: [{type: 'about'}, {k: 'updMode', type: 'seg', opts: ['ask', 'auto']}]}
];
let setL = null, setCat = 'play';
function openSettings(cat) {
  closePop(); if (cat) setCat = cat;
  if (!setL) {
    setL = openLayer('sheet set', `<nav id="setNav"></nav><div class="setm"><div class="sh"><h2 id="setT"></h2><button class="ib" data-x aria-label="${esc(t('close'))}">${ic('x')}</button></div><div class="sb" id="setB"></div></div>`, {onClose: () => { setL = null; keyCap = null; }});
    $('setNav').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { setCat = b.dataset.c; keyCap = null; renderSettings(); $('setB').scrollTop = 0; } };
    $('setB').addEventListener('click', onSetClick); $('setB').addEventListener('input', onSetInput);
  }
  renderSettings();
  if (cat) $('setB').scrollTop = 0;
}
function renderSettings() {
  if (!setL) return;
  $('setNav').innerHTML = SET.map(c => `<button data-c="${c.id}" class="${c.id === setCat ? 'on' : ''}">${ic(c.icon)}<span>${t(c.id === 'prac' ? 'a.prac' : c.id === 'look' ? 'a.lookT' : 'cat.' + c.id)}</span></button>`).join(''); $('setNav').querySelector('.on')?.scrollIntoView({block: 'nearest', inline: 'center'}); renderSetBody();
}
function swHtml(k) { return `<button class="sw${S[k] ? ' on' : ''}" data-sw="${k}" role="switch" aria-checked="${!!S[k]}" aria-label="${esc(t('set.' + k))}"><i></i></button>`; }
const segHtml = (k, opts) => `<span class="seg">${opts.map(v => `<button data-seg="${k}" data-v="${v}" class="${String(S[k]) === String(v) ? 'on' : ''}">${esc(t('opt.' + k + '.' + v))}</button>`).join('')}</span>`;
const setRow = (b, d, c, more = '') => `<div class="set-r"><div class="set-l"><b>${b}</b>${d ? `<span class="set-d">${d}</span>` : ''}</div><div class="set-c">${c || ''}</div>${more}</div>`;
function renderSetBody() {
  if (!setL) return;
  const c = SET.find(x => x.id === setCat); $('setT').textContent = t(c.id === 'prac' ? 'a.prac' : c.id === 'look' ? 'a.lookT' : 'cat.' + c.id);
  $('setB').innerHTML = c.items.filter(i => !i.when || i.when()).map(it => {
    if (it.type === 'clk') return `<div class="set-r clkr"><div class="set-l"><b>${t('a.clkT')}</b><span class="set-d">${t('a.clkD')}</span></div><div class="clks">${['digi', 'rect', 'round', 'none'].map(k => `<button data-clk="${k}" class="${S.clk === k ? 'on' : ''}" aria-pressed="${S.clk === k}"><span class="cv">${k === 'digi' ? `<b class="n">${clock(new Date())}</b>` : k === 'none' ? '<i class="no"></i>' : `<span class="ana">${face(k)}</span>`}</span>${t('a.clk.' + k)}</button>`).join('')}</div></div>`;
    if (it.type === 'tint') return `<div class="tns" role="group" aria-label="${esc(t('a.tint'))}">${TINTS.map(k => `<button data-tn="${k}" data-tint="${k}" class="${S.tint === k ? 'on' : ''}" aria-pressed="${S.tint === k}"><span class="tm" aria-hidden="true"><i class="tr"><i></i><i></i></i><i class="to"><i></i><i></i><i></i></i><i class="td"><i></i><i></i></i></span><b>${TINT_NAME[k]}</b><small>${t('a.tint.' + k)}</small></button>`).join('')}</div>`;
    if (it.type === 'club') { const l = logoImg(); return `<div class="set-r clubr"><div class="set-l"><b>${t('a.clubT')}</b><span class="set-d">${t('a.clubD')}</span></div><div class="clubf"><button class="lgb${l ? ' has' : ''}" data-act="logoPick" aria-label="${esc(t(l ? 'a.logoCh' : 'a.logoAdd'))}">${l ? `<img src="${l}" alt="">` : ic('add') + `<span>${t('a.logo')}</span>`}</button><input type="text" id="clubIn" maxlength="24" autocomplete="off" placeholder="${esc(t('a.clubPh'))}" value="${esc(S.club)}" aria-label="${esc(t('a.clubT'))}">${l ? `<button class="tx" data-act="logoDel">${t('a.logoDel')}</button>` : ''}</div></div>`; }
    if (it.type === 'wvs') return `<div class="set-r clkr"><div class="set-l"><b>${t('a.wvsT')}</b><span class="set-d">${t('a.wvsD')}</span></div><div class="clks wvs">${['bar', 'soft', 'line'].map(k => `<button data-wvs="${k}" class="${S.wvs === k ? 'on' : ''}" aria-pressed="${S.wvs === k}"><span class="cv">${k === 'line' ? '<i class="ln"><i></i></i>' : `<canvas data-wvc="${k}"></canvas>`}</span>${t('a.wvs.' + k)}</button>`).join('')}</div></div>`;
    if (it.type === 'lookRes') return `<div class="set-r"><button class="q" data-act="lookRes">${ic('undo')}${t('a.lookRes')}</button></div>`;
    if (it.type === 'join') return joinHtml(); if (it.type === 'sound') return soundHtml();
    if (it.type === 'keys') return `<p class="set-d">${t('keysDesc')}</p>` + Object.keys(KEY_DEF).map(a => setRow(t('act.' + a), '', `<kbd class="${keyCap === a ? 'cap' : ''}">${keyCap === a ? t('pressKey') : S.keys[a] ? esc(keyLabel(S.keys[a])) : t('unset')}</kbd><button class="q sm" data-key="${a}">${t('change')}</button>`)).join('') + `<div class="set-r"><button class="q" data-act="keysReset">${t('resetDefault')}</button></div>`;
    if (it.type === 'backup') return setRow(t('bk.exp'), `${t('a.bkExpD')}<br>${t('bk.sum2', {a: tracks.length, b: skaters.length, c: pls.length, d: bkMB(tracks.reduce((x, y) => x + (y.size || 0), 0))})}<br>${esc(bkLastText())}`, `<button class="pri" data-act="bkSave">${ic('backup')}${t('bk.save')}</button>${bkCanShare() ? `<button class="q" data-act="bkShare">${ic('share')}${t('bk.share')}</button>` : ''}`)
      + setRow(t('bk.imp'), t('a.bkImpD'), `<button class="q" data-act="bkPick">${ic('folder')}${t('bk.pick')}</button><button class="q" data-act="bkCheck">${ic('shield')}${t('bk.check')}</button>`)
      + setRow(t('a.shareT'), t('a.shareD'), '')
      + (old ? setRow(t('a.oldT'), t(old.any ? 'a.oldD' : 'a.oldD0', old), (old.any ? `<button class="q" data-act="oldAdd">${ic('add')}${t('a.oldAdd')}</button>` : '') + `<button class="q" data-act="oldDel">${ic('trash')}${t('a.del')}</button>`) : '')
      + `<div class="bkprog" hidden><i class="bkbar"><i></i></i><button class="q sm" data-act="bkCancel">${t('bk.cancel')}</button></div><p class="bkmsg" aria-live="polite"></p>`;
    if (it.type === 'prac') { const s = readSessions(); return s.length ? setRow(t('prac.hist'), s.slice(-5).reverse().map(x => `${esc(new Date(x.t0).toLocaleString(LOCALE[L]))}　${t('prac.min', {n: Math.round((x.t1 - x.t0) / 60000)})}`).join('<br>'), '') : ''; }
    if (it.type === 'diag') return `<div id="diagBody"><p class="set-d">${t('diag.loading')}</p></div>`;
    if (it.type === 'about') return setRow(t('appName'), `${t('version')} ${VERSION}`, '') + setRow(t('a.help'), t('a.helpD'), `<button class="q" data-act="tut">${t('open')}</button>`) + setRow(t('storage'), esc(storeTxt), '');
    const k = it.k; let more = '';
    if (it.num && S[k]) more = `<div class="set-sub"><span>${t('set.' + it.num.k)}</span><span class="stp"><button data-num="${it.num.k}" data-d="-${it.num.step}" data-min="${it.num.min}" data-max="${it.num.max}">−</button><b>${secTxt(S[it.num.k])}</b><button data-num="${it.num.k}" data-d="${it.num.step}" data-min="${it.num.min}" data-max="${it.num.max}">+</button></span></div>`;
    if (it.extra === 'cd' && S.cdOn) more = `<div class="set-sub"><span>${t('set.cdSec')}</span>${segHtml('cdSec', [3, 5, 10])}</div>`;
    if (it.extra === 'conv') more = `<div class="set-sub" id="ffInfo"></div>`;
    if (it.extra === 'scan' && S.silence) more = `<div class="set-sub"><span id="scanInfo"></span><button class="q sm" data-act="scan">${t('scanNow')}</button></div>`;
    if (it.extra === 'speakTest' && S.speak) more = `<div class="set-sub"><span>${t('speakNote')}</span><button class="q sm" data-act="speakTest">${t('speakTest')}</button></div>`;
    return setRow(t('set.' + k), t('set.' + k + '.d'), (it.act && !it.hide?.() ? `<button class="q" data-act="${it.act[0]}">${ic('play')}${t(it.act[1])}</button>` : '') + (it.type === 'sw' ? swHtml(k) : segHtml(k, it.opts)), more);
  }).join('');
  $('setB').querySelectorAll('input[type=range]').forEach(fill); updScanInfo(); updConvUI();
  if (c.id === 'diag') { diagBusy = false; diagFill(); }
  if (c.id === 'look') lookDraw(); if (c.id === 'backup') bkPaint(); if (c.id === 'play') drawJoin(); if (c.id === 'sound') startDeck();
}
const TINT_NAME = {ice: 'ICE BLUE', aurora: 'AURORA', sakura: 'SAKURA', twilight: 'TWILIGHT', noir: 'NOIR', gold: 'GOLD MEDAL'};
function lookDraw() { // 見本の波形と時計
  setHands(new Date()); const v = waveOf(nowTid()) || Array.from({length: 120}, (_, i) => 0.24 + 0.62 * Math.abs(Math.sin(i * 0.071) * Math.sin(i * 0.39 + 1)) + 0.12 * Math.sin(i * 1.7));
  document.querySelectorAll('[data-wvc]').forEach(cv => { const W = cv.clientWidth, H = cv.clientHeight, d = devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; const g = cv.getContext('2d'); g.scale(d, d); paintWave(g, v, W, H, cv.dataset.wvc, W * 0.42, 0, W, 1); });
  const n = $('clubIn'); if (n) { n.oninput = () => { S.club = n.value; saveS(); applyLook(); }; n.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) n.blur(); e.stopPropagation(); }; }
}
function setTint(k) { S.tint = k; saveS(); applyLook(); document.querySelectorAll('[data-tn]').forEach(b => { const on = b.dataset.tn === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
$('fLogo').onchange = async e => { // 小さくして、この端末に覚える
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; const u = URL.createObjectURL(f), im = new Image();
  try { im.src = u; await im.decode(); const w0 = im.naturalWidth || 256, h0 = im.naturalHeight || 256, k = Math.min(1, 256 / Math.max(w0, h0)), cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k)); const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height); LS.set('logo', cv.toDataURL('image/png')); if (!logoImg()) throw 0; applyLook(); renderSetBody(); toast(t('a.logoOk')); }
  catch { toast(t('a.logoNg'), 4000); } URL.revokeObjectURL(u);
};
function setVal(k, v) {
  S[k] = v; if (k === 'op') S.splash = v !== 'off'; saveS();
  if (['mode', 'fs', 'den', 'clock'].includes(k)) { applyLook(); requestAnimationFrame(sizeRink); }
  if (k === 'lang') { L = v; relabel(); renderSettings(); return; }
  if (k === 'trackVol') applyTrackGain();
  if (k === 'smartSort') sortTracks(); if (k === 'silence' && v) scanSilence();
  if (k === 'speak' && v && 'speechSynthesis' in window) speechSynthesis.getVoices();
  if (k === 'pracLock') pracLook();
  renderAll(); renderSetBody();
}
function onSetClick(e) {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.sw) return setVal(d.sw, !S[d.sw]);
  if (d.seg) return setVal(d.seg, isNaN(+d.v) ? d.v : +d.v);
  if (d.num) return setVal(d.num, Math.max(+d.min, Math.min(+d.max, Math.round((S[d.num] + +d.d) * 2) / 2)));
  if (d.key) { keyCap = d.key; b.blur(); return renderSetBody(); }
  if (d.eqp) { S.eq = EQ_PRESETS[d.eqp].slice(); saveS(); applyEq(); return renderSetBody(); }
  if (d.clk) { S.clk = d.clk; S.clock = d.clk !== 'none'; saveS(); placeClock(); return renderSetBody(); }
  if (d.tn) return setTint(d.tn); if (d.wvs) { S.wvs = d.wvs; saveS(); uiWave(true); return renderSetBody(); }
  if (d.snd) return setSnd(d.snd); if (d.osm) return setOsMd(d.osm); if (d.lv) { S.osLv = d.lv; deckAt = performance.now(); saveS(); applyEq(); return renderSetBody(); }
  const a = d.act; if (!a) return;
  if (a === 'keysReset') { S.keys = {...KEY_DEF}; saveS(); renderSetBody(); }
  if (a === 'tut') { setL.close(); openHelp(); } if (a === 'scan') scanSilence(true); if (a === 'ffPrep') ffPrepare(); if (a === 'convAll') convert(tracks.filter(needsConv).map(x => x.id));
  if (a === 'bkSave') bkExport(false); if (a === 'bkShare') bkExport(true); if (a === 'bkCancel') bkStop = true; if (a === 'oldAdd') oldAdd(); if (a === 'oldDel') oldDel();
  if (a === 'bkPick' || a === 'bkCheck') { bkMode = a === 'bkPick' ? 'restore' : 'check'; $('fBk').click(); }
  if (a === 'logoPick') $('fLogo').click(); if (a === 'logoDel') { LS.del('logo'); applyLook(); renderSetBody(); }
  if (a === 'lookRes') askBox(t('a.lookResQ'), {ok: t('a.lookResOk')}).then(y => { if (!y) return; Object.assign(S, {tint: 'ice', mode: 'auto', op: 'full', splash: true, wvs: 'bar', clk: 'digi', clock: true, tm: 'left'}); saveS(); applyLook(); uiWave(true); renderAll(); renderSetBody(); });
  if (a === 'splashNow') { setL.close(); playSplash(); }
  if (a === 'speakTest') speakName({name: t('ex.skA')}, 'FP');
  if (a.startsWith('diag') || a === 'cacheRebuild') diagAct(a);
}
function onSetInput(e) { const r = e.target; if (r.dataset.jn) return joinInput(r); if (r.dataset.eq == null) return; S.eq[+r.dataset.eq] = +r.value; saveS(); applyEq(); fill(r); }
$('bSet').onclick = () => openSettings();

/* ========== 曲のつなぎ(フェードアウト → 曲間 → フェードイン)========== */
function joinHtml() {
  const col = (k, sec, max) => `<div class="jc${sec && !S[k] ? ' off' : ''}"><div class="jh"><b>${t(sec ? 'set.' + k : 'gap')}</b>${sec ? swHtml(k) : ''}</div><div class="jv"><input type="range" data-jn="${sec || 'gap'}" min="${sec ? 0.5 : 0}" max="${sec ? max : Math.max(max, gap)}" step="0.5" value="${sec ? S[sec] : gap}" ${sec && !S[k] ? 'disabled' : ''} aria-label="${esc(t(sec ? 'set.' + sec : 'gap'))}"><output class="n">${secTxt(sec ? S[sec] : gap)}</output></div></div>`;
  return `<section class="join"><h3>${t('a.joinT')}</h3><svg id="joinG" viewBox="0 0 640 132" aria-hidden="true"></svg><div class="jcs">${col('fadeOut', 'fadeOutSec', 5)}${col('gap', '', 10)}${col('fadeIn', 'fadeInSec', 5)}</div><p class="set-d">${t('a.joinD')}</p></section>`;
}
function joinInput(r) { const k = r.dataset.jn, v = +r.value; if (k === 'gap') setGap(v); else { S[k] = v; saveS(); } fill(r); r.nextElementSibling.textContent = secTxt(v); drawJoin(); }
function drawJoin() {
  const g = document.getElementById('joinG'); if (!g) return;
  // 横軸は秒。3つの区間が入るように、全体を同じ縮尺で描く
  const fo = S.fadeOut ? S.fadeOutSec : 0, fi = S.fadeIn ? S.fadeInSec : 0, gp = Math.min(gap, 10), k = Math.min(34, 420 / Math.max(6, fo + gp + fi)), w = (fo + gp + fi) * k, x0 = 320 - w / 2, x1 = x0 + fo * k, x2 = x1 + gp * k, x3 = x2 + fi * k, mid = 56;
  let h = '';
  for (let i = 0, x = 4; x < 638; i++, x += 7) {
    if (x > x1 && x < x2) continue; const a = x < x0 || x > x3 ? 1 : x <= x1 ? 1 - (x - x0) / (x1 - x0) : (x - x2) / (x3 - x2);
    const n = 0.42 + 0.34 * Math.abs(Math.sin(i * 1.7)) + 0.24 * Math.abs(Math.sin(i * 0.61 + 1)), y = Math.max(1.5, n * 44 * a); h += `<path d="M${x} ${mid - y}V${mid + y}" class="${x < x1 || (x <= x1 + 1 && fo) ? 'wa' : 'wb'}${a < 1 ? ' fd' : ''}"/>`;
  }
  const line = `M0 ${mid - 48}H${x0}L${x1} ${fo ? mid : mid - 48}${fo ? '' : `V${mid}`}H${x2}${fi ? `L${x3} ${mid - 48}` : `V${mid - 48}`}H640`;
  const br = (a, b, s) => b - a > 3 ? `<path class="br" d="M${a + 1.5} 112V118H${b - 1.5}V112"/><text x="${(a + b) / 2}" y="131">${s}</text>` : '';
  g.innerHTML = h + `<path class="ev" d="${line}"/>` + br(x0, x1, secTxt(fo)) + br(x1, x2, secTxt(gap)) + br(x2, x3, secTxt(fi));
}

/* ========== 音質 ========== */
const uiSnd = () => { $('bSnd').className = 'm-' + S.snd; $('bSnd').title = t('a.sndT') + (S.snd === 'os' ? ': ' + OS_NAME[S.osMd] : ''); $('bSnd').innerHTML = S.snd === 'os' ? osLogo() : `${ic('eq')}<span>${t(S.snd === 'eq' ? 'a.sndEqS' : 'cat.sound')}</span>`; };
$('bSnd').onclick = () => openSettings('sound');
let sndIn = false; // OTOBAKOsound に替えた瞬間だけ、ロゴの線が走る
function setSnd(m) { sndIn = m === 'os' && S.snd !== 'os'; S.snd = m; S.eqOn = m === 'eq'; saveS(); applyEq(); uiSnd(); renderSetBody(); sndIn = false; logOp(t('a.sndT') + ': ' + (m === 'os' ? 'OTOBAKOsound' : t(m === 'eq' ? 'a.sndEq' : 'a.sndOff'))); }
const eqName = () => Object.keys(EQ_PRESETS).find(p => EQ_PRESETS[p].every((v, i) => v === S.eq[i]));
const osMini = m => { let d = ''; for (let i = 0; i <= 40; i++) { const f = 32 * Math.pow(500, i / 40), y = 12 - Math.max(-9, Math.min(9, osCurve(m, 'mid', f))) * 1.15; d += (i ? 'L' : 'M') + (i * 1.6).toFixed(1) + ' ' + y.toFixed(1); } return `<svg class="omc" viewBox="0 0 64 24" aria-hidden="true"><path d="M0 12H64"/><path d="${d}"/></svg>`; }; // そのモードの音色の形
function setOsMd(m) { if (S.osMd === m) return; S.osMd = m; deckAt = performance.now(); saveS(); applyEq(); document.querySelectorAll('[data-osm]').forEach(b => { const on = b.dataset.osm === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); const n = document.getElementById('osNote'); if (n) n.textContent = osNote(); uiSnd(); logOp('OTOBAKOsound: ' + OS_NAME[m]); }
const osNote = () => t('a.osm.' + S.osMd + 'D') + (S.osMd === 'rink' ? (L === 'en' || L === 'ko' ? ' ' : '') + t('a.osNote') : '');
function soundHtml() {
  const m = S.snd, mode = (k, a, b) => `<button data-snd="${k}" class="md k-${k}${m === k ? ' on' : ''}" aria-pressed="${m === k}"><span class="mt">${a}</span><small>${b}</small></button>`, nm = eqName();
  const head = m === 'os' ? osLogo('big' + (sndIn ? ' in' : '')) : `<b class="dt">${t(m === 'eq' ? 'a.sndEq' : 'a.sndOff')}</b>`;
  const oms = m === 'os' ? `<div class="oms" role="group">${OS_MODES.map(k => `<button data-osm="${k}" class="${S.osMd === k ? 'on' : ''}" aria-pressed="${S.osMd === k}">${osMini(k)}<b>${OS_NAME[k]}</b><small>${t('a.osm.' + k)}</small></button>`).join('')}</div>` : '';
  let p = '';
  if (m === 'os') p = `<div class="osp"><p id="osNote" aria-live="polite">${osNote()}</p><div class="osl"><b>${t('a.osLv')}</b><span class="seg">${['lo', 'mid', 'hi'].map(l => `<button data-lv="${l}" class="${S.osLv === l ? 'on' : ''}">${t('a.osLv.' + l)}</button>`).join('')}</span></div></div>`;
  if (m === 'eq') p = `<div class="eqp"><div class="chs wrapc">${Object.keys(EQ_PRESETS).map(k => `<button data-eqp="${k}" class="${nm === k ? 'on' : ''}">${t('eqp.' + k)}</button>`).join('')}</div>
    <div class="fds">${EQF.map(([f], i) => `<div class="fd" data-fd="${i}" role="slider" tabindex="0" aria-label="${fName(f)}" aria-orientation="vertical" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${S.eq[i]}"><output class="n"></output><span class="fr"><i class="fl"></i><i class="kn"></i></span><b>${fName(f)}</b><small>${t('a.band' + i)}</small></div>`).join('')}</div></div>`;
  return `<div class="mds">${mode('os', osLogo(), t('a.sndOsD'))}${mode('eq', t('a.sndEq'), t('a.sndEqD'))}${mode('off', t('a.sndOff'), t('a.sndOffD'))}</div>
    <div class="deck m-${m}"><div class="dk-h">${head}${m === 'off' ? '' : `<button class="cmpb" id="sndHold">${t('a.hold')}</button>`}</div><canvas id="dkC"></canvas><div class="dk-f">${[60, 250, 1000, 4000, 12000].map(f => `<span style="left:${fx(f) * 100}%">${fName(f)}</span>`).join('')}</div>${oms}</div>${p}<p class="set-d">${t('a.sndTip')}</p>`;
}
const fName = f => f >= 1000 ? f / 1000 + 'kHz' : f + 'Hz', fx = f => Math.log(f / 40) / Math.log(16000 / 40), xf = x => 40 * Math.pow(400, x);
function paintFd(d) { const v = S.eq[+d.dataset.fd], y = (12 - v) / 24 * 100; d.querySelector('output').textContent = (v > 0 ? '+' : '') + v; d.setAttribute('aria-valuenow', v); d.querySelector('.kn').style.top = y + '%'; const f = d.querySelector('.fl'); f.style.top = Math.min(50, y) + '%'; f.style.height = Math.abs(50 - y) + '%'; }
function setFd(d, v) { v = Math.max(-12, Math.min(12, Math.round(v))); const i = +d.dataset.fd; if (S.eq[i] === v) return; S.eq[i] = v; paintFd(d); applyEq(); saveS(); const nm = eqName(); document.querySelectorAll('[data-eqp]').forEach(b => b.classList.toggle('on', b.dataset.eqp === nm)); }
let deckRun = 0, deckAt = -1e9;
// 音質ごとの色 [奥, 中, 先, 線]:OTOBAKOsound=金、自分で調整=氷の青、そのまま=灰色
const DECK = {os: ['#6b4312', '#e0a940', '#fff1cf', '#ffe9b8'], eq: ['#123c70', '#4f9dff', '#e4f2ff', '#cfe6ff'], off: ['#46525d', '#97a5b1', '#eef2f5', '#dbe1e6']};
function startDeck() {
  document.querySelectorAll('.fd').forEach(d => {
    paintFd(d); const r = d.querySelector('.fr'), at = e => { const b = r.getBoundingClientRect(); setFd(d, 12 - (e.clientY - b.top) / b.height * 24); };
    d.onpointerdown = e => { d.setPointerCapture(e.pointerId); d.dataset.on = 1; at(e); }; d.onpointermove = e => { if (d.dataset.on) at(e); }; d.onpointerup = d.onpointercancel = () => { delete d.dataset.on; }; d.ondblclick = () => setFd(d, 0);
    d.onkeydown = e => { const s = {ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1}[e.key]; if (s) { e.preventDefault(); setFd(d, S.eq[+d.dataset.fd] + s); } };
  });
  const h = document.getElementById('sndHold'); if (osHold) { osHold = false; applyEq(); }
  if (h) { const on = v => { if (osHold === v) return; osHold = v; applyEq(); h.classList.toggle('on', v); h.closest('.deck').classList.toggle('raw', v); h.textContent = t(v ? 'a.holding' : 'a.hold'); }; h.onpointerdown = e => { h.setPointerCapture(e.pointerId); on(true); }; h.onpointerup = h.onpointercancel = h.onblur = () => on(false); h.onkeydown = e => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); on(true); } }; h.onkeyup = () => on(false); h.oncontextmenu = e => e.preventDefault(); }
  // 氷の上に立つ音と、その映り込み。細い線を並べて大きさを、輪郭の線で形を見せる
  const id = ++deckRun, cv = document.getElementById('dkC'), g = cv.getContext('2d'), M = 112, v = new Float32Array(M), hold = new Float32Array(M), tone = new Float32Array(M); let data = null, last = 0, glow = 0, ca = 1, first = true;
  const curveOf = f => S.snd === 'os' ? osCurve(S.osMd, S.osLv, f) : S.snd === 'eq' ? EQF.reduce((a, [f0, ty], i) => a + bandDb(ty, f0, 0.9, S.eq[i], f), 0) : 0; let tKey = '', want = new Float32Array(M);
  const smooth = (P, y) => { P.moveTo(0, y(0)); for (let i = 0; i < M - 1; i++) { const W = cv.clientWidth, x = i / (M - 1) * W, x2 = (i + 1) / (M - 1) * W; P.quadraticCurveTo(x, y(i), (x + x2) / 2, (y(i) + y(i + 1)) / 2); } P.lineTo(cv.clientWidth, y(M - 1)); return P; };
  const frame = now => {
    if (id !== deckRun) return; if (!cv.isConnected) { osHold && (osHold = false, applyEq()); return; }
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016); last = now;
    const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const live = !!ana && !au.paused, mode = osHold ? 'off' : S.snd, col = DECK[mode], hz = ana ? actx.sampleRate / ana.fftSize : 1, B = Math.round(H * 0.76), up = 1 - Math.exp(-dt / 0.03), dn = 1 - Math.exp(-dt / 0.2), hd = 1 - Math.exp(-dt / 1.1); let low = 0;
    if (live) { data ||= new Float32Array(ana.frequencyBinCount); ana.getFloatFrequencyData(data); }
    const raw = new Float32Array(M);
    if (live) for (let i = 0; i < M; i++) { // 高い音ほど小さくなる分を足し、耳で聞いた印象に近づける
      const f = xf(i / (M - 1)), a = xf((i - 0.5) / (M - 1)) / hz, b = xf((i + 0.5) / (M - 1)) / hz; let d;
      if (b - a < 1.5) { const j = Math.floor(f / hz), k = f / hz - j; d = data[j] * (1 - k) + data[j + 1] * k; } else { d = -200; for (let j = Math.floor(a); j <= b && j < data.length; j++) if (data[j] > d) d = data[j]; }
      raw[i] = Math.max(0, Math.min(1, (d + 3.4 * Math.log2(f / 1000) + 82) / 60)) || 0;
    }
    for (let i = 0; i < M; i++) { const r = (raw[Math.max(0, i - 1)] + 2 * raw[i] + raw[Math.min(M - 1, i + 1)]) / 4, x = Math.pow(r, 1.55); v[i] += (x - v[i]) * (x > v[i] ? up : dn); hold[i] = Math.max(hold[i] + (v[i] - hold[i]) * hd, v[i]); if (i < M * 0.3) low += v[i] / (M * 0.3); }
    glow += (low - glow) * (1 - Math.exp(-dt / 0.06)); const top = B - 10, y = i => B - v[i] * top;
    const rs = W * 0.55, r = g.createRadialGradient(0, 0, 0, 0, 0, rs); r.addColorStop(0, col[1] + (Math.round(26 + glow * 96).toString(16).padStart(2, '0'))); r.addColorStop(1, col[1] + '00'); g.fillStyle = r; g.save(); g.translate(W / 2, B); g.scale(1, B / rs); g.fillRect(-W / 2, -rs, W, rs * 2); g.restore();
    const lg = g.createLinearGradient(0, B, 0, 8); lg.addColorStop(0, col[0]); lg.addColorStop(0.35, col[1]); lg.addColorStop(1, col[2]);
    const A = new Path2D(), R = new Path2D(), n = Math.floor(W / 4), off = (W - (n - 1) * 4) / 2; let any = false;
    for (let j = 0; j < n; j++) { const x = off + j * 4, q = x / W * (M - 1), k = Math.min(M - 2, Math.floor(q)), h = (v[k] + (v[k + 1] - v[k]) * (q - k)) * top; if (h < 1) continue; any = true; A.moveTo(x, B - 1); A.lineTo(x, B - h); R.moveTo(x, B + 3); R.lineTo(x, B + 3 + h * 0.3); }
    if (any) {
      g.lineWidth = 1.7; g.strokeStyle = lg; g.stroke(A);
      const rg = g.createLinearGradient(0, B, 0, H); rg.addColorStop(0, col[1] + '6b'); rg.addColorStop(1, col[1] + '00'); g.strokeStyle = rg; g.stroke(R);
      g.lineJoin = 'round'; g.strokeStyle = col[3] + '3d'; g.lineWidth = 1; g.stroke(smooth(new Path2D(), i => B - hold[i] * top - 2));
      const P = smooth(new Path2D(), y); g.strokeStyle = col[1] + '33'; g.lineWidth = 7; g.stroke(P); g.strokeStyle = col[2]; g.lineWidth = 1.6; g.stroke(P);
    }
    const bl = g.createLinearGradient(0, 0, W, 0); bl.addColorStop(0, col[1] + '00'); bl.addColorStop(0.5, col[2] + 'cc'); bl.addColorStop(1, col[1] + '00'); g.fillStyle = bl; g.fillRect(0, B, W, 1.2);
    // 音色の形。OTOBAKOsound では、止まっている間と、モードを替えた直後だけ見せる
    const ck = S.snd + S.osMd + S.osLv + S.eq; if (ck !== tKey) { tKey = ck; for (let i = 0; i < M; i++) want[i] = curveOf(xf(i / (M - 1))); }
    const ease = first ? 1 : 1 - Math.exp(-dt / 0.09); for (let i = 0; i < M; i++) tone[i] += (want[i] - tone[i]) * ease; first = false;
    const cw = mode === 'off' ? 0 : mode === 'eq' ? 1 : !live || now - deckAt < 1700 ? 1 : 0; ca += (cw - ca) * (1 - Math.exp(-dt / 0.16));
    if (ca > 0.02) { const m = B * 0.52, rg = mode === 'eq' ? 15 : 11; g.globalAlpha = ca; g.fillStyle = col[3] + '2e'; g.fillRect(0, m, W, 1); const P = smooth(new Path2D(), i => m - m * 0.92 * Math.tanh(tone[i] / rg)); g.strokeStyle = '#00000059'; g.lineWidth = 6; g.stroke(P); g.strokeStyle = mode === 'eq' ? '#fff' : col[2]; g.lineWidth = 2.4; g.stroke(P); g.globalAlpha = 1; }
    requestAnimationFrame(frame);
  }; requestAnimationFrame(frame);
}

/* ========== 診断 ========== */
const SHELL = {db: 'otobaco-alpha-shell', store: 'f'};
async function shellStatus() { // オフライン用のファイルがそろっているか
  try {
    const d = await new Promise((res, rej) => { const r = indexedDB.open(SHELL.db); r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => res(r.result); r.onerror = e => { e.preventDefault(); rej(r.error); }; });
    const keys = await idbRead(d, SHELL.store, st => st.getAllKeys()); d.close(); return keys.filter(k => k.startsWith(VERSION + '/')).length;
  } catch { return 0; }
}
async function diagInfo() {
  const d = {app: 'Otobaco alpha', version: VERSION, schema: SCHEMA, time: new Date().toISOString(), ua: navigator.userAgent, lang: L, online: navigator.onLine, practice: pracOn}, l = await storageLevel();
  d.storage = l ? {usageMB: Math.round(l.usage / 1e6), quotaMB: Math.round(l.quota / 1e6), freeMB: Math.round(l.free / 1e6), low: l.low} : null;
  try { d.persisted = await navigator.storage.persisted(); } catch { d.persisted = null; }
  try { const r = await checkIntegrity(); d.integrity = {ok: r.ok, tracks: r.tracks, files: r.files, skaters: r.skaters, playlists: r.playlists, noFile: r.noFile.length, orphan: r.orphan.length, badRef: r.badSkRef + r.badPlRef}; } catch (e) { d.integrity = {ok: false, error: scrub(e?.message || e)}; }
  d.sw = !!navigator.serviceWorker?.controller; d.offlineFiles = await shellStatus(); d.converter = ffState; d.audio = actx?.state || 'none';
  const lb = lastBk(); d.lastBackup = lb ? new Date(lb).toISOString() : null; d.errors = readLog().slice(-20); return d;
}
let diagBusy = false;
async function diagFill() {
  if (!document.getElementById('diagBody') || diagBusy) return; diagBusy = true;
  try {
    const d = await diagInfo(), x = document.getElementById('diagBody'); if (!x) return;
    const row = (k, v, bad) => `<div class="dg${bad ? ' bad' : ''}"><span>${esc(k)}</span><b>${esc(v)}</b></div>`, I = d.integrity, st = d.storage;
    x.innerHTML = row(t('diag.ver'), VERSION) + row(t('diag.storage'), st ? t('diag.storageV', {u: st.usageMB, q: st.quotaMB, f: st.freeMB}) : '—', st?.low) + row(t('diag.persist'), d.persisted ? t('diag.yes') : t('diag.no'), d.persisted === false)
      + row(t('diag.counts'), `${t('songs')} ${I.tracks ?? '?'} / ${t('skaters')} ${I.skaters ?? '?'} / ${t('playlist')} ${I.playlists ?? '?'}`) + row(t('diag.integ'), I.ok ? t('diag.ok') : t('diag.integBad', {a: I.noFile || 0, b: I.orphan || 0, c: I.badRef || 0}), !I.ok)
      + row(t('diag.offline'), d.sw && d.offlineFiles ? t('diag.ok') : t('diag.swOff'), !(d.sw && d.offlineFiles)) + row(t('diag.lastbk'), bkLastText()) + row(t('diag.conv'), t(ffState === 'ready' ? 'cv.st.ready' : ffState === 'error' ? 'cv.st.error' : 'cv.st.none'))
      + `<h3>${t('diag.errors')}</h3>` + (d.errors.length ? `<ul class="dlog">${d.errors.slice().reverse().map(e => `<li><small>${esc(new Date(e.t).toLocaleString())}</small> ${esc(e.a)}: ${esc(e.m)}${e.i ? ' (' + esc(e.i) + ')' : ''}</li>`).join('')}</ul>` : `<p class="set-d">${t('diag.noErr')}</p>`)
      + `<div class="row wrap">${I.ok ? '' : `<button class="pri" data-act="diagRepair">${t('diag.repair')}</button>`}<button class="q" data-act="diagRun">${t('diag.rerun')}</button><button class="q" data-act="diagExport">${t('diag.export')}</button><button class="q" data-act="diagClear">${t('diag.clear')}</button><button class="q" data-act="cacheRebuild">${t('diag.rebuild')}</button></div><p class="set-d">${t('diag.privacy')}</p><p class="bkmsg" id="diagMsg" aria-live="polite"></p>`;
  } catch (e) { const x = document.getElementById('diagBody'); if (x) x.textContent = e?.message || e; } finally { diagBusy = false; }
}
async function diagAct(a) {
  const msg = m => { const x = document.getElementById('diagMsg'); if (x) x.textContent = m; };
  if (a === 'diagRun') return diagFill();
  if (a === 'diagExport') { bkDownload(new File([JSON.stringify(await diagInfo(), null, 2)], `otobaco-alpha-diag-${bkStamp()}.json`, {type: 'application/json'})); return msg(t('diag.exported')); }
  if (a === 'diagClear') { LS.del('log'); return diagFill(); }
  if (a === 'diagRepair') { if (guard() || !(await askBox(t('diag.repairQ'), {ok: t('diag.repair')}))) return; try { const r = await repairData(); dropUndo(); renderAll(); msg(t('diag.repaired', {a: r.orphans, b: r.sk, c: r.pl})); setTimeout(diagFill, 1200); } catch (e) { msg(String(e?.message || e)); } return; }
  if (a === 'cacheRebuild') { if (!navigator.onLine) return msg(t('diag.needNet')); if (!(await askBox(t('diag.rebuildQ')))) return; try { const r = await navigator.serviceWorker?.getRegistration?.(); await r?.unregister(); await new Promise(res => { const q = indexedDB.deleteDatabase(SHELL.db); q.onsuccess = q.onerror = q.onblocked = res; }); } catch (e) { logErr('sw', e); } location.reload(); }
}

/* ========== 使い方 ========== */
const TUT_SEL = [null, '#bAddSrc', '#libList', '#order', '#ordList', '#rndRow', '#dock', '#bPrac', '#bSet'], TUT_VIEW = {1: 'songs', 2: 'sk', 3: 'sk', 4: 'sk'};
let tutHl = null;
function openTut(i = 0) {
  if (locked()) return toast(t('prac.locked')); const pages = TUT[L] || TUT.ja, back0 = view;
  const L1 = openLayer('sheet tut', '', {back: 'clear', onClose: () => { tutHl?.classList.remove('hl'); tutHl = null; LS.set('seen', '1'); setView(back0); }});
  const show = k => {
    i = Math.max(0, Math.min(pages.length - 1, k)); const [h, b] = pages[i]; setView(TUT_VIEW[i] || 'rink');
    L1.box.innerHTML = sheetHtml(h, b, `<span class="cnt">${i + 1} / ${pages.length}</span><span class="sp"></span>${i ? `<button class="q" data-g="-1">${t('prev')}</button>` : ''}<button class="pri" data-g="1">${i === pages.length - 1 ? t('a.done') : t('next')}</button>`);
    tutHl?.classList.remove('hl'); tutHl = TUT_SEL[i] ? document.querySelector(TUT_SEL[i]) : null; tutHl?.classList.add('hl');
    L1.box.classList.toggle('lft', !!tutHl && tutHl.getBoundingClientRect().left > innerWidth / 2 - 60);
  };
  L1.box.addEventListener('click', e => { const g = e.target.closest('[data-g]')?.dataset.g; if (!g) return; i + +g >= pages.length ? L1.close() : show(i + +g); });
  L1.box.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && i < pages.length - 1) show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
  show(i); L1.box.focus();
}
// 入口:チュートリアル・Q&A・フィードバック
const fbEnv = {cfg: null};
function openHelp() {
  if (locked()) return toast(t('prac.locked'));
  const card = (k, i, a, b, cls = '') => `<button class="hbc ${cls}" data-hb="${k}">${ic(i)}<span><b>${t(a)}</b><small>${t(b)}</small></span>${ic('right')}</button>`;
  const L1 = openSheet(t('a.hbT'), '<div class="hb"></div>', {cls: 'help'}), draw = () => { const h = L1.box.querySelector('.hb'); if (h) h.innerHTML = card('tut', 'book', 'a.hbTut', 'a.hbTutD') + card('qa', 'qa', 'a.hbQa', 'a.hbQaD') + (fbEnv.cfg ? card('fb', 'mail', 'a.hbFb', navigator.onLine ? 'a.hbFbD' : 'a.fbOff') : ''); };
  draw(); fbLoad().then(draw); L1.box.addEventListener('click', e => { const k = e.target.closest('[data-hb]')?.dataset.hb; if (!k) return; L1.close(); k === 'tut' ? openTut(0) : k === 'qa' ? openQa() : openFb(); });
}
const QA_ACT = ['songs', 'sk', 'order', 'order', '', '', '', 'sched', 'sound', 'sound', 'display', '', 'backup', 'backup'];
function openQa() {
  const list = QA[L] || QA.ja, L1 = openSheet(t('a.hbQa'), `<input type="search" class="qaq" placeholder="${esc(t('a.qaFind'))}" aria-label="${esc(t('a.qaFind'))}"><div class="qal">${list.map(([q, a], i) => `<details data-q="${i}"><summary>${q}${ic('chev')}</summary><div>${a}${QA_ACT[i] ? `<button class="q" data-go="${QA_ACT[i]}">${t('a.qaGo.' + QA_ACT[i])}</button>` : ''}</div></details>`).join('')}</div><p class="none" hidden>${t('a.qaNone')}</p>`, {cls: 'help qa', foot: `<button class="q" data-bk>${t('a.hbBack')}</button>${fbEnv.cfg ? `<button class="q" data-fb>${ic('mail')}${t('a.hbFb')}</button>` : ''}`}), box = L1.box;
  box.querySelector('.qaq').oninput = e => { const w = norm(e.target.value).split(/\s+/).filter(Boolean); let n = 0; box.querySelectorAll('details').forEach((d, i) => { const h = norm(list[i].join(' ').replace(/<[^>]+>/g, '')), ok = w.every(x => h.includes(x)); d.hidden = !ok; n += ok; }); box.querySelector('.none').hidden = n > 0; };
  box.addEventListener('click', e => { if (e.target.closest('[data-bk]')) { L1.close(); return openHelp(); } if (e.target.closest('[data-fb]')) { L1.close(); return openFb(); } const g = e.target.closest('[data-go]')?.dataset.go; if (!g) return; L1.close(); if (['sound', 'display', 'backup'].includes(g)) openSettings(g); else if (g === 'sched') openSched(); else setView(g); });
}
/* フィードバック。送り先は feedback.txt に書いた Google フォーム(事前入力したリンク)。αの版を上げなくても、いつでも変えられる */
function fbParse(txt) {
  const u = String(txt || '').match(/https:\/\/docs\.google\.com\/forms\/d\/e\/([\w-]{20,})\/viewform\?\S+/); if (!u) return null;
  const f = {}, rest = []; for (const [k, v] of new URL(u[0]).searchParams) { if (!/^entry\.\d+$/.test(k)) continue; const r = /種類/.test(v) ? 'type' : /内容/.test(v) ? 'text' : /返信/.test(v) ? 'to' : /端末/.test(v) ? 'info' : null; if (r && !f[r]) f[r] = k; else rest.push(k); }
  f.text ||= rest[0] || f.type || f.to || f.info; if (!f.text) return null; for (const r of ['type', 'to', 'info']) if (f[r] === f.text) delete f[r]; return {url: `https://docs.google.com/forms/d/e/${u[1]}/formResponse`, f, raw: u[0]};
}
fbEnv.cfg = fbParse(LS.get('fbUrl'));
async function fbLoad() { if (!navigator.onLine) return; try { const r = await fetch('feedback.txt', {cache: 'no-cache'}); if (!r.ok && r.status !== 404) return; fbEnv.cfg = r.ok ? fbParse(await r.text()) : null; fbEnv.cfg ? LS.set('fbUrl', fbEnv.cfg.raw) : LS.del('fbUrl'); } catch {} }
const fbInfo = () => [`おとばこα ${VERSION}`, navigator.userAgent, `${innerWidth}x${innerHeight} @${devicePixelRatio}`, L, `${S.snd}${S.snd === 'os' ? '/' + S.osMd + '/' + S.osLv : ''}`, matchMedia('(display-mode:standalone)').matches ? 'app' : 'browser'].join(' | ');
async function fbSend(kind, text, to, info) {
  const c = fbEnv.cfg, b = new URLSearchParams(), body = [c.f.type ? '' : `【${kind}】`, text, to && !c.f.to ? `返信先: ${to}` : '', info && !c.f.info ? info : ''].filter(Boolean).join('\n'); b.set(c.f.text, body); if (c.f.type) b.set(c.f.type, kind); if (c.f.to) b.set(c.f.to, to); if (c.f.info) b.set(c.f.info, info);
  const ab = new AbortController(), tm = setTimeout(() => ab.abort(), 15000); try { await fetch(c.url, {method: 'POST', mode: 'no-cors', body: b, signal: ab.signal, credentials: 'omit', referrerPolicy: 'no-referrer'}); } finally { clearTimeout(tm); }
}
function openFb() {
  let d = {}; try { d = JSON.parse(LS.get('fbDraft') || '{}') || {}; } catch {} let kind = +d.k || 0; const KIND = ['不具合', '要望', '感想・その他'];
  const L1 = openSheet(t('a.hbFb'), `<div class="fbf"><span class="seg fbk" role="group">${[0, 1, 2].map(i => `<button data-k="${i}">${t('a.fbK' + i)}</button>`).join('')}</span><label class="fld"><span>${t('a.fbText')}</span><textarea id="fbT" rows="6" maxlength="2000" autofocus></textarea></label><label class="fld"><span>${t('a.fbTo')}</span><input type="text" id="fbC" maxlength="120" autocomplete="email"></label><label class="fbc"><input type="checkbox" id="fbI" ${d.i === false ? '' : 'checked'}><span>${t('a.fbInfo')}<small></small></span></label><p class="mut">${t('a.fbNote')}</p></div>`, {cls: 'help fb', foot: `<span class="fbs" role="status"></span><button class="pri" data-send>${ic('mail')}${t('a.fbSend')}</button>`}), box = L1.box, q = x => box.querySelector(x), T0 = q('#fbT'), C = q('#fbC'), I = q('#fbI'), st = q('.fbs'), go = q('[data-send]'); let busy = false;
  T0.value = d.t || ''; C.value = d.c || ''; q('.fbc small').textContent = fbInfo();
  const save = () => LS.set('fbDraft', JSON.stringify({k: kind, t: T0.value, c: C.value, i: I.checked})), paint = () => { box.querySelectorAll('[data-k]').forEach(b => { const on = +b.dataset.k === kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); T0.placeholder = t('a.fbP' + kind); go.disabled = busy || !navigator.onLine || !T0.value.trim(); if (!busy) st.textContent = navigator.onLine ? '' : t('a.fbOffD'); };
  const net = () => { if (!box.isConnected) { removeEventListener('online', net); removeEventListener('offline', net); return; } paint(); }; addEventListener('online', net); addEventListener('offline', net);
  box.addEventListener('input', () => { save(); paint(); }); box.addEventListener('click', async e => {
    const k = e.target.closest('[data-k]'); if (k) { kind = +k.dataset.k; save(); return paint(); } if (!e.target.closest('[data-send]') || go.disabled) return;
    busy = true; paint(); st.textContent = t('a.fbBusy');
    try { await fbSend(KIND[kind], T0.value.trim(), C.value.trim(), I.checked ? fbInfo() : ''); LS.del('fbDraft'); logOp(t('a.fbDone')); q('.sb').innerHTML = `<div class="fbok">${ic('check')}<b>${t('a.fbDone')}</b><p>${t('a.fbDoneD')}</p></div>`; q('.sf').innerHTML = `<button class="pri" data-x>${t('close')}</button>`; busy = false; }
    catch { busy = false; paint(); st.textContent = t('a.fbNg'); }
  }); paint();
}
$('bHelp').onclick = openHelp;

/* ========== 起動 ========== */
let persistNG = false, storeTxt = '';
async function storage() { const l = await storageLevel(); if (!l) return; const mb = x => x > 1e9 ? (x / 1e9).toFixed(1) + 'GB' : Math.round(x / 1e6) + 'MB'; storeTxt = t('storeUse', {u: mb(l.usage), f: mb(l.free)}) + (persistNG ? ' ' + t('notPersistT') : ''); }
const netChip = () => { $('net').hidden = navigator.onLine; $('net').textContent = t('net.off'); $('net').title = t('net.offT'); };
addEventListener('online', netChip); addEventListener('offline', netChip);
function relabel() { applyI18n(); netChip(); uiGaps(); uiSnd(); setPP(); renderAll(); updateNp(); storage(); }
function bkReminder() {
  if (!S.bkRemind || !tracks.length) return; let first = +LS.get('first') || 0; if (!first) { first = Date.now(); LS.set('first', String(first)); }
  if (LS.get('bkr') === new Date().toDateString()) return; const days = Math.floor((Date.now() - (lastBk() || first)) / 86400000);
  if (days >= S.bkRemind) { LS.set('bkr', new Date().toDateString()); setTimeout(() => toast(t('a.bkRemind', {n: days}), 8000, {label: t('a.open'), run: () => openSettings('backup')}), 2500); }
}
(async () => {
  applyLook(); applyI18n(); netChip(); tickClock(); setView('rink');
  try { db = await openDB(); } catch (e) { logErr('db', e, 'open'); toast(t('noStorage'), 8000); return; }
  try { if (navigator.storage?.persist && !(await navigator.storage.persist())) persistNG = true; } catch {}
  tracks = await getAll('tracks'); try { await migrate(); } catch (e) { logErr('db', e, 'migrate'); tracks.forEach(normTrack); } sortTracks();
  skaters = (await getAll('skaters')).map(skNorm); sortSk(); pls = (await getAll('playlists')).map(plNorm);
  curPl = await getOne('kv', 'curPl'); if (!pls.find(p => p.id === curPl)) curPl = pls[0]?.id || null;
  collapsed = new Set((await getOne('kv', 'collapsed')) || []); libView = (await getOne('kv', 'libView')) === 'sk' ? 'sk' : 'songs';
  const v = await getOne('kv', 'vol'), lm = await getOne('kv', 'limit'), g = await getOne('kv', 'gap'); if (v != null) volume = v; limit = LIMITS.includes(lm) ? lm : 0; gap = g != null ? g : 1;
  shuffle = !!(await getOne('kv', 'shuffle')); repeat = (await getOne('kv', 'repeat')) || 0; const last = await getOne('kv', 'last');
  uiVol(); uiSnd(); applyFadeVal(); fill($('seek')); uiGaps(); setPP();
  if (last?.queue?.length) {
    ctx = last.ctx; queue = last.queue.filter(e => isSk(e) ? skById(e.slice(2)) : byId(e)); let i = queue.indexOf(last.queue[last.qi]);
    if (queue.length === last.queue.length) i = last.qi; // 同じ人が2回出る順番でも、続きの場所を正しく戻す
    if (i >= 0) { if (shuffle) { qi = i; makeOrder(); } playAt(i, false); }
  }
  renderAll(); updateNp(); storage(); sizeRink(); document.body.classList.add('ready'); sched = schRead(); schSave();
  document.fonts?.ready.then(() => { fitName(); marquee(); });
  try { const r = JSON.parse(LS.get('prac') || 'null'); if (r?.t0) { pracOn = true; pracT0 = r.t0; pracLook(); } } catch {}
  try { const m = sessionStorage.getItem('oba.restored'); if (m) { sessionStorage.removeItem('oba.restored'); toast(m, 7000); } } catch {}
  if (LS.get('rst')) await rstClean().catch(() => {}); await healFiles().catch(e => logErr('save', e, 'heal'));
  setTimeout(scanSilence, 1500); setTimeout(hashBackfill, 4000);
  checkIntegrity().then(r => { if (!r.ok) { const n = r.noFile.length + r.orphan.length + r.badSkRef + r.badPlRef; logErr('db', 'integrity', String(n)); toast(t('integ.warn', {n}), 8000, {label: t('a.open'), run: () => openSettings('diag')}); } }).catch(e => logErr('db', e, 'integrity'));
  storageLevel().then(l => { if (l?.low) toast(t('store.low'), 7000); }); bkReminder();
  old = await oldInfo();
  if (old?.any && !LS.get('oldAsked') && !pracOn && !isPlaying()) { LS.set('oldAsked', '1'); if (await askBox(t('a.oldQ', old), {ok: t('a.oldAdd'), no: t('a.later')})) oldAdd(true); }
})();

/* ========== アプリの更新(再生中・練習中には勝手に切り替えない)========== */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const had = !!navigator.serviceWorker.controller; let pend = false, going = false, bar = null;
  const go = () => { if (going) return; going = true; leaveOk = true; try { sessionStorage.setItem('oba.noSplash', '1'); } catch {} location.reload(); }, idle = () => !isPlaying() && !wantPlay && !pracOn;
  const offer = () => {
    if (S.updMode === 'auto' && idle() && !sched.length) return go(); if (bar) return;
    bar = el('upd', `<span>${t('upd.msg')}</span><button class="q" data-a="later">${t('upd.later')}</button><button class="pri" data-a="now">${t('upd.now')}</button>`); document.body.appendChild(bar);
    bar.onclick = async e => { const a = e.target.closest('[data-a]')?.dataset.a; if (a === 'later') { bar.remove(); bar = null; } if (a === 'now' && (idle() || await askBox(t('upd.confirmPlaying'), {ok: t('upd.now')}))) go(); };
  };
  setInterval(() => { if (pend && S.updMode === 'auto' && idle() && !sched.length) go(); }, 20000);
  navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).then(reg => {
    reg.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(e => { logErr('sw', e); if (navigator.onLine) toast(t('sw.prepFail'), 7000); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { toast(t('a.offlineOk'), 4000); return; } pend = true; offer(); });
}
