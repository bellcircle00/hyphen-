/* learn.js — '방사선 바로 알기' 화면. 주소 뒤의 이름(#learn-dose 등)에 따라 일곱 갈래 중 하나를 보여 준다.
   글과 숫자는 data/learn.json, 선량 비교는 data/doses.json, 행동요령은 data/actions.json에서 읽는다.
   그림 도구(fit, txt, area, person)는 게임의 결과·오염검사 화면과 다른 배우기 화면도 함께 쓴다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s), Learn = window.Learn = {}, FONT = '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif';
  const still = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => still.matches || !!App.state.calm; // 움직임을 줄이는 설정이면 그림을 멈춰 둔다

  /* ── 그림 도구 ── */
  /** 캔버스를 화면 크기에 맞춰 다시 그린다. draw(g, 너비, 높이)를 받고, 다시 그리는 함수를 돌려준다 */
  const fit = Learn.fit = (cv, ratio, draw) => {
    const go = () => { const w = cv.clientWidth; if (!w) return; const h = Math.round(w * (w < 480 ? Math.max(ratio, Math.min(.8, ratio * 1.45)) : ratio)), d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.height = h + 'px'; } const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); draw(g, w, h); };
    if (cv.ro) cv.ro.disconnect(); cv.ro = new ResizeObserver(go); cv.ro.observe(cv); return go;
  };
  const txt = Learn.txt = (g, t, x, y, size, color, align, w) => { g.font = `${w || 700} ${size}px ${FONT}`; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillStyle = color || '#fff'; g.fillText(t, x, y); };
  /** 눈금 간격: 1, 2, 5의 10배수 */
  const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(v))), k = v / p; return (k <= 1 ? 1 : k <= 2 ? 2 : k <= 5 ? 5 : 10) * p; };
  /** 시간에 따른 선량률 그래프. points는 [시간, 선량률]의 목록이고, 색칠한 넓이가 받은 양이다. 손가락이나 마우스를 대면 그 순간의 값이 나온다 */
  Learn.area = (cv, points, unit) => {
    if (points.length < 2) return; let at = null; const t1 = points[points.length - 1][0], max = Math.max(...points.map(p => p[1])), step = nice(max / 3), top = Math.ceil(max / step) * step, ts = nice(t1 / 4), L = 58, B = 30, T = 32, R = 16;
    const draw = fit(cv, .42, (g, W, H) => {
      const X = t => L + t / t1 * (W - L - R), Y = v => H - B - v / top * (H - B - T); g.clearRect(0, 0, W, H); g.lineWidth = 1;
      for (let v = 0; v <= top + 1e-9; v += step) { g.strokeStyle = v ? 'rgba(200,220,228,.16)' : 'rgba(200,220,228,.5)'; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); txt(g, v.toLocaleString('en-US', { maximumSignificantDigits: 3 }), L - 8, Y(v), 13, '#cfd9dd', 'right', 500); }
      for (let t = 0; t <= t1 + 1e-9; t += ts) if (X(t) < W - 34 || t + ts > t1) txt(g, Number(t.toPrecision(3)) + unit, Math.min(W - R - 8, X(t)), H - B + 15, 13, '#cfd9dd', 'center', 500);
      txt(g, 'µSv/h', L - 8, 9, 13, '#cfd9dd', 'right', 500);
      g.beginPath(); g.moveTo(X(points[0][0]), Y(0)); points.forEach(p => g.lineTo(X(p[0]), Y(p[1]))); g.lineTo(X(t1), Y(0)); g.closePath(); g.fillStyle = 'rgba(255,106,53,.3)'; g.fill();
      g.beginPath(); points.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.strokeStyle = '#ff6a35'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
      const hi = points.reduce((a, p) => p[1] > a[1] ? p : a), q = at === null ? hi : points.reduce((a, p) => Math.abs(X(p[0]) - at) < Math.abs(X(a[0]) - at) ? p : a), x = X(q[0]), y = Y(q[1]);
      if (at !== null) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke(); }
      g.fillStyle = '#fff'; g.strokeStyle = '#10181d'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
      const s = `${at === null ? '가장 높을 때 ' : Number(q[0].toPrecision(3)) + unit + ' · '}${Dose.num(q[1])} µSv/h`, w = (g.font = `700 14px ${FONT}`, g.measureText(s).width), sx = Math.max(L + w / 2 + 4, Math.min(W - R - w / 2 - 4, x)); g.fillStyle = 'rgba(13,22,28,.86)'; g.fillRect(sx - w / 2 - 5, Math.max(2, y - 28), w + 10, 20); txt(g, s, sx, Math.max(12, y - 18), 14, '#fff');
    });
    cv.onpointermove = e => { at = e.clientX - cv.getBoundingClientRect().left; draw(); }; cv.onpointerleave = () => { at = null; draw(); }; draw();
  };
  /** 피폭과 오염을 견주는 사람 그림. kind: beam 방사선만 받음, skin 옷에 묻음, in 몸 안에 들어감, clean 벗고 씻은 뒤, scan 재는 중, wash 씻는 중 */
  const NAME = { beam: '가려 둔 방사성물질에서 나온 방사선이 몸을 지나가는 그림. 묻은 것은 없음', skin: '방사성물질이 옷과 피부에 묻은 그림', in: '방사성물질이 숨과 음식으로 몸 안에 들어간 그림', clean: '겉옷을 벗고 씻어 묻은 것이 없는 그림', scan: '오염검사기로 소매를 훑는 그림', wash: '겉옷을 봉투에 넣고 씻는 그림' };
  Learn.person = kind => {
    const dots = L => L.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#ffd02e" stroke="#17140a" stroke-width="1.5"/>`).join(''), wear = kind !== 'clean' && kind !== 'wash', coat = wear ? '#4d7f9c' : '#e9e4da';
    const man = `<g stroke="#0d161b" stroke-width="2"><circle cx="110" cy="42" r="21" fill="#e6c3a1"/><rect x="96" y="150" width="13" height="78" rx="6" fill="#39454c"/><rect x="112" y="150" width="13" height="78" rx="6" fill="#39454c"/><rect x="66" y="74" width="17" height="82" rx="8" fill="${coat}" transform="rotate(9 74 74)"/><rect x="137" y="74" width="17" height="82" rx="8" fill="${coat}" transform="rotate(-9 146 74)"/><rect x="82" y="68" width="56" height="92" rx="13" fill="${coat}"/></g><rect x="117" y="86" width="13" height="19" rx="2" fill="#17191a" stroke="#fff" stroke-width="1.2"/>`;
    const rays = [96, 120, 144].map(y => `<path d="M34 ${y}H206" stroke="#ffb59a" stroke-width="2.5" stroke-dasharray="9 7" class="ray"/><path d="M206 ${y - 5}l10 5-10 5z" fill="#ffb59a"/>`).join(''), P = {
      beam: `<rect x="4" y="82" width="32" height="76" rx="4" fill="#59656b" stroke="#c9d4d8" stroke-width="2"/><circle cx="20" cy="120" r="7" fill="#ffd02e"/>${man}${rays}`,
      skin: man + dots([[74, 98], [70, 128], [92, 84], [100, 140], [128, 128], [146, 108], [152, 138], [97, 50], [104, 188], [119, 206]]),
      in: `${man}<path d="M110 60v22M110 82c-14 2-19 14-18 28 9 3 15-2 16-12M110 82c14 2 19 14 18 28-9 3-15-2-16-12M112 112c10 4 9 18-3 19" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>${dots([[97, 98], [123, 100], [108, 74], [104, 128], [114, 124]])}`,
      clean: `${man}<path d="M176 190q18-10 36 0l5 38h-46z" fill="rgba(210,230,238,.28)" stroke="#dbe7ec" stroke-width="2"/><path d="M186 190q8-12 16 0" fill="none" stroke="#dbe7ec" stroke-width="2"/>${dots([[185, 212], [196, 219], [204, 208]])}`,
      scan: `${man}<g><rect x="14" y="104" width="34" height="21" rx="4" fill="#e9e4da" stroke="#0d161b" stroke-width="2"/><rect x="46" y="110" width="16" height="9" rx="2" fill="#17191a" stroke="#fff"/></g>`,
      wash: `${man}<rect x="86" y="2" width="48" height="9" rx="4" fill="#c9d4d8"/>${[90, 102, 114, 126].map((x, i) => `<path d="M${x} 18v${i % 2 ? 150 : 128}" stroke="#7fd0f2" stroke-width="2.5" stroke-dasharray="7 9" class="ray v"/>`).join('')}<path d="M176 190q18-10 36 0l5 38h-46z" fill="rgba(210,230,238,.28)" stroke="#dbe7ec" stroke-width="2"/>${dots([[185, 212], [196, 219], [204, 208]])}` };
    return `<svg class="person" viewBox="0 0 222 236" role="img" aria-label="${NAME[kind]}">${P[kind]}</svg>`;
  };

  /* ── 글 도구 ── */
  const D = () => App.data.learn;
  /** 출처 줄. list는 data/sources.json의 id */
  const src = (list, more) => `<p class="src">${more ? esc(more) + ' ' : ''}출처: ${App.cites(list)}</p>`;
  /** 접어 두는 깊은 내용. 글(deep)과 그 뒤에 붙일 것(표, 출처)을 받는다 */
  const deep = (list, more) => App.deep([].concat(list || []).map(t => `<p>${esc(t)}</p>`).join('') + (more || ''));
  const facts = L => `<ul class="facts">${L.map(([b, t]) => `<li><b>${esc(b)}</b> ${esc(t)}</li>`).join('')}</ul>`;
  const terms = L => `<p class="terms">${L.map(k => App.term(k)).join('')}</p>`;
  /** 누르면 하나만 켜지는 단추 묶음 */
  const seg = (id, names, label) => `<div class="seg pick" id="${id}" role="group" aria-label="${label}">${names.map((n, i) => `<button type="button" data-i="${i}" aria-pressed="${!i}">${esc(n)}</button>`).join('')}</div>`;
  const pick = (id, f) => { const b = $(id); b.onclick = e => { const x = e.target.closest('button'); if (!x) return; b.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === x)); f(+x.dataset.i); }; f(0); };

  /* ── 화면 뼈대 ── */
  Learn.page = sub => {
    const T = D().tabs, i = Math.max(0, T.findIndex(t => t[0] === sub)), id = T[i][0], next = T[i + 1];
    $('body').innerHTML = `<section class="top"><h1>방사선 바로 알기</h1><p class="again"><button type="button" class="pill" data-intro="dose">${icon('badge')}${esc(App.data.intro.button)}</button><a class="pill" href="#learn-myth">오해 vs 사실 ${D().myth.list.length}가지</a></p><nav class="tabs" aria-label="방사선 바로 알기의 갈래">${T.map(([k, name], n) => `<a href="#learn-${k}"${n === i ? ' class="on" aria-current="page"' : ''}>${esc(name)}</a>`).join('')}</nav></section>${TAB[id].html()}
      <section><div class="row" style="margin-top:0">${next ? `<a class="main" href="#learn-${next[0]}">다음: ${esc(next[1])}</a>` : '<a class="main" href="#wind">다음: 바람과 대피</a>'}</div></section>`;
    if (TAB[id].run) TAB[id].run();
  };
  const TAB = {};

  /* ── ① 방사선이란 ── */
  TAB.basic = {
    html() {
      const w = D().words, r = D().rays, n = D().nature, top = Math.max(...n.list.map(x => x[1]));
      return `<section><h2>방사선, 방사능, 방사성물질</h2><p>${esc(w.lead)}</p>
        <div class="bulb"><svg viewBox="0 0 300 190" role="img" aria-label="전구 그림: 전구는 방사성물질, 빛은 방사선, 빛을 내는 능력은 방사능"><g stroke="#ffb59a" stroke-width="3" stroke-dasharray="10 7" class="ray">${[-62, -31, 0, 31, 62, 118, 180, 242].map(a => { const k = a * Math.PI / 180, x = Math.cos(k), y = Math.sin(k); return a === 118 ? '' : `<path d="M${150 + x * 52} ${82 + y * 52}L${150 + x * 96} ${82 + y * 80}"/>`; }).join('')}</g><circle cx="150" cy="82" r="42" fill="#ffd02e" stroke="#17140a" stroke-width="3"/><path d="M134 122h32v22a16 16 0 0 1-32 0z" fill="#8d9695" stroke="#17140a" stroke-width="3"/><g transform="translate(131 63) scale(1.6)" fill="#17140a"><path d="${ICONS.trefoil}"/></g></svg>
          <div class="three">${w.list.map(x => `<div><h3>${esc(x.name)}</h3><p class="act">${esc(x.like)}</p><p>${esc(x.text)}</p></div>`).join('')}</div></div>
        <p class="must">${esc(w.lid)}</p>${deep(w.deep)}${src(w.source)}</section>
      <section><h2>무엇으로 막을 수 있을까요?</h2><p>${esc(r.lead)}</p>${seg('wSeg', r.walls.map(x => x.name), '막는 물건')}<div class="lab"><canvas id="cvR" aria-label="종류별 방사선이 고른 물건에 막히는 그림"></canvas><div class="ctl"><div class="read" style="border:0"><p id="wT" role="status"></p></div></div></div><p class="src">${esc(r.note)}</p>${deep(r.deep)}${src(r.source)}</section>
      <section><h2>자연방사선은 어디에서 오나요?</h2><p>${esc(n.lead)}</p><div class="bars">${n.list.map(([name, v, t]) => `<div><p>${esc(name)}<small>${esc(t)}</small></p><div><i style="width:${v / top * 78}%"></i><b>${v} mSv</b></div></div>`).join('')}</div>${deep(n.deep, src(n.deepSource))}${src(n.source, '1년에 받는 양(세계 평균)이에요.')}
        <h2 style="margin-top:40px">자연방사선과 인공방사선</h2>${facts(n.facts)}${src(n.factSource)}</section>`;
    },
    run() {
      const cv = $('cvR'), r = D().rays; let wall = 0, t = 0, last = 0;
      // 갈래마다 알갱이 14개가 왼쪽에서 오른쪽으로 간다. 막히는 알갱이는 물건에 닿으면 사라진다
      const draw = fit(cv, .56, (g, W, H) => {
        const w = r.walls[wall], x0 = W < 480 ? 132 : 150, x1 = W - 14, mid = x0 + (x1 - x0) * .48, thick = [4, 9, 34, 54][wall] * Math.min(1, W / 600), lane = (H - 24) / 4; g.fillStyle = '#0f1417'; g.fillRect(0, 0, W, H);
        g.fillStyle = ['#f2efe8', '#b9c4c9', '#59656b', '#8d9695'][wall]; g.fillRect(mid, 12, thick, H - 24); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.strokeRect(mid + .5, 12.5, thick, H - 25);
        r.list.forEach((k, i) => {
          const y = 12 + lane * (i + .5), pass = w.stop[k.id]; txt(g, k.name, 12, y - 9, W < 480 ? 14 : 15, '#fff', 'left'); txt(g, k.what, 12, y + 10, 13, '#b3b1ac', 'left', 500); let through = 0;
          for (let j = 0; j < 14; j++) { const go = ((j * 7 + i * 3) % 14 + .5) / 14 < pass, u = ((j / 14 + t * .16) % 1), x = x0 + u * (x1 - x0), yy = y + Math.sin(j * 5.3) * lane * .24; if (go) through++; if (!go && x > mid + thick * (pass ? .5 : .08)) continue; g.fillStyle = '#ffb59a'; g.strokeStyle = '#ffb59a'; g.lineWidth = 2; if (k.id === 'g') { g.beginPath(); for (let q = 0; q < 17; q++) g.lineTo(x - 8 + q, yy + Math.sin(q * 1.1) * 4); g.stroke(); } else { g.beginPath(); g.arc(x, yy, k.id === 'a' ? 6 : k.id === 'n' ? 4.5 : 2.8, 0, 7); k.id === 'n' ? g.stroke() : g.fill(); } }
          txt(g, !through ? '막힘' : through === 14 ? '통과' : '줄어듦', x1 - 4, y - lane * .34, 13, '#fff', 'right');
        });
      });
      const loop = now => { if (!cv.isConnected) return; if (!calm()) { t += Math.min(.05, (now - last) / 1000); draw(); } last = now; requestAnimationFrame(loop); };
      pick('wSeg', i => { wall = i; $('wT').textContent = r.walls[i].text; draw(); }); requestAnimationFrame(loop);
    }
  };

  /* ── ② 양과 단위 ── */
  TAB.dose = {
    html() {
      const u = D().units, r = D().rate, c = D().compare, m = D().meters, S = App.data.scenario.stages, X = App.data.doses, LO = -5, HI = 3, pos = v => Math.max(0, Math.min(1, (Math.log10(v) - LO) / (HI - LO))) * 100;
      const mine = Object.entries(App.state.stages).map(([id, q]) => ({ name: S[id].name + '에서 받은 양', mSv: q.dose / 1000, me: true })).filter(q => q.mSv > 0);
      // Gy로 적는 급성 영향은 재는 양이 달라 이 그래프에 넣지 않고 '몸에 미치는 영향'에 따로 둔다. 값이 같은 항목은 한 줄로 모은다
      const rows = []; for (const d of X.items.filter(d => d.unit !== 'Gy').concat(mine).sort((a, b) => a.mSv - b.mSv)) { const q = rows[rows.length - 1]; if (q && !d.me && !q.me && q.mSv === d.mSv) q.list.push(d); else rows.push({ mSv: d.mSv, me: d.me, list: [d] }); }
      const value = q => q.mSv >= 1e-5 ? Dose.neat(q.mSv) : '0.01 µSv 미만', same = q => q.list.some(d => /^흉부 X선/.test(d.name)) ? '' : Dose.xray(q.mSv * 1000).replace('X선 1회의', 'X선의'), name = ['0.01 µSv', '0.1 µSv', '1 µSv', '10 µSv', '0.1 mSv', '1 mSv', '10 mSv', '100 mSv', '1 Sv'];
      const axis = `<div class="axis" aria-hidden="true">${name.map((t, i) => `<span style="left:${i * 100 / (HI - LO)}%">${t}</span>`).join('')}</div>`;
      return `<section><h2>단위 세 가지</h2><p>${esc(u.lead)}</p>${terms(['sv'])}<ol class="flow">${u.list.map(x => `<li><small>${esc(x.of)}</small><h3>${x.unit} <span>${esc(x.read)}</span></h3><p class="act">${esc(x.name)}</p><p>${esc(x.text)}</p></li>`).join('')}</ol>${deep(u.deep, terms(['bq', 'gy']))}${src(u.source)}</section>
      <section><h2>선량률과 선량은 달라요</h2><p>${esc(r.lead)}</p>${terms(['dose'])}
        <div class="lab"><canvas id="cvA" class="area" aria-label="시간에 따른 선량률 그래프. 색칠한 넓이가 받은 양"></canvas><div class="ctl">
          <label><span>바깥에 나가 있는 시간 <output id="aT"></output></span><input type="range" id="rAT" min="0" max="50" step="5" value="15"></label>
          <label><span>바깥의 선량률 <output id="aR"></output></span><input type="range" id="rAR" min="5" max="100" step="5" value="${r.high}"></label>
          <div class="read"><strong id="aS"></strong><p>1시간 동안 받은 양이에요.</p></div></div></div>
        <p class="must">${esc(r.how)}</p>${deep(r.deep, `<p class="eq" id="aE"></p><p>앞 10분은 평상시(${r.low} µSv/h), 그다음은 바깥에 있었다고 놓았어요. 나머지는 벽 뒤(${r.after} µSv/h)에 있었어요.</p>`)}${src(r.source, r.note)}</section>
      <section><h2>익숙한 양과 견주어 보기</h2><p>${esc(c.lead)}${mine.length ? '' : ' ' + esc(c.mine)}</p>
        ${terms(['background'])}<p class="act">${esc(c.axis)}</p>${axis}
        <ul class="log">${rows.map(q => { const p = pos(q.mSv), g = q.list.map(d => d.range).filter(Boolean), a = g.length ? pos(Math.min(...g.map(x => x[0]))) : 0, b = g.length ? pos(Math.max(...g.map(x => x[1]))) : 0, end = Math.max(p, b); return `<li class="${q.me ? 'me' : ''}"><div>${q.list.map(d => `<p>${esc(d.name)}<small>${d.me ? '게임용 가상 값' : esc(App.from(d.source))}</small></p>`).join('')}</div><div class="track">${g.length ? `<em style="left:${a}%;width:${b - a}%"></em>` : ''}<i style="left:${p}%"></i><span class="${end > 50 ? 'in' : ''}" style="left:${end > 50 ? (g.length ? a : p) : end}%"><b>${value(q)}</b>${same(q) ? ` <small>${same(q)}</small>` : ''}</span></div></li>`; }).join('')}</ul>${axis}
        <p class="must">${esc(D().line)}</p><p>${esc(c.vary)}</p>
        ${deep(c.deep, `<ul class="facts">${X.items.filter(d => d.unit !== 'Gy' && d.check).map(d => `<li><b>${esc(d.name)}</b> 다른 자료: ${esc(d.check)}</li>`).join('')}</ul>${src(X.checkSource, '다른 자료의 값')}`)}${src([...new Set(X.items.map(d => d.source))])}</section>
      <section><h2>무엇으로 재나요?</h2><p>${esc(m.lead)}</p><div class="three">${m.list.map(x => `<div><h3>${esc(x.name)}</h3><p class="act">${esc(x.ask)}</p><p>${esc(x.text)}</p><p class="cite">단위: ${esc(x.unit)}<br>게임에서: ${esc(x.game)}</p></div>`).join('')}</div>${src(m.source)}</section>`;
    },
    run() {
      const r = D().rate, go = () => {
        const T = +$('rAT').value, R = +$('rAR').value, P = [[0, r.low], [10, r.low]]; if (T) P.push([10, R], [10 + T, R]); P.push([10 + T, r.after], [60, r.after]);
        // 게임과 같은 방법: 짧은 시간(0.5분)마다 선량률 × 시간을 더한다
        let sum = 0; for (let m = 0; m < 60; m += .5) sum += Dose.dose(m < 10 ? r.low : m < 10 + T ? R : r.after, .5 / 60);
        $('aT').textContent = T + '분'; $('aR').textContent = R + ' µSv/h'; $('aS').textContent = Dose.text(sum); $('aE').textContent = `${r.low} × 10/60 + ${R} × ${T}/60 + ${r.after} × ${50 - T}/60 = ${Dose.text(sum)}`; Learn.area($('cvA'), P, '분');
      };
      $('rAT').oninput = $('rAR').oninput = go; go();
    }
  };

  /* ── ③ 몸에 미치는 영향 ── */
  TAB.body = {
    html() {
      const e = D().expose, d = D().decide, k = D().twoKinds, a = D().acute, r = D().risk, X = App.data.doses, R = X.risk, kind = q => `<h3>${esc(q.name)}<small>예: ${esc(q.eg)} · ${esc(q.term)}</small></h3>`;
      const plot = (path, mark, y) => `<svg class="plot" viewBox="0 0 260 150" role="img" aria-label="받은 양에 따른 ${y}의 개념 그림"><path d="M34 12V122H252" fill="none" stroke="#b3b1ac" stroke-width="1.5"/>${path}<text x="143" y="143" text-anchor="middle">받은 양 →</text><text x="14" y="68" text-anchor="middle" transform="rotate(-90 14 68)">${y} →</text>${mark}</svg>`;
      return `<section><h2>피폭과 오염은 달라요</h2><p>${esc(e.lead)}</p>${terms(['expose'])}${seg('eSeg', e.cases.map(c => c.name), '상황')}
        <div class="expo"><div id="eP"></div><div><div class="gauges" role="status"><div><span>개인선량계</span><strong id="eD"></strong><small>받은 양</small></div><div id="eG"><span>오염검사기</span><strong id="eC"></strong><small>묻은 것</small></div></div><p id="eT"></p><p class="act" id="eL"></p></div></div><p class="src">${esc(e.note)}</p>${deep(e.deep, terms(['external']))}${src(e.source)}</section>
      <section><h2>영향의 크기를 정하는 것</h2>${facts(d.list)}${deep(d.deep)}${src(d.source)}</section>
      <section><h2>영향은 두 가지로 나누어 봐요</h2><div class="two"><div>${kind(k.random)}${plot('<path d="M34 122L95 101" stroke="#ff6a35" stroke-width="3" stroke-dasharray="5 6"/><path d="M95 101L248 48" stroke="#ff6a35" stroke-width="3"/>', '<text x="40" y="73">가려내기 어려운 구간</text>', '생길 확률')}<ul class="facts">${k.random.list.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
        <div>${kind(k.sure)}${plot('<path d="M34 122H120C160 122 176 40 248 28" fill="none" stroke="#ff6a35" stroke-width="3"/><path d="M120 16V122" stroke="#fff" stroke-dasharray="4 5"/>', '<text x="125" y="24">문턱</text>', '심한 정도')}<ul class="facts">${k.sure.list.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></div><p class="src">${esc(k.note)}</p>${deep(k.deep, terms(['stochastic', 'lnt']))}${src(k.source)}</section>
      <section><h2>암 위험은 얼마나 늘어날까요?</h2><p>${esc(r.lead.replace('{men}', R.life.men).replace('{women}', R.life.women))}</p><div class="wide"><table class="tbl"><thead><tr><th>받은 양</th><th>더해지는 암 위험(대략적인 추정)</th></tr></thead><tbody>${[['흉부 X선 1회', .1], ['일반인 연간 한도', 1], ['흉부 CT 1회', 6.6], ['암 위험 증가가 통계로 확인되는 최저 수준', 100]].map(([t, v]) => `<tr><td>${t} (${Dose.neat(v)})</td><td>${Dose.percent(Dose.risk(v * 1000, R.perSv))}</td></tr>`).join('')}</tbody></table></div><p>${esc(r.note)}</p><p class="must">${esc(D().line)}</p>${deep([], App.riskNote() + terms(['lnt']))}</section>
      <section><h2>한꺼번에 아주 많이 받았을 때</h2><p>${esc(a.lead)}</p>${deep(a.deep, `<div class="wide"><table class="tbl"><thead><tr><th>나타나는 영향</th><th>한꺼번에 받은 양</th></tr></thead><tbody>${a.list.map(([t, v]) => `<tr><td>${esc(t)}</td><td>${esc(v)}</td></tr>`).join('')}${X.items.filter(x => x.unit === 'Gy').map(x => `<tr><td>${esc(x.name)}</td><td>약 ${x.mSv / 1000} Gy</td></tr>`).join('')}</tbody></table></div>${terms(['gy'])}${src(a.source, a.note)}`)}</section>`;
    },
    run() { const C = D().expose.cases; pick('eSeg', i => { const c = C[i]; $('eP').innerHTML = Learn.person(c.id); $('eD').textContent = c.dose; $('eC').textContent = c.check; $('eG').className = /^반응 있음/.test(c.check) ? 'hit' : c.id === 'clean' ? 'ok' : ''; $('eT').textContent = c.text; $('eL').textContent = c.leave; }); }
  };

  /* ── ④ 받는 양 줄이기 ── */
  TAB.less = {
    html() {
      const T = D().tools, s = D().shelter, c = D().clean, k = D().concrete, o = D().goggle, X = D().xr, S = App.data.scenario.stages, cm = mu => Math.LN2 / (mu * k.density); // 반가층(cm) = ln2 ÷ (질량감쇠계수 × 밀도)
      return `<section><h2>짧게, 멀리, 막고 있으면 줄어요</h2><p>${esc(T.lead)}</p>
        <div class="lab"><canvas id="cvT" aria-label="방사선이 나오는 곳, 가림막, 사람의 위치와 선량 분포 그림"></canvas><div class="ctl">
          <label><span>시간 <output id="oT"></output></span><input type="range" id="rT" min="5" max="60" step="5" value="30"></label>
          <label><span>거리 <output id="oD"></output></span><input type="range" id="rD" min="1" max="10" step="0.5" value="3"></label>
          <label><span>막는 벽 <output id="oS"></output></span><input type="range" id="rS" min="0" max="6" step="1" value="1"></label>
          <div class="read"><strong id="oR"></strong><p>처음을 100으로 놓았을 때 받는 양이에요.</p></div></div></div>
        <p>${esc(T.unit)}</p><p class="must">${esc(D().wall)}</p>
        ${deep(T.deep, `<p class="eq" id="oE"></p>${terms(['alara', 'hvl', 'rate'])}<h3 class="sm">${esc(k.title)}</h3><p>${esc(k.lead)}</p><div class="wide"><table class="tbl"><thead><tr><th>감마선의 에너지</th><th>절반이 되는 콘크리트 두께</th></tr></thead><tbody>${k.list.map(([e, mu]) => `<tr><td>${e} MeV</td><td>약 ${cm(mu).toFixed(1)} cm</td></tr>`).join('')}<tr><td>게임의 벽</td><td>${100 / App.data.levels.common.hvlPerMeter} cm (가상 값)</td></tr></tbody></table></div>${src(k.source, k.note)}`)}${src(T.source)}</section>
      <section><h2>${esc(X.title)}</h2><p>${esc(X.lead)}</p>
        <div class="wipe" id="wipe"><img src="img/xr-off.webp" width="960" height="540" loading="lazy" alt="${esc(App.data.intro.cards.find(c => c.id === 'xr').alt)}"><img src="img/xr-on.webp" width="960" height="540" loading="lazy" alt="" aria-hidden="true"><b>고글 끔</b><b>고글 켬</b></div><label class="wiper"><span>${esc(X.wipe)}</span><input type="range" id="rX" min="0" max="100" value="44" aria-label="고글을 끈 모습과 켠 모습의 경계"></label>
        <div class="two"><div><h3>${esc(X.drawn[0])}</h3>${facts(X.drawn[1])}</div><div><h3>${esc(X.there[0])}</h3>${facts(X.there[1])}</div></div>
        <h3 class="sm">${esc(X.diff[0])}</h3><p>${esc(X.diff[1])}</p><p class="must">${esc(X.diff[2])}</p>${src(X.source)}</section>
      <section><h2>보이지 않는 방사선을 색으로 본다면?</h2><p>${esc(o.lead)}</p>${seg('gSeg', o.steps.map(x => x.name), '지도를 보는 방법')}
        <div class="plant peek"><canvas id="cvG" width="1200" height="1160" role="img" aria-label="청색비상 훈련의 발전소 지도. 흰 화살표가 출발하는 곳, 초록 동그라미가 집결지예요"></canvas><div><div class="read" role="status"><b id="gA"></b><p id="gT"></p></div><h3 class="sm">${esc(o.howTitle)}</h3><ol class="steps">${o.how.map(([b, t]) => `<li><b>${esc(b)}</b>${esc(t)}</li>`).join('')}</ol><p>${esc(o.use)}</p></div></div>
        <p class="must">${esc(o.note)}</p><div class="two"><div><h3>${esc(o.caseTitle)}</h3><p>${esc(o.case)}</p></div><div><h3>${esc(o.hopeTitle)}</h3>${facts(o.hope)}<p>${esc(o.hopeNote)}</p></div></div>
        <h3 class="sm">${esc(o.stageTitle)}</h3><p>${esc(o.stageLead)}</p><div class="three">${Game.SCORED.map(id => `<div><h3 class="c-${id}">${S[id].name}</h3><p class="act">${esc(o.stages[id].where)}</p><ul class="facts">${o.stages[id].list.map(([t, on]) => `<li${on ? ' class="on"' : ''}>${esc(t)}${on ? `<i role="img" aria-label="훈련에서 볼 수 있음">${icon('star')}</i>` : ''}</li>`).join('')}</ul></div>`).join('')}</div>
        ${deep(o.deep, terms(['xr', 'monte', 'plume']))}${src(o.source)}</section>
      <section><h2>실내에 들어가면 얼마나 줄어들까요?</h2><p>${esc(s.lead)}</p>
        <div class="ctl flat"><label><span>바깥 선량률 <output id="sR"></output></span><input type="range" id="rR" min="0" max="6" step="1" value="3"></label><label><span>머무는 시간 <output id="sH"></output></span><input type="range" id="rH" min="1" max="48" step="1" value="12"></label></div>
        <div class="bars" id="sB" role="status"></div><p class="must">${esc(s.air.text)}</p><p>${esc(s.note)}</p>${deep(s.deep)}${src(s.source)}</section>
      <section><h2>옷에 묻었을지 모를 때</h2><ol class="steps">${c.list.map(([t, d]) => `<li><b>${esc(t)}</b>${esc(d)}</li>`).join('')}</ol>${App.quote('wash')}${src(c.source, c.note)}</section>`;
    },
    run() {
      // 색으로 보기: 단추를 누를 때마다 같은 지도를 색 없이, 색을 겹쳐서, 두 길까지 그린다
      $('rX').oninput = () => $('wipe').style.setProperty('--cut', $('rX').value + '%'); // XR 설명 그림: 손잡이를 밀면 고글을 켠 모습이 늘고 준다
      const G = Game.peek(), P = D().goggle.steps; pick('gSeg', i => { G.draw($('cvG'), i); $('gA').textContent = P[i].name; $('gT').textContent = P[i].text.replace('{m}', G.more).replace('{k}', G.times); });
      // 실내대피 비교: 바깥 선량률 × 시간 × 건물의 저감계수
      const L = D().shelter.list, RATE = [0.5, 1, 5, 10, 50, 100, 500], show = () => { const R = RATE[+$('rR').value], h = +$('rH').value; $('sR').textContent = R + ' µSv/h (가상)'; $('sH').textContent = h + '시간'; $('sB').innerHTML = L.map(([n, k]) => `<div><p>${esc(n)}<small>바깥의 ${k === 1 ? '1배' : k + '배'}</small></p><div><i style="width:${k * 62}%"></i><b>${Dose.text(Dose.dose(R * k, h))}</b></div></div>`).join(''); }; $('rR').oninput = $('rH').oninput = show; show();
      const draw = fit($('cvT'), .56, (g, W, H) => {
        const t = +$('rT').value, d = +$('rD').value, n = +$('rS').value, m = (W - 90) / 10.6, sx = 44, sy = H * .56, wall = sx + m * .62, q = document.createElement('canvas'), Q = 110, P = Math.round(Q * H / W); q.width = Q; q.height = P; const c = q.getContext('2d'), im = c.createImageData(Q, P);
        for (let j = 0; j < P; j++) for (let i = 0; i < Q; i++) { const x = i / Q * W, y = j / P * H, r = Math.hypot(x - sx, y - sy) / m, v = Dose.inverseSquare(100, r) * (x > wall ? Dose.halfLayers(n) : 1), k = Dose.norm(v, [.05, 100]); im.data.set([...Dose.ramp(k), 60 + k * 175], (j * Q + i) * 4); }
        c.putImageData(im, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, W, H);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let i = 1; i <= 10; i++) { g.beginPath(); g.moveTo(sx + i * m, H - 30); g.lineTo(sx + i * m, H - 22); g.stroke(); if (W > 480 || i % 2) txt(g, i + ' m', sx + i * m, H - 11, 13, '#fff', 'center', 500); }
        for (let i = 0; i < n; i++) { const w = Math.min(9, m * .13); g.fillStyle = i % 2 ? '#8d9695' : '#aab3b1'; g.fillRect(wall + i * (w + 1.5), H * .12, w, H * .74); } if (n) txt(g, `막는 벽 ${n}겹`, wall - 4, H * .07, 14, '#fff', 'left');
        g.fillStyle = '#ffd02e'; g.beginPath(); g.arc(sx, sy, 24, 0, 7); g.fill(); drawIcon(g, 'trefoil', sx - 19, sy - 19, 38, '#17140a');
        const px = Math.min(W - 26, sx + d * m), b = sy - 66; g.setLineDash([6, 5]); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx + 26, sy); g.lineTo(px - 16, sy); g.stroke(); g.setLineDash([]);
        g.fillStyle = '#fff'; g.strokeStyle = '#10181d'; g.lineWidth = 3; for (const f of ['stroke', 'fill']) { g.beginPath(); g.arc(px, b + 18, 11, 0, 7); g[f](); g.beginPath(); g.roundRect(px - 13, b + 32, 26, 40, 9); g[f](); g.beginPath(); g.roundRect(px - 11, b + 68, 9, 42, 4); g.roundRect(px + 2, b + 68, 9, 42, 4); g[f](); }
        const a = -Math.PI / 2, cy = b - 18; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(px, cy, 14, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.beginPath(); g.arc(px, cy, 14, a, a + t / 60 * Math.PI * 2); g.stroke();
        const R = t / 60 / (d * d) * Dose.halfLayers(n) * 100; $('oT').textContent = t + '분'; $('oD').textContent = d + ' m'; $('oS').textContent = n ? n + '겹' : '없음'; $('oR').textContent = R >= 10 ? R.toFixed(0) : R >= 1 ? R.toFixed(1) : R.toFixed(2);
        $('oE').textContent = `100 × (${t} ÷ 60) × (1 ÷ ${d}²) × (1/2)${['⁰', '¹', '²', '³', '⁴', '⁵', '⁶'][n]} = ${$('oR').textContent}`;
      }); for (const i of ['rT', 'rD', 'rS']) $(i).oninput = draw; draw();
    }
  };

  /* ── ⑤ 원자력발전소 ── */
  /** 발전 원리 그림(가압경수로). 단계 번호(s1~s6)를 단 묶음이 켜지고 꺼진다 */
  const POWER = `<svg class="power" id="pw" viewBox="0 0 760 340" role="img" aria-label="원자로에서 물을 데우고, 증기발생기에서 증기를 만들고, 터빈과 발전기를 돌려 전기를 보낸 뒤, 바닷물로 증기를 식히는 그림">
    <path d="M28 306V130a112 112 0 0 1 224 0v176z" fill="rgba(205,216,220,.1)" stroke="#aeb9bd" stroke-width="5"/><text x="140" y="44">격납건물</text>
    <rect x="316" y="70" width="268" height="236" fill="rgba(205,216,220,.06)" stroke="#6d787c" stroke-width="2"/><text x="450" y="60">터빈건물</text>
    <path class="flow a s2" d="M112 176H146V274H186V250M206 250V290H84V246"/><path class="flow b s3 s4" d="M196 118V84H352V130"/><path class="flow b s6" d="M396 206V240M352 263H276V236H218"/><path class="flow c s6" d="M640 330H470V262H506V318H640"/><path class="flow e s6" d="M560 148H624V96H722"/>
    <g class="s1 s2"><rect x="56" y="146" width="56" height="100" rx="24" fill="#59656b" stroke="#dbe3e6" stroke-width="3"/><g fill="#ff6a35">${[68, 78, 88, 98].map(x => `<rect x="${x - 3}" y="186" width="6" height="42"/>`).join('')}</g><text x="84" y="136">원자로</text></g>
    <g class="s3"><rect x="174" y="118" width="44" height="146" rx="20" fill="#39454c" stroke="#dbe3e6" stroke-width="3"/><path d="M186 250v-70a10 10 0 0 1 20 0v70" fill="none" stroke="#ff6a35" stroke-width="4"/><text x="152" y="108">증기발생기</text></g>
    <g class="s4"><path d="M340 140l84-18v88l-84-18z" fill="#59656b" stroke="#dbe3e6" stroke-width="3"/><g class="spin" stroke="#dbe3e6" stroke-width="3">${[356, 374, 392, 410].map(x => `<path d="M${x} 134v64"/>`).join('')}</g><text x="382" y="110">터빈</text></g>
    <g class="s5"><path d="M424 166h50" stroke="#dbe3e6" stroke-width="7"/><rect x="474" y="134" width="86" height="64" rx="8" fill="#39454c" stroke="#dbe3e6" stroke-width="3"/><path d="M522 142l-16 26h12l-6 22 18-28h-12z" fill="#ffd02e"/><text x="517" y="220">발전기</text></g>
    <g class="s6"><rect x="352" y="240" width="176" height="46" rx="8" fill="#39454c" stroke="#dbe3e6" stroke-width="3"/><text x="404" y="269">복수기</text><path d="M722 60v82M702 78h40M706 96h32" stroke="#dbe3e6" stroke-width="4"/><text x="700" y="164">송전선</text><text x="672" y="328">바닷물</text></g></svg>`;
  TAB.plant = {
    html() {
      const p = D().power, g = D().guard, site = App.data.site.guide, L = App.data.scenario.stages.tour.live;
      return `<section><h2>전기를 만드는 원리</h2><p>${esc(p.lead)}</p><ol class="seg pick chain" id="pSeg">${p.steps.map((s, i) => `<li><button type="button" data-i="${i}" aria-pressed="${!i}">${i + 1}. ${esc(s.name)}</button></li>`).join('')}</ol>
        <div class="powerbox">${POWER}<div class="read" role="status"><b id="pA"></b><p id="pT"></p><div class="row"><button type="button" class="pill" id="pN">다음 단계</button></div></div></div><p class="src">${esc(p.legend)} ${esc(p.note)}</p>${deep(p.deep)}${src(p.source)}</section>
      <section><h2>훈련에 나오는 발전소의 지도</h2><p>상황 훈련의 '평상시 견학'에서 직접 걸어 볼 수 있어요.</p>
        <div class="plant"><canvas id="cvP" width="1360" height="1200" aria-label="가상 발전소 지도: 바다 쪽에 터빈건물, 그 남쪽에 격납건물을 감싼 보조건물, 두 호기 사이에 복합건물"></canvas><ul class="facts">${site.map(x => `<li><b>${esc(x.name)}</b> ${esc(x.text)}</li>`).join('')}</ul></div>
        ${App.deep(`<ul class="facts">${site.map(x => `<li><b>${esc(x.name)}</b> ${esc(x.more || '')}<small>출처: ${App.cites(x.source)}</small></li>`).join('')}</ul>`)}
        <p class="src">공개된 원자로(APR1400) 자료의 배치를 단순하게 만든 가상 부지예요. 특정 발전소의 도면이 아니에요. ${esc(L.text)} <a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.name)}</a></p></section>
      <section><h2>안전 설비는 왜 여러 개일까요?</h2><p>${esc(g.lead)}</p><div class="two"><div><h3>방사성물질을 가두는 다섯 겹</h3><svg class="onion" viewBox="0 0 240 200" role="img" aria-label="연료 알갱이부터 격납건물 바깥벽까지 다섯 겹의 방벽">${[92, 76, 58, 40, 22].map((r, i) => `<circle cx="120" cy="100" r="${r}" fill="${['#2b353a', '#3a474e', '#4a5a62', '#7b5a45', '#ff6a35'][i]}" stroke="#dbe3e6" stroke-width="2"/><text x="120" y="${100 - r + (i === 4 ? 27 : 13)}">${5 - i}</text>`).join('')}</svg><ol class="steps">${g.layers.map(([, n, t]) => `<li><b>${esc(n)}</b>${esc(t)}</li>`).join('')}</ol></div>
        <div><h3>${esc(g.stop.title)}</h3><p>${esc(g.stop.text)}</p><h3 style="margin-top:26px">설비를 두는 방법 세 가지</h3>${facts(g.list)}</div>
        <div><h3>TMI 사고에서 배운 것</h3><p>${esc(g.tmi)}</p></div><div><h3>후쿠시마 사고에서 배운 것</h3><p>${esc(g.case)}</p><p>${esc(g.bomb)}</p></div></div>${deep(g.deep, terms(['decayheat', 'trip']))}${src(g.source)}</section>`;
    },
    run() { Game.siteMap($('cvP')); const S = D().power.steps; let n = 0; $('pw').classList.toggle('still', calm()); pick('pSeg', i => { n = i; const s = S[i]; $('pw').dataset.on = i + 1; $('pA').textContent = `${i + 1}. ${s.name} (${s.at})`; $('pT').textContent = s.text; $('pN').textContent = i < S.length - 1 ? '다음 단계' : '처음부터 보기'; }); $('pN').onclick = () => $('pSeg').querySelectorAll('button')[(n + 1) % S.length].click(); }
  };

  /* ── ⑥ 비상 때 행동 ── */
  /** 원전 둘레의 두 구역. 반지름은 5 km와 30 km를 같은 비율로 줄였다 */
  const ZONE = `<svg class="onion" viewBox="0 0 240 200" role="img" aria-label="발전소를 가운데 두고 가까운 구역 1과 그 바깥의 넓은 구역 2를 그린 동심원"><circle cx="120" cy="100" r="96" fill="#2b353a" stroke="#dbe3e6" stroke-width="2"/><circle cx="120" cy="100" r="16" fill="#ff6a35" stroke="#dbe3e6" stroke-width="2"/><text x="120" y="105">1</text><text x="120" y="42">2</text><path d="M136 100H216" stroke="#dbe3e6" stroke-width="1.5" stroke-dasharray="5 4"/><text x="178" y="93">30 km</text></svg>`;
  TAB.act = {
    html() {
      const A = App.data.actions, S = App.data.scenario.stages, m = D().move, G = D().stage, w = D().worker, z = D().zone, n = D().ines;
      return `<section><h2>비상 단계마다 할 일이 달라요</h2><p>${esc(G.note)}</p><div class="three">${Game.SCORED.map(id => `<div><h3 class="c-${id}">${S[id].name}</h3><p>${esc(G.when[id])}</p><p>${esc(A.actions[id].range)}</p><p class="act">${esc(A.actions[id].text)}</p></div>`).join('')}</div>${deep(G.deep)}<p class="src">출처: ${App.cites(['dobong', 'law-stage', 'khnp-emergency'])}</p></section>
      <section><h2>있는 곳에 따라 달라요</h2><div class="wide"><table class="tbl"><thead><tr><th>있는 곳</th><th>하는 일</th><th>덧붙임</th></tr></thead><tbody>${D().who.map(r => `<tr>${r.map((t, i) => i ? `<td>${esc(t)}</td>` : `<th scope="row">${esc(t)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>
        <h3 class="sm">발전소에서 일하는 사람은 이렇게 움직여요</h3><p>${esc(w.lead)}</p><div class="three">${Game.SCORED.map(id => `<div><h3 class="c-${id}">${S[id].name}</h3><p class="act">${esc(w.list[id][0])}</p><p>${esc(w.list[id][1])}</p></div>`).join('')}</div><p class="must">${esc(w.note)}</p>${deep(w.deep)}${src(w.source)}</section>
      <section><h2>${esc(z.title)}</h2><p>${esc(z.lead)}</p><div class="two zone"><div>${ZONE}<p class="src">${esc(z.figure)}</p></div><ol class="steps">${z.list.map(([t, d, name]) => `<li><b>${esc(t)}</b><span>${esc(d)}<small>${esc(name)}</small></span></li>`).join('')}</ol></div><p>${esc(z.note)}</p>${deep(z.deep, terms(['zone']))}${src(z.source)}</section>
      <section><h2>옥내대피와 대피</h2><p>${esc(m.lead)}</p><div class="two">${m.list.map(x => `<div><h3>${esc(x.name)}</h3><p>${esc(x.text)}</p></div>`).join('')}</div><p class="must">${esc(m.note)}</p>${deep(m.deep)}${src(m.source)}</section>
      <section><h2>상황별 행동요령</h2>${[['실내로 대피하라는 안내를 받았을 때', 'window'], ['집이 멀 때', 'outside'], ['집에 들어왔을 때', 'wash'], ['대피하라는 안내를 받았을 때', 'leave'], ['가족이 학교에 있을 때', 'school'], ['가족의 안부가 궁금할 때', 'meet'], ['구호소에 도착했을 때', 'scan'], ['검사에서 오염이 나왔을 때', 'found'], ['대피소에서 받는 도움', 'shelter']].map(([t, k]) => `<h3 class="sm">${t}</h3>${App.quote(k)}`).join('')}</section>
      <section><h2>${esc(n.title)}</h2><p>${esc(n.lead)}</p><table class="tbl ines"><thead><tr><th>등급</th><th>어떤 일인가요?</th></tr></thead><tbody>${n.list.map(([v, kind, t, ex]) => `<tr><th scope="row"><b>${v}</b>${esc(kind)}</th><td>${esc(t)}${ex ? `<small>${esc(ex)}</small>` : ''}</td></tr>`).join('')}</tbody></table>${deep(n.deep, terms(['ines']))}${src(n.source)}</section>
      <section><h2>실제 상황에서는 여기에서 안내가 와요</h2>${Pages.notice()}</section>`;
    }
  };

  /* ── ⑦ 자주 묻는 질문 ── */
  /* ── ⑦ 오해와 사실: 오해 한 줄 → 사실 두 줄 → 출처. 약품 카드의 사실은 공식 문구 그대로 보여 준다 ── */
  TAB.myth = { html: () => { const m = D().myth, fact = x => x.quote ? [App.data.actions.notice.medicine] : x.right; return `<section><h2>오해 vs 사실</h2><p>${esc(m.lead)}</p><ol class="myths">${m.list.map(x => `<li id="m-${x.id}"><div class="wrong"><b>오해</b><p>“${esc(x.wrong)}”</p></div><div class="right"><b>사실</b>${fact(x).map(t => `<p>${esc(t)}</p>`).join('')}</div>${src(x.source)}</li>`).join('')}</ol></section>`; } };

  TAB.ask = { html: () => { const words = Object.keys(App.data.terms).filter(k => k[0] !== '_'); return `<section><h2>자주 묻는 질문</h2><p>${esc(D().faqNote)}</p><div class="faq">${D().faq.map(f => `<details class="fold"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p>${f.deep ? deep(f.deep) : ''}${src(f.source)}</details>`).join('')}</div></section>
    <section><h2>낱말 풀이</h2><p>궁금한 낱말을 누르면 쉬운 설명이 나와요.</p>${terms(words)}</section>`; } };
})();
