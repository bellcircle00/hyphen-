/* pages.js — 배우기 화면: 바람과 대피 / 전화 연습 / 퀴즈 / 내 기록. '방사선 바로 알기'는 js/learn.js에 있다 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s), body = h => { $('body').innerHTML = h; };
  const link = s => App.cite(s);
  const Pages = window.Pages = {};
  const { fit, txt } = Learn; // 캔버스 그림 도구(js/learn.js)

  /** 실제 상황에서 안내가 오는 곳(data/actions.json의 notice) */
  Pages.notice = () => { const n = App.data.actions.notice; return `<ul class="facts">${n.list.map(([who, how]) => `<li><b>${esc(who)}</b> ${esc(how)}</li>`).join('')}</ul><p>${esc(n.guide)} ${esc(n.white)}한다. ${esc(n.medicine)}</p><p class="cite">출처: ${link(App.data.actions.sources[n.source])}</p>`; };

  /* ── ② 방사선 바로 알기(js/learn.js) ── */
  Pages.learn = sub => Learn.page(sub);

  /* ── ③ 바람과 대피 ── */
  const W8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  Pages.wind = () => {
    const o = { from: 315, u: 3, cls: 'D', hx: 2.6, hy: 1.9 }, SPAN = 10; // 지도 가로 10 km
    let ai = null; const NOTE = { A: '햇볕이 강하고 바람이 약한 낮', B: '햇볕이 보통인 낮', C: '햇볕이 약한 낮', D: '흐리거나 바람이 강한 날', E: '바람이 조금 있는 맑은 밤', F: '바람이 약한 맑은 밤' };
    body(`<section><h1>바람과 대피</h1><p>연기는 원 모양으로 고르게 퍼지지 않는다. 바람이 불어 가는 쪽으로 길게 늘어난다. 바람을 바꾸고, 집을 끌어서 옮겨 보세요.</p><p class="must">${esc(App.data.actions.windNote)}</p><p class="terms">${['plume', 'stability'].map(k => App.term(k)).join('')}</p>
      <div class="lab"><canvas id="cvW" aria-label="바람에 따라 퍼지는 연기의 상대 농도 그림"></canvas><div class="ctl">
        <label><span>풍향 <output id="oF"></output></span><input type="range" id="rF" min="0" max="355" step="5" value="${o.from}"></label>
        <label><span>풍속 <output id="oU"></output></span><input type="range" id="rU" min="1" max="10" step="0.5" value="${o.u}"></label>
        <div><label id="lC"><span>대기안정도 <output id="oC"></output></span></label><div class="seg" role="group" aria-labelledby="lC" id="seg">${'ABCDEF'.split('').map(c => `<button data-c="${c}">${c}</button>`).join('')}</div></div>
        <div class="read"><strong id="oH"></strong><p>우리 집의 상대 농도. 풍속 1 m/s, 안정도 D일 때 가장 진한 곳을 100으로 놓았다.</p><p id="oI"></p></div></div></div>
      <p class="src">높이 50 m에서 나온 연기가 바람을 타고 퍼질 때 땅 가까이의 진하기를 가우시안 플룸 모델로 계산해 색으로 나타냈다. 지형, 건물, 비와 바람의 변화는 넣지 않은 교육용 상대값이며 실제 지도나 예측이 아니다. 흰 점선 네모는 아래 신경망이 보는 4 km × 4 km다. 집 안 농도의 비율은 일본에서 잰 예이고 집과 날씨에 따라 다르다. 출처: ${link(App.data.learn.sources.indoor)}</p>${App.quote('wind')}</section>
    <section><h2>세 가지를 바꿔 보면 보이는 것</h2><div class="three"><div><h3>풍향</h3><p>같은 거리라도 바람이 불어 가는 쪽은 진하고, 옆이나 반대쪽은 옅다. 그래서 대피 방향은 거리만으로 정하지 않는다.</p></div><div><h3>풍속</h3><p>바람이 2배 빨라지면 같은 자리의 농도는 절반이 된다. 대신 연기가 더 빨리 도착한다.</p></div><div><h3>대기안정도</h3><p>A에 가까울수록 위아래로 잘 섞여 넓게 퍼지고, F에 가까울수록 좁고 길게 뻗는다.</p></div></div>
      <h2 style="margin-top:40px">${esc(App.data.learn.windWhy.title)}</h2><p>${esc(App.data.learn.windWhy.text)}</p><p class="src">출처: ${App.data.learn.windWhy.source.map(k => link(App.data.learn.sources[k])).join(', ')}</p>
    </section>${AI.wind.html(App.data.aipage.plume)}
    <section><div class="row" style="margin-top:0"><a class="main" href="#phone">전화 연습으로 계속</a></div></section>`);
    const cv = $('cvW'); let geo = null;
    const conc = (x, y) => { const w = Plume.toWind(x * 1000, y * 1000, o.from + 90); return Plume.conc({ Q: 1, u: o.u, H: 50, cls: o.cls }, w.x, w.y) / Plume.REF * 100; };
    const name = from => `${W8[Math.round(from / 45) % 8]}풍 (${from}°)`;
    const draw = fit(cv, .74, (g, W, H) => {
      const k = W / SPAN, cx = W * .42, cy = H * .47; geo = { k, cx, cy, W, H }; const Q = 170, P = Math.round(Q * H / W), q = document.createElement('canvas'); q.width = Q; q.height = P; const c = q.getContext('2d'), im = c.createImageData(Q, P);
      for (let j = 0; j < P; j++) for (let i = 0; i < Q; i++) { const v = Dose.norm(conc(((i + .5) / Q * W - cx) / k, ((j + .5) / P * H - cy) / k), Plume.SCALE); im.data.set([...Dose.ramp(v), Math.min(225, v * 640)], (j * Q + i) * 4); } c.putImageData(im, 0, 0);
      g.fillStyle = '#19252b'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(190,215,225,.2)'; g.lineWidth = 1; for (const r of [1, 2, 3, 4]) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); } g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, W, H);
      for (const r of W < 480 ? [2, 3, 4] : [1, 2, 3, 4]) txt(g, r + ' km', cx - r * k * .707, cy + r * k * .707, 13, 'rgba(230,240,244,.75)', 'center', 500);
      g.fillStyle = '#d4d8d6'; g.strokeStyle = '#10181d'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 17, cy + 13); g.lineTo(cx - 17, cy - 3); g.arc(cx, cy - 3, 17, Math.PI, 0); g.lineTo(cx + 17, cy + 13); g.closePath(); g.fill(); g.stroke(); drawIcon(g, 'trefoil', cx - 9, cy - 12, 18, '#17191a'); txt(g, '가상 발전소', cx, cy + 27, 14);
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.strokeRect(cx - 2 * k, cy - 2 * k, 4 * k, 4 * k); g.setLineDash([]); // 아래 CNN이 보는 4 km × 4 km
      const hx = cx + o.hx * k, hy = cy + o.hy * k; g.fillStyle = '#ff6a35'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx - 17, hy - 1); g.lineTo(hx, hy - 17); g.lineTo(hx + 17, hy - 1); g.lineTo(hx + 12, hy - 1); g.lineTo(hx + 12, hy + 14); g.lineTo(hx - 12, hy + 14); g.lineTo(hx - 12, hy - 1); g.closePath(); g.fill(); g.stroke(); txt(g, '우리 집', hx, hy + 28, 14);
      const a = o.from * Math.PI / 180, wx = W - 54, wy = 56; g.fillStyle = 'rgba(8,14,18,.82)'; g.beginPath(); g.arc(wx, wy, 38, 0, 7); g.fill(); g.save(); g.translate(wx, wy); g.rotate(a + Math.PI); drawIcon(g, 'arrow', -17, -17, 34, '#fff'); g.restore(); txt(g, '북', wx, wy - 46 + 0, 13, '#fff', 'center', 700);
      const v = conc(o.hx, o.hy), show = v => v < .01 ? '0.01 미만' : v < 1 ? v.toFixed(2) : v.toFixed(1), air = App.data.learn.shelter.air; $('oH').textContent = show(v); $('oI').textContent = v < .01 ? '' : `문과 창문을 닫은 집 안이라면 약 ${show(v * air.low)}~${show(v * air.high)}`; $('oF').textContent = name(o.from); $('oU').textContent = o.u + ' m/s'; $('oC').textContent = NOTE[o.cls]; $('seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === o.cls)); if (ai) ai();
    });
    $('rF').oninput = e => { o.from = +e.target.value; draw(); }; $('rU').oninput = e => { o.u = +e.target.value; draw(); }; $('seg').onclick = e => { if (e.target.dataset.c) { o.cls = e.target.dataset.c; draw(); } };
    const move = e => { const r = cv.getBoundingClientRect(); o.hx = (Math.max(22, Math.min(geo.W - 22, e.clientX - r.left)) - geo.cx) / geo.k; o.hy = (Math.max(22, Math.min(geo.H - 36, e.clientY - r.top)) - geo.cy) / geo.k; draw(); }; let drag = false;
    cv.onpointerdown = e => { drag = true; cv.setPointerCapture(e.pointerId); move(e); }; cv.onpointermove = e => { if (drag) move(e); }; cv.onpointerup = cv.onpointercancel = () => { drag = false; }; draw();
    AI.wind.run(App.data.aipage.plume, o, name, () => { $('rF').value = o.from; draw(); }).then(f => { if (f && $('cvW') === cv) { ai = f; ai(); } });
  };

  /* ── 전화 연습: 훈련을 하지 않아도 가족의 전화 카드만 모아 풀 수 있다 ── */
  Pages.phone = () => {
    const all = Cards.all(); let n = 0, right = 0;
    body(`<section><h1>전화 연습</h1><p>원전 근처 마을에 사는 가족이 전화로 묻는다. 상황에 맞는 답을 고르면 왜 그런지와 공식 행동요령이 함께 나온다. 같은 비상 단계라도 있는 곳과 받은 안내에 따라 할 일이 다르다. 전화 상황은 지어낸 이야기이고, 행동요령은 지자체의 공식 문구다.</p><div class="phone" id="ph"></div></section>`);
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
    body(`<section><h1>퀴즈 ${Q.length}문제</h1><p>훈련과 배우기, 원자력과 AI 화면에서 본 내용이다. 고르면 바로 풀이가 나온다.</p>${Q.map((q, i) => `${q.part && q.part !== (Q[i - 1] || {}).part ? `<h2 class="part">${esc(q.part)}</h2>` : ''}<div class="q" data-q="${i}"><h3>${i + 1}. ${esc(q.q)}</h3><div class="opts">${q.options.map((t, k) => `<button data-k="${k}">${esc(t)}</button>`).join('')}</div><div class="ex"></div></div>`).join('')}<div id="score" role="status"></div></section>
      <section><h2>마친 뒤 설문</h2><p>${App.state.pre ? `시작할 때와 같은 ${sv.items.length}문항이다. 답하면 전후 변화를 볼 수 있다.` : '시작 전 설문을 건너뛰어 전후 비교는 나오지 않지만, 답은 기록된다.'}</p><div style="max-width:800px">${Pages.likert(sv, 'post')}<div class="row"><button class="main" id="pOk">답하고 내 기록 보기</button>${sv.postUrl ? `<a class="pill" href="${esc(sv.postUrl)}" target="_blank" rel="noopener">구글 폼으로 답하기</a>` : ''}</div><p class="src" id="pErr" role="alert"></p></div></section>`);
    document.querySelectorAll('.q').forEach(el => { const q = Q[+el.dataset.q], bs = [...el.querySelectorAll('button')]; bs.forEach((b, k) => b.onclick = () => { bs.forEach((x, j) => { x.disabled = true; if (j === q.answer) { x.className = 'ok'; x.insertAdjacentHTML('afterbegin', icon('check')); } else if (j === k) { x.className = 'no'; x.insertAdjacentHTML('afterbegin', icon('close')); } }); el.querySelector('.ex').innerHTML = `<div class="why" style="border:0"><p><b>${k === q.answer ? '맞았다.' : '이 답이 맞지 않는 까닭:'}</b> ${esc(k === q.answer ? q.why : q.no[k])}</p>${k === q.answer ? '' : `<p><b>맞는 답: ${esc(q.options[q.answer])}</b> ${esc(q.why)}</p>`}<p><b>실제로 왜 중요할까:</b> ${esc(q.real)}</p></div>${q.action ? App.quote(q.action) : ''}`; n++; if (k === q.answer) right++; if (n === Q.length) { App.state.quiz = right; App.state.quizOf = Q.length; App.save(); $('score').innerHTML = `<p class="big">${right} / ${Q.length}</p><p>${right < Q.length ? '틀린 문제의 풀이를 다시 읽어 보세요. ' : ''}아래 설문까지 마치면 기록이 완성된다.</p>`; } }); });
    $('pOk').onclick = () => { const v = Pages.readLikert(sv, 'post'); if (!v) { $('pErr').textContent = '아직 고르지 않은 문항이 있습니다.'; return; } App.state.post = v; App.save(); App.go('record'); };
  };

  /* ── 내 기록 ── */
  /** 설문 점수가 바라는 쪽으로 바뀌었는지. 불안감과 낯섦은 내려가는 쪽, 나머지는 올라가는 쪽이다 */
  const better = (sv, i, a, b) => (b - a) * (sv.low.includes(i) ? -1 : 1), avg = L => L.reduce((a, b) => a + b, 0) / L.length;
  Pages.record = () => { // Q는 그 사람이 푼 문제의 수다. 문제가 8개뿐이던 때의 기록에는 quizOf가 없다
    const st = App.state, S = App.data.scenario.stages, sv = App.data.quiz.survey, Q = st.quizOf || 8, cards = Cards.all().length, any = Object.keys(st.stages).length || st.quiz !== null || st.phone !== null || st.pre || st.post, row = (c, t, v) => `<div class="${c}"><span>${t}</span><i style="width:${v / 5 * 100}%"></i><b>${v}</b></div>`;
    const both = st.pre && st.post, ch = both ? sv.items.map((_, i) => better(sv, i, st.pre[i], st.post[i])) : [], up = ch.filter(v => v > 0).length, same = ch.filter(v => !v).length, log = App.log.get();
    body(`<section><h1>내 기록</h1>${any ? `<p>이 기기에만 저장된다. 이름 같은 개인정보는 묻지도 저장하지도 않는다.</p><div class="wide"><table class="tbl"><thead><tr><th>단계</th><th>별</th><th>받은 선량(가상)</th><th>흉부 X선으로</th><th>전화 답변</th><th>결과 카드</th></tr></thead><tbody>${Game.ORDER.map(id => { const r = st.stages[id]; return `<tr><td>${S[id].name}</td><td>${!r ? '아직' : id === 'tour' ? '둘러봄' : Game.stars(r.stars)}</td><td>${r ? Dose.text(r.dose) : '-'}</td><td>${r ? Dose.xray(r.dose).replace('흉부 X선 ', '') : '-'}</td><td>${r && r.cards ? r.right + '/' + r.cards : '-'}</td><td>${r && id !== 'tour' ? `<button type="button" class="pill small" data-share="${id}">만들기</button>` : '-'}</td></tr>`; }).join('')}<tr><td>전화 연습</td><td colspan="5">${st.phone === null ? '아직' : st.phone + ' / ' + cards}</td></tr><tr><td>퀴즈</td><td colspan="5">${st.quiz === null ? '아직' : st.quiz + ' / ' + Q}</td></tr></tbody></table></div>` : '<p>아직 기록이 없다. 상황 훈련부터 시작해 보세요.</p>'}<div class="row"><a class="main" href="#home">${any ? '상황 훈련으로' : '훈련 시작'}</a>${any ? '<button class="pill" id="rCopy">결과 글로 복사</button><button class="pill" id="rNext">다음 사람에게 넘기기</button><button class="pill" id="rReset">기록 지우기</button>' : ''}</div><p class="src" id="rMsg" role="status">${any ? "'다음 사람에게 넘기기'를 누르면 설문 응답을 이름 없이 이 기기에 모아 두고 기록을 비운다." : ''}</p></section>
      ${st.pre || st.post ? `<section><h2>설문 응답</h2>${both ? `<p class="must">${sv.items.length}문항 가운데 ${up}문항이 바라는 쪽으로 바뀌었고, ${same}문항은 그대로, ${ch.length - up - same}문항은 반대쪽으로 바뀌었다.</p>` : ''}<p>${both ? "1은 전혀 아니다, 5는 매우 그렇다. '불안하다'와 '전문가만 이해할 수 있다'는 점수가 내려가는 쪽이 바라는 변화다." : '전후 설문을 모두 마치면 변화를 비교할 수 있다. 1은 전혀 아니다, 5는 매우 그렇다.'}</p><div class="pp">${sv.items.map((t, i) => `<div style="display:block;margin:0"><p style="font-size:16px">${esc(t)}</p>${st.pre && st.pre[i] ? row('be', '전', st.pre[i]) : ''}${st.post && st.post[i] ? row('af', '후', st.post[i]) : ''}</div>`).join('')}</div><p class="src">한 사람이 스스로 매긴 점수이므로 이것만으로 교육 효과가 있다고 말할 수는 없다.</p></section>` : ''}
      ${group(sv, log)}`);
    const next = $('rNext'), file = () => { const head = ['번호', ...sv.keys.map(k => '전_' + k), ...sv.keys.map(k => '후_' + k), '퀴즈', '퀴즈 문항 수', '전화 연습', '백색 별', '청색 별', '적색 별'], cell = v => v === null || v === undefined ? '' : v; return '\ufeff' + [head, ...log.map((r, n) => [n + 1, ...sv.keys.map((_, i) => r.pre ? r.pre[i] : ''), ...sv.keys.map((_, i) => r.post ? r.post[i] : ''), cell(r.quiz), r.quiz === null || r.quiz === undefined ? '' : r.quizOf || 8, cell(r.phone), ...r.stars.map(cell)])].map(L => L.join(',')).join('\r\n'); };
    if ($('gCsv')) { let sure = false; $('gCsv').onclick = () => Share.save(new Blob([file()], { type: 'text/csv;charset=utf-8' }), 'hyphen-survey.csv'); $('gClear').onclick = () => { if (!sure) { sure = true; $('gClear').textContent = '한 번 더 누르면 모두 지웁니다'; return; } App.log.set([]); Pages.record(); }; }
    document.querySelectorAll('[data-share]').forEach(b => b.onclick = () => { const r = st.stages[b.dataset.share]; Share.open({ id: b.dataset.share, stars: r.stars, dose: r.dose, min: r.min }); });
    if (!any) return; let sure = false;
    next.onclick = () => { if (!st.pre && !st.post) { $('rMsg').textContent = '모아 둘 설문 응답이 없습니다. 설문을 건너뛰었다면 기록 지우기를 누르세요.'; return; } if (!App.log.set(log.concat({ pre: st.pre, post: st.post, quiz: st.quiz, quizOf: st.quizOf, phone: st.phone, stars: Game.SCORED.map(id => st.stages[id] ? st.stages[id].stars : null) }))) { $('rMsg').textContent = '이 브라우저에서는 저장할 수 없습니다.'; return; } App.reset(); App.go('home'); };
    $('rCopy').onclick = async () => { const t = ['방사선 비상 대피 훈련 결과', ...Game.SCORED.map(id => { const r = st.stages[id]; return `${S[id].name}: ${r ? `별 ${r.stars}/3, 가상 선량 ${Dose.text(r.dose)}(${Dose.xray(r.dose)}), 전화 ${r.right}/${r.cards}` : '하지 않음'}`; }), `평상시 견학: ${st.stages.tour ? '함' : '하지 않음'}`, `전화 연습: ${st.phone === null ? '하지 않음' : st.phone + '/' + cards}`, `퀴즈: ${st.quiz === null ? '하지 않음' : st.quiz + '/' + Q}`, `사전 설문: ${st.pre ? st.pre.join(' ') : '없음'}`, `사후 설문: ${st.post ? st.post.join(' ') : '없음'}`].join('\n'); try { await navigator.clipboard.writeText(t); $('rMsg').textContent = '복사했습니다.'; } catch (e) { $('rMsg').style.whiteSpace = 'pre-line'; $('rMsg').textContent = '복사가 막혀 있어 글로 보여 드립니다.\n' + t; } };
    $('rReset').onclick = () => { if (!sure) { sure = true; $('rReset').textContent = '한 번 더 누르면 지웁니다'; return; } App.reset(); Pages.record(); };
  };
  /** 이 기기에 모인 응답(이름 없음)의 평균 변화. 응답이 없으면 없다고 쓴다 */
  function group(sv, log) {
    const pair = log.filter(r => r.pre && r.post), n = pair.length;
    return `<section><h2>모은 설문 응답</h2>${!log.length ? "<p>아직 모인 응답이 없다. 전시나 수업에서 여러 사람이 차례로 쓸 때 '다음 사람에게 넘기기'를 누르면 이름 없이 이 기기에 쌓인다.</p>" : `<p>이 기기에 ${log.length}명의 응답이 있고, 그중 ${n}명이 전후 설문에 모두 답했다. 이름과 시각은 저장하지 않는다.</p>${n ? `<div class="wide"><table class="tbl"><thead><tr><th>재는 것</th><th>전 평균</th><th>후 평균</th><th>변화</th><th>바라는 쪽</th></tr></thead><tbody>${sv.keys.map((k, i) => { const a = avg(pair.map(r => r.pre[i])), b = avg(pair.map(r => r.post[i])), d = b - a; return `<tr><td>${esc(k)}</td><td>${a.toFixed(1)}</td><td>${b.toFixed(1)}</td><td>${d > 0 ? '+' : ''}${d.toFixed(1)}</td><td>${sv.low.includes(i) ? '내려감' : '올라감'}</td></tr>`; }).join('')}</tbody></table></div>` : ''}<div class="row"><button class="pill" id="gCsv">엑셀용 파일(CSV)로 저장</button><button class="pill" id="gClear">모은 응답 지우기</button></div><p class="src">응답이 적으면 평균이 몇 사람의 답에 크게 흔들린다. 쓰지 않은 사람들과 견준 것이 아니므로 변화가 모두 이 프로그램 덕분이라고 말할 수 없다.</p>`}</section>`;
  }
})();
