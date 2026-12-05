/* 단위학교 AI 도입 계획(안) 작성하기 */
(function () {
'use strict';
const OFFICIAL = 'https://buseo.sen.go.kr/buseo/bu10/user/bbs/BD_selectBbs.do?q_bbsSn=1240&q_bbsDocNo=20251220202229742';
const DATA_URL = 'https://paper.5e.ai.kr/guide/data.json';
const G = window.GUIDE, PAGES = G.pages, P = window.PLAN;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad = n => String(n).padStart(2, '0');
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 1800); }


/* ───────── 화면 이동 ───────── */
function route() {
  const h = location.hash.replace(/^#\/?/, '');
  const v = h.startsWith('search') ? 'search' : h.startsWith('plan') ? 'plan' : 'home';
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.v === v));
  if (v === 'plan') { if (route._v !== 'plan') S.view = 'course'; renderPlan(); }
  route._v = v;
  if (v === 'search') { setTimeout(wallIn, 120); const q = new URLSearchParams(h.split('?')[1] || '').get('q'); if (q && q !== qi.value) runQuery(q); setTimeout(() => qi.focus({ preventScroll: true }), 50); }
  window.scrollTo({ top: 0 });
}
addEventListener('hashchange', route);

/* ───────── 검색 ───────── */
const flat = s => s.replace(/\s+/g, '').toLowerCase();
PAGES.forEach(p => { p.f = flat(p.x); p.ft = flat(p.t); });
const SYN = {};
G.index.forEach(e => { const all = [e.w, ...e.a]; all.forEach(w => { SYN[flat(w)] = all; }); });
const keysFor = q => { const f = flat(q); return !f ? [] : SYN[f] || [q]; };
function count(h, n) { if (!n) return 0; let c = 0, i = 0; while ((i = h.indexOf(n, i)) !== -1) { c++; i += n.length; } return c; }
function search(q) {
  q = q.trim(); if (!q) return [];
  const keys = keysFor(q).map(flat).filter(Boolean);
  let out = [];
  PAGES.forEach(p => { let s = 0; keys.forEach((k, i) => { const c = count(p.f, k); s += c * (i === 0 ? 3 : 1); if (p.ft.includes(k)) s += 8; }); if (s > 0) out.push({ p, s }); });
  if (!out.length) { const toks = q.split(/\s+/).map(flat).filter(Boolean); if (toks.length > 1) PAGES.forEach(p => { if (toks.every(t => p.f.includes(t))) out.push({ p, s: toks.reduce((a, t) => a + count(p.f, t), 0) }); }); }
  out.sort((a, b) => b.s - a.s || a.p.p - b.p.p);
  out.keys = keys.length ? keys : [q]; return out;
}
const rx = k => new RegExp(k.split('').map(c => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'gi');
function snippets(p, keys, max = 2) {
  const txt = p.x.replace(/\n/g, ' '); const res = []; let lastEnd = -1;
  for (const k of keys) { const r = rx(k); let m;
    while ((m = r.exec(txt)) && res.length < max) { if (m.index < lastEnd) continue; const a = Math.max(0, m.index - 46), b = Math.min(txt.length, m.index + m[0].length + 60); lastEnd = b;
      res.push((a > 0 ? '…' : '') + esc(txt.slice(a, m.index)) + '<mark>' + esc(m[0]) + '</mark>' + esc(txt.slice(m.index + m[0].length, b)) + (b < txt.length ? '…' : '')); r.lastIndex = m.index + m[0].length + 120; }
    if (res.length >= max) break; }
  return res;
}

/* ───────── 84쪽 벽 · 찾은 쪽 날아오기 ───────── */
const wall = $('#wall'), hitrow = $('#hitrow');
wall.innerHTML = PAGES.map(p => `<div class="pgc" data-p="${p.p}" role="button" aria-label="${p.p}쪽 ${esc(p.t)}" style="background-image:url(img/t/${pad(p.p)}.jpg)"><i>${p.p}</i></div>`).join('');
const allPg = [...wall.querySelectorAll('.pgc')];
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
let flying = [];
function stopFly() { flying.forEach(f => { f.done = true; clearTimeout(f.t); f.an.cancel(); f.g.remove(); f.e.style.visibility = ''; }); flying = []; }
function flyTo(list, first) {
  list.forEach((e, i) => {
    const a = first.get(e), b = e.getBoundingClientRect(); if (!a || !a.width || !b.width) return;
    const k = a.width / b.width, dx = a.left - b.left, dy = a.top - b.top, mx = dx * .42, my = dy * .42 - Math.min(110, Math.abs(dy) * .22 + 40);
    const g = document.createElement('div'); g.className = 'flyer';
    g.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;background-image:${getComputedStyle(e).backgroundImage}`;
    document.body.appendChild(g); e.style.visibility = 'hidden';
    const C = '#5a6d9c';
    const an = g.animate([
      { offset: 0, transform: `translate(${dx}px,${dy}px) scale(${k})`, boxShadow: '0 0 0 0 rgba(90,109,156,0)' },
      { offset: .2, transform: `translate(${dx}px,${dy - 6}px) scale(${k * 1.2})`, boxShadow: `0 0 0 3px ${C},0 0 30px 8px rgba(90,109,156,.5)` },
      { offset: .62, transform: `translate(${mx}px,${my}px) scale(1.55)`, boxShadow: `0 0 0 2px ${C},0 36px 60px -16px rgba(10,20,40,.45)` },
      { offset: .86, transform: 'translate(0,-8px) scale(1.05)', boxShadow: `0 0 0 2px ${C},0 18px 30px -12px rgba(90,109,156,.55)` },
      { offset: 1, transform: 'none', boxShadow: `0 0 0 2px ${C},0 16px 26px -12px rgba(40,55,100,.55)` }
    ], { duration: 1100, delay: i * 80, easing: 'cubic-bezier(.3,.7,.25,1)', fill: 'both' });
    const f = { an, g, e, done: false }; flying.push(f);
    const land = () => { if (f.done) return; f.done = true; e.style.visibility = ''; g.remove(); flying = flying.filter(x => x !== f); };
    an.onfinish = land; f.t = setTimeout(land, 1100 + i * 80 + 80);
  });
}
let lastTop = null;
function lightWall(ps, msg) {
  const key = ps.slice(0, 12).join(',') + '|' + ps.length;
  if (key === lastTop) { $('#wallmsg').innerHTML = msg || '가이드북 84쪽'; return; }
  lastTop = key;
  stopFly();
  const set = new Set(ps), top = ps.slice(0, 12);
  const first = new Map(allPg.map(e => [e, e.getBoundingClientRect()]));
  const was = new Set(allPg.filter(e => e.parentNode === hitrow));
  allPg.forEach(e => { e.querySelector('.hc')?.remove(); wall.appendChild(e); });
  top.forEach(n => { const e = allPg[n - 1]; const c = document.createElement('span'); c.className = 'hc'; c.innerHTML = `<b>p.${n}</b>${esc(PAGES[n - 1].t)}`; e.appendChild(c); hitrow.appendChild(e); });
  hitrow.classList.toggle('on', top.length > 0);
  wall.classList.toggle('q', ps.length > 0);
  allPg.forEach(c => c.classList.toggle('hit', set.has(+c.dataset.p)));
  $('#wallmsg').innerHTML = msg || '가이드북 84쪽';
  hitrow.scrollLeft = 0;
  if (!REDUCE && !wall.classList.contains('pre')) flyTo(top.map(n => allPg[n - 1]).filter(e => !was.has(e)), first);
}
$('#wallbox').addEventListener('click', e => { const c = e.target.closest('.pgc'); if (c) openReader(+c.dataset.p); });
function wallIn() { if (!wall.classList.contains('pre')) return; allPg.forEach((c, i) => { c.style.transitionDelay = (REDUCE ? 0 : Math.min(i, 83) * 9) + 'ms'; }); requestAnimationFrame(() => requestAnimationFrame(() => { wall.classList.remove('pre'); setTimeout(() => allPg.forEach(c => c.style.transitionDelay = ''), 1400); })); }

const qi = $('#q'); let lastQ = '', results = [];
const CH = ['학운위 심의', '개인정보 동의', '만 14세', '도입 절차', '사전 진단', '위험 요소', '교육용 AI', '평가', '생활기록부', '바이브코딩', '가정 내 사용 규칙', '5대 핵심 가치'];
$('#chips').innerHTML = CH.map(t => `<button type="button" data-q="${t}">${t}<b>${search(t).length}쪽</b></button>`).join('');
$('#chips').addEventListener('click', e => { const c = e.target.closest('[data-q]'); if (c) runQuery(c.dataset.q === lastQ ? '' : c.dataset.q); });
function runQuery(q, typed) {
  if (!typed && qi.value !== q) qi.value = q; if (typed && q.trim() === lastQ) return; lastQ = q.trim(); $('#sbox').classList.toggle('has', !!lastQ);
  results = search(lastQ);
  document.querySelectorAll('#chips button').forEach(c => c.classList.toggle('on', c.dataset.q === lastQ));
  const box = $('#sres');
  if (!lastQ) { box.innerHTML = tocHTML(); }
  else if (!results.length) { box.innerHTML = `<p class="rmeta">「${esc(lastQ)}」 검색 결과가 없습니다. 다른 낱말로 찾아 주십시오.</p>` + tocHTML(); }
  else box.innerHTML = `<p class="rmeta">검색 결과 <b>${results.length}쪽</b>${results.keys.length > 1 ? ` · ${esc(results.keys.slice(0, 4).join(', '))} 포함` : ''}</p><ol class="res">` +
    results.slice(0, 40).map(r => `<li data-p="${r.p.p}"><span class="p">p.${r.p.p}</span><div><b>${esc(r.p.t)}</b><small>${esc(r.p.sec)}</small>${snippets(r.p, results.keys).map(s => `<q>${s}</q>`).join('')}</div><span class="th" style="background-image:url(img/t/${pad(r.p.p)}.jpg)"></span></li>`).join('') + '</ol>';
  lightWall(results.map(r => r.p.p), lastQ ? (results.length ? `<b>${results.length}쪽</b> · 「${esc(lastQ)}」${results.length > 12 ? ' · 많이 나온 12쪽을 위에' : ''}` : `「${esc(lastQ)}」 없음`) : '');
  if (location.hash.startsWith('#/search')) history.replaceState(null, '', '#/search' + (lastQ ? '?q=' + encodeURIComponent(lastQ) : ''));
}
function tocHTML() {
  return '<div class="toc">' + G.toc.filter(t => t.a > 4 && t.a < 81).map(t => `<h4>${esc(t.n)} · ${t.a}–${t.b}쪽</h4>` + PAGES.filter(p => p.p >= t.a && p.p <= t.b).map(p => `<button type="button" data-p="${p.p}"><span>${esc(p.t)}</span><span>${p.p}</span></button>`).join('')).join('') + '</div>';
}
let deb; qi.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => runQuery(qi.value, true), 250); });
qi.addEventListener('compositionend', () => { clearTimeout(deb); deb = setTimeout(() => runQuery(qi.value, true), 120); });
qi.addEventListener('keydown', e => { if (e.key === 'Enter' && results[0]) openReader(results[0].p.p); });
$('#clr').onclick = () => { runQuery(''); qi.focus(); };
$('#sres').addEventListener('click', e => { const r = e.target.closest('[data-p]'); if (r) openReader(+r.dataset.p); });
$('#sres').addEventListener('mouseover', e => { const r = e.target.closest('[data-p]'); allPg.forEach(c => c.classList.toggle('sel', !!r && +c.dataset.p === +r.dataset.p)); });
$('#sres').addEventListener('mouseleave', () => allPg.forEach(c => c.classList.remove('sel')));
runQuery('');

/* ───────── 원문 쪽 보기 ───────── */
const rd = $('#rd'), WC = {}; let rp = 1, hits = [], hi = -1, seq = 0, rkeys = [], lastFocus = null;
async function words(n) { if (WC[n]) return WC[n]; const d = await (await fetch(`w/${pad(n)}.json`)).json(); return (WC[n] = d); }
function findHits(d, keys) {
  let stream = '', map = [];
  d.words.forEach((w, i) => { const f = flat(w[4]); for (let c = 0; c < f.length; c++) map.push(i); stream += f; });
  const found = [];
  keys.map(flat).filter(Boolean).forEach(k => { let i = 0; while ((i = stream.indexOf(k, i)) !== -1) { found.push([map[i], map[i + k.length - 1]]); i += k.length; } });
  found.sort((a, b) => a[0] - b[0]);
  const mg = []; found.forEach(f => { const L = mg[mg.length - 1]; if (L && f[0] <= L[1] + 1) L[1] = Math.max(L[1], f[1]); else mg.push([...f]); });
  return mg.map(([a, b]) => {
    const ws = d.words.slice(a, b + 1), rects = [];
    ws.forEach(w => { const r = rects.find(r => Math.abs(r[1] - w[1]) < 8 && w[0] - r[2] < 40 && w[0] >= r[0] - 4); if (r) { r[2] = Math.max(r[2], w[2]); r[3] = Math.max(r[3], w[3]); } else rects.push([w[0], w[1], w[2], w[3]]); });
    const before = d.words.slice(Math.max(0, a - 8), a).map(w => w[4]).join(' '), after = d.words.slice(b + 1, b + 12).map(w => w[4]).join(' ');
    return { rects, html: (a > 8 ? '…' : '') + esc(before) + ' <mark>' + esc(ws.map(w => w[4]).join(' ')) + '</mark> ' + esc(after) + '…' };
  });
}
function drawHits(d) {
  $('#rhl').innerHTML = hits.map((h, i) => h.rects.map(r => `<b class="${i === hi ? 'cur' : ''}" style="left:${(r[0] - 4) / 10}%;top:${(r[1] - 3) / d.h * 100}%;width:${(r[2] - r[0] + 8) / 10}%;height:${(r[3] - r[1] + 6) / d.h * 100}%"></b>`).join('')).join('');
  document.querySelectorAll('#rside .hitc').forEach((c, i) => c.classList.toggle('on', i === hi));
}
function goHit(i, d) {
  if (!hits.length) return; hi = (i + hits.length) % hits.length; drawHits(d);
  const b = document.querySelectorAll('#rhl b.cur')[0]; if (b) { const pv = $('#rpv'), r = b.getBoundingClientRect(), pr = pv.getBoundingClientRect(); pv.scrollTo({ top: pv.scrollTop + r.top - pr.top - pr.height * .35, behavior: 'smooth' }); }
}
function openReader(n, keys) {
  const s = ++seq; rp = Math.max(1, Math.min(84, n)); const p = PAGES[rp - 1];
  rkeys = keys || (lastQ ? results.keys || [lastQ] : []);
  if (!rd.classList.contains('on')) { lastFocus = document.activeElement; rd.classList.add('on'); document.body.style.overflow = 'hidden'; }
  hits = []; hi = -1; $('#rhl').innerHTML = ''; rd.classList.remove('zoom');
  $('#rimg').src = `img/p/${pad(rp)}.jpg`; $('#rimg').alt = `가이드북 ${rp}쪽 원문`; $('#rpv').scrollTop = 0;
  const terms = G.index.filter(e => e.ps.includes(rp)).slice(0, 6);
  $('#rprev').disabled = rp <= 1; $('#rnext').disabled = rp >= 84;
  $('#rtno').textContent = `p.${rp}`; $('#rtt').textContent = p.t;
  $('#rside').innerHTML = `<div class="pgno">p.${rp} / 84</div><h3>${esc(p.t)}</h3><p class="sec">${esc(p.sec)}</p>
    <div class="nav"><button class="btn s" type="button" data-go="${rp - 1}" ${rp === 1 ? 'disabled' : ''}>← 앞 쪽</button><button class="btn s" type="button" data-go="${rp + 1}" ${rp === 84 ? 'disabled' : ''}>다음 쪽 →</button><button class="btn s" type="button" data-zoom="1">크게</button></div>
    <p class="khint"><kbd>←</kbd><kbd>→</kbd> 키로도 넘길 수 있습니다</p>
    <div class="hits" id="rhits">${rkeys.length ? '<p>찾는 중…</p>' : ''}</div>
    ${terms.length ? `<div class="chips" style="margin-top:14px">${terms.map(t => `<button type="button" data-term="${esc(t.w)}">${esc(t.w)}</button>`).join('')}</div>` : ''}
    <details ${rkeys.length ? '' : 'open'}><summary>이 쪽 글자로 보기</summary><div class="full">${rkeys.length ? p.x.split('\n').map(l => { let x = esc(l); rkeys.forEach(k => { x = x.replace(rx(esc(k)), m => `<mark>${m}</mark>`); }); return x; }).join('\n') : esc(p.x)}</div></details>
    <span class="ofc">출처: 서울특별시교육청 AI·에듀테크 가이드라인 v1.0 · <a href="${OFFICIAL}" target="_blank" rel="noopener">공식 게시글</a></span>`;
  if (!rkeys.length) return;
  words(rp).then(d => {
    if (s !== seq) return; hits = findHits(d, rkeys);
    $('#rhits').innerHTML = hits.length ? `<p>이 쪽 <b>${hits.length}곳</b></p>` + hits.map((h, i) => `<button class="hitc" type="button" data-hit="${i}"><i>${i + 1}</i><span>${h.html}</span></button>`).join('') : `<p>쪽 그림에 위치를 표시하지 못했습니다. 아래 글자 보기에서 확인해 주십시오.</p>`;
    drawHits(d); $('#rside')._d = d;
    if (hits.length) setTimeout(() => { if (s === seq) goHit(0, d); }, 350);
  }).catch(() => { $('#rhits').innerHTML = ''; });
}
function closeReader() { rd.classList.remove('on'); document.body.style.overflow = ''; seq++; if (lastFocus) lastFocus.focus({ preventScroll: true }); }
$('#rx').onclick = closeReader;
$('#rprev').onclick = () => { if (rp > 1) openReader(rp - 1, rkeys); };
$('#rnext').onclick = () => { if (rp < 84) openReader(rp + 1, rkeys); };
rd.addEventListener('click', e => { if (e.target === rd) closeReader(); });
$('#rside').addEventListener('click', e => {
  const g = e.target.closest('[data-go]'); if (g) { openReader(+g.dataset.go, rkeys); return; }
  if (e.target.closest('[data-zoom]')) { rd.classList.toggle('zoom'); return; }
  const h = e.target.closest('[data-hit]'); if (h) { goHit(+h.dataset.hit, $('#rside')._d); return; }
  const t = e.target.closest('[data-term]'); if (t) { closeReader(); location.hash = '#/search?q=' + encodeURIComponent(t.dataset.term); runQuery(t.dataset.term); }
});
addEventListener('keydown', e => {
  if (!rd.classList.contains('on')) return;
  if (e.key === 'Escape') closeReader();
  if (e.key === 'ArrowLeft' && rp > 1) openReader(rp - 1, rkeys);
  if (e.key === 'ArrowRight' && rp < 84) openReader(rp + 1, rkeys);
});
document.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) openReader(+o.dataset.open, []); });
window.openGuidePage = openReader;

/* ───────── 계획(안): 상태 ───────── */
const KEY = 'aiplan-guide-v1';
const fresh = () => ({ course: null, a: {}, tools: [], att: null, pos: null, view: 'course' });
let S = fresh();
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.a) S = { ...fresh(), ...s }; } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const QB = Object.fromEntries(P.Q.map(q => [q.id, q]));
const GB = Object.fromEntries(P.G.map(g => [g.k, g]));
const UNK = '?';
function schoolA() { return { ...S.a, __tools: S.tools }; }
function syncTools() {
  const names = (S.a.C1 || []).filter(x => x && x.trim() && x !== UNK);
  const old = S.tools; S.tools = names.map((n, i) => ({ name: n.trim(), a: (old.find(t => t.name === n.trim()) || old[i] || {}).a || {} }));
}
function visible(q, ti) { const t = ti == null ? {} : (S.tools[ti] || {}).a || {}; return !q.show || q.show(schoolA(), t); }
function stageOf(q) { return q.stage || GB[q.g].stage; }
/* 단계별 질문 순서: {id, ti} */
function seqFor(stage) {
  const out = [];
  if (S.course === 'quick') {
    P.Q.filter(q => q.quick && !q.tool).forEach(q => out.push({ id: q.id, ti: null }));
    S.tools.forEach((t, ti) => P.Q.filter(q => q.quick && q.tool).forEach(q => out.push({ id: q.id, ti })));
    return out.filter(x => visible(QB[x.id], x.ti));
  }
  if (stage === 2) { S.tools.forEach((t, ti) => P.Q.filter(q => q.tool).forEach(q => { if (visible(q, ti)) out.push({ id: q.id, ti }); })); return out; }
  P.Q.filter(q => !q.tool && stageOf(q) === stage).forEach(q => { if (visible(q, null)) out.push({ id: q.id, ti: null }); });
  return out;
}
const getA = (id, ti) => ti == null ? S.a[id] : ((S.tools[ti] || {}).a || {})[id];
function setA(id, ti, v) { if (ti == null) S.a[id] = v; else { S.tools[ti].a = S.tools[ti].a || {}; S.tools[ti].a[id] = v; } if (id === 'C1') syncTools(); save(); }
function answered(id, ti) { const v = getA(id, ti); const q = QB[id];
  if (v == null) return false; if (Array.isArray(v)) return v.length > 0 && (q.t !== 'list' || v.some(x => x && x.trim()));
  if (typeof v === 'object') return Object.keys(v).length > 0; return String(v).trim() !== ''; }
function stageStat(stage) { const s = seqFor(stage); return { n: s.length, d: s.filter(x => answered(x.id, x.ti)).length }; }

/* ───────── 계획(안): 화면 ───────── */
const plan = $('#plan');
function renderPlan() {
  if (!S.course || S.view === 'course') return viewCourse();
  if (S.view === 'stages') return viewStages();
  if (S.view === 'q') return viewQ();
  if (S.view === 'att') return viewAtt();
  if (S.view === 'done') return viewDone();
  viewCourse();
}
function go(view, extra) { S.view = view; Object.assign(S, extra || {}); save(); renderPlan(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
const QUICKN = P.Q.filter(q => q.quick).length;

const SAMPLE = window.PLAN_SAMPLE || { pages: [] };
function sampleHTML() {
  if (SAMPLE.pages.length) return `<div class="stack" data-sample="0" role="button" tabindex="0" aria-label="예시 계획(안) 넘겨 보기"><span class="once">AI에게 한 번 요청해 만든 초안</span><span class="bk b2"></span><span class="bk b1"></span><img src="${SAMPLE.pages[0]}" alt="예시 계획(안) 첫 쪽"></div><p class="cap">${esc(SAMPLE.cap || '')} <button type="button" data-sample="0">전체 보기 →</button></p><p class="note">${esc(SAMPLE.note || '')}</p>`;
  return `<div class="stack"><span class="bk b2"></span><span class="bk b1"></span><div class="doc"><div class="dt">○○학교<br>AI 도입 기본 계획(안)</div><div class="dd">20○○. ○. ○○. · 정보부</div><h5>Ⅰ. 목적</h5><p>…</p><h5>Ⅱ. 추진 근거</h5><p>…</p><h5>Ⅲ. 현황</h5><p>…</p></div></div><p class="cap">예시 문서 준비 중</p>`;
}
let si = 0, sLast = null;
const sv = $('#sv');
function openSample(i) {
  if (!SAMPLE.pages.length) return;
  si = Math.max(0, Math.min(SAMPLE.pages.length - 1, i));
  if (!sv.classList.contains('on')) { sLast = document.activeElement; sv.classList.add('on'); document.body.style.overflow = 'hidden'; }
  $('#svimg').src = SAMPLE.pages[si]; $('#svimg').alt = `예시 계획(안) ${si + 1}쪽`;
  $('#svno').textContent = `${si + 1} / ${SAMPLE.pages.length}`; $('#svcap').textContent = (SAMPLE.caps || [])[si] || '';
  $('#svprev').disabled = si === 0; $('#svnext').disabled = si === SAMPLE.pages.length - 1;
  $('#svpv').scrollTop = 0;
  $('#svdots').innerHTML = SAMPLE.pages.map((_, k) => `<button type="button" data-k="${k}" class="${k === si ? 'on' : k >= 6 ? 'at' : ''}" aria-label="${k + 1}쪽"></button>`).join('');
  if (si + 1 < SAMPLE.pages.length) { const im = new Image(); im.src = SAMPLE.pages[si + 1]; }
}
function closeSample() { sv.classList.remove('on'); document.body.style.overflow = ''; if (sLast) sLast.focus({ preventScroll: true }); }
$('#svx').onclick = closeSample;
$('#svprev').onclick = () => openSample(si - 1);
$('#svnext').onclick = () => openSample(si + 1);
$('#svdots').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) openSample(+b.dataset.k); });
sv.addEventListener('click', e => { if (e.target === sv || e.target === $('#svpv')) closeSample(); });
addEventListener('keydown', e => {
  if (!sv.classList.contains('on')) return;
  if (e.key === 'Escape') closeSample();
  if (e.key === 'ArrowLeft') { e.preventDefault(); openSample(si - 1); }
  if (e.key === 'ArrowRight') { e.preventDefault(); openSample(si + 1); }
});
plan.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.stack[data-sample]')) openSample(0); });
function viewCourse() {
  const n = Object.keys(S.a).length;
  plan.innerHTML = `<div class="pin"><div class="sample">${sampleHTML()}</div>
  <div><h2>계획(안) 만들기</h2><p class="lead2">질문에 답하면 왼쪽과 같은 계획(안) 초안을 작성할 요청문이 만들어집니다. 답은 이 기기에만 저장됩니다.</p>
  <div class="cg2">
    <button class="c2" type="button" data-course="quick"><span class="k">빠르게</span><b>핵심 ${QUICKN}문항</b><p>약 3분 · 나머지는 확인 필요로 표시</p><span class="go">시작 <i>→</i></span></button>
    <button class="c2 rec" type="button" data-course="full"><span class="k">꼼꼼하게 · 추천</span><b>3단계로 빠짐없이</b><p>약 13분 · 단계별 저장</p><span class="go">시작 <i>→</i></span></button>
  </div>
  ${n ? `<div class="rs2">이전에 답한 항목 ${n}개<button class="tb" type="button" data-reset="1">처음부터</button><button class="tb a" type="button" data-resume="1">이어서 하기 →</button></div>` : ''}</div></div>`;
}
function viewStages() {
  const st = [1, 2, 3].map(stageStat);
  const T = ['우리 학교와 도입 범위', '도구마다 자세히', '학교 운영'];
  const now = st.findIndex(x => x.d < x.n);
  plan.innerHTML = `<div class="sh2"><h2>꼼꼼하게 · 3단계</h2><button class="tb" type="button" data-course="quick">빠르게로 바꾸기</button></div>
  <div class="sg2">${st.map((x, i) => { const done = x.n > 0 && x.d >= x.n, cur = i === now; const need2 = i === 1 && !S.tools.length;
    return `<button class="s2 ${done ? 'done' : cur ? 'now' : ''}" type="button" data-stage="${i + 1}" ${need2 ? 'disabled' : ''}><span class="n">${i + 1}단계${done ? ' · 끝' : ''} <em>${x.d} / ${x.n}</em></span><b>${T[i]}</b>${need2 ? '<small>1단계에서 도구 이름을 먼저 적습니다</small>' : ''}<span class="bar"><i style="width:${x.n ? x.d / x.n * 100 : 0}%"></i></span></button>`; }).join('')}</div>
  <div class="ft2"><button class="tb" type="button" data-saved="1">여기까지 저장</button><button class="btn p" type="button" data-to="att">계획(안) 만들기 →</button></div>`;
}
function curSeq() { return seqFor(S.pos.stage); }
function viewQ() {
  const sq = curSeq(); if (!sq.length) return go(S.course === 'quick' ? 'att' : 'stages');
  let i = sq.findIndex(x => x.id === S.pos.id && x.ti === S.pos.ti); if (i < 0) i = Math.min(S.pos.i || 0, sq.length - 1);
  S.pos = { ...S.pos, id: sq[i].id, ti: sq[i].ti, i }; save();
  const { id, ti } = sq[i], q = QB[id], gr = GB[q.g], v = getA(id, ti);
  const stLabel = S.course === 'quick' ? '빠르게' : `${S.pos.stage}단계`;
  const pg = q.pg ? `<button class="src" type="button" data-pg="${esc(q.pg)}" title="가이드북 원문 쪽 열기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>${esc(q.pg)} 원문<span class="sp"></span></button>` : '';
  let body = '';
  const unk = v === UNK;
  if (q.t === 'one' || q.t === 'ox') {
    const os = q.t === 'ox' ? [['O', '예'], ['X', '아니오']] : q.o.map(o => [o, o]);
    body = `<div class="opts ${q.t === 'ox' ? 'ox' : ''}">${os.map(([val, lab], k) => `<button type="button" data-v="${esc(val)}" class="${v === val ? 'on' : ''}">${esc(lab)}${k < 9 ? `<kbd>${k + 1}</kbd>` : ''}</button>`).join('')}</div><button type="button" data-v="${UNK}" class="unk2 ${unk ? 'on' : ''}">${unk ? '확인 필요로 표시함' : '잘 모름(확인 필요로 표시)'}</button>`;
  } else if (q.t === 'many') {
    const arr = Array.isArray(v) ? v : [];
    body = `<div class="qchips">${q.o.map((o, k) => `<button type="button" data-m="${esc(o)}" class="${arr.includes(o) ? 'on' : ''}">${esc(o)}${k < 9 ? `<kbd>${k + 1}</kbd>` : ''}</button>`).join('')}</div><button type="button" data-m="${UNK}" class="unk2 ${arr.includes(UNK) ? 'on' : ''}">${arr.includes(UNK) ? '확인 필요로 표시함' : '잘 모름(확인 필요로 표시)'}</button>`;
  } else if (q.t === 'text') {
    body = `<div class="fld">${q.long ? `<textarea id="ta" placeholder="${esc(q.ph || '')}">${unk ? '' : esc(v || '')}</textarea>` : `<input id="ta" placeholder="${esc(q.ph || '')}" value="${unk ? '' : esc(v || '')}">`}</div>
      <div>${q.opt ? '<p class="unkline">선택 질문입니다. 비워 두어도 됩니다.</p>' : `<button type="button" data-unk="1" class="unk2 ${unk ? 'on' : ''}">${unk ? '확인 필요로 표시함' : '잘 모름(확인 필요로 표시)'}</button>`}</div>`;
  } else if (q.t === 'num') {
    const o = (v && typeof v === 'object') ? v : {};
    body = `<div class="fld">${q.f.map((f, k) => `<div><label>${esc(f)}</label><input inputmode="numeric" data-n="${k}" value="${esc(o[k] || '')}" placeholder="숫자"></div>`).join('')}</div>`;
  } else if (q.t === 'list') {
    const arr = Array.isArray(v) && v.length ? v : [''];
    body = `<div class="fld" id="lst">${arr.map((x, k) => `<div class="row"><input data-l="${k}" value="${esc(x === UNK ? '' : x)}" placeholder="${esc(q.ph || '')}"><button class="x" type="button" data-del="${k}" aria-label="지우기">×</button></div>`).join('')}<button class="add" type="button" data-addrow="1">+ 도구 더하기</button></div>
      <p class="unkline">도구별 세부 사항은 2단계에서 묻습니다. 정하지 않았으면 「검토 중인 AI 도구」로 적습니다.</p>`;
  } else if (q.t === 'check') {
    const o = (v && typeof v === 'object') ? v : {};
    body = `<div class="chk">${q.o.map((it, k) => `<div class="r"><span>${esc(it)}</span><span class="seg">${[['O', '확인함'], ['X', '아직'], [UNK, '모름']].map(([val, lab]) => `<button type="button" data-c="${k}" data-cv="${val}" class="${o[k] === val ? 'on' : ''}">${lab}</button>`).join('')}</span></div>`).join('')}</div>`;
  }
  const tool = q.tool && S.tools[ti] ? `<span class="tool">도구 ${ti + 1} · ${esc(S.tools[ti].name)}</span>` : '';
  plan.innerHTML = `<div class="qwrap"><div class="qc">
    <div class="bar"><span>${stLabel} · ${i + 1} / ${sq.length}</span><i><em style="width:${(i + 1) / sq.length * 100}%"></em></i><button type="button" data-to="${S.course === 'quick' ? 'course' : 'stages'}" style="font-size:12.5px;color:var(--sub)">${S.course === 'quick' ? '코스' : '단계 보기'}</button></div>
    <div class="tl"><span class="l"><span class="gk">${q.g}. ${esc(gr.name)}</span>${tool}</span>${pg}</div>
    <h3>${esc(q.q)}</h3>
    ${q.h ? `<p class="hint">${esc(q.h)}</p>` : ''}
    ${body}
    ${q.t === 'one' || q.t === 'ox' || q.t === 'many' ? `<p class="keyhint"><kbd>1</kbd>~<kbd>${Math.min(9, q.t === 'ox' ? 2 : q.o.length)}</kbd> 고르기 · <kbd>0</kbd> 잘 모름 · <kbd>Enter</kbd> 다음</p>` : ''}<div class="qn2"><button class="tb" type="button" data-prev="1">← 이전</button><button class="btn p" type="button" data-next="1">${i + 1 === sq.length ? (S.course === 'quick' ? '붙임 고르기 →' : '이 단계 마치기 →') : '다음 →'}</button></div>
  </div></div>`;
  const ta = $('#ta'); if (ta && !v) setTimeout(() => ta.focus(), 60);
}
function nextQ(dir) {
  const sq = curSeq(); let i = sq.findIndex(x => x.id === S.pos.id && x.ti === S.pos.ti);
  const ni = i + dir;
  if (ni < 0) return go(S.course === 'quick' ? 'course' : 'stages');
  if (ni >= sq.length) return go(S.course === 'quick' ? 'att' : 'stages');
  S.pos = { ...S.pos, id: sq[ni].id, ti: sq[ni].ti, i: ni }; save(); viewQ(); window.scrollTo({ top: 0 });
}
function commitText() {
  const q = QB[S.pos.id]; const { id, ti } = S.pos;
  if (q.t === 'text') { const ta = $('#ta'); if (ta && (ta.value.trim() || getA(id, ti) !== UNK)) setA(id, ti, ta.value.trim()); }
  if (q.t === 'num') { const o = {}; document.querySelectorAll('[data-n]').forEach(x => { if (x.value.trim()) o[x.dataset.n] = x.value.trim(); }); setA(id, ti, o); }
  if (q.t === 'list') { const arr = [...document.querySelectorAll('[data-l]')].map(x => x.value.trim()).filter(Boolean); setA(id, ti, arr); }
}
function viewAtt() {
  const a = schoolA();
  if (!S.att) S.att = P.ATT.filter(x => x.rec(a)).map(x => x.id);
  plan.innerHTML = `<h2>붙임 선택</h2><p class="lead">추천은 앞의 답을 바탕으로 표시했습니다. 선택한 항목만 계획(안) 뒤에 붙습니다.</p>
  <div class="agrid">${P.ATT.map(x => `<button type="button" class="ac ${S.att.includes(x.id) ? 'on' : ''}" data-att="${x.id}"><i></i><span><b>${esc(x.name)}${x.rec(a) ? '<em>추천</em>' : ''}</b><small>${esc(x.pg || '학교에서 채움')}</small></span></button>`).join('')}</div>
  <div class="foot2" style="margin-top:20px"><button class="btn" type="button" data-to="${S.course === 'quick' ? 'qlast' : 'stages'}">← 질문으로</button><button class="btn p" type="button" data-to="done">요청문 만들기 →</button></div>`;
  save();
}
/* 요청문 */
function fmt(q, v) {
  if (v == null || v === '') return null;
  if (v === UNK) return '확인 필요';
  if (q.t === 'ox') return v === 'O' ? '예' : v === 'X' ? '아니오' : v;
  if (q.t === 'many') return v.map(x => x === UNK ? '잘 모름(확인 필요)' : x).join(', ') || null;
  if (q.t === 'num') return q.f.map((f, k) => v[k] ? `${f} ${v[k]}` : null).filter(Boolean).join(', ') || null;
  if (q.t === 'list') return v.join(', ');
  if (q.t === 'check') return q.o.map((it, k) => `${it}: ${v[k] === 'O' ? '확인함' : v[k] === 'X' ? '아직' : v[k] === UNK ? '모름' : '미답'}`).join(' / ');
  return String(v);
}
function needList() {
  const out = [];
  const all = S.course === 'quick' ? seqFor(1) : [...seqFor(1), ...seqFor(2), ...seqFor(3)];
  all.forEach(({ id, ti }) => { const q = QB[id], v = getA(id, ti); if (q.opt) return;
    const miss = !answered(id, ti) || v === UNK || (Array.isArray(v) && v.includes(UNK)) || (q.t === 'check' && v && Object.values(v).includes(UNK));
    if (miss) out.push({ q, ti }); });
  if (S.course === 'quick') P.Q.filter(q => !q.quick && !q.opt).forEach(q => { if (q.tool) S.tools.forEach((t, ti) => { if (visible(q, ti) && !answered(q.id, ti)) out.push({ q, ti, later: 1 }); }); else if (visible(q, null) && !answered(q.id, null)) out.push({ q, ti: null, later: 1 }); });
  return out;
}
function requestText() {
  const school = (S.a.A1 && S.a.A1 !== UNK) ? S.a.A1 : '○○학교';
  const L = [];
  L.push(`[단위학교 AI 도입 계획(안) 작성 요청]`);
  L.push(`아래 우리 학교 답변으로 「${school} AI 도입 기본 계획(안)」을 학교 공문서(계획안) 형식으로 작성해 줘. 한글(HWPX)로 만들 수 있으면 HWPX로, 아니면 그대로 붙여 쓸 수 있는 글로.`);
  L.push('');
  L.push('■ 근거 자료 — 이것만 근거로 쓸 것');
  L.push(`- 서울특별시교육청 「AI·에듀테크 공교육 도입 및 활용 가이드라인 v1.0」 쪽별 원문(JSON): ${DATA_URL}`);
  L.push(`- 교육청 공식 게시글: ${OFFICIAL}`);
  L.push('- 위 원문을 먼저 읽고, 문장마다 근거 쪽수를 「(p.29)」처럼 단다. 원문에 없는 내용·법령 조문 번호·통계는 지어내지 않는다.');
  L.push('- Ⅱ 근거 장에 「가이드라인의 절차는 추후 변경될 수 있음(p.26)」을 적는다.');
  L.push('');
  L.push('■ 문서 구성(순서 고정)');
  L.push('Ⅰ. 목적 / Ⅱ. 근거 / Ⅲ. 우리 학교 현황 / Ⅳ. 기본 원칙(5대 핵심 가치, p.15) / Ⅴ. 도입 기준과 학운위 심의 대상 판단(p.23~28) / Ⅵ. 도입 절차(p.26·29) / Ⅶ. 개인정보 수집 범위와 동의 절차(p.28·29) / Ⅷ. 학생 사용 기준(학교급별, p.32~34) / Ⅸ. 안전·위험 대응(p.31) / Ⅹ. 추진 일정과 역할 / Ⅺ. 예산 / Ⅻ. 점검·환류(p.36) / 붙임');
  L.push('- 개조식(□ ○ -), 날짜는 「2027. 3. 2.(화)」 꼴, 끝에 「붙임」 목록과 「끝.」.');
  L.push('- 아래에서 「확인 필요」인 항목은 지어내지 말고 문서에 「확인 필요」로 표시한다.');
  L.push('');
  L.push('■ 우리 학교 답변');
  P.G.forEach(g => {
    if (g.tool) return;
    const rows = P.Q.filter(q => q.g === g.k && !q.tool && visible(q, null)).map(q => { const t = fmt(q, S.a[q.id]); return t == null ? null : `- ${q.q} → ${t}`; }).filter(Boolean);
    if (rows.length) { L.push(`[${g.k}. ${g.name}]`); L.push(...rows); }
  });
  S.tools.forEach((t, ti) => {
    L.push(`[도구 ${ti + 1}: ${t.name}]`);
    P.Q.filter(q => q.tool && visible(q, ti)).forEach(q => { const x = fmt(q, (t.a || {})[q.id]); if (x != null) L.push(`- (${q.g}) ${q.q} → ${x}`); });
    const ta = t.a || {}; const rv = ta.D1 === 'O' || ta.D2 === 'O' ? '학운위 심의 대상' : (ta.D1 === 'X' && ta.D2 === 'X') ? '심의 대상 아님' : '심의 대상 여부 확인 필요';
    L.push(`- 판정: ${rv}${ta.D1 === 'O' ? ' · 개인정보 수집·이용 동의 필요(p.29)' : ''}`);
  });
  const need = needList();
  if (need.length) { L.push(''); L.push('■ 확인 필요(아직 모르거나 답하지 않은 것)'); need.slice(0, 60).forEach(n => L.push(`- ${n.ti != null && S.tools[n.ti] ? `[${S.tools[n.ti].name}] ` : ''}${n.q.q}`)); }
  const att = P.ATT.filter(x => (S.att || []).includes(x.id));
  L.push(''); L.push('■ 붙임(고른 것만, 순서대로)');
  att.length ? att.forEach((x, i) => L.push(`${i + 1}. ${x.name}${x.pg ? ` (근거 ${x.pg})` : ''}`)) : L.push('- 없음');
  L.push(''); L.push('■ 끝에 붙일 문구');
  L.push('- 「이 계획(안)은 서울특별시교육청 AI·에듀테크 가이드라인 v1.0을 근거로 생성형 AI의 도움을 받아 작성한 초안이며, 최종 내용은 담당자가 확인함.」');
  return L.join('\n');
}
function viewDone() {
  const txt = requestText(), need = needList();
  plan.innerHTML = `<h2>요청문</h2><p class="lead">아래 요청문을 복사해 Claude 또는 ChatGPT 새 대화에 붙여 넣으면, 가이드북 원문을 근거로 한 계획(안)과 붙임이 작성됩니다.</p>
  <div class="donev"><div class="reqbox"><textarea id="req" readonly>${esc(txt)}</textarea>
    <div class="bt"><button class="btn p" type="button" data-copy="1">요청문 복사</button><a class="btn" href="https://claude.ai/new" target="_blank" rel="noopener">Claude 열기 ↗</a><a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener">ChatGPT 열기 ↗</a></div></div>
    <div class="sidecard"><h4>사용 순서</h4><ol><li>요청문 복사</li><li>Claude 또는 ChatGPT 새 대화에 붙여 넣기</li><li>초안의 근거 쪽을 가이드북 검색에서 원문과 대조</li><li>학교 상황에 맞게 고쳐 결재</li></ol>
      ${need.length ? `<div class="need"><b>확인 필요 ${need.length}개</b> 초안에 확인 필요로 표시됩니다.<ul>${need.slice(0, 40).map(n => `<li>${n.ti != null && S.tools[n.ti] ? `[${esc(S.tools[n.ti].name)}] ` : ''}${esc(n.q.q)}</li>`).join('')}</ul></div>` : '<p class="need" style="color:var(--ok)">확인 필요 항목이 없습니다.</p>'}
      <div class="foot2"><button class="btn s" type="button" data-to="${S.course === 'quick' ? 'qlast' : 'stages'}">답 고치기</button><button class="btn s" type="button" data-to="att">붙임 바꾸기</button><button class="btn s" type="button" data-reset="1">처음부터</button></div></div></div>`;
}
/* 이벤트 */
plan.addEventListener('click', e => {
  const b = e.target.closest('button,a,[data-sample]'); if (!b) return;
  const d = b.dataset;
  if (d.sample != null) { openSample(+d.sample); return; }
  if (d.course) { S.course = d.course; if (d.course === 'quick') { S.pos = { stage: 1, i: 0 }; go('q'); } else go('stages'); return; }
  if (d.resume) { if (!S.course) S.course = 'full'; if (!S.pos) S.pos = { stage: 1, i: 0 }; go(S.pos.id ? 'q' : S.course === 'quick' ? 'q' : 'stages'); return; }
  if (d.reset) { if (!confirm('답한 내용을 모두 지우고 처음부터 할까요?')) return; S = fresh(); save(); renderPlan(); return; }
  if (d.stage) { const st = +d.stage; const sq = seqFor(st); const first = sq.find(x => !answered(x.id, x.ti)) || sq[0]; S.pos = { stage: st, id: first && first.id, ti: first ? first.ti : null, i: 0 }; go('q'); return; }
  if (d.saved) { save(); toast('저장했습니다. 다음에 열면 이어서 할 수 있습니다.'); return; }
  if (d.to) { if (d.to === 'qlast') { const sq = seqFor(1); const l = sq[sq.length - 1]; S.pos = { stage: 1, id: l.id, ti: l.ti, i: sq.length - 1 }; return go('q'); } if (d.to === 'course') { S.view = 'course'; save(); return renderPlan(); } return go(d.to); }
  if (d.pg) { const m = /^p\.(\d+)/.exec(d.pg); if (m) openReader(+m[1], []); return; }
  if (d.v != null && (b.closest('.opts') || b.classList.contains('unk2'))) { const { id, ti } = S.pos; setA(id, ti, d.v); viewQ(); clearTimeout(window._adv); const at = S.pos.id; window._adv = setTimeout(() => { if (S.view === 'q' && S.pos.id === at) nextQ(1); }, 220); return; }
  if (d.m != null) { const { id, ti } = S.pos; let arr = Array.isArray(getA(id, ti)) ? [...getA(id, ti)] : []; const x = d.m;
    if (x === UNK) arr = arr.includes(UNK) ? [] : [UNK]; else { arr = arr.filter(y => y !== UNK); arr = arr.includes(x) ? arr.filter(y => y !== x) : [...arr, x];
      if (x === '해당 없음' || x === '하지 않음') arr = arr.includes(x) ? [x] : arr; else arr = arr.filter(y => y !== '해당 없음' && y !== '하지 않음'); }
    setA(id, ti, arr); viewQ(); return; }
  if (d.unk) { const { id, ti } = S.pos; setA(id, ti, getA(id, ti) === UNK ? '' : UNK); viewQ(); return; }
  if (d.c != null) { const { id, ti } = S.pos; const o = { ...(getA(id, ti) || {}) }; o[d.c] = d.cv; setA(id, ti, o); viewQ(); return; }
  if (d.addrow) { commitText(); const arr = [...(getA('C1', null) || []), '']; S.a.C1 = arr; save(); viewQ(); const ins = document.querySelectorAll('[data-l]'); ins[ins.length - 1].focus(); return; }
  if (d.del != null) { commitText(); const arr = [...(getA('C1', null) || [])]; arr.splice(+d.del, 1); setA('C1', null, arr); viewQ(); return; }
  if (d.next) { commitText(); nextQ(1); return; }
  if (d.prev) { commitText(); nextQ(-1); return; }
  if (d.att) { const i = S.att.indexOf(d.att); i >= 0 ? S.att.splice(i, 1) : S.att.push(d.att); save(); viewAtt(); return; }
  if (d.copy) { const t = $('#req').value; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('요청문을 복사했습니다.')).catch(() => { $('#req').select(); document.execCommand('copy'); toast('요청문을 복사했습니다.'); }); return; }
});
addEventListener('keydown', e => {
  if (S.view !== 'q' || !plan.querySelector('.qc') || rd.classList.contains('on') || $('#sv').classList.contains('on') || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
  const t = e.target; if (t.matches && t.matches('input,textarea,[contenteditable]')) return;
  if (/^[1-9]$/.test(e.key)) { const bs = plan.querySelectorAll('.opts button[data-v], .qchips button[data-m]'); const b = bs[+e.key - 1]; if (b) { e.preventDefault(); b.click(); } return; }
  if (e.key === '0') { const u = plan.querySelector('.unk2'); if (u) { e.preventDefault(); u.click(); } return; }
  if (e.key === 'Enter') { e.preventDefault(); clearTimeout(window._adv); plan.querySelector('[data-next]').click(); return; }
});
plan.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input') && !e.isComposing) { e.preventDefault(); commitText(); if (e.target.dataset.l != null) { plan.querySelector('[data-addrow]').click(); } else nextQ(1); }
});
plan.addEventListener('input', e => { if (e.target.matches('#ta,[data-n],[data-l]')) { clearTimeout(plan._t); plan._t = setTimeout(commitText, 400); } });

route();
})();
