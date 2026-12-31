/* hud.js — 휴대폰 훈련 화면의 글. 화면에 떠 있는 글 상자는 둘뿐이다.
   ① 위쪽 한 줄: 비상 단계 색, 받은 양, 남은 할 일 아이콘, 메뉴 단추. 줄 밑의 가는 띠는 지금 선량률의 색 눈금이다.
   ② 그 바로 밑의 안내 상자 하나: 조작 연습 → 방송과 알림 → 건물 설명 → 지금 할 일 순서로, 한 번에 하나만 보여 준다.
   걷는 길과 내 모습은 화면 가운데와 아래에 있으므로 하늘과 천장이 보이는 위쪽에 둔다. '접기'를 누르면 작은 단추만 남고, 새 할 일(6초)과 경고만 잠깐 펴진다.
   지도, 색 눈금, 벽의 효과, 시간, 지나간 알림은 '자세히'와 메뉴 창에 접어 둔다. 창이 열린 동안에는 훈련이 멈춘다.
   넓은 화면(PC, 태블릿)은 발표자료의 고글 화면 배치를 그대로 쓰고, 알림 기록 창만 함께 쓴다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s), Hud = window.Hud = {};
  let G = null, seen = '', open = null, job = '', until = 0, hush = ''; // G: js/game.js가 넘겨주는 함수 모음, seen: 지금 그려 둔 안내 상자의 내용, open: 열린 창, job·until: 접혀 있어도 새 할 일을 잠깐 펴 두는 때, hush: 손으로 접은 경고

  /** 휴대폰 배치를 쓸지: 세로로 든 휴대폰(폭 700 px까지)과 가로로 든 휴대폰(높이 530 px까지) */
  Hud.compact = false;
  Hud.fit = (w, h) => {
    const c = w <= 700 || h <= 530; Hud.compact = c; document.body.classList.toggle('compact', c); seen = '';
  };
  /** 한 장에 담을 글자 수: 휴대폰은 두 줄, 넓은 화면은 서너 줄 */
  Hud.limit = () => Hud.compact ? 42 : 110;

  const put = (id, t) => { const e = $(id); if (e.textContent !== t) e.textContent = t; };
  /** 지금 할 일(아직 마치지 않은 첫째). 통제 구역 피하기는 하는 일이 아니라 지킬 일이라 빼 둔다 */
  const todo = () => G.lv.tasks.find(k => k !== 'restricted' && !G.s.tasks[k]) || 'goal';
  const steps = () => G.lv.tasks.filter(k => k !== 'restricted');
  const text = k => { const T = App.data.scenario.guide, t = T[k === 'goal' && G.s.id === 'tour' ? 'end' : k]; return t; };
  const count = k => k === 'team' ? ` (${G.s.team.filter(p => p.called).length}/${G.s.team.length}명)` : k === 'spots' ? ` (${G.s.seen.length}/${G.lv.spots.length}곳)` : '';

  /** 안내 상자에 지금 무엇을 보여 줄지 고른다 */
  function pick() {
    const s = G.s, Q = G.Q; if (s.coachText) return { kind: 'coach', head: '조작 연습', text: s.coachText.join(' ') };
    if (Q.busy) { const m = Q.now; return { kind: 'msg', head: (m.from || '알림') + (m.n > 1 ? ` ${m.i + 1}/${m.n}` : ''), text: m.text, warn: m.warn, btn: Q.left ? '다음' : '닫기' }; }
    if (s.info) return { kind: 'spot', head: s.info.name, text: Notice.pages(s.info.text, 40)[0], btn: '자세히' };
    const k = todo(), L = steps(); return { kind: 'task', head: `할 일 ${L.indexOf(k) + 1}/${L.length}`, text: text(k).now + count(k), btn: '자세히' };
  }
  /** 안내 상자를 접어 둘지. 접어 두어도 경고와 새 할 일(6초)은 펴서 보여 준다 */
  Hud.folded = (c, now) => {
    if (c.kind === 'task' && c.text.split(' (')[0] !== job) { job = c.text.split(' (')[0]; until = now + 6000; }
    if (!c.warn) hush = ''; // 접어 넘긴 경고도 다음에 또 나오면 다시 펴서 보여 준다
    return !!App.state.fold && !(c.warn && hush !== c.text) && !(c.kind === 'task' && now < until);
  };
  function fold() { const c = pick(), shut = Hud.folded(c, performance.now()); until = 0; hush = shut ? '' : c.text; App.state.fold = !shut; App.save(); seen = ''; Hud.draw(); }
  /** 화면을 그린다. js/game.js의 hud()가 1초에 열 번쯤 부른다 */
  Hud.draw = function () {
    if (!Hud.compact || !G.s) return; const s = G.s, lv = G.lv, c = pick(), shut = Hud.folded(c, performance.now()), key = [c.kind, c.head, c.text, c.btn, shut].join('|');
    put('cStage', s.id === 'tour' ? '견학' : s.c.name.replace('비상', '')); put('cSum', s.xr ? Dose.num(s.dose) + ' µSv' : '고글 꺼짐');
    $('cRate').style.left = Dose.norm(s.rate, lv.scale) * 100 + '%'; $('hBar').classList.toggle('late', !!lv.limit && s.sec > lv.limit * .75); $('hBar').classList.toggle('alarm', Dose.norm(s.rate, lv.scale) > .6);
    const now = todo(), icons = steps().filter(k => !s.tasks[k]).map(k => `<li class="${k === now ? 'now' : ''}">${icon(G.LABEL[k][1])}</li>`).join('') + (s.entered ? `<li class="bad">${icon('hand')}</li>` : ''), left = steps().filter(k => !s.tasks[k]).length;
    if ($('cTasks').dataset.v !== icons) { $('cTasks').dataset.v = icons; $('cTasks').innerHTML = icons; $('cTasks').setAttribute('aria-label', `남은 할 일 ${left}가지${s.entered ? `, 통제 구역에 ${s.entered}번 들어감` : ''}`); }
    if (key !== seen) { seen = key; $('hGuide').className = 'k-' + c.kind + (c.warn ? ' warn' : '') + (shut ? ' shut' : ''); put('gWho', c.head); put('gText', c.text); $('gText').hidden = shut; $('gMore').hidden = !c.btn || shut; put('gMore', c.btn || ''); put('gFold', shut ? '펴기' : '접기'); $('gFold').setAttribute('aria-expanded', !shut); $('gFold').setAttribute('aria-label', shut ? '안내 글 펴기' : '안내 글 접기'); }
    const gx = s.goal.x - s.x, gz = s.goal.z - s.z; put('gDist', Math.round(Math.hypot(gx, gz)) + ' m'); $('gArrow').style.transform = `rotate(${Math.atan2(gx, -gz) + s.yaw}rad)`;
  };

  /* ── 자세히 · 메뉴 · 알림 기록 창 ── */
  const row = (name, v, more) => `<li><span>${name}</span><b>${v}</b>${more ? `<small>${more}</small>` : ''}</li>`;
  function info() {
    const s = G.s, lv = G.lv, k = todo(), t = text(k), p = s.info;
    const spot = p ? `<h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>${p.more ? `<p>${esc(p.more)}</p>` : ''}<p class="cite">출처: ${App.cites(p.source)}</p>` : '';
    const list = lv.tasks.map(q => { const ok = s.tasks[q], hand = q === 'restricted'; return `<li class="${ok ? 'ok' : q === k ? 'now' : ''}">${icon(ok ? 'check' : G.LABEL[q][1])}<span>${G.taskName(q)}${count(q)}${hand ? `<small>${s.entered ? `${s.entered}번 들어갔어요. ${G.LIMIT}번이면 훈련이 멈춰요.` : '노란 선 안쪽에는 들어가지 않아요.'}</small>` : ''}</span></li>`; }).join('');
    const wall = s.cut > 1 ? row('벽이 막는 중', `약 1/${Number(s.cut.toPrecision(s.cut < 10 ? 1 : 2)).toLocaleString('en-US')}로 줄음`, `벽이 없다면 ${Dose.num(s.open)} µSv/h인 자리예요.`) : '';
    return `${spot}<h3>지금 할 일</h3><p class="key">${esc(t.now)}</p><p>${esc(t.more)}</p>
      <h3>할 일 전체</h3><ul class="wTasks">${list}</ul>
      <h3>지금 상태</h3><ul class="wRows">${row('지금 선량률', Dose.num(s.rate) + ' µSv/h', Dose.state(s.rate, lv.background))}${row('지금까지 받은 양', Dose.num(s.dose) + ' µSv', Dose.xray(s.dose))}${wall}${row(esc(s.goalName), Math.round(Math.hypot(s.goal.x - s.x, s.goal.z - s.z)) + ' m 남음')}${lv.limit ? row('발령 뒤 지난 시간', `${G.minutes(s.sec)}분`, `${G.minutes(lv.limit)}분 안에 모여요.`) : ''}</ul><p class="sub">선량 값은 모두 게임용 가상 값이에요.</p>
      <h3>지도</h3><canvas id="wMap" width="680" height="560" aria-label="내 주변 지도와 안내 경로"></canvas><p class="sub">흰 화살표가 나, 초록 선이 안내 경로예요. 밝은 색일수록 선량률이 높아요.</p>
      <details class="fold"><summary>색 눈금 보기</summary><div class="wRamp"><canvas id="wRamp" width="128" height="1"></canvas><ol>${lv.ticks.map(v => `<li style="left:${Dose.norm(v, lv.scale) * 100}%">${v.toLocaleString('en-US')}</li>`).join('')}</ol></div><p class="sub">단위는 µSv/h(1시간에 받는 양)예요. 화면 위쪽 가는 띠의 흰 점이 지금 자리의 값이에요.</p></details>
      <details class="fold"><summary>지나간 알림 ${G.Q.log.length}개 다시 보기</summary>${log()}</details>`;
  }
  const log = () => G.Q.log.length ? `<ol class="wLog">${G.Q.log.slice().reverse().map(m => `<li class="${m.warn ? 'warn' : ''}"><b>${esc(m.from || '알림')}</b> <small>${esc(m.when)}</small><p>${esc(m.text)}</p></li>`).join('')}</ol>` : '<p>아직 지나간 알림이 없어요.</p>';
  function menu() {
    const b = (id, ic, name) => `<button type="button" data-do="${id}">${icon(ic)}${name}</button>`, full = document.documentElement.requestFullscreen; // 아이폰에는 전체 화면이 없다
    return `<div class="wMenu">${b('xr', 'goggles', G.s.xr ? 'XR 고글 끄기' : 'XR 고글 켜기')}${b('view', 'view', App.state.view3 ? '1인칭으로 보기' : '3인칭으로 보기')}${b('sound', Snd.on ? 'sound' : 'mute', Snd.on ? '소리 끄기' : '소리 켜기')}${full ? b('full', 'full', document.fullscreenElement ? '전체 화면 끝내기' : '전체 화면') : ''}${b('log', 'list', '알림 기록')}${b('info', 'monitor', '할 일과 지도')}${b('about', 'goggles', 'XR이 뭐예요?')}</div><h3>보기 설정</h3>${G.prefs()}<div class="row"><button type="button" class="pill" data-do="leave">훈련 나가기</button></div>`;
  }
  const VIEW = { info: ['자세히', info], menu: ['메뉴', menu], log: ['알림 기록', log] };
  /** 창에 내용을 넣는다. 이미 열려 있으면 내용만 바꾼다 */
  function show(kind) {
    $('wName').textContent = VIEW[kind][0]; $('wBody').innerHTML = VIEW[kind][1](); $('wBody').scrollTop = 0;
    if ($('wMap')) G.map($('wMap')); const r = $('wRamp'); if (r) { const g = r.getContext('2d'); for (let i = 0; i < 128; i++) { g.fillStyle = Dose.css(i / 127); g.fillRect(i, 0, 1, 1); } }
  }
  Hud.sheet = function (kind) { if (open || !G.s || G.s.mode !== 'play' || !$('sheet').showModal) return; const resume = G.hold(); open = { resume }; show(kind); $('sheet').showModal(); $('wBody').focus({ preventScroll: true }); };
  /** 창을 닫고 훈련을 잇는다. f는 닫은 뒤에 할 일 */
  function shut(f) { if (!open) return; const o = open; open = null; $('sheet').close(); o.resume(); if (f) f(); }
  Hud.hide = () => shut();

  Hud.init = function (game) {
    G = game; const d = $('sheet'), box = $('hGuide'); $('bMenu').innerHTML = icon('menu'); $('gArrow').innerHTML = icon('arrow'); $('bLog').innerHTML = icon('list'); $('cRate').parentNode.style.background = `linear-gradient(90deg,${[0, .125, .25, .375, .5, .625, .75, .875, 1].map(v => Dose.css(v)).join(',')})`;
    $('wClose').onclick = $('wBack').onclick = () => shut(); d.addEventListener('cancel', e => { e.preventDefault(); shut(); }); d.addEventListener('close', () => shut()); d.addEventListener('click', e => { if (e.target === d) shut(); });
    d.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b) return; const k = b.dataset.do; if (VIEW[k]) show(k); else shut(G.does[k]); });
    // 왼쪽 원을 잡고 걷는 동안 다른 손가락으로 눌러도 되도록 touchend를 받는다. 이때 뒤따라오는 click은 막아서 새로 열린 창이 잘못 눌리지 않게 한다
    const tap = (id, f) => { $(id).addEventListener('touchend', e => { e.preventDefault(); f(); }, { passive: false }); $(id).onclick = f; };
    tap('bMenu', () => Hud.sheet('menu')); tap('bDose2', G.explain);
    const more = () => { const c = pick(); if (c.kind === 'msg') G.next(); else if (c.btn) Hud.sheet('info'); };
    tap('gMore', more); tap('gFold', fold);
    // 안내 상자 위에서 시작한 끌기는 둘러보기로 쓰고(js/game.js), 톡 누른 것만 '다음'으로 받는다. 걷는 손가락이 있어도 되도록 click이 아니라 손가락의 움직임으로 가린다
    let from = null; box.addEventListener('pointerdown', e => { from = e.target.closest('button') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; });
    addEventListener('pointerup', e => { if (!from || e.pointerId !== from.id) return; const quick = Math.hypot(e.clientX - from.x, e.clientY - from.y) < 12 && performance.now() - from.t < 500; from = null; if (!quick || !G.s || G.s.mode !== 'play') return; if ($('hGuide').classList.contains('shut')) fold(); else if (G.Q.busy) G.next(); });
  };
})();
