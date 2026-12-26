/* pages.js — 배우기 화면: 방사선 바로 알기 / 바람과 대피 / 전화 연습 / 퀴즈 / 내 기록 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s), body = h => { $('body').innerHTML = h; };
  const link = s => App.cite(s);
  const Pages = window.Pages = {};
  let ro = null;
  /** 캔버스를 화면 크기에 맞춰 다시 그린다 */
  function fit(cv, ratio, draw) { if (ro) ro.disconnect(); const go = () => { const w = cv.clientWidth; if (!w) return; const h = Math.round(w * (w < 480 ? Math.max(ratio, .8) : ratio)), d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.height = h + 'px'; } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); draw(g, w, h); }; ro = new ResizeObserver(go); ro.observe(cv); return go; }
  const FONT = '"Noto Sans KR",sans-serif', txt = (g, t, x, y, size, color, align, w) => { g.font = `${w || 700} ${size}px ${FONT}`; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillStyle = color || '#fff'; g.fillText(t, x, y); };

  /** 실제 상황에서 안내가 오는 곳(data/actions.json의 notice) */
  Pages.notice = () => { const n = App.data.actions.notice; return `<ul class="facts">${n.list.map(([who, how]) => `<li><b>${esc(who)}</b> ${esc(how)}</li>`).join('')}</ul><p>${esc(n.guide)} ${esc(n.white)}한다. ${esc(n.medicine)}</p><p class="cite">출처: ${link(App.data.actions.sources[n.source])}</p>`; };

  /* ── ② 방사선 바로 알기 ── */
  Pages.learn = () => {
    const D = App.data.doses, A = App.data.actions.actions, S = App.data.scenario.stages, LO = -5, HI = 4, pos = v => Math.max(0, (Math.log10(v) - LO) / (HI - LO)) * 100;
    const mine = Object.entries(App.state.stages).map(([id, r]) => ({ name: S[id].name + '에서 받은 선량', mSv: r.dose / 1000, me: true })).filter(r => r.mSv > 0);
    // 값이 같은 항목은 한 줄로 모은다
    const rows = []; for (const d of D.items.concat(mine).sort((a, b) => a.mSv - b.mSv)) { const r = rows[rows.length - 1]; if (r && !d.me && !r.me && r.mSv === d.mSv) r.list.push(d); else rows.push({ mSv: d.mSv, me: d.me, gy: d.unit === 'Gy', list: [d] }); }
    const value = r => r.gy ? `약 ${r.mSv / 1000} Gy` : r.mSv >= 1e-5 ? Dose.neat(r.mSv) : '0.01 µSv 미만', same = r => r.gy || r.list.some(d => /^흉부 X선/.test(d.name)) ? '' : Dose.xray(r.mSv * 1000);
    const axis = `<div class="axis" aria-hidden="true">${['0.01 µSv', '0.1 µSv', '1 µSv', '10 µSv', '0.1 mSv', '1 mSv', '10 mSv', '100 mSv', '1 Sv', '10 Sv'].map((t, i) => `<span style="left:${i * 100 / 9}%">${t}</span>`).join('')}</div>`;
    body(`<section><h1>방사선 바로 알기</h1><p>방사선이 "있다, 없다"보다 중요한 것은 얼마나 받느냐다. 흉부 X선 1회(0.1 mSv)와 암 위험 증가가 통계로 확인되는 최저 수준(100 mSv)은 1,000배 차이가 난다.${mine.length ? '' : ' 상황 훈련을 하면 내가 받은 가상 선량도 이 그래프에 함께 나온다.'}</p>
      <p class="terms">${['sv', 'gy', 'background'].map(k => App.term(k)).join('')}</p>${axis}
      <ul class="log">${rows.map(r => { const p = pos(r.mSv); return `<li class="${r.me ? 'me' : ''}"><div>${r.list.map(d => `<p>${esc(d.name)}<small>${d.me ? '게임용 가상 값' : `${esc(D.sources[d.source].short)}${d.check ? ` · 공개 자료: ${esc(d.check)}` : ''}`}</small></p>`).join('')}</div><div class="track"><i style="left:${p}%"></i><span class="${p > 50 ? 'in' : ''}" style="left:${p}%"><b>${value(r)}</b>${same(r) ? ` <small>${same(r)}</small>` : ''}</span></div></li>`; }).join('')}</ul>${axis}
      <p class="src">로그 눈금이다. 세로선 한 칸을 오른쪽으로 갈 때마다 선량이 10배가 된다. 흉부 X선 1회는 0.1 mSv로 놓고 환산했다. 자료마다 검사 방법과 기준이 달라 값이 조금씩 다르므로, 강의자료 값 옆에 누구나 열어 볼 수 있는 공개 자료의 값(mSv)을 함께 적었다. 맨 아래 두 줄은 한꺼번에 많이 받았을 때 바로 나타나는 급성 영향이라 Gy로 적었다. 출처: ${Object.values(D.sources).map(link).join(', ')}</p></section>
    <section><h2>암 위험은 얼마나 늘어날까</h2><p>한국인이 기대수명까지 살 때 암에 걸릴 확률은 남자 ${D.risk.life.men}%, 여자 ${D.risk.life.women}%다. 여기에 방사선 때문에 더해지는 몫을 대략 추정하면 아래와 같다.</p><p class="terms">${App.term('lnt')}</p><div class="wide"><table class="tbl"><thead><tr><th>받은 양</th><th>더해지는 암 위험(대략적인 추정)</th></tr></thead><tbody>${[['흉부 X선 1회', .1], ['일반인 연간 한도', 1], ['흉부 CT 1회', 6.6], ['암 위험 증가가 통계로 확인되는 최저 수준', 100]].map(([t, v]) => `<tr><td>${t} (${Dose.neat(v)})</td><td>${Dose.percent(Dose.risk(v * 1000, D.risk.perSv))}</td></tr>`).join('')}</tbody></table></div>${App.riskNote().replace('sub', 'src')}</section>

    <section><h2>시간, 거리, 차폐로 선량이 달라진다</h2><p>슬라이더를 움직여 보세요. 왼쪽 선원에서 1 m 떨어진 곳에 가림막 없이 60분 있을 때를 100으로 놓았다. 받는 양을 이렇게 줄이는 것이 ALARA 원칙이다.</p><p class="terms">${['alara', 'hvl', 'rate'].map(k => App.term(k)).join('')}</p>
      <div class="lab"><canvas id="cvT" aria-label="선원, 가림막, 사람의 위치와 선량 분포 그림"></canvas><div class="ctl">
        <label><span>시간 <output id="oT"></output></span><input type="range" id="rT" min="5" max="60" step="5" value="30"></label>
        <label><span>거리 <output id="oD"></output></span><input type="range" id="rD" min="1" max="10" step="0.5" value="3"></label>
        <label><span>차폐 <output id="oS"></output></span><input type="range" id="rS" min="0" max="6" step="1" value="1"></label>
        <div class="read"><strong id="oR"></strong><p id="oN"></p></div></div></div>
      <p class="eq" id="oE"></p><p class="src">점선원의 역제곱 법칙과 반가층(선량률을 절반으로 줄이는 두께)으로 계산한 상대값이다. 시간, 거리, 차폐의 관계는 원자력과AI입문 강의자료 7쪽과 38쪽에 있다. 가림막에서 튕겨 나오는 방사선은 넣지 않았다.</p></section>
    <section><h2>원자력발전소는 이렇게 생겼다</h2><p>훈련에 나오는 가상 발전소의 지도다. 전기를 만드는 원리는 물을 끓여 나온 증기로 터빈을 돌리는 것이고, 원자로는 물을 끓일 열을 내는 곳이다. 상황 훈련의 '평상시 견학'에서 직접 걸어 볼 수 있다.</p>
      <div class="plant"><canvas id="cvP" width="1360" height="1200" aria-label="가상 발전소 지도: 바다 쪽에 터빈건물, 그 남쪽에 격납건물을 감싼 보조건물, 두 호기 사이에 복합건물이 있다"></canvas><ul class="facts">${App.data.site.guide.map(g => `<li><b>${esc(g.name)}</b> ${esc(g.text)}${g.more ? ' ' + esc(g.more) : ''}<small>${esc(g.source)}</small></li>`).join('')}</ul></div>
      <p class="src">공개된 APR1400 자료의 배치를 단순하게 만든 가상 부지이며 특정 발전소의 도면이 아니다. ${esc(S.tour.live.text)} <a href="${esc(S.tour.live.url)}" target="_blank" rel="noopener">${esc(S.tour.live.name)}</a></p></section>
    <section><h2>비상 단계마다 할 일이 다르다</h2><div class="three">${Game.SCORED.map(id => `<div><h3 class="c-${id}">${S[id].name}</h3><p>${esc(A[id].range)}</p><p class="act">${esc(A[id].text)}</p></div>`).join('')}</div><p class="src">출처: ${link(App.data.actions.sources.dobong)}</p></section>
    <section><h2>실제 상황에서는 여기에서 안내가 온다</h2>${Pages.notice()}<div class="row"><a class="main" href="#wind">바람과 대피로 계속</a></div></section>`);
    Game.siteMap($('cvP'));

    const draw = fit($('cvT'), .56, (g, W, H) => {
      const t = +$('rT').value, d = +$('rD').value, n = +$('rS').value, m = (W - 90) / 10.6, sx = 44, sy = H * .56, wall = sx + m * .62, q = document.createElement('canvas'), Q = 110, P = Math.round(Q * H / W); q.width = Q; q.height = P; const c = q.getContext('2d'), im = c.createImageData(Q, P);
      for (let j = 0; j < P; j++) for (let i = 0; i < Q; i++) { const x = i / Q * W, y = j / P * H, r = Math.hypot(x - sx, y - sy) / m, v = Dose.inverseSquare(100, r) * (x > wall ? Dose.halfLayers(n) : 1), k = Dose.norm(v, [.05, 100]); im.data.set([...Dose.ramp(k), 60 + k * 175], (j * Q + i) * 4); }
      c.putImageData(im, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let i = 1; i <= 10; i++) { g.beginPath(); g.moveTo(sx + i * m, H - 30); g.lineTo(sx + i * m, H - 22); g.stroke(); if (W > 480 || i % 2) txt(g, i + ' m', sx + i * m, H - 11, 13, '#fff', 'center', 500); }
      for (let i = 0; i < n; i++) { const w = Math.min(9, m * .13); g.fillStyle = i % 2 ? '#8d9695' : '#aab3b1'; g.fillRect(wall + i * (w + 1.5), H * .12, w, H * .74); } if (n) txt(g, `반가층 ${n}겹`, wall - 4, H * .07, 14, '#fff', 'left');
      g.fillStyle = '#ffd02e'; g.beginPath(); g.arc(sx, sy, 24, 0, 7); g.fill(); drawIcon(g, 'trefoil', sx - 19, sy - 19, 38, '#17140a');
      const px = Math.min(W - 26, sx + d * m), b = sy - 66; g.setLineDash([6, 5]); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx + 26, sy); g.lineTo(px - 16, sy); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#fff'; g.strokeStyle = '#10181d'; g.lineWidth = 3; for (const f of ['stroke', 'fill']) { g.beginPath(); g.arc(px, b + 18, 11, 0, 7); g[f](); g.beginPath(); g.roundRect(px - 13, b + 32, 26, 40, 9); g[f](); g.beginPath(); g.roundRect(px - 11, b + 68, 9, 42, 4); g.roundRect(px + 2, b + 68, 9, 42, 4); g[f](); }
      const a = -Math.PI / 2, cy = b - 18; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(px, cy, 14, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.beginPath(); g.arc(px, cy, 14, a, a + t / 60 * Math.PI * 2); g.stroke();
      const R = t / 60 / (d * d) * Dose.halfLayers(n) * 100; $('oT').textContent = t + '분'; $('oD').textContent = d + ' m'; $('oS').textContent = n ? `반가층 ${n}겹` : '없음'; $('oR').textContent = R >= 10 ? R.toFixed(0) : R >= 1 ? R.toFixed(1) : R.toFixed(2); $('oN').textContent = '기준을 100으로 놓은 상대 선량';
      $('oE').textContent = `100 × (${t} ÷ 60) × (1 ÷ ${d}²) × (1/2)${['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'][n]} = ${$('oR').textContent}`;
    }); for (const i of ['rT', 'rD', 'rS']) $(i).oninput = draw; draw();
  };

  /* ── ③ 바람과 대피 ── */
  const W8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  Pages.wind = () => {
    const o = { from: 315, u: 3, cls: 'D', hx: 2.6, hy: 1.9 }, SPAN = 10; // 지도 가로 10 km
    const REF = Plume.peak({ Q: 1, u: 1, H: 50, cls: 'D' }, 5000).c, NOTE = { A: '햇볕이 강하고 바람이 약한 낮', B: '햇볕이 보통인 낮', C: '햇볕이 약한 낮', D: '흐리거나 바람이 강한 날', E: '바람이 조금 있는 맑은 밤', F: '바람이 약한 맑은 밤' };
    body(`<section><h1>바람과 대피</h1><p>연기는 원 모양으로 고르게 퍼지지 않는다. 바람이 불어 가는 쪽으로 길게 늘어난다. 바람을 바꾸고, 집을 끌어서 옮겨 보세요.</p><p class="terms">${['plume', 'stability'].map(k => App.term(k)).join('')}</p>
      <div class="lab"><canvas id="cvW" aria-label="바람에 따라 퍼지는 연기의 상대 농도 그림"></canvas><div class="ctl">
        <label><span>풍향 <output id="oF"></output></span><input type="range" id="rF" min="0" max="355" step="5" value="${o.from}"></label>
        <label><span>풍속 <output id="oU"></output></span><input type="range" id="rU" min="1" max="10" step="0.5" value="${o.u}"></label>
        <div><label id="lC"><span>대기안정도 <output id="oC"></output></span></label><div class="seg" role="group" aria-labelledby="lC" id="seg">${'ABCDEF'.split('').map(c => `<button data-c="${c}">${c}</button>`).join('')}</div></div>
        <div class="read"><strong id="oH"></strong><p>우리 집의 상대 농도. 풍속 1 m/s, 안정도 D일 때 가장 진한 곳을 100으로 놓았다.</p></div></div></div>
      <p class="src">높이 50 m에서 나온 연기가 바람을 타고 퍼질 때 땅 가까이의 진하기를 가우시안 플룸 모델로 계산해 색으로 나타냈다. 지형, 건물, 비는 넣지 않은 교육용 상대값이며 실제 지도나 예측이 아니다.</p>${App.quote('wind')}</section>
    <section><h2>세 가지를 바꿔 보면 보이는 것</h2><div class="three"><div><h3>풍향</h3><p>같은 거리라도 바람이 불어 가는 쪽은 진하고, 옆이나 반대쪽은 옅다. 그래서 대피 방향은 거리만으로 정하지 않는다.</p></div><div><h3>풍속</h3><p>바람이 2배 빨라지면 같은 자리의 농도는 절반이 된다. 대신 연기가 더 빨리 도착한다.</p></div><div><h3>대기안정도</h3><p>A에 가까울수록 위아래로 잘 섞여 넓게 퍼지고, F에 가까울수록 좁고 길게 뻗는다.</p></div></div>
      <div class="row"><a class="main" href="#phone">전화 연습으로 계속</a></div></section>`);
    const cv = $('cvW'); let geo = null;
    const conc = (x, y) => { const w = Plume.toWind(x * 1000, y * 1000, o.from + 90); return Plume.conc({ Q: 1, u: o.u, H: 50, cls: o.cls }, w.x, w.y) / REF * 100; };
    const draw = fit(cv, .74, (g, W, H) => {
      const k = W / SPAN, cx = W * .42, cy = H * .47; geo = { k, cx, cy, W, H }; const Q = 170, P = Math.round(Q * H / W), q = document.createElement('canvas'); q.width = Q; q.height = P; const c = q.getContext('2d'), im = c.createImageData(Q, P);
      for (let j = 0; j < P; j++) for (let i = 0; i < Q; i++) { const v = Dose.norm(conc(((i + .5) / Q * W - cx) / k, ((j + .5) / P * H - cy) / k), [.05, 100]); im.data.set([...Dose.ramp(v), Math.min(225, v * 640)], (j * Q + i) * 4); } c.putImageData(im, 0, 0);
      g.fillStyle = '#19252b'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(190,215,225,.2)'; g.lineWidth = 1; for (const r of [1, 2, 3, 4]) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); } g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, W, H);
      for (const r of W < 480 ? [2, 3, 4] : [1, 2, 3, 4]) txt(g, r + ' km', cx - r * k * .707, cy + r * k * .707, 13, 'rgba(230,240,244,.75)', 'center', 500);
      g.fillStyle = '#d4d8d6'; g.strokeStyle = '#10181d'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 17, cy + 13); g.lineTo(cx - 17, cy - 3); g.arc(cx, cy - 3, 17, Math.PI, 0); g.lineTo(cx + 17, cy + 13); g.closePath(); g.fill(); g.stroke(); drawIcon(g, 'trefoil', cx - 9, cy - 12, 18, '#17191a'); txt(g, '가상 발전소', cx, cy + 27, 14);
      const hx = cx + o.hx * k, hy = cy + o.hy * k; g.fillStyle = '#ff6a35'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx - 17, hy - 1); g.lineTo(hx, hy - 17); g.lineTo(hx + 17, hy - 1); g.lineTo(hx + 12, hy - 1); g.lineTo(hx + 12, hy + 14); g.lineTo(hx - 12, hy + 14); g.lineTo(hx - 12, hy - 1); g.closePath(); g.fill(); g.stroke(); txt(g, '우리 집', hx, hy + 28, 14);
      const a = o.from * Math.PI / 180, wx = W - 54, wy = 56; g.fillStyle = 'rgba(8,14,18,.82)'; g.beginPath(); g.arc(wx, wy, 38, 0, 7); g.fill(); g.save(); g.translate(wx, wy); g.rotate(a + Math.PI); drawIcon(g, 'arrow', -17, -17, 34, '#fff'); g.restore(); txt(g, '북', wx, wy - 46 + 0, 13, '#fff', 'center', 700);
      const v = conc(o.hx, o.hy); $('oH').textContent = v < .01 ? '0.01 미만' : v < 1 ? v.toFixed(2) : v.toFixed(1); $('oF').textContent = `${W8[Math.round(o.from / 45) % 8]}풍 (${o.from}°)`; $('oU').textContent = o.u + ' m/s'; $('oC').textContent = NOTE[o.cls]; $('seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === o.cls));
    });
    $('rF').oninput = e => { o.from = +e.target.value; draw(); }; $('rU').oninput = e => { o.u = +e.target.value; draw(); }; $('seg').onclick = e => { if (e.target.dataset.c) { o.cls = e.target.dataset.c; draw(); } };
    const move = e => { const r = cv.getBoundingClientRect(); o.hx = (Math.max(22, Math.min(geo.W - 22, e.clientX - r.left)) - geo.cx) / geo.k; o.hy = (Math.max(22, Math.min(geo.H - 36, e.clientY - r.top)) - geo.cy) / geo.k; draw(); }; let drag = false;
    cv.onpointerdown = e => { drag = true; cv.setPointerCapture(e.pointerId); move(e); }; cv.onpointermove = e => { if (drag) move(e); }; cv.onpointerup = cv.onpointercancel = () => { drag = false; }; draw();
  };

  /* ── 전화 연습: 훈련을 하지 않아도 가족의 전화 카드만 모아 풀 수 있다 ── */
  Pages.phone = () => {
    const all = Cards.all(); let n = 0, right = 0;
    body(`<section><h1>전화 연습</h1><p>원전 근처 마을에 사는 가족이 전화로 묻는다. 비상 단계에 맞는 답을 고르면 공식 행동요령이 함께 나온다. 전화 상황은 지어낸 이야기이고, 행동요령은 지자체의 공식 문구다.</p><div class="phone" id="ph"></div></section>`);
    const ask = () => {
      const c = all[n]; $('ph').innerHTML = `<p class="step">${n + 1} / ${all.length} <b class="c-${c.stage}">${esc(c.name)}</b></p><div class="glass" id="phC"></div>`;
      Cards.show($('phC'), c.card, { next: n + 1 < all.length ? '다음 전화 받기' : '결과 보기', answered: ok => { if (ok) right++; }, done: () => { n++; n < all.length ? ask() : end(); if (n < all.length) $('phC').scrollIntoView({ block: 'nearest' }); } });
    };
    const end = () => { App.state.phone = right; App.save(); $('ph').innerHTML = `<p class="big" role="status">${right} / ${all.length}</p><p>전화 ${all.length}통 중 ${right}통을 행동요령에 맞게 답했다.</p><h2 style="margin-top:28px">실제 상황에서는 여기에서 안내가 온다</h2>${Pages.notice()}<div class="row"><a class="main" href="#quiz">퀴즈로 계속</a><button class="pill" id="phA">다시 풀기</button></div>`; $('phA').onclick = Pages.phone; };
    ask();
  };

  /* ── ④ 퀴즈와 설문 ── */
  Pages.likert = (d, id) => `<div class="likert" id="lk-${id}">${d.items.map((t, i) => `<fieldset><legend>${i + 1}. ${esc(t)}</legend><div class="pts">${d.scale.map((s, k) => `<label><input type="radio" name="${id}${i}" value="${k + 1}">${esc(s)}</label>`).join('')}</div></fieldset>`).join('')}</div>`;
  Pages.readLikert = (d, id) => { const v = d.items.map((_, i) => { const e = document.querySelector(`input[name="${id}${i}"]:checked`); return e ? +e.value : 0; }); return v.includes(0) ? null : v; };
  Pages.quiz = () => {
    const Q = App.data.quiz.quiz, sv = App.data.quiz.survey; let n = 0, right = 0;
    body(`<section><h1>퀴즈 5문제</h1><p>훈련과 배우기 화면에서 본 내용이다. 고르면 바로 풀이가 나온다.</p>${Q.map((q, i) => `<div class="q" data-q="${i}"><h3>${i + 1}. ${esc(q.q)}</h3><div class="opts">${q.options.map((t, k) => `<button data-k="${k}">${esc(t)}</button>`).join('')}</div><div class="ex"></div></div>`).join('')}<div id="score" role="status"></div></section>
      <section><h2>마친 뒤 설문</h2><p>${App.state.pre ? `시작할 때와 같은 ${sv.items.length}문항이다. 답하면 전후 변화를 볼 수 있다.` : '시작 전 설문을 건너뛰어 전후 비교는 나오지 않지만, 답은 기록된다.'}</p><div style="max-width:800px">${Pages.likert(sv, 'post')}<div class="row"><button class="main" id="pOk">답하고 내 기록 보기</button>${sv.postUrl ? `<a class="pill" href="${esc(sv.postUrl)}" target="_blank" rel="noopener">구글 폼으로 답하기</a>` : ''}</div><p class="src" id="pErr" role="alert"></p></div></section>`);
    document.querySelectorAll('.q').forEach(el => { const q = Q[+el.dataset.q], bs = [...el.querySelectorAll('button')]; bs.forEach((b, k) => b.onclick = () => { bs.forEach((x, j) => { x.disabled = true; if (j === q.answer) { x.className = 'ok'; x.insertAdjacentHTML('afterbegin', icon('check')); } else if (j === k) { x.className = 'no'; x.insertAdjacentHTML('afterbegin', icon('close')); } }); el.querySelector('.ex').innerHTML = `<div class="why" style="border:0"><b>${k === q.answer ? '맞았다.' : '아쉽다.'}</b> ${esc(q.why)}</div>${q.action ? App.quote(q.action) : ''}`; n++; if (k === q.answer) right++; if (n === Q.length) { App.state.quiz = right; App.save(); $('score').innerHTML = `<p class="big">${right} / ${Q.length}</p><p>아래 설문까지 마치면 기록이 완성된다.</p>`; } }); });
    $('pOk').onclick = () => { const v = Pages.readLikert(sv, 'post'); if (!v) { $('pErr').textContent = '아직 고르지 않은 문항이 있습니다.'; return; } App.state.post = v; App.save(); App.go('record'); };
  };

  /* ── 내 기록 ── */
  Pages.record = () => {
    const st = App.state, S = App.data.scenario.stages, sv = App.data.quiz.survey, cards = Cards.all().length, any = Object.keys(st.stages).length || st.quiz !== null || st.phone !== null || st.pre || st.post, row = (c, t, v) => `<div class="${c}"><span>${t}</span><i style="width:${v / 5 * 100}%"></i><b>${v}</b></div>`;
    body(`<section><h1>내 기록</h1>${any ? `<p>이 기기에만 저장된다. 이름 같은 개인정보는 묻지도 저장하지도 않는다.</p><div class="wide"><table class="tbl"><thead><tr><th>단계</th><th>별</th><th>받은 선량(가상)</th><th>흉부 X선으로</th><th>전화 답변</th></tr></thead><tbody>${Game.ORDER.map(id => { const r = st.stages[id]; return `<tr><td>${S[id].name}</td><td>${!r ? '아직' : id === 'tour' ? '둘러봄' : Game.stars(r.stars)}</td><td>${r ? Dose.text(r.dose) : '-'}</td><td>${r ? Dose.xray(r.dose).replace('흉부 X선 ', '') : '-'}</td><td>${r && r.cards ? r.right + '/' + r.cards : '-'}</td></tr>`; }).join('')}<tr><td>전화 연습</td><td colspan="4">${st.phone === null ? '아직' : st.phone + ' / ' + cards}</td></tr><tr><td>퀴즈</td><td colspan="4">${st.quiz === null ? '아직' : st.quiz + ' / 5'}</td></tr></tbody></table></div>` : '<p>아직 기록이 없다. 상황 훈련부터 시작해 보세요.</p>'}<div class="row"><a class="main" href="#home">${any ? '상황 훈련으로' : '훈련 시작'}</a>${any ? '<button class="pill" id="rCopy">결과 글로 복사</button><button class="pill" id="rReset">기록 지우기</button>' : ''}</div><p class="src" id="rMsg" role="status"></p></section>
      ${st.pre || st.post ? `<section><h2>설문 응답</h2><p>${st.pre && st.post ? '1은 전혀 아니다, 5는 매우 그렇다.' : '전후 설문을 모두 마치면 변화를 비교할 수 있다. 1은 전혀 아니다, 5는 매우 그렇다.'}</p><div class="pp">${sv.items.map((t, i) => `<div style="display:block;margin:0"><p style="font-size:16px">${esc(t)}</p>${st.pre && st.pre[i] ? row('be', '전', st.pre[i]) : ''}${st.post && st.post[i] ? row('af', '후', st.post[i]) : ''}</div>`).join('')}</div></section>` : ''}`);
    if (!any) return; let sure = false;
    $('rCopy').onclick = async () => { const t = ['방사선 비상 대피 훈련 결과', ...Game.SCORED.map(id => { const r = st.stages[id]; return `${S[id].name}: ${r ? `별 ${r.stars}/3, 가상 선량 ${Dose.text(r.dose)}(${Dose.xray(r.dose)}), 전화 ${r.right}/${r.cards}` : '하지 않음'}`; }), `평상시 견학: ${st.stages.tour ? '함' : '하지 않음'}`, `전화 연습: ${st.phone === null ? '하지 않음' : st.phone + '/' + cards}`, `퀴즈: ${st.quiz === null ? '하지 않음' : st.quiz + '/5'}`, `사전 설문: ${st.pre ? st.pre.join(' ') : '없음'}`, `사후 설문: ${st.post ? st.post.join(' ') : '없음'}`].join('\n'); try { await navigator.clipboard.writeText(t); $('rMsg').textContent = '복사했습니다.'; } catch (e) { $('rMsg').style.whiteSpace = 'pre-line'; $('rMsg').textContent = '복사가 막혀 있어 글로 보여 드립니다.\n' + t; } };
    $('rReset').onclick = () => { if (!sure) { sure = true; $('rReset').textContent = '한 번 더 누르면 지웁니다'; return; } App.reset(); Pages.record(); };
  };
})();
