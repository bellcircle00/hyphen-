/* pages.js — 배우기 화면: 바람과 대피 / 전화 연습 / 퀴즈 / 내 기록. '방사선 바로 알기'는 js/learn.js에 있다 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s), body = h => { $('body').innerHTML = h; };
  const Pages = window.Pages = {};
  const { fit, txt } = Learn; // 캔버스 그림 도구(js/learn.js)

  /** 실제 상황에서 안내가 오는 곳(data/actions.json의 notice) */
  Pages.notice = () => { const n = App.data.actions.notice; return `<ul class="facts">${n.list.map(([who, how]) => `<li><b>${esc(who)}</b> ${esc(how)}</li>`).join('')}<li><b>백색비상</b> ${esc(n.white)}</li><li><b>대피</b> ${esc(n.guide)}</li><li><b>의약품</b> ${esc(n.medicine)}</li></ul><p class="cite">출처: ${App.cites(n.source)}</p>`; };

  /* ── ② 방사선 바로 알기(js/learn.js) ── */
  Pages.learn = sub => Learn.page(sub);

  /** 출처 모음: data/sources.json을 기관마다 묶어 보여 준다 */
  Pages.sources = () => {
    const S = App.data.sources, count = S.list.filter(s => s.url).length;
    const item = s => `<li>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : `<b>${esc(s.title)}</b>`}<small>${[s.year, s.lang, s.checked && s.checked + ' 원문 확인'].filter(Boolean).map(esc).join(' · ')}</small><p>${esc(s.note)}</p></li>`;
    const group = g => { const G = new Map(); for (const s of S.list.filter(s => s.group === g)) G.set(s.org, [...(G.get(s.org) || []), s]); return [...G].map(([org, list]) => `<details class="fold"><summary><span>${esc(org)} <small>${list.length}개</small></span></summary><ul class="refs">${list.map(item).join('')}</ul></details>`).join(''); };
    body(`<section><h1>출처 모음</h1><p>이 페이지의 사실과 숫자를 어디에서 가져왔는지 모았어요. 기관의 자료 ${count}개는 원문을 직접 열어 확인했어요. 기관 이름을 누르면 자료가 나와요.</p></section>
      ${Object.entries(S.groups).map(([g, name]) => `<section><h2>${esc(name)}</h2>${group(g)}</section>`).join('')}
      <section><h2>확인 필요</h2><p>아직 기관의 원문에서 확인하지 못한 것이에요. 숨기지 않고 여기에 적어 두어요.</p><ul class="facts">${S.need.map(([what, why]) => `<li><b>${esc(what)}</b> ${esc(why)}</li>`).join('')}</ul></section>`);
  };

  /* ── ③ 바람과 대피 ── */
  const W8 = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  /** 바람의 이름. 불어오는 쪽을 말한다: 315° → 북서풍. #ai 화면도 함께 쓴다 */
  Pages.windName = from => `${W8[Math.round(from / 45) % 8]}풍 (${from}°)`;
  Pages.wind = () => {
    const o = { from: 315, u: 3, cls: 'D', hx: 2.6, hy: 1.9 }, SPAN = 10; // 지도 가로 10 km
    const L = App.data.learn, why = L.windWhy, NOTE = { A: '햇볕이 강하고 바람이 약한 낮', B: '햇볕이 보통인 낮', C: '햇볕이 약한 낮', D: '흐리거나 바람이 강한 날', E: '바람이 조금 있는 맑은 밤', F: '바람이 약한 맑은 밤' };
    body(`<section><h1>바람과 대피</h1><p>연기는 동그랗게 퍼지지 않아요. 바람이 불어 가는 쪽으로 길게 늘어나요. 바람을 바꾸고, 집을 끌어서 옮겨 보세요.</p><p class="must">${esc(App.data.actions.windNote)}</p>
      <div class="lab"><canvas id="cvW" aria-label="바람에 따라 퍼지는 연기의 상대 농도 그림"></canvas><div class="ctl">
        <label><span>바람이 불어오는 쪽 <output id="oF"></output></span><input type="range" id="rF" min="0" max="355" step="5" value="${o.from}"></label>
        <label><span>바람의 빠르기 <output id="oU"></output></span><input type="range" id="rU" min="1" max="10" step="0.5" value="${o.u}"></label>
        <div><label id="lC"><span>날씨 <output id="oC"></output></span></label><div class="seg" role="group" aria-labelledby="lC" id="seg">${'ABCDEF'.split('').map(c => `<button data-c="${c}">${c}</button>`).join('')}</div></div>
        <div class="read"><strong id="oH"></strong><p>우리 집 근처 연기의 진하기예요. 가장 진한 곳을 100으로 놓았어요.</p><p id="oI"></p></div></div></div>
      <p class="src">계산으로 만든 교육용 그림이에요. 실제 지도나 예측이 아니에요.</p>
      ${App.deep(`<p>높이 50 m에서 나온 연기가 바람을 타고 퍼질 때, 땅 가까이의 진하기를 가우시안 플룸 모델로 계산했어요. 100은 풍속 1 m/s, 안정도 D일 때 가장 진한 곳의 값이에요.</p><p>날씨의 A~F는 공기가 위아래로 섞이는 정도, 곧 대기안정도예요. 지형과 건물, 비, 바람의 변화는 넣지 않았어요.</p><p>집 안 농도의 비율은 일본에서 잰 예예요. 집과 날씨에 따라 달라요. 출처: ${App.cites('env-indoor')}</p><p class="terms">${['plume', 'stability'].map(k => App.term(k)).join('')}</p>`)}${App.quote('wind')}</section>
    <section><h2>세 가지를 바꿔 보면 보이는 것</h2><div class="three"><div><h3>바람의 방향</h3><p>같은 거리라도 바람이 불어 가는 쪽은 진하고, 옆이나 반대쪽은 옅어요. 그래서 대피 방향은 거리만으로 정하지 않아요.</p></div><div><h3>바람의 빠르기</h3><p>바람이 2배 빨라지면 같은 자리의 진하기는 절반이 돼요. 대신 연기가 더 빨리 도착해요.</p></div><div><h3>날씨</h3><p>A에 가까울수록 위아래로 잘 섞여 넓게 퍼져요. F에 가까울수록 좁고 길게 뻗어요.</p></div></div>
      <h2 style="margin-top:40px">${esc(why.title)}</h2><p>${esc(why.text)}</p>${App.deep(why.deep.map(x => `<p>${esc(x)}</p>`).join(''))}<p class="src">출처: ${App.cites(why.source)}</p>
      <div class="row"><a class="main" href="#phone">전화 연습으로 계속</a><a class="pill" href="#ai">더 알아보기: 원자력과 AI</a></div></section>`);
    const cv = $('cvW'); let geo = null;
    const conc = (x, y) => { const w = Plume.toWind(x * 1000, y * 1000, o.from + 90); return Plume.conc({ Q: 1, u: o.u, H: 50, cls: o.cls }, w.x, w.y) / Plume.REF * 100; };
    const draw = fit(cv, .74, (g, W, H) => {
      const k = W / SPAN, cx = W * .42, cy = H * .47; geo = { k, cx, cy, W, H }; const Q = 170, P = Math.round(Q * H / W), q = document.createElement('canvas'); q.width = Q; q.height = P; const c = q.getContext('2d'), im = c.createImageData(Q, P);
      for (let j = 0; j < P; j++) for (let i = 0; i < Q; i++) { const v = Dose.norm(conc(((i + .5) / Q * W - cx) / k, ((j + .5) / P * H - cy) / k), Plume.SCALE); im.data.set([...Dose.ramp(v), Math.min(225, v * 640)], (j * Q + i) * 4); } c.putImageData(im, 0, 0);
      g.fillStyle = '#19252b'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(190,215,225,.2)'; g.lineWidth = 1; for (const r of [1, 2, 3, 4]) { g.beginPath(); g.arc(cx, cy, r * k, 0, 7); g.stroke(); } g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, W, H);
      for (const r of W < 480 ? [2, 3, 4] : [1, 2, 3, 4]) txt(g, r + ' km', cx - r * k * .707, cy + r * k * .707, 13, 'rgba(230,240,244,.75)', 'center', 500);
      g.fillStyle = '#d4d8d6'; g.strokeStyle = '#10181d'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 17, cy + 13); g.lineTo(cx - 17, cy - 3); g.arc(cx, cy - 3, 17, Math.PI, 0); g.lineTo(cx + 17, cy + 13); g.closePath(); g.fill(); g.stroke(); drawIcon(g, 'trefoil', cx - 9, cy - 12, 18, '#17191a'); txt(g, '가상 발전소', cx, cy + 27, 14);
      const hx = cx + o.hx * k, hy = cy + o.hy * k; g.fillStyle = '#ff6a35'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx - 17, hy - 1); g.lineTo(hx, hy - 17); g.lineTo(hx + 17, hy - 1); g.lineTo(hx + 12, hy - 1); g.lineTo(hx + 12, hy + 14); g.lineTo(hx - 12, hy + 14); g.lineTo(hx - 12, hy - 1); g.closePath(); g.fill(); g.stroke(); txt(g, '우리 집', hx, hy + 28, 14);
      const a = o.from * Math.PI / 180, wx = W - 54, wy = 56; g.fillStyle = 'rgba(8,14,18,.82)'; g.beginPath(); g.arc(wx, wy, 38, 0, 7); g.fill(); g.save(); g.translate(wx, wy); g.rotate(a + Math.PI); drawIcon(g, 'arrow', -17, -17, 34, '#fff'); g.restore(); txt(g, '북', wx, wy - 46 + 0, 13, '#fff', 'center', 700);
      const v = conc(o.hx, o.hy), show = v => v < .01 ? '0.01 미만' : v < 1 ? v.toFixed(2) : v.toFixed(1), air = L.shelter.air; $('oH').textContent = show(v); $('oI').textContent = v < .01 ? '' : `문과 창문을 닫은 집 안이라면 약 ${show(v * air.low)}~${show(v * air.high)}이에요.`; $('oF').textContent = Pages.windName(o.from); $('oU').textContent = o.u + ' m/s'; $('oC').textContent = NOTE[o.cls]; $('seg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === o.cls));
    });
    $('rF').oninput = e => { o.from = +e.target.value; draw(); }; $('rU').oninput = e => { o.u = +e.target.value; draw(); }; $('seg').onclick = e => { if (e.target.dataset.c) { o.cls = e.target.dataset.c; draw(); } };
    const move = e => { const r = cv.getBoundingClientRect(); o.hx = (Math.max(22, Math.min(geo.W - 22, e.clientX - r.left)) - geo.cx) / geo.k; o.hy = (Math.max(22, Math.min(geo.H - 36, e.clientY - r.top)) - geo.cy) / geo.k; draw(); }; let drag = false;
    cv.onpointerdown = e => { drag = true; cv.setPointerCapture(e.pointerId); move(e); }; cv.onpointermove = e => { if (drag) move(e); }; cv.onpointerup = cv.onpointercancel = () => { drag = false; }; draw();
  };

  /* ── 전화 연습: 훈련을 하지 않아도 가족의 전화 카드만 모아 풀 수 있다 ── */
  Pages.phone = () => {
    const all = Cards.all(); let n = 0, right = 0;
    body(`<section><h1>전화 연습</h1><p>원전 근처 마을에 사는 가족이 전화로 물어요. 알맞은 답을 골라 보세요. 전화 상황은 지어낸 이야기이고, 행동요령은 지자체의 공식 문구예요.</p><div class="phone" id="ph"></div></section>`);
    const ask = () => {
      const c = all[n]; $('ph').innerHTML = `<p class="step">${n + 1} / ${all.length} <b class="c-${c.stage}">${esc(c.name)}</b></p><div class="glass" id="phC"></div>`;
      Cards.show($('phC'), c.card, { next: n + 1 < all.length ? '다음 전화 받기' : '결과 보기', answered: ok => { if (ok) right++; }, done: () => { n++; n < all.length ? ask() : end(); if (n < all.length) $('phC').scrollIntoView({ block: 'nearest' }); } });
    };
    const end = () => { App.state.phone = right; App.save(); $('ph').innerHTML = `<p class="big" role="status">${right} / ${all.length}</p><p>전화 ${all.length}통 중 ${right}통을 행동요령에 맞게 답했어요.</p><h2 style="margin-top:28px">실제 상황에서는 여기에서 안내가 와요</h2>${Pages.notice()}<div class="row"><a class="main" href="#quiz">퀴즈로 계속</a><button class="pill" id="phA">다시 풀기</button></div>`; $('phA').onclick = Pages.phone; };
    ask();
  };

  /* ── ④ 퀴즈와 설문 ── */
  /** 문제를 그린다. #quiz와 #ai의 '확인 문제'가 함께 쓴다 */
  Pages.questions = Q => Q.map((q, i) => `<div class="q" data-q="${i}"><h3>${i + 1}. ${esc(q.q)}</h3><div class="opts">${q.options.map((t, k) => `<button type="button" data-k="${k}">${esc(t)}</button>`).join('')}</div><div class="ex"></div></div>`).join('');
  /** box 안의 문제에 채점을 붙인다. 고르면 바로 풀이가 나오고, 다 풀면 done(맞힌 수)를 부른다 */
  Pages.answer = (box, Q, done) => {
    let n = 0, right = 0;
    box.querySelectorAll('.q').forEach(el => { const q = Q[+el.dataset.q], bs = [...el.querySelectorAll('button')]; bs.forEach((b, k) => b.onclick = () => {
      const ok = k === q.answer; bs.forEach((x, j) => { x.disabled = true; if (j === q.answer) { x.className = 'ok'; x.insertAdjacentHTML('afterbegin', icon('check')); } else if (j === k) { x.className = 'no'; x.insertAdjacentHTML('afterbegin', icon('close')); } });
      el.querySelector('.ex').innerHTML = `<div class="why" style="border:0"><p><b>${ok ? '맞았어요.' : '이 답이 맞지 않는 까닭:'}</b> ${esc(ok ? q.why : q.no[k])}</p>${ok ? '' : `<p><b>맞는 답: ${esc(q.options[q.answer])}</b> ${esc(q.why)}</p>`}<p><b>실제로 왜 중요할까요?</b> ${esc(q.real)}</p></div>${q.action ? App.quote(q.action) : ''}`;
      n++; if (ok) right++; if (n === Q.length && done) done(right);
    }); });
  };
  Pages.quiz = () => {
    const Q = App.data.quiz.quiz.filter(q => !q.part), sv = App.data.quiz.survey;
    body(`<section><h1>퀴즈 ${Q.length}문제</h1><p>훈련과 배우기에서 본 내용이에요. 고르면 바로 풀이가 나와요.</p>${Pages.questions(Q)}<div id="score" role="status"></div></section>
      <section><h2>마친 뒤 설문</h2><p>${App.state.pre ? '시작할 때와 같은 문항에 다시 답해 주세요. 무엇이 달라졌는지 볼 수 있어요.' : '시작 전 설문을 건너뛰어 전후 비교는 나오지 않아요. 그래도 답은 기록돼요.'}</p>${Survey.notice(sv, 'post')}<div style="max-width:800px">${Survey.form(sv, 'post')}<div class="row"><button class="main" id="pOk">답하고 내 기록 보기</button></div><p class="src" id="pErr" role="alert"></p></div></section>`);
    Pages.answer($('body'), Q, right => { App.state.quiz = right; App.state.quizOf = Q.length; App.save(); $('score').innerHTML = `<p class="big">${right} / ${Q.length}</p><p>${right < Q.length ? '틀린 문제의 풀이를 다시 읽어 보세요. ' : ''}아래 설문까지 마치면 기록이 완성돼요.</p>`; });
    $('pOk').onclick = () => { const v = Survey.read(sv, 'post'); if (!v) { $('pErr').textContent = '아직 고르지 않은 문항이 있어요.'; return; } App.state.post = v; App.save(); App.go('record'); };
  };

  /* ── 내 기록 ── */
  /** 설문 점수가 바라는 쪽으로 바뀌었는지. 불안감과 낯섦은 내려가는 쪽, 나머지는 올라가는 쪽이다 */
  const better = (sv, i, a, b) => (b - a) * (sv.low.includes(i) ? -1 : 1), avg = L => L.reduce((a, b) => a + b, 0) / L.length;
  Pages.record = () => { // Q는 그 사람이 푼 문제의 수다. 문제가 8개뿐이던 때의 기록에는 quizOf가 없다
    const st = App.state, S = App.data.scenario.stages, sv = App.data.quiz.survey, Q = st.quizOf || 8, cards = Cards.all().length, any = Object.keys(st.stages).length || st.quiz !== null || st.phone !== null || st.pre || st.post, row = (c, t, v) => `<div class="${c}"><span>${t}</span><i style="width:${v / 5 * 100}%"></i><b>${v}</b></div>`;
    const both = st.pre && st.post, ch = both ? Survey.both(sv, st.pre, st.post).map(i => better(sv, i, st.pre.q[i], st.post.q[i])) : [], sends = ['pre', 'post'].map(k => { const h = Survey.send(sv, k); return h && `<h3 class="sm">${k === 'pre' ? '시작 전 설문' : '마친 뒤 설문'}</h3>${h}`; }).join(''), up = ch.filter(v => v > 0).length, same = ch.filter(v => !v).length, log = App.log.get().map(r => ({ ...r, pre: Survey.fix(r.pre), post: Survey.fix(r.post) })); // 예전 모양의 기록도 읽는다
    body(`<section><h1>내 기록</h1>${any ? `<p>이 기기에만 저장돼요. 이름 같은 개인정보는 묻지도 저장하지도 않아요.</p><div class="wide"><table class="tbl"><thead><tr><th>단계</th><th>별</th><th>받은 양(가상)</th><th>흉부 X선으로</th><th>전화 답변</th><th>결과 카드</th></tr></thead><tbody>${Game.ORDER.map(id => { const r = st.stages[id]; return `<tr><td>${S[id].name}</td><td>${!r ? '아직' : id === 'tour' ? '둘러봄' : Game.stars(r.stars)}</td><td>${r ? Dose.text(r.dose) : '-'}</td><td>${r ? Dose.xray(r.dose).replace('흉부 X선 ', '') : '-'}</td><td>${r && r.cards ? r.right + '/' + r.cards : '-'}</td><td>${r && id !== 'tour' ? `<button type="button" class="pill small" data-share="${id}">만들기</button>` : '-'}</td></tr>`; }).join('')}<tr><td>전화 연습</td><td colspan="5">${st.phone === null ? '아직' : st.phone + ' / ' + cards}</td></tr><tr><td>퀴즈</td><td colspan="5">${st.quiz === null ? '아직' : st.quiz + ' / ' + Q}</td></tr></tbody></table></div>` : '<p>아직 기록이 없어요. 상황 훈련부터 시작해 보세요.</p>'}<div class="row"><a class="main" href="#home">${any ? '상황 훈련으로' : '훈련 시작'}</a>${any ? '<button class="pill" id="rCopy">결과 글로 복사</button><button class="pill" id="rNext">다음 사람에게 넘기기</button><button class="pill" id="rReset">기록 지우기</button>' : ''}</div><p class="src" id="rMsg" role="status">${any ? "'다음 사람에게 넘기기'를 누르면 설문 응답을 이름 없이 이 기기에 모아 두고 기록을 비워요." : ''}</p></section>
      ${st.pre || st.post ? `<section><h2>설문 응답</h2>${both ? `<p class="must">${ch.length}문항 가운데 ${up}문항이 바라는 쪽으로 바뀌었어요. ${same}문항은 그대로, ${ch.length - up - same}문항은 반대쪽이에요.</p>` : ''}<p>${both ? "1은 '전혀 아니다', 5는 '매우 그렇다'예요. '불안하다'와 '어려운 분야다'는 점수가 내려가는 쪽이 바라는 변화예요." : "전후 설문을 모두 마치면 변화를 견줄 수 있어요. 1은 '전혀 아니다', 5는 '매우 그렇다'예요."}</p><div class="pp">${sv.items.map((t, i) => `<div style="display:block;margin:0"><p style="font-size:16px">${esc(t)}</p>${st.pre && st.pre.q[i] ? row('be', '전', st.pre.q[i]) : ''}${st.post && st.post.q[i] ? row('af', '후', st.post.q[i]) : ''}</div>`).join('')}</div><p class="src">한 사람이 스스로 매긴 점수예요. 이것만으로 교육 효과가 있다고 말할 수는 없어요.</p>${quizOX(sv, st)}</section>` : ''}
      ${sends ? `<section id="send"><h2>설문 응답 보내기</h2>${sends}</section>` : ''}
      ${group(sv, log)}`);
    const next = $('rNext'), file = () => '\ufeff' + Survey.table(sv, log).map(L => L.map(x => /[",\n]/.test(x) ? `"${String(x).replace(/"/g, '""')}"` : x).join(',')).join('\r\n');
    if ($('gCsv')) { let sure = false; $('gCsv').onclick = () => Share.save(new Blob([file()], { type: 'text/csv;charset=utf-8' }), 'hyphen-survey.csv'); $('gClear').onclick = () => { if (!sure) { sure = true; $('gClear').textContent = '한 번 더 누르면 모두 지워요'; return; } App.log.set([]); Pages.record(); }; }
    document.querySelectorAll('[data-share]').forEach(b => b.onclick = () => { const r = st.stages[b.dataset.share]; Share.open({ id: b.dataset.share, stars: r.stars, dose: r.dose, min: r.min }); });
    if (!any) return; let sure = false;
    next.onclick = () => { if (!st.pre && !st.post) { $('rMsg').textContent = '모아 둘 설문 응답이 없어요. 설문을 건너뛰었다면 기록 지우기를 눌러 주세요.'; return; } if (!App.log.set(log.concat({ code: st.code, pre: st.pre, post: st.post, quiz: st.quiz, quizOf: st.quizOf, phone: st.phone, stars: Game.SCORED.map(id => st.stages[id] ? st.stages[id].stars : null) }))) { $('rMsg').textContent = '이 브라우저에서는 저장할 수 없어요.'; return; } App.reset(); App.go('home'); };
    $('rCopy').onclick = async () => { const t = ['방사선 비상 대피 훈련 결과', ...Game.SCORED.map(id => { const r = st.stages[id]; return `${S[id].name}: ${r ? `별 ${r.stars}/3, 가상 선량 ${Dose.text(r.dose)}(${Dose.xray(r.dose)}), 전화 ${r.right}/${r.cards}` : '하지 않음'}`; }), `평상시 견학: ${st.stages.tour ? '함' : '하지 않음'}`, `전화 연습: ${st.phone === null ? '하지 않음' : st.phone + '/' + cards}`, `퀴즈: ${st.quiz === null ? '하지 않음' : st.quiz + '/' + Q}`, `참여번호: ${st.code}`, ...[['사전', st.pre], ['사후', st.post]].map(([t, v]) => `${t} 설문: ${v ? v.q.join(' ') + (v.ox.length ? ' / ' + v.ox.join(' ') : '') : '없음'}`)].join('\n'); try { await navigator.clipboard.writeText(t); $('rMsg').textContent = '복사했어요.'; } catch (e) { $('rMsg').style.whiteSpace = 'pre-line'; $('rMsg').textContent = '복사가 막혀 있어 글로 보여 드려요.\n' + t; } };
    $('rReset').onclick = () => { if (!sure) { sure = true; $('rReset').textContent = '한 번 더 누르면 지워요'; return; } App.reset(); Pages.record(); };
  };
  /** O/X 문항의 답. 마친 뒤 설문까지 답해야 정답이 보인다. 먼저 보이면 뒤의 답이 달라지기 때문이다 */
  function quizOX(sv, st) {
    if (!st.post || !st.post.ox.length) return st.pre && st.pre.ox.length ? '<p class="sub">O/X 문항의 정답은 마친 뒤 설문까지 답하면 보여 드려요.</p>' : '';
    const was = i => st.pre && st.pre.ox.length ? `전 ${st.pre.ox[i]} → ` : '';
    return `<h3 class="sm">O/X 문항 <small>${st.pre && st.pre.ox.length ? `맞힌 수: 전 ${Survey.right(sv, st.pre)}, ` : '맞힌 수: '}후 ${Survey.right(sv, st.post)} / ${sv.ox.length}</small></h3><ul class="facts">${sv.ox.map((o, i) => `<li><b>정답 ${o.answer}</b> ${esc(o.text)}<small>내 답: ${was(i)}후 ${st.post.ox[i]}</small></li>`).join('')}</ul><div class="row"><a class="pill" href="#learn-myth">오해 vs 사실 카드 보기</a></div>`;
  }
  /** 이 기기에 모인 응답(이름 없음)의 평균 변화. 응답이 없으면 없다고 쓴다 */
  function group(sv, log) {
    const pair = log.filter(r => r.pre && r.post), n = pair.length, ox = pair.filter(r => r.pre.ox.length && r.post.ox.length), rate = k => avg(ox.map(r => Survey.right(sv, r[k]))) / sv.ox.length * 100;
    return `<section><h2>모은 설문 응답</h2>${!log.length ? "<p>아직 모인 응답이 없어요. 여러 사람이 차례로 쓸 때는 '다음 사람에게 넘기기'를 눌러 주세요. 응답이 이름 없이 이 기기에 쌓여요.</p>" : `<p>이 기기에 ${log.length}명의 응답이 있어요. 그중 ${n}명이 전후 설문에 모두 답했어요. 이름과 시각은 저장하지 않아요.</p>${n ? `<div class="wide"><table class="tbl"><thead><tr><th>재는 것</th><th>전 평균</th><th>후 평균</th><th>변화</th><th>바라는 쪽</th></tr></thead><tbody>${sv.keys.map((k, i) => { const had = pair.filter(r => Survey.both(sv, r.pre, r.post).includes(i)); if (!had.length) return ''; const a = avg(had.map(r => r.pre.q[i])), b = avg(had.map(r => r.post.q[i])), d = b - a; return `<tr><td>${esc(k)}</td><td>${a.toFixed(1)}</td><td>${b.toFixed(1)}</td><td>${d > 0 ? '+' : ''}${d.toFixed(1)}</td><td>${sv.low.includes(i) ? '내려감' : '올라감'}</td></tr>`; }).join('')}${ox.length ? `<tr><td>O/X 정답률</td><td>${rate('pre').toFixed(0)}%</td><td>${rate('post').toFixed(0)}%</td><td>${(rate('post') - rate('pre')).toFixed(0)}%p</td><td>올라감</td></tr>` : ''}</tbody></table></div>` : ''}<div class="row"><button class="pill" id="gCsv">엑셀용 파일(CSV)로 저장</button><button class="pill" id="gClear">모은 응답 지우기</button></div><p class="src">응답이 적으면 평균이 몇 사람의 답에 크게 흔들려요. 쓰지 않은 사람들과 견준 것도 아니에요. 그래서 변화가 모두 이 프로그램 덕분이라고 말할 수 없어요.</p>`}</section>`;
  }
})();
