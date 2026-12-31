/* intro.js — 훈련에 처음 들어갈 때 나오는 카드 4장: 'XR이 뭐예요?' 한 장과 '선량이 뭐예요? 30초 설명' 세 장. 글은 data/intro.json, 막대의 값은 data/doses.json에 있다.
   다시 보기: 선량 카드는 배우기 화면 맨 위와 훈련 화면의 물음표, XR 카드는 첫 화면과 브리핑, 휴대폰 메뉴에서 연다. */
(function (root) {
  'use strict';
  const Intro = {};

  /** 셋째 카드의 막대: doses.json에서 이름으로 값을 찾고, 가장 큰 값을 100으로 놓은 길이를 붙인다 */
  Intro.bars = (names, doses) => {
    const list = names.map(n => { const d = doses.items.find(x => x.name === n); if (!d) throw new Error('doses.json에 없는 항목: ' + n); return d; }), top = Math.max(...list.map(d => d.mSv));
    return list.map(d => ({ ...d, width: d.mSv / top * 100 }));
  };
  if (typeof module !== 'undefined') { module.exports = Intro; return; }
  root.Intro = Intro;

  const $ = id => document.getElementById(id), esc = s => App.esc(s);
  let now = null, at = 0, C = []; // now: 열려 있는 동안의 설정 { last, skip, done }, at: 보고 있는 카드 번호, C: 이번에 보여 주는 카드들
  /** which: 'xr'이면 XR 카드만, 'dose'면 선량 카드만, 없으면 모두 */
  const choose = which => App.data.intro.cards.filter(c => !which || (c.id === 'xr') === (which === 'xr'));

  /** 숫자와 단위, '흉부 X선 1회'가 두 줄로 갈라지지 않게 붙임 빈칸을 넣는다 */
  const keep = t => esc(t).replace(/(\d) (?=[mµ]?Sv)/g, '$1\u00a0').replace(/흉부 X선 1회/g, '흉부\u00a0X선\u00a01회');

  /* ── 그림: 글자는 휴대폰에서도 14 px보다 작아지지 않게 크게 넣는다 ── */
  const mark = (x, y, [like, name, unit]) => `<text x="${x}" y="${y}" class="like">${esc(like)}</text><text x="${x}" y="${y + 22}" class="name">${esc(name)}${unit ? `<tspan class="unit" dx="7">${esc(unit)}</tspan>` : ''}</text>`;
  const PIC = {
    xr: c => `<div class="split"><img src="img/xr-off.webp" width="960" height="540" alt="${esc(c.alt)}"><img src="img/xr-on.webp" width="960" height="540" alt="" aria-hidden="true"><b>고글 끔</b><b>고글 켬</b></div><ul class="xrkey">${c.marks.map(([a, b], i) => `<li class="x${i}"><b>${esc(a)}</b>${esc(b)}</li>`).join('')}</ul>`,
    words: c => `<svg viewBox="0 0 320 170" role="img" aria-label="${esc(c.alt)}">
      <defs><radialGradient id="glow"><stop offset=".3" stop-color="#ffd02e" stop-opacity=".62"/><stop offset=".65" stop-color="#ffd02e" stop-opacity=".2"/><stop offset="1" stop-color="#ffd02e" stop-opacity="0"/></radialGradient></defs>
      <circle cx="82" cy="78" r="82" fill="url(#glow)"/>
      <g class="ray" stroke="#ffb59a" stroke-width="3" stroke-dasharray="10 7">${[-180, -136, -92, -44, 0].map(a => { const k = a * Math.PI / 180; return `<path d="M${82 + Math.cos(k) * 42} ${78 + Math.sin(k) * 42}L${82 + Math.cos(k) * 76} ${78 + Math.sin(k) * 76}"/>`; }).join('')}</g>
      <circle cx="82" cy="78" r="34" fill="#ffd02e" stroke="#17140a" stroke-width="3"/><path d="M68 110h28v24a14 14 0 0 1-28 0z" fill="#8d9695" stroke="#17140a" stroke-width="3"/><g transform="translate(64 60) scale(1.5)" fill="#17140a"><path d="${ICONS.trefoil}"/></g>
      <g class="lead"><path d="M140 26H170"/><path d="M96 88L170 84"/><path d="M100 128L170 138"/></g><circle cx="96" cy="88" r="4" fill="#fff" stroke="#17140a" stroke-width="1.5"/>
      ${mark(178, 22, c.marks[0])}${mark(178, 78, c.marks[1])}${mark(178, 134, c.marks[2])}</svg>`,
    rain: c => `<svg viewBox="0 -8 320 156" role="img" aria-label="${esc(c.alt)}">
      <path d="M40 40a17 17 0 0 1 4-33 24 24 0 0 1 43-1 18 18 0 0 1 17 34z" fill="#8fa3ad"/>
      <g class="ray v" stroke="#7fd0f2" stroke-width="3" stroke-dasharray="9 8" stroke-linecap="round">${[42, 57, 72, 87, 102].map((x, i) => `<path d="M${x} ${48 + i % 2 * 5}V${i % 2 ? 104 : 108}"/>`).join('')}</g>
      <path d="M33 110h78l-4 32H37z" fill="#3f9fd0"/><path d="M28 84l9 60h70l9-60" fill="none" stroke="#dbe7ec" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
      <g class="lead"><path d="M112 62H140"/><path d="M116 126H140"/></g>
      ${mark(148, 56, c.marks[0])}${mark(148, 118, c.marks[1])}</svg>
      <ol class="stairs">${c.stairs.map(([v, name], i) => `<li>${i ? '= ' : ''}<b>${esc(v)}</b> ${esc(name)}</li>`).join('')}</ol>`,
    bars: c => `<ul class="ibars">${Intro.bars(c.items, App.data.doses).map(d => `<li><p>${esc(d.name)} <b>${Dose.neat(d.mSv)}</b></p><i style="width:${d.width.toFixed(1)}%"></i></li>`).join('')}</ul>`
  };
  /** 접어 둔 출처. 셋째 카드는 항목마다 자료별 값을 적는다 */
  function source(c) {
    const X = App.data.doses, L = c.items ? Intro.bars(c.items, X) : [];
    const rows = L.map(d => `<li><b>${esc(d.name)}</b> ${esc(App.from(d.source))} ${Dose.neat(d.mSv)}${d.check ? ', ' + esc(d.check) : ''}</li>`).join('');
    return `<details class="fold"><summary>출처 보기</summary><p>${esc(c.note)}</p>${rows ? `<ul>${rows}</ul>` : ''}<p>출처: ${App.cites(c.items ? [...new Set(L.map(d => d.source))].concat('env-life', 'class:39') : c.source)}</p></details>`;
  }
  const card = (c, i) => `<section data-i="${i}" aria-labelledby="iT${i}"><h2 id="iT${i}">${esc(c.title)}</h2><div class="pic">${PIC[c.id](c)}</div><div class="say">${c.lines.map(t => `<p>${keep(t)}</p>`).join('')}${source(c)}</div></section>`;

  /* ── 넘기기 ── */
  function show(i) {
    at = Math.max(0, Math.min(C.length - 1, i));
    $('iCards').querySelectorAll('section').forEach((e, k) => { e.classList.toggle('on', k === at); e.querySelector('details').open = false; }); $('iCards').scrollTop = 0;
    $('iNo').textContent = C.length > 1 ? `${at + 1} / ${C.length}` : ''; $('iName').textContent = C[at].name || App.data.intro.name; $('iPrev').style.visibility = at ? '' : 'hidden'; $('iNext').textContent = at === C.length - 1 ? now.last : '다음';
  }
  const next = () => at < C.length - 1 ? show(at + 1) : end(false);
  /** 창을 닫는다. moved는 화면이 다른 곳으로 옮겨 가서 닫힌 것인지 */
  function end(moved) { if (!now) return; const o = now; now = null; $('intro').close(); if (o.done) o.done(moved); }

  /** 카드를 연다. which: 보여 줄 카드(choose), last: 마지막 카드의 단추 이름, skip: 위쪽 단추 이름, done(moved): 닫힌 뒤에 할 일 */
  Intro.open = o => {
    if (now) return; if (!$('intro').showModal) { if (o && o.done) o.done(false); return; } // 아주 오래된 브라우저에서는 카드 없이 넘어간다
    now = Object.assign({ last: '닫기', skip: '닫기' }, o); C = choose(now.which);
    $('iSkip').textContent = now.skip; $('iCards').innerHTML = C.map(card).join('');
    $('intro').showModal(); show(0); $('iNext').focus({ preventScroll: true });
  };
  /** 훈련에 처음 들어갈 때 한 번만 보여 주고 go를 부른다. 이미 봤으면 바로 go를 부른다. 건너뛰어도 본 것으로 친다 */
  Intro.once = go => {
    if (App.state.intro) { go(); return; }
    Intro.open({ last: '훈련 시작하기', skip: '건너뛰기', done: moved => { if (moved) return; App.state.intro = true; App.save(); go(); } });
  };
  /** 주소가 바뀌어 화면이 옮겨 갈 때 js/app.js가 부른다 */
  Intro.hide = () => end(true);

  Intro.init = () => {
    const d = $('intro'); let from = null;
    $('iSkip').onclick = () => end(false); $('iNext').onclick = next; $('iPrev').onclick = () => { show(at - 1); if (!at) $('iNext').focus({ preventScroll: true }); };
    d.addEventListener('cancel', e => { e.preventDefault(); end(false); }); d.addEventListener('close', () => end(false)); // Esc와 안드로이드의 뒤로 단추
    d.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && at < C.length - 1) show(at + 1); else if (e.key === 'ArrowLeft') show(at - 1); });
    // 손가락으로 옆으로 밀기. 마지막 카드에서 더 밀어도 창이 닫히지는 않는다
    d.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    d.addEventListener('touchend', e => { if (!from) return; const t = e.changedTouches[0], x = t.clientX - from[0], y = t.clientY - from[1]; from = null; if (Math.abs(x) < 50 || Math.abs(x) < Math.abs(y) * 1.5) return; if (x < 0) show(Math.min(at + 1, C.length - 1)); else show(at - 1); }, { passive: true });
    // 배우기 화면 맨 위, 첫 화면, 브리핑의 단추: data-intro="dose" 또는 "xr"
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-intro]'); if (b) Intro.open({ which: b.dataset.intro || 'dose' }); });
  };
})(typeof window !== 'undefined' ? window : globalThis);
