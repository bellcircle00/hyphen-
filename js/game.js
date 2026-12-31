/* game.js — 훈련 게임. 조작, 선량 기록, 임무, 고글 HUD, 결과 화면.
   체력이나 게임 오버는 없다. 방사선은 받는 동안 아무 느낌이 없으므로, 받은 양은 별점(ALARA)과 비교 기준으로만 보여 준다.
   훈련이 중간에 멈추는 것은 집결 시간을 넘겼을 때와 통제 구역에 세 번 들어갔을 때뿐이다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => App.esc(s);
  const ORDER = ['tour', 'white', 'blue', 'red'], SCORED = ORDER.slice(1), ICON = { tour: 'pin', white: 'trefoil', blue: 'shield', red: 'trefoil' };
  const LABEL = {
    station: ['개인선량계 받기', 'badge'], spots: ['건물 설명 듣기', 'pin'], xr: ['XR 껐다 켜 보기', 'goggles'], jump: ['배관 뛰어넘기', 'jump'], restricted: ['통제 구역 피하기', 'hand'],
    team: ['팀원 부르기', 'people'], wind: ['바람 변화 살피기', 'wind'], decon: ['오염검사 받기', 'shower'], goal: ['집결장소로 가기', 'run']
  };
  const EYE = 1.65, STEP = .3, WALK = 2.1, RISE = .65, LIMIT_IN = 3, still = matchMedia('(prefers-reduced-motion:reduce)');
  /** 연출을 차분하게 할지: 기기의 '움직임 줄이기'나 게임 설정 */
  const calm = () => still.matches || !!App.state.calm;
  let T = null, gl = null, cam = null, world = null, lv = null, s = null, raf = 0, last = 0, clock = 0, paused = true, hudAt = 0, mapBase = null, soft = null;
  const P = Pace.make(); // 화질 조절(js/pace.js)
  /** 화질 설정: auto(자동), sharp(선명하게), smooth(부드럽게) */
  const gfx = () => App.state.gfx || 'auto';
  /** 단순한 재질로 그릴지: 그래픽 장치가 없거나(soft), '부드럽게'를 골랐거나, 해 보니 느린 기기였을 때(slow) */
  const light = () => soft || gfx() === 'smooth' || App.state.slow > 0;
  const Q = Notice.make(() => Hud.limit()); // 안내 글의 차례(js/notice.js)
  const keys = new Set(), look = { id: null, x: 0, y: 0 }, stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };

  /* ── 준비 ── */
  function init() {
    const g = $('hRamp').getContext('2d'); for (let i = 0; i < 64; i++) { g.fillStyle = Dose.css(1 - i / 63); g.fillRect(0, i, 1, 1); }
    $('hGoalIcon').innerHTML = icon('people'); $('hArrow').innerHTML = icon('arrow'); $('bJump').innerHTML = icon('jump') + '<span>점프</span>'; runButton(); $('bFull').innerHTML = icon('full'); $('bExit').innerHTML = icon('close');
    controls(); applyPrefs(); resize(); new ResizeObserver(resize).observe($('visor')); xrButton(); soundButton(); moreButton();
    Hud.init({ get s() { return s; }, get lv() { return lv; }, Q, LABEL, LIMIT: LIMIT_IN, taskName, minutes, prefs, hold, explain: () => explain(), next: nextMsg, map: cv => drawMap(cv, [{ pts: s.guide, color: '#3be477', w: 7 }], { me: true, window: 130, labels: true }), does: { about: () => explain('xr'), xr: toggleXR, view: toggleView, sound: () => $('bSound').click(), full: () => $('bFull').click(), leave } });
  }
  /** 3D 화면 준비. 3D 파일(라이브러리, 사람 모델)은 훈련을 시작할 때 처음 불러온다(App.need3D) */
  function setup() {
    if (cam) return; T = window.THREE; cam = new T.PerspectiveCamera(72, 1, .12, 1800); cam.rotation.order = 'YXZ';
    World.soft = soft = noGPU();
    try {
      gl = new T.WebGLRenderer({ canvas: $('gl'), antialias: !soft, powerPreference: 'high-performance' });
      gl.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id); // 가까운 것부터 그린다. 뒤에 가려질 곳을 칠하지 않아 느린 기기에서 약 30% 빠르다
      gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.12;
    } catch (e) { gl = null; }
    resize();
  }
  /** 그래픽 카드를 쓰지 못하고 CPU로 그리는 브라우저인지(오래된 컴퓨터, 그래픽 가속을 꺼 둔 크롬) */
  function noGPU() {
    try { const c = document.createElement('canvas').getContext('webgl'), i = c.getExtension('WEBGL_debug_renderer_info'), n = c.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : c.RENDERER); const x = c.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(n); } catch (e) { return false; }
  }
  /** 화면 1칸에 그릴 점의 수. 느린 기기에서는 전체가 210만 점(1920×1080)을, 그래픽 장치도 없으면 100만 점('선명하게'는 150만 점)을 넘지 않게 한다 */
  const dots = (w, h, q) => Math.min(devicePixelRatio || 1, light() ? Math.min(1, Math.sqrt((!soft ? 2.1e6 : gfx() === 'sharp' ? 1.5e6 : 1e6) / (w * h))) : w * h > 1.4e6 ? 1.25 : 1.6) * q;
  function resize() {
    const v = $('visor'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return; const was = Hud.compact; Hud.fit(w, h); if (was !== Hud.compact && s) hud();
    frame(w, h - (Hud.compact ? $('hBar').offsetHeight || 52 : 0)); if (!cam) return; if (gl) { gl.setPixelRatio(dots(w, h, P.q)); gl.setSize(w, h, false); }
    cam.aspect = w / h; cam.fov = cam.base = w < h ? 84 : 72; cam.updateProjectionMatrix(); if (world && gl) gl.render(world.scene, cam);
  }
  /** 고글 테두리: 발표자료 화면처럼 위는 살짝 볼록하고 아래 가운데가 올라온 모양 */
  function frame(w, h) {
    const m = Math.min(30, w * .024), t = Math.min(26, h * .032), k = Math.min(110, w * .11, h * .17), b = h - t * 1.3, dip = Math.min(24, h * .03);
    const p = `M${m + k},${t + 7}Q${w / 2},${-t * .35} ${w - m - k},${t + 7}Q${w - m - k * .2},${t + 14} ${w - m},${t + k * .92}Q${w + m * .15},${h * .5} ${w - m * 1.5},${b - k * .72}Q${w - m * 1.7 - k * .16},${b} ${w - m * 1.5 - k},${b}Q${w * .68},${b - dip * .5} ${w / 2},${b - dip}Q${w * .32},${b - dip * .5} ${m * 1.5 + k},${b}Q${m * 1.7 + k * .16},${b} ${m * 1.5},${b - k * .72}Q${-m * .15},${h * .5} ${m},${t + k * .92}Q${m + k * .2},${t + 14} ${m + k},${t + 7}Z`;
    const f = $('frame'); f.setAttribute('viewBox', `0 0 ${w} ${h}`); f.children[0].setAttribute('d', `M-9,-9H${w + 9}V${h + 9}H-9Z${p}`); f.children[0].setAttribute('fill-rule', 'evenodd'); f.children[1].setAttribute('d', p);
  }
  const stageClass = id => { $('blk').className = ''; $('visor').className = (id ? 's-' + id : '') + (matchMedia('(pointer:coarse)').matches ? ' touch' : ''); };

  const taskName = k => k === 'goal' && s.id === 'tour' ? '견학 끝나는 곳으로 가기' : LABEL[k][0];
  /** 스테이지의 지도와 선량. i는 ORDER의 순서 */
  function level(i) {
    const L = App.data.levels, v = new Dose.Level(L.levels[i], App.data.site, L.common); v.i = i;
    const about = App.data.site.guide.concat(Object.assign({ id: 'rate' }, App.data.scenario.stages.tour.rate)); v.spots = (v.spots || []).map(p => Object.assign({}, about.find(a => a.id === p.id), p)); return v;
  }
  function clear() { if (world) { world.dispose(); world = null; } mapBase = null; }

  /* ── 게임 설정: 기기에 저장하고 바로 적용한다. 첫 화면과 브리핑 창에 같은 것이 나온다 ── */
  const PREFS = [['calm', '연출 차분하게', '흔들림과 번쩍임을 끄고 사이렌과 폭발음을 작게 해요'], ['big', '글씨 크게', '훈련 화면과 배우기 화면의 글자를 키워요'], ['two', '두 손 조작(터치)', '원을 옆으로 밀면 옆으로 걸어요. 끄면 한 손으로 걷고 돌 수 있어요']];
  const GFX = [['auto', '자동'], ['sharp', '선명하게'], ['smooth', '부드럽게']];
  const prefs = short => `<div class="prefs">${PREFS.filter(([k]) => !short || k !== 'two').map(([k, name, how]) => `<label title="${how}"><input type="checkbox" data-p="${k}"${App.state[k] ? ' checked' : ''}><span>${name}${short ? '' : `<small>${how}</small>`}</span></label>`).join('')}<label class="gfx"><span>화질</span><select data-p="gfx">${GFX.map(([v, name]) => `<option value="${v}"${gfx() === v ? ' selected' : ''}>${name}</option>`).join('')}</select>${short ? '' : '<small>자동은 기기에 맞춰요. 흐리면 선명하게, 끊기면 부드럽게를 골라요</small>'}</label></div>`;
  function applyPrefs() { Snd.soft = calm(); document.body.classList.toggle('bigtext', !!App.state.big); if (world) world.setLight(light()); }
  addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.p; if (!k) return; App.state[k] = k === 'gfx' ? e.target.value : e.target.checked; if (k === 'gfx') App.state.slow = 0; App.save(); if (k === 'gfx') P.reset(e.target.value === 'smooth' ? .75 : 1); applyPrefs(); if (k === 'gfx') resize(); });

  /* ── 첫 화면: 멈춘 그림 한 장(img/home.webp)이라 3D 파일을 기다리지 않는다 ── */
  function home() {
    const sc = App.data.scenario.stages; s = null; clear(); stageClass(''); $('hud').hidden = true; $('veil').hidden = true; $('home').hidden = false; $('load').hidden = true; keys.clear();
    $('stages').innerHTML = ORDER.map((id, i) => { const r = App.state.stages[id]; return `<button data-i="${i}" class="c-${id}"><strong>${icon(ICON[id])}${sc[id].name}</strong><span>${sc[id].range}</span>${!r ? '<span>아직 하지 않음</span>' : id === 'tour' ? '<span>둘러봄</span>' : stars(r.stars)}</button>`; }).join('');
    $('homePrefs').innerHTML = prefs(true);
    $('stages').querySelectorAll('button').forEach(b => b.onclick = () => enter(+b.dataset.i));
    $('bStart').onclick = () => enter(Math.max(0, ORDER.findIndex(id => !App.state.stages[id])));
  }
  /** 훈련에 들어가기: 처음이면 '선량이 뭐예요?' 카드 3장을 먼저 보여 준다. 읽는 동안 3D 파일을 미리 받는다 */
  function enter(i) { Snd.start(); App.need3D().catch(() => { /* 브리핑 창에서 다시 받는다 */ }); Intro.once(() => brief(i)); }
  const stars = n => `<span class="stars" role="img" aria-label="별 3개 중 ${n}개">${[0, 1, 2].map(i => icon('star', i < n ? '' : 'off')).join('')}</span>`;

  /* ── 대화창 ── */
  function panel(html, wide) { $('panel').innerHTML = html; $('panel').classList.toggle('wide', !!wide); $('veil').hidden = false; $('panel').scrollTop = 0; $('panel').focus({ preventScroll: true }); if (s) keys.clear(); }
  const closePanel = () => { $('veil').hidden = true; $('gl').focus && document.activeElement.blur(); };
  const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };

  const KEYS = '<span><b>W A S D · ↑ ↓</b> 걷기</span><span><b>Shift 누른 채 이동</b> 달리기</span><span><b>R</b> 계속 달리기 켜고 끄기</span><span><b>마우스 끌기 · ← →</b> 둘러보기</span><span><b>스페이스</b> 점프</span><span><b>E</b> 상호작용</span><span><b>V</b> XR 켜고 끄기</span><span><b>I</b> 지도와 눈금 보기</span><span><b>C</b> 1인칭·3인칭</span><span><b>Enter</b> 다음 안내 글</span><span><b>L</b> 지나간 알림</span>',
    TOUCH = '<span><b>왼쪽 원을 위로</b> 걷기</span><span><b>원을 옆으로</b> 그쪽으로 돌기(한 손 조작)</span><span><b>달리기 버튼</b> 걷기·달리기 바꾸기</span><span><b>화면 끌기</b> 둘러보기</span><span><b>점프 버튼</b> 뛰어넘기</span><span><b>자세히</b> 할 일 설명과 지도</span><span><b>안내 상자 누르기</b> 다음 글 보기</span><span><b>접기 · 펴기</b> 안내 상자 작게 하기</span><span><b>위쪽 메뉴 ≡</b> 고글, 1인칭·3인칭, 소리, 지나간 알림</span>';
  /** 브리핑 창을 먼저 띄우고, 뒤에서 3D 화면을 준비한다. quick이면 창 없이 바로 시작한다 */
  function brief(i, quick) {
    const id = ORDER[i], c = App.data.scenario.stages[id]; clear(); closePanel(); $('home').hidden = true; $('hud').hidden = true; $('load').hidden = false; $('load').textContent = '고글을 켜는 중'; stageClass(id);
    lv = level(i); const st = lv.start, g = lv.goal;
    const mine = s = { mode: 'brief', i, id, c, x: st.x, z: st.z, yaw: st.yaw, pitch: 0, ...Jump.make(), pace: 0, mx: 0, mz: 0, gait: 1, sprint: false, rate: lv.rate(st.x, st.z), dose: 0, sec: 0, track: [{ x: st.x, z: st.z }], trackAt: 0, tasks: {}, seen: [], entered: 0, inside: false, goal: g, goalName: id === 'tour' ? '견학 끝나는 곳' : '집결장소', team: (lv.team || []).map(p => ({ x: p.x, z: p.z, spot: p.spot, called: false })), xr: true, wind: 0, decon: 0, bob: 0, right: 0, act: null, guide: null, guideAt: 0, booms: (lv.booms || []).slice(), calls: (c.calls || []).slice(), shoutAt: 6, beepAt: 0, run: 0, log: [], logAt: 0, walked: 0, turned: 0, coach: App.state.coached ? 0 : 1 };
    Q.clear(); Q.log.length = 0; s.guide = route();
    const go = () => { closePanel(); s.mode = 'play'; if (world) world.live = true; $('visor').classList.add('live'); Snd.start(); if (lv.siren) Snd.siren(lv.siren); Snd.voice(c.radio); cast(c.radio); coach(); };
    if (!quick) {
      const tour = id === 'tour', far = lv.crisis > 1;
      panel(`<h2 class="c-${id}">${c.name} · ${c.range} <small class="nth">4단계 중 ${i + 1}번째</small></h2>
        <p class="key">${tour ? '사고가 없는 날에도 방사선은 있어요. 얼마나 있는지 선량계로 확인해 봐요.' : '선량 값은 모두 게임용 가상 값이에요. 실제 방사선은 느낌이 없어 재어 봐야만 알 수 있어요.'}</p>
        <p>${esc(c.story)}</p>
        ${c.where ? `<ul class="where" aria-label="나와 가족이 있는 곳">${c.where.map(([who, at]) => `<li><b>${esc(who)}</b>${esc(at)}</li>`).join('')}</ul>` : ''}
        ${lv.windShift ? `<p class="must">${esc(App.data.actions.windNote)}</p>` : ''}
        <div class="cmp brief"><canvas id="bMap" class="site" width="1020" height="900" aria-label="발전소 부지 지도와 안내 경로"></canvas><div><ul class="todo">${lv.tasks.map(k => `<li>${icon(LABEL[k][1])}${taskName(k)}</li>`).join('')}${lv.limit ? `<li>${icon('run')}발령 후 ${minutes(lv.limit)}분 안에 집결</li>` : ''}</ul>${c.cause ? `<div class="plantnow"><p><b>무슨 일이 일어났나요?(지어낸 사고)</b> ${esc(c.cause)}</p><ul>${c.plant.map(t => `<li>${icon('check')}${esc(t)}</li>`).join('')}</ul></div>` : ''}</div></div>
        <p class="xrline">색, 초록 길, 글 안내판, 노란 선은 XR 고글이 겹쳐 그린 그림이에요. <button type="button" class="word" data-intro="xr">XR이 뭐예요?</button></p><details class="fold"><summary>조작키와 게임 설정 보기</summary><div class="keys">${$('visor').classList.contains('touch') ? TOUCH : KEYS}</div>${prefs()}<p class="sub">게임 속 1초는 실제 ${lv.minutesPerSecond * 60}초로 계산해요. 부지는 공개된 원자로(APR1400) 배치를 단순하게 만든 가상 발전소예요.</p></details>
        <div class="row hold"><button class="main" id="pGo" disabled>불러오는 중</button><button class="pill" id="pBack">처음으로</button></div>
        <p class="sub">부지 안 방송과 대사는 지어낸 것이에요.${tour ? '' : ' 훈련 끝에 나오는 주민 행동요령은 공식 문구예요.'}${far ? ' 불과 폭발음, 뛰는 사람들은 연출이에요. 소리와 화면 흔들림이 나와요. 위 설정의 \'연출 차분하게\'로 줄일 수 있어요.' : ''}</p>`, true);
      drawMap($('bMap'), [{ pts: s.guide, color: '#3be477', w: 6 }], { me: true, labels: true }); on('pBack', leave);
    }
    App.need3D().then(() => Photos.sky(lv.sky)).then(() => new Promise(r => setTimeout(r, 40))).then(() => {
      if (s !== mine) return; setup(); if (!gl) throw new Error('webgl'); build(); $('load').hidden = true; $('hud').hidden = false; tick(0);
      if (quick) { go(); return; } const b = $('pGo'); if (b) { b.disabled = false; b.textContent = id === 'tour' ? '고글 쓰고 견학 시작' : '고글 쓰고 출발'; on('pGo', go); b.focus({ preventScroll: true }); }
    }).catch(e => {
      if (s !== mine) return; console.error(e); $('load').hidden = true; const no = e.message === 'webgl';
      panel(`<h2>${no ? '이 브라우저에서는 3D 화면을 열 수 없어요' : '3D 파일을 불러오지 못했어요'}</h2><p>${no ? '최신 크롬이나 사파리에서 열어 주세요. 아래 화면은 여기서도 볼 수 있어요.' : '인터넷 연결을 확인하고 다시 눌러 주세요.'}</p><div class="row">${no ? '' : '<button class="main" id="pAgain">다시 불러오기</button>'}<a class="pill" href="#learn">방사선 바로 알기</a><a class="pill" href="#phone">전화 연습</a><button class="pill" id="pBack">처음으로</button></div>`); on('pAgain', () => brief(i, quick)); on('pBack', leave);
    });
  }
  /** 3D 세상을 세우고 사람들을 놓는다 */
  function build() {
    world = World.build(lv, gl); world.setXR(true, true); world.setGoal(s.goal); s.team.forEach((t, k) => { t.m = world.addPerson('abc'[k], t.x, t.z, k * 2 + 1, ['nervous', 'look', 'phone'][k]); });
    world.setGuide(s.guide); world.startCrowd(s.goal); world.scatter(s.guide); world.onSpark = v => Snd.spark(v); world.setLight(light()); P.start(); resize(); hudInit();
  }
  function leave() { s = null; Snd.quiet(); hush(); closePanel(); App.go('home'); }
  /** 게임 속 초를 가상 시간(분)으로 */
  const minutes = sec => Math.floor(sec * lv.minutesPerSecond);

  /** 안내 경로: 아직 받지 않은 선량계, 듣지 않은 설명, 부르지 않은 팀원, 오염검사 게이트를 거쳐 간다 */
  function route() {
    return Route.chain(lv, { x: s.x, z: s.z }, (lv.station && !s.tasks.station ? [{ x: lv.station.x, z: lv.station.z + 1.5 }] : []).concat(lv.spots.filter(p => !s.seen.includes(p.id)), s.team.filter(t => !t.called).map(t => t.spot), s.wind === 2 && !s.tasks.decon ? [lv.decon] : []), s.goal, 'alara');
  }

  /* ── HUD ── */
  function hudInit() {
    const c = s.c; $('hStage').innerHTML = icon(ICON[s.id]) + `<div><strong>${c.name}</strong><span id="hTime">${c.range}</span></div>`;
    $('hTicks').innerHTML = lv.ticks.map(v => `<li style="top:${100 - Dose.norm(v, lv.scale) * 100}%">${v.toLocaleString('en-US')}</li>`).join('');
    viewButton(); runButton(); ($('visor').classList.contains('touch') ? $('hud') : $('hTools')).prepend($('bRun')); $('hGoalName').textContent = s.goalName; $('hMsg').hidden = true; $('hAct').hidden = true;
    const cv = $('map'); cv.width = 440; cv.height = 380; $('hInfo').hidden = true; tasksHud(); xrButton(); moreButton();
  }
  function tasksHud() {
    let now = false; $('hTasks').innerHTML = lv.tasks.map(k => {
      let [t, ic] = LABEL[k], cls = '', done = s.tasks[k];
      if (k === 'restricted') { if (s.entered) { cls = 'bad'; t = `통제 구역 진입 ${s.entered}/${LIMIT_IN}회`; } }
      else { if (k === 'team') t += ` ${s.team.filter(p => p.called).length}/${s.team.length}`; if (k === 'spots') t += ` ${s.seen.length}/${lv.spots.length}`; if (done) { cls = 'ok'; ic = 'check'; } else if (!now) { cls = 'now'; now = true; t = `<em>${lv.tasks.indexOf(k) + 1 - (lv.tasks.indexOf('restricted') >= 0 && lv.tasks.indexOf('restricted') < lv.tasks.indexOf(k) ? 1 : 0)}/${lv.tasks.filter(q => q !== 'restricted').length}</em>` + t; } }
      return `<li class="${cls}">${icon(ic)}${t}</li>`;
    }).join('');
  }
  /* 안내 글: 겹치면 차례를 기다리고(js/notice.js), 누르면 다음으로 넘어간다. 지나간 글은 '알림 기록'에서 다시 본다.
     o.front 기다리는 글보다 먼저, o.warn 노란 테두리, o.key 같은 글은 하나만, o.sec 최소 시간 */
  const say = (t, o) => { Q.push(Object.assign({ text: t, when: lv.limit ? `발령 후 ${minutes(s.sec)}분` : '' }, o), clock); msg(); };
  /** 안내 방송: 누구의 말인지 함께 적는다 */
  const cast = (t, o) => say(t, Object.assign({ from: '안내 방송' }, o));
  /** 내가 한 일의 결과: 기다리는 글보다 먼저 보여 준다 */
  const tell = (t, o) => say(t, Object.assign({ front: true }, o));
  function nextMsg() { Q.next(clock); msg(); hud(); }
  /** 넓은 화면의 자막. 휴대폰은 js/hud.js의 안내 상자가 대신 보여 준다 */
  function msg() {
    const m = Q.now, b = $('hMsg'), key = m ? m.id + '-' + m.i : ''; if (b.dataset.k === key + Q.left) return; b.dataset.k = key + Q.left; b.hidden = !m; $('visor').classList.toggle('saying', !!m); if (!m) return;
    b.classList.toggle('warn', m.warn); $('mWho').textContent = (m.from || '알림') + (m.n > 1 ? ` ${m.i + 1}/${m.n}` : ''); $('mText').textContent = m.text; $('mNext').textContent = ($('visor').classList.contains('touch') ? '누르면 ' : 'Enter ') + (Q.left ? '다음' : '닫기');
  }
  function xrButton() { const v = !s || s.xr !== false; $('bXR').innerHTML = icon('goggles') + `<span>XR ${v ? '켜짐' : '꺼짐'}</span>`; $('bXR').setAttribute('aria-pressed', v); $('bXR').setAttribute('aria-label', 'XR 보기 ' + (v ? '끄기' : '켜기')); }
  /** 지도, 눈금, 모든 과제는 접어 두고 버튼(I)으로 편다. 처음에는 거리, 선량계, 지금 할 일만 보인다 */
  function moreButton() { const v = !!App.state.more; $('hud').classList.toggle('more', v); $('bMore').innerHTML = icon('monitor') + `<span>${v ? '정보 접기' : '정보 더 보기'}</span>`; $('bMore').setAttribute('aria-pressed', v); $('bMore').setAttribute('aria-label', v ? '지도와 눈금 접기' : '지도와 눈금 보기'); }
  function toggleMore() { App.state.more = !App.state.more; App.save(); moreButton(); if (s) hud(); }
  /** 달리는 중인지: Shift를 누르고 있거나 계속 달리기를 켰을 때 */
  const running = () => !!s && (s.sprint || keys.has('run'));
  function runButton() { const v = running(); if ($('bRun').dataset.v === String(v)) return; $('bRun').dataset.v = v; $('bRun').innerHTML = icon(v ? 'run' : 'walk') + `<span>${v ? '달리기' : '걷기'}</span>`; $('bRun').setAttribute('aria-pressed', v); $('bRun').setAttribute('aria-label', `지금 ${v ? '달리기' : '걷기'}, 누르면 ${v ? '걷기' : '달리기'}`); }
  function toggleRun() { if (!s || s.mode !== 'play') return; s.sprint = !s.sprint; runButton(); }
  function soundButton() { $('bSound').innerHTML = icon(Snd.on ? 'sound' : 'mute'); $('bSound').setAttribute('aria-pressed', Snd.on); }

  /** 지도 그리기: 히트맵 + 건물 + 경로들. o.me 내 위치, o.window 내 주변만 보이는 폭(m), o.fit 길이 있는 곳만 크게, o.labels 시설 이름, o.lv와 o.s는 게임 밖에서 그릴 때의 지도와 상태 */
  const MK = 3, MAPC = { S: '#16364a', F: 'rgba(120,150,165,.5)', '#': 'rgba(96,116,128,.95)', H: 'rgba(150,170,180,.95)', A: 'rgba(205,216,220,.95)', B: 'rgba(116,136,146,.95)', T: 'rgba(98,112,140,.95)', W: 'rgba(196,166,120,.95)' };
  function drawMap(cv, lines, o) {
    o = o || {}; const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    const lv = o.lv || Game.lv, s = o.s || Game.s; if (!mapBase || mapBase.lv !== lv || mapBase.old !== lv.version) {
      const nw = lv.w, nd = lv.d; mapBase = document.createElement('canvas'); mapBase.width = nw * MK; mapBase.height = nd * MK; mapBase.lv = lv; mapBase.old = lv.version; const b = mapBase.getContext('2d');
      const heat = world && Game.lv === lv ? world.heat : lv.bake(), t = document.createElement('canvas'); t.width = nw; t.height = nd; const q = t.getContext('2d'), im = q.createImageData(nw, nd);
      for (let i = 0; i < nw * nd; i++) { const v = heat[i] / 255; im.data.set([...Dose.ramp(v), v < .05 ? 0 : Math.min(225, v * 620)], i * 4); } q.putImageData(im, 0, 0);
      b.fillStyle = '#18242b'; b.fillRect(0, 0, mapBase.width, mapBase.height); b.fillStyle = '#26343c'; for (const h of lv.site.halls) b.fillRect(h.x * MK, h.z * MK, h.w * MK, h.d * MK); b.imageSmoothingEnabled = true; b.drawImage(t, 0, 0, mapBase.width, mapBase.height);
      for (let z = 0; z < nd; z++) for (let x = 0; x < nw; x++) { const c = MAPC[String.fromCharCode(lv.grid[z * nw + x])]; if (c) { b.fillStyle = c; b.fillRect(x * MK, z * MK, MK, MK); } else if (lv.low[z * nw + x]) { b.fillStyle = '#58c4d8'; b.fillRect(x * MK, z * MK, MK, MK); } }
      b.setLineDash([9, 7]); b.lineWidth = 3; b.strokeStyle = '#ffd02e'; for (const r of lv.restricted || []) b.strokeRect(r.x * MK, r.z * MK, r.w * MK, r.d * MK);
    }
    let span = o.window || lv.w, ox = o.window ? s.x - span / 2 : 0, oz = o.window ? s.z - span / 2 * H / W : 0;
    if (o.fit) { // 길이 있는 곳만 크게
      const P = lines.flatMap(L => L.pts || []).concat(s.goal, s), xs = P.map(p => p.x), zs = P.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), r = H / W;
      span = Math.min(lv.w, Math.max(120, x1 - x0 + 36, (z1 - z0 + 36) / r)); ox = Math.min(lv.w - span, Math.max(0, (x0 + x1 - span) / 2)); oz = Math.min(lv.d - span * r, Math.max(0, (z0 + z1 - span * r) / 2));
    }
    const k = W / span, X = p => (p.x - ox) * k, Z = p => (p.z - oz) * k;
    g.fillStyle = '#0d1519'; g.fillRect(0, 0, W, H); g.drawImage(mapBase, -ox * k, -oz * k, lv.w * k, lv.d * k); g.lineJoin = g.lineCap = 'round';
    for (const L of lines) { if (!L.pts || L.pts.length < 2 || L.hide) continue; for (const [w, c] of [[L.w + 5, 'rgba(0,0,0,.6)'], [L.w, L.color]]) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(L.dash && c === L.color ? L.dash : []); g.beginPath(); L.pts.forEach((p, i) => i ? g.lineTo(X(p), Z(p)) : g.moveTo(X(p), Z(p))); g.stroke(); } } g.setLineDash([]);
    if (o.labels) { g.font = `700 ${Math.round(Math.max(24, 11 * W / (cv.clientWidth || W)))}px "Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; for (const [t, x, z] of lv.site.labels) { const p = { x, z }, half = g.measureText(t).width / 2; if (o.fit && (X(p) < half || X(p) > W - half || Z(p) < 20 || Z(p) > H - 20)) continue; g.strokeStyle = 'rgba(8,14,18,.85)'; g.strokeText(t, X(p), Z(p)); g.fillStyle = '#fff'; g.fillText(t, X(p), Z(p)); } }
    if (!s) return; for (const t of s.team || []) if (!t.called) { g.fillStyle = '#ffd02e'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.arc(X(t), Z(t), 9, 0, 7); g.stroke(); g.fill(); }
    if (s.none) return; const e = s.goal, m = 24, ex = Math.max(m, Math.min(W - m, X(e))), ez = Math.max(m, Math.min(H - m, Z(e))); g.fillStyle = '#0c7a3c'; g.beginPath(); g.arc(ex, ez, 19, 0, 7); g.fill(); drawIcon(g, 'people', ex - 13, ez - 13, 26, '#fff');
    if (o.me) { g.save(); g.translate(X(s), Z(s)); g.rotate(-s.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.closePath(); g.stroke(); g.fill(); g.restore(); }
    if (lv.plume) { const a = lv.plume.toDeg * Math.PI / 180; g.save(); g.translate(52, o.window || o.fit ? 48 : 118); g.fillStyle = 'rgba(8,14,18,.8)'; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill(); g.rotate(a + Math.PI / 2); drawIcon(g, 'arrow', -19, -19, 38, '#fff'); g.restore(); }
  }

  /** 배우기 화면의 발전소 지도 */
  function siteMap(cv) { const v = level(0); v.sources = []; drawMap(cv, [], { lv: v, s: { goal: { x: -99, z: -99 }, team: [], none: true }, labels: true }); mapBase = null; }

  /** 배우기 화면의 '색으로 본다면' 지도. 청색비상 부지를 게임과 같은 계산으로 그린다. step 0 색 없이, 1 색을 겹쳐서, 2 두 길을 견주어 */
  function peek() {
    const at = ORDER.indexOf('blue'), v = level(at), bare = level(at), find = mode => { const pts = Route.find(v, v.start, v.goal, mode); return Object.assign({ pts }, Route.measure(v, pts)); }, near = find('short'), low = find('alara'); bare.sources = []; bare.restricted = [];
    return {
      more: Math.round(low.len - near.len), times: Math.round(near.dose / low.dose), // 더 걷는 거리(m), 받는 양이 줄어드는 배수
      draw(cv, step) { const hide = step < 2; drawMap(cv, [{ pts: near.pts, color: '#6cc8ff', dash: [14, 10], w: 6, hide }, { pts: low.pts, color: '#3be477', w: 6, hide }], { lv: step ? v : bare, s: Object.assign({ goal: v.goal, team: [] }, v.start), fit: true, me: true, labels: true }); mapBase = null; }
    };
  }

  function hud() {
    $('dRate').textContent = Dose.num(s.rate); $('dSum').textContent = Dose.num(s.dose); $('dNote').textContent = Dose.xray(s.dose); $('dState').textContent = Dose.state(s.rate, lv.background); $('dState').classList.toggle('usual', s.rate < lv.background * 1.5);
    // 벽의 효과: 벽이 없을 때의 선량률과 견주어 보여 준다
    const o = lv.openRate(s.x, s.z), cut = o / s.rate, wall = o > lv.background * 10 && cut >= 1.5; $('hWall').hidden = !wall; if (wall) $('hWall').innerHTML = `${icon('shield')}<span><b>벽이 막는 중</b>벽이 없다면 ${Dose.num(o)} µSv/h, 지금은 약 1/${Number(cut.toPrecision(cut < 10 ? 1 : 2)).toLocaleString('en-US')}</span>`; s.cut = wall ? cut : 1; s.open = o;
    if (lv.limit) { $('hTime').textContent = `발령 후 ${minutes(s.sec)}분 / ${minutes(lv.limit)}분`; $('hStage').classList.toggle('late', s.sec > lv.limit * .75); }
    const n = Dose.norm(s.rate, lv.scale); $('dRate').style.color = n > .6 ? '#ffd9a0' : ''; $('hNeedle').style.top = 100 - n * 100 + '%';
    const gx = s.goal.x - s.x, gz = s.goal.z - s.z; $('hDist').textContent = Math.round(Math.hypot(gx, gz)); $('hArrow').style.transform = `rotate(${Math.atan2(gx, -gz) + s.yaw}rad)`;
    if (App.state.more) drawMap($('map'), [{ pts: s.guide, color: '#3be477', w: 7 }], { me: true, window: 120 });
    if (Hud.compact && s.coachText) Q.again(clock); else if (Q.tick(clock)) msg(); Hud.draw(); // 휴대폰에서는 조작 연습이 끝난 뒤에 방송 글을 보여 준다
  }

  /* ── 조작 ── */
  /** 왼쪽 원과 화면 끌기에서 손을 뗀 상태로 되돌린다 */
  function letGo() { stick.id = look.id = null; stick.x = stick.y = 0; $('stick').firstChild.style.transform = ''; }
  function controls() {
    const v = $('visor'), playing = () => s && s.mode === 'play';
    const MAP = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
    let held = false; // 게임 중에 누르기 시작한 스페이스가 결과 화면의 버튼까지 누르지 않게 한다
    addEventListener('keydown', e => { if (e.code === 'Space' && held && !playing()) { e.preventDefault(); return; } if (!playing() || e.ctrlKey || e.metaKey) return; if (MAP[e.code]) { keys.add(MAP[e.code]); e.preventDefault(); } else if (/^Shift/.test(e.code)) keys.add('run'); else if (e.code === 'Space') { e.preventDefault(); held = true; keys.add('jump'); } else if (e.repeat) return; else if (e.code === 'KeyE') act(); else if (e.code === 'KeyV') toggleXR(); else if (e.code === 'KeyR') toggleRun(); else if (e.code === 'KeyC') toggleView(); else if (e.code === 'KeyI') toggleMore(); else if (e.code === 'KeyL') Hud.sheet('log'); else if (e.code === 'Enter') { if (Q.busy) { e.preventDefault(); nextMsg(); } } else if (e.code === 'KeyM') $('bSound').click(); });
    addEventListener('keyup', e => { if (e.code === 'Space') { keys.delete('jump'); if (held) e.preventDefault(); held = false; } else keys.delete(/^Shift/.test(e.code) ? 'run' : MAP[e.code]); }); addEventListener('blur', () => { keys.clear(); held = false; });
    v.addEventListener('pointerdown', e => {
      if (!playing() || e.target.closest('button,#hBar')) return; const r = v.getBoundingClientRect();
      if (e.pointerType !== 'mouse' && !e.target.closest('#hGuide') && e.clientX - r.left < r.width * .45 && e.clientY - r.top > r.height * .4 && stick.id === null) { const c = $('stick').getBoundingClientRect(); stick.id = e.pointerId; stick.cx = c.left + c.width / 2; stick.cy = c.top + c.height / 2; moveStick(e); }
      else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
      try { v.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
    });
    const moveStick = e => { const dx = (e.clientX - stick.cx) / 48, dy = (e.clientY - stick.cy) / 48, L = Math.max(1, Math.hypot(dx, dy)); stick.x = dx / L; stick.y = dy / L; $('stick').firstChild.style.transform = `translate(${stick.x * 38}px,${stick.y * 38}px)`; };
    v.addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); else if (e.pointerId === look.id && s) { const k = e.pointerType === 'mouse' ? .0042 : .0062; s.yaw -= (e.clientX - look.x) * k; s.dragged = true; s.pitch = Math.max(-1, Math.min(1, s.pitch - (e.clientY - look.y) * k)); look.x = e.clientX; look.y = e.clientY; } });
    const up = e => { if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; $('stick').firstChild.style.transform = ''; } if (e.pointerId === look.id) look.id = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    // 누르는 순간 반응한다. 왼쪽 원을 잡고 걷는 동안 다른 손가락으로 누르면 브라우저가 click을 보내지 않기 때문이다. 키보드로 누른 click(detail 0)은 따로 받는다
    const press = (id, f) => { const b = $(id); b.onpointerdown = e => { e.preventDefault(); f(); }; b.onclick = e => { if (!e.detail) f(); b.blur(); }; };
    press('bMore', toggleMore); press('bView', toggleView); press('bXR', toggleXR); press('bRun', toggleRun); press('hAct', act); press('bJump', jump); press('hMsg', nextMsg); $('bDose').onclick = explain; $('bLog').onclick = () => { $('bLog').blur(); Hud.sheet('log'); };
    press('bSound', () => { Snd.toggle(); if (Snd.on && !Snd.loops.length && s && s.mode === 'play' && lv.siren) Snd.siren(lv.siren); soundButton(); });
    $('bExit').onclick = () => { if (s && s.mode === 'play') leave(); };
    $('bFull').onclick = () => { $('bFull').blur(); const d = document; try { const p = d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen(); if (p && p.catch) p.catch(noFull); } catch (e) { noFull(); } };
  }
  const noFull = () => { if (s) tell('이 화면에서는 전체 화면을 쓸 수 없어요.', { key: 'full' }); };
  function toggleXR() {
    if (!s || s.mode !== 'play') return; s.xr = !s.xr; if (world) world.setXR(s.xr); $('visor').classList.toggle('noxr', !s.xr); xrButton();
    if (!s.xr) { s.sawOff = true; tell('고글을 껐어요. 방사선은 그대로 있지만 눈에는 보이지 않아요.', { key: 'xr' }); } else if (s.sawOff && lv.tasks.includes('xr') && !s.tasks.xr) done('xr', '다시 보여요. 방사선은 측정해야만 알 수 있어요.', 'xr');
  }
  function done(k, t, key) { s.tasks[k] = true; tasksHud(); Snd.ok(); if (t) tell(t, { key }); }
  function act() {
    if (!s || !s.act) return; const a = s.act; s.act = null; $('hAct').hidden = true; if (a.type === 'xr') { toggleXR(); return; }
    if (a.type === 'station') { if (world) world.stationPanel.visible = false; done('station', '개인선량계를 찼어요. 화면 위쪽 숫자가 지금까지 받은 양이에요. 초록 길을 따라가 봐요.'); s.guideAt = 0; s.redo = true; }
    else { a.t.called = true; const n = s.team.filter(t => t.called).length; if (world) { a.t.m.visible = false; a.t.m.userData.gone = true; const w = world.addWalker('abc'[s.team.indexOf(a.t)], Route.find(lv, a.t, s.goal, 'alara'), { pace: 5.4 }); w.m.rotation.y = a.t.m.rotation.y; } Snd.voice('알겠어, 바로 갈게!', true); if (n === s.team.length) done('team', '팀원 3명이 모두 버스로 가고 있어요. 집결장소로 가요.'); else { tasksHud(); Snd.ok(); tell(`"알겠어, 바로 갈게!" 남은 팀원은 ${s.team.length - n}명이에요.`); } s.guideAt = 0; s.redo = true; }
  }

  /** 훈련 화면의 물음표와 메뉴의 'XR이 뭐예요?': 시간, 선량, 사람들, 소리를 모두 멈추고 설명 카드를 보여 준다. 창을 닫으면 그 자리부터 이어진다 */
  function explain(which) {
    if (!s || s.mode !== 'play') return; Intro.open({ which: which === 'xr' ? 'xr' : 'dose', last: '훈련 이어서 하기', skip: '닫기', done: hold() });
  }
  /** 훈련을 멈추고, 다시 잇는 함수를 돌려준다. 30초 설명과 '자세히'·메뉴 창이 함께 쓴다 */
  function hold() {
    const mine = s; s.mode = 'wait'; keys.clear(); letGo(); Snd.hold(true);
    return () => { Snd.hold(false); if (s === mine && s.mode === 'wait') s.mode = 'play'; if (document.activeElement) document.activeElement.blur(); };
  }

  /* ── 한 순간씩 진행 ── */
  function tick(dt) {
    if (s && s.mode === 'wait') return; // 30초 설명이나 '자세히' 창을 보는 동안에는 아무것도 움직이지 않는다
    clock += dt; if (!s || !world) return;
    let v = 0;
    if (s.mode === 'play') {
      s.yaw += ((keys.has('tl') ? 1 : 0) - (keys.has('tr') ? 1 : 0)) * 2 * dt;
      let f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0), r = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0); const yaw0 = s.yaw0 === undefined ? s.yaw : s.yaw0;
      if (stick.id !== null) { if (App.state.two) { f -= stick.y; r += stick.x; } else { f -= Math.sign(stick.y) * Math.min(1, Math.abs(stick.y) * 1.3); const a = Math.max(0, Math.abs(stick.x) - .2) / .8; s.yaw -= Math.sign(stick.x) * Math.pow(a, 1.3) * 2.1 * dt; } } // 한 손 조작: 위로 밀면 걷고 옆으로 밀면 그쪽으로 돈다
      s.turned += Math.abs(s.yaw - yaw0); s.yaw0 = s.yaw; const L = Math.hypot(f, r);
      if (keys.has('jump')) jump();
      // 빠르기는 서서히 붙고 준다. 공중에서는 뛰던 힘이 남아 더 천천히 바뀐다
      const fast = running(), top = L > .08 ? (fast ? lv.speed : WALK) * Math.min(1, L) : 0; runButton(); if (fast && L > .08) s.ran = true;
      if (L > .08) { const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), k = s.ground || s.pace < 1 ? 1 : Math.min(1, dt * 5), x = (-sn * f + cs * r) / L, z = (-cs * f - sn * r) / L; s.mx += (x - s.mx) * k; s.mz += (z - s.mz) * k; }
      s.pace += (top - s.pace) * (1 - Math.exp(-dt * (!s.ground ? 2.2 : top > s.pace ? 7 : 11))); if (s.pace < .05) s.pace = 0;
      if (s.pace) { const dx = s.mx * s.pace * dt, dz = s.mz * s.pace * dt, x0 = s.x, z0 = s.z; if (free(s.x + dx, s.z)) s.x += dx; if (free(s.x, s.z + dz)) s.z += dz; v = Math.hypot(s.x - x0, s.z - z0) / Math.max(dt, 1e-4); if (v > .4) s.face = Math.atan2(x0 - s.x, z0 - s.z); s.walked += Math.hypot(s.x - x0, s.z - z0); }
      fall(dt); s.sec += dt; s.rate = lv.rate(s.x, s.z); s.dose += Dose.dose(s.rate, dt * lv.hoursPerSecond);
      s.trackAt += dt; if (s.trackAt > .25) { s.trackAt = 0; const p = s.track[s.track.length - 1]; if (Math.hypot(p.x - s.x, p.z - s.z) > .3) s.track.push({ x: s.x, z: s.z }); }
      s.logAt += dt; if (s.logAt > .25) { s.log.push([s.sec, s.rate, s.x, s.z]); s.logAt = 0; } // 결과 화면의 선량률 그래프에 쓴다
      if (dt && Math.random() < dt * (.6 + 26 * Math.pow(Dose.norm(s.rate, lv.scale), 1.7))) Snd.tick();
      crisis(dt, v); if (s.coach) coach(); rules(dt);
    } else s.rate = s.rate || lv.rate(s.x, s.z);
    s.bob += v * dt / stride(v); s.gait += ((s.ground && !s.prep ? 1 : 0) - s.gait) * Math.min(1, dt * 9);
    // 눈높이: 구를 때와 디딜 때 무릎만큼 낮아지고, 공중에서는 다리를 접으므로 발보다 덜 올라간다
    s.lift = (s.lift || 0) + ((s.ground ? s.y : s.from + (s.y - s.from) * RISE) - (s.lift || 0)) * (s.ground ? Math.min(1, dt * 16) : 1); s.eye = s.lift + (calm() ? 0 : s.dip * RISE);
    cam.position.set(s.x, EYE + s.eye + (calm() ? 0 : Math.sin(s.bob * Math.PI * 2) * .012 * Math.min(4.5, v) * s.gait), s.z); cam.rotation.set(s.pitch, s.yaw, 0); hands(v); body(dt, v); shake(dt, v);
    if (world) world.update(dt, clock, cam.position, s); if (clock - hudAt > .09 || dt === 0) { hudAt = clock; hud(); }
  }
  /** 한 걸음의 길이(m): 걸을 때는 짧고 달릴 때는 길다 */
  const stride = v => .8 + .95 * Math.max(0, Math.min(1, (v - 2.4) / 2.6));
  const CORNER = [[-.42, -.42], [.42, -.42], [-.42, .42], [.42, .42]];
  /** 그 자리에 설 수 있는지: 벽이 없고, 낮은 장애물은 발보다 낮아야 한다 */
  const free = (x, z) => CORNER.every(([a, b]) => !lv.solid(x + a, z + b) && lv.lowAt(x + a, z + b) <= s.y + STEP);
  const floorAt = (x, z) => Math.max(...CORNER.map(([a, b]) => lv.lowAt(x + a, z + b)));
  function jump() { if (!s || s.mode !== 'play' || !Jump.start(s)) return; s.jumps = (s.jumps || 0) + 1; Snd.step(lv.roofed(s.x, s.z), .8); }
  /** 중력과 착지. 상자나 방호벽 위에 올라설 수도 있다 */
  function fall(dt) {
    const f = floorAt(s.x, s.z), up = !s.ground; Jump.step(s, dt, f); if (up && s.ground) Snd.step(lv.roofed(s.x, s.z), Math.min(1.5, .6 + s.hit * .2));
    if (lv.jump && !s.tasks.jump && f > 0) { if (world && world.jumpPanel) world.jumpPanel.visible = false; done('jump', '배관을 넘었어요. 낮은 장애물은 점프로 넘을 수 있어요.'); }
  }
  /* ── 연출: 폭발음, 방송, 외침, 발소리, 숨소리. 선량 계산에는 영향을 주지 않는다. 백색비상과 견학에는 방송과 발소리만 있다 ── */
  function crisis(dt, v) {
    const inside = lv.roofed(s.x, s.z), n = Dose.norm(s.rate, lv.scale), step = Math.floor(s.bob); s.run += (Math.min(1, v / lv.speed) - s.run) * Math.min(1, dt * 1.5);
    if (step !== s.step) { s.step = step; if (s.ground && !s.prep && v > .5) Snd.step(inside, v > 3 ? 1 : .55); } Snd.body(clock, s.run);
    if (s.booms.length && s.sec > s.booms[0][0]) { const p = s.booms.shift()[1]; s.boomed = s.boomed || 1; Snd.boom(p); if (world) world.boom(p, s); if (!calm()) { $('blk').style.setProperty('--p', p); $('blk').className = ''; void $('blk').offsetWidth; $('blk').className = 'on'; } }
    if (n > .6 && clock > s.beepAt) { s.beepAt = clock + Math.max(.16, .95 - 1.05 * n); Snd.tone([2350, 2350], 0, .07, .045); } $('hDose').classList.toggle('alarm', n > .6); // 100 µSv/h를 넘으면 선량계가 울린다
    const free = !Q.busy, touch = $('visor').classList.contains('touch');
    if (free && s.boomed === 1) { s.boomed = 2; Snd.voice(s.c.boom); cast(s.c.boom); } // 쿵 소리가 어디에서 났는지 차분하게 알린다
    else if (free && !s.wallTold && s.cut >= 3 && s.sec > 9) { s.wallTold = true; say(`벽이 방사선을 막고 있어요(차폐). 벽이 없다면 ${Dose.num(s.open)} µSv/h인 자리인데 지금은 ${Dose.num(s.rate)} µSv/h예요.`); }
    else if (free && !s.ran && !s.told && !s.coach && s.sec > 5 && lv.crisis > 1) { s.told = true; say(touch ? '더 빨리 가려면 걷기 단추를 눌러 달리기로 바꿔요.' : 'Shift를 누른 채 움직이면 달려요. R을 누르면 계속 달려요.'); } else if (s.calls.length && s.sec > s.calls[0][0] && free) { const [, t, until] = s.calls.shift(); if (!(until === 'wind' && s.wind) && !s.tasks[until]) { Snd.radio(); Snd.voice(t); cast(t); } }
    else if (free && clock > s.shoutAt && world && lv.crisis > 1) { const o = world.npcs.concat(world.still.map(m => ({ m }))).find(o => o.m.visible && Math.hypot(o.m.position.x - s.x, o.m.position.z - s.z) < 9 && /wave|shout/.test(o.pts ? 'wave' : o.m.userData.idle)); if (o) { const L = App.data.scenario.shouts, t = L[(s.i * 2 + (s.shouts = (s.shouts || 0) + 1)) % L.length]; s.shoutAt = clock + 14 + s.shouts * 3; Snd.voice(t, true); say(`"${t}"`, { from: '함께 대피하는 사람', sec: 2.4 }); } else s.shoutAt = clock + 1; }
    if (lv.limit && !s.hurry && s.sec > lv.limit * .75 && free) { s.hurry = true; say(`집결 시간까지 ${minutes(lv.limit) - minutes(s.sec)}분 남았어요. 초록 길을 따라가요.`, { warn: true }); }
  }
  /** 첫 조작 안내: 걸어 보고, 둘러보면 끝난다. 한 번 해 보면 다음부터 나오지 않는다 */
  function coach() {
    const box = $('hCoach'), touch = $('visor').classList.contains('touch'), one = !App.state.two; if (!s || !s.coach) { box.hidden = true; if (s) s.coachText = null; $('stick').classList.remove('show'); return; }
    if (s.coach === 1 && s.walked > 1.5) { s.coach = 2; s.turned = 0; } if (s.coach === 2 && s.turned > .5) { s.coach = 3; s.coachAt = s.sec; App.state.coached = true; App.save(); Snd.ok(); } if (s.coach === 3 && s.sec > s.coachAt + 3.5) { s.coach = 0; coach(); return; }
    if (s.coached === s.coach) return; s.coached = s.coach; box.hidden = false; $('stick').classList.toggle('show', touch && s.coach === 1);
    s.coachText = s.coach === 1 ? (touch ? ['왼쪽 아래 원을 위로 밀어 봐요.', '누르고 있는 동안 걸어요.'] : ['W나 ↑를 누르고 있어 봐요.', '누르고 있는 동안 앞으로 걸어요.'])
      : s.coach === 2 ? (touch ? (one ? ['원을 옆으로 밀어 봐요.', '그쪽으로 돌아요.'] : ['화면을 옆으로 끌어 봐요.', '고개를 돌려 둘러봐요.']) : ['←나 →를 눌러 봐요.', '고개를 돌려요. 마우스로 끌어도 돼요.'])
        : ['좋아요! 이제 초록 길을 따라가요.'];
    box.innerHTML = `<b>${s.coach < 3 ? '①②'[s.coach - 1] + ' ' : ''}${s.coachText[0]}</b>${s.coachText[1] || ''}`;
  }
  /** 카메라 흔들림과, 뛸 때 넓어지는 시야 */
  function shake(dt, v) {
    const p = world ? world.shake : 0, f = cam.base + (calm() ? 0 : s.run * 6 + p * 3); if (Math.abs(cam.fov - f) > .02) { cam.fov = f; cam.updateProjectionMatrix(); } if (calm()) return;
    const k = Math.min(1, v / 5) * (.3 + .7 * s.gait), a = s.bob * Math.PI; if (!third()) cam.rotation.x += (s.dip || 0) * .16; cam.rotation.z += Math.sin(a) * .0085 * k; if (!third()) cam.rotation.x += Math.abs(Math.sin(a)) * .006 * k;
    if (p) { const t = clock * 23; cam.rotation.x += Math.sin(t * 1.1) * .022 * p; cam.rotation.z += Math.sin(t * .83 + 1) * .026 * p; cam.position.y += Math.sin(t * 1.37 + 2) * .05 * p; } $('hud').style.transform = p > .02 ? `translate(${(Math.sin(clock * 41) * 7 * p).toFixed(1)}px,${(Math.sin(clock * 37 + 1) * 6 * p).toFixed(1)}px)` : '';
  }
  function hush() { $('hCoach').hidden = true; $('stick').classList.remove('show'); $('visor').classList.remove('live'); $('hDose').classList.remove('alarm'); $('hud').style.transform = ''; $('blk').className = ''; if (world) world.live = false; }

  /* ── 3인칭 시점: 어깨 너머에서 따라오는 카메라 ── */
  const CAM = { dist: 2.9, side: .62, up: .3, tilt: .08, pad: .26 }, third = () => !!App.state.view3 && !!s;
  /** 카메라가 들어갈 수 있는 자리인지: 벽, 천장, 땅, 낮은 장애물에 묻히면 안 된다 */
  function open(x, y, z) {
    if (y < lv.lowAt(x, z) + .3 || y > lv.ceiling(x, z)) return false; const p = CAM.pad;
    for (const r of lv.site.rounds) if (Math.hypot(x - r.x, z - r.z) < r.r + p) return false;
    return ![[p, p], [p, -p], [-p, p], [-p, -p]].some(([a, b]) => 'AHBWT#'.includes(lv.ch(x + a, z + b)));
  }
  /** ok(거리)가 참인 가장 먼 거리: 조금씩 나아가다가 막히면 반씩 좁혀 정확히 멈춘다 */
  function reach(max, ok) { let d = 0; while (d < max) { const n = Math.min(max, d + .12); if (!ok(n)) { let a = d, b = n; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return a; } d = n; } return max; }
  /** 내 몸을 움직이고, 3인칭이면 카메라를 등 뒤로 옮긴다. 벽이 가까우면 카메라가 앞으로 당겨진다 */
  function body(dt, v) {
    const on = third(); $('visor').classList.toggle('third', on); if (!world) return; if (!on) { world.setMe(false); return; }
    const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), t = s.pitch - CAM.tilt, cp = Math.cos(t), sp = Math.sin(t), y = Math.min(EYE + CAM.up + (s.camLift = (s.camLift || 0) + (s.eye - (s.camLift || 0)) * Math.min(1, dt * 7)), lv.ceiling(s.x, s.z));
    // 줄어들 때는 바로, 늘어날 때는 천천히 따라간다
    const ease = (now, to) => now === undefined || to < now ? to : now + (to - now) * Math.min(1, dt * 5);
    s.camSide = ease(s.camSide, reach(CAM.side, d => open(s.x + cs * d, y, s.z - sn * d))); const px = s.x + cs * s.camSide, pz = s.z - sn * s.camSide;
    s.camDist = ease(s.camDist, reach(CAM.dist, d => open(px + sn * cp * d, y - sp * d, pz + cs * cp * d)));
    cam.position.set(px + sn * cp * s.camDist, y - sp * s.camDist, pz + cs * cp * s.camDist); cam.rotation.set(t, s.yaw, 0);
    // 몸은 걷는 쪽을 본다. 카메라가 머리에 바짝 붙으면 몸을 숨긴다
    if (s.face === undefined) s.face = s.yaw; if (s.turn === undefined) s.turn = s.face; const a = s.face - s.turn; s.turn += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 12);
    world.setMe(s.camDist > 1, { x: s.x, y: s.y, z: s.z, face: s.turn, floor: floorAt(s.x, s.z), jump: s, speed: v, dt });
  }
  function viewButton() { const on = !!App.state.view3; $('bView').innerHTML = icon('view') + `<span>${on ? 3 : 1}인칭</span>`; $('bView').setAttribute('aria-label', `지금 ${on ? 3 : 1}인칭 시점, 누르면 ${on ? 1 : 3}인칭`); }
  function toggleView() { if (!s || s.mode !== 'play') return; App.state.view3 = !App.state.view3; App.save(); s.camDist = s.camSide = 0; s.face = s.turn = s.yaw; viewButton(); }

  function hands(v) { const k = s.bob || 0, g = s.gait === undefined ? 1 : s.gait, a = v ? Math.sin(k * Math.PI) * 15 * g : Math.sin(clock * 1.1) * 3, b = Math.abs(Math.sin(k * Math.PI)) * (v ? 14 : 0) * g - (s.dip || 0) * 160 - (s.ground === false ? Math.sin(Math.PI * s.u) * 34 : 0); if (calm()) return; $('handL').style.transform = `translate(${a}px,${b + a * .3}px)`; $('handR').style.transform = `translate(${a}px,${b - a * .3}px)`; }

  function rules(dt) {
    // 통제 구역
    const inside = (lv.restricted || []).some(r => s.x > r.x && s.x < r.x + r.w && s.z > r.z && s.z < r.z + r.d); if (!inside && s.inside) s.outAt = clock; // 노란 선을 밟고 오락가락한 것은 한 번으로 센다(3초)
    if (inside && !s.inside && clock - (s.outAt || -9) > 3) { s.entered++; tasksHud(); if (s.entered >= LIMIT_IN) { fail('zone'); return; } tell(`통제 구역에 들어왔어요. 노란 선 밖으로 나가요. (${s.entered}/${LIMIT_IN}회)`, { warn: true, key: 'zone' }); } s.inside = inside;
    if (lv.limit && s.sec > lv.limit) { fail('time'); return; }
    // 다가가면 나타나는 행동 버튼
    let a = null; if (lv.station && !s.tasks.station && Math.hypot(s.x - lv.station.x, s.z - lv.station.z) < 2.9) a = { type: 'station', text: '선량계 받기' };
    if (!a) { let best = lv.callRadius || 0; for (const t of s.team) { const d = Math.hypot(t.x - s.x, t.z - s.z); if (!t.called && d < best) { best = d; a = { type: 'team', t, text: `${Math.round(d)} m 앞 팀원 부르기` }; } } }
    if (!a && Hud.compact && (!s.xr || lv.tasks.includes('xr') && !s.tasks.xr)) a = { type: 'xr', text: s.xr ? '고글 끄기' : '고글 다시 켜기' }; // 휴대폰은 고글 단추가 메뉴 안에 있어서, 필요한 때 안내 상자에 내놓는다
    if ((a && a.text) !== (s.act && s.act.text)) { $('hAct').hidden = !a; if (a) $('hAct').innerHTML = `<kbd>E</kbd>${a.text}`; } s.act = a;
    // 견학 설명: 다가가면 나타나고, 멀어지면 사라진다
    if (lv.spots.length) {
      let at = null; for (const p of lv.spots) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < 5.5 && s.seen.includes(p.id)) at = p; if (d < 3.4 && !s.seen.includes(p.id)) { at = p; s.seen.push(p.id); Q.clear(); msg(); if (world) world.spotSeen(p.id); if (s.seen.length === lv.spots.length) done('spots'); else { tasksHud(); Snd.ok(); } s.guideAt = 0; s.redo = true; } }
      if (at !== s.info) { s.info = at; $('hInfo').hidden = !at; $('visor').classList.toggle('reading', !!at); if (at) $('hInfo').innerHTML = `<b>${esc(at.name)}</b><p>${esc(at.text)}</p>${at.more ? `<p>${esc(at.more)}</p>` : ''}<cite>출처: ${App.cites(at.source)}</cite>`; }
    }
    // 바람 변화(적색비상)
    if (lv.windShift) {
      const w = lv.windShift, q = w.area; if (!s.wind && s.x > q.x && s.x < q.x + q.w && s.z > q.z && s.z < q.z + q.d) { s.wind = 1; s.windAt = clock; s.switchAt = { x: s.x, z: s.z }; s.trackSwitch = s.track.length; s.guide = null; if (world) world.setGuide(null); s.goal = lv.goal2; s.goalName = '새 집결지'; $('hGoalName').textContent = s.goalName; if (world) world.setGoal(s.goal); Q.clear(); cast(s.c.wind, { warn: true }); Snd.siren(lv.siren); Snd.voice(s.c.wind); }
      if (s.wind === 1) { const k = Math.min(1, (clock - s.windAt) / w.seconds), a0 = App.data.levels.levels[s.i].plume.toDeg; if (!s.bakeAt || clock - s.bakeAt > .3 || k === 1) { s.bakeAt = clock; lv.plume.toDeg = a0 + (w.toDeg - a0) * k; lv.version = (lv.version || 0) + 1; if (world) world.refreshHeat(); } if (k === 1) { s.wind = 2; s.guide = route(); if (world) { world.setGuide(s.guide); world.turnCrowd(s.goal); } done('wind', s.c.rerouted); } }
      if (s.wind === 2 && !s.tasks.decon) { const d = Math.hypot(s.x - lv.decon.x, s.z - lv.decon.z); if (d < 2) { s.decon += dt; if (s.decon > .4) { check(0); return; } } else s.decon = 0; }
    }
    // 길에서 벗어나면 안내선을 다시 그린다
    if (s.guide && clock - s.guideAt > .8) { s.guideAt = clock; let m = 1e9; for (const p of s.guide) m = Math.min(m, Math.hypot(p.x - s.x, p.z - s.z)); if (m > 6 || s.redo) { s.redo = false; s.guide = route(); if (world) world.setGuide(s.guide); } }
    // 도착
    if (Math.hypot(s.goal.x - s.x, s.goal.z - s.z) < s.goal.r && s.wind !== 1) {
      const need = lv.tasks.find(k => ['station', 'spots', 'team', 'decon', 'wind'].includes(k) && !s.tasks[k]);
      if (need) { if (need !== 'wind' && !Q.busy) say(need === 'station' ? '먼저 로비 벽에 걸린 개인선량계를 받아요.' : need === 'spots' ? '아직 듣지 않은 설명이 있어요. 초록 길을 따라가면 들을 수 있어요.' : need === 'team' ? '아직 부르지 못한 팀원이 있어요.' : '먼저 오염검사 게이트를 지나야 해요.', { warn: true }); } else { s.tasks.goal = true; tasksHud(); s.mode = 'card'; keys.clear(); $('hAct').hidden = true; $('hInfo').hidden = true; $('visor').classList.remove('reading'); if (!s.xr) { s.xr = true; if (world) world.setXR(true); $('visor').classList.remove('noxr'); xrButton(); } s.info = null; Q.clear(); say(s.c.done); Snd.quiet(); hush(); Snd.ok(); const mine = s; setTimeout(() => { if (s === mine) s.id === 'tour' ? tourEnd() : card(0); }, 1500); }
    }
  }
  /** 오염검사: 재기 → 묻은 곳 찾기 → 벗고 씻기 → 다시 재기. 두 장비의 표시를 나란히 두어 피폭(받은 양)과 오염(묻은 것)의 차이를 보여 준다. 이 창이 열린 동안에는 시간이 가지 않는다 */
  function check(n) {
    s.mode = 'check'; const T = s.c.decon, end = n === T.length, G = [['재는 중', ''], ['반응 있음', 'hit'], ['씻는 중', ''], ['반응 없음', 'ok']][n];
    panel(`<h2>오염검사 <small class="nth">${n + 1} / ${T.length + 1}</small></h2><div class="scan">${Learn.person(['scan', 'skin', 'wash', 'clean'][n])}<div class="gauges"><div class="${G[1]}"><span>오염검사기</span><strong>${G[0]}</strong><small>방사성물질이 묻었는지 봐요</small></div><div><span>개인선량계</span><strong>${Dose.text(s.dose)}</strong><small>지금까지 받은 양. 씻어도 줄지 않아요</small></div></div></div><p class="key">${esc(end ? s.c.clean : T[n])}</p>${end ? `<p class="sub">겉옷을 벗는 것만으로 묻은 방사성물질의 최대 90%를 없앨 수 있어요. 출처: ${App.cites('ukhsa-clean')}</p>` : ''}<div class="row"><button class="main" id="pGo">${['결과 보기', '겉옷 벗고 씻기', '다시 재기', '집결지로 가기'][n]}</button></div>`);
    on('pGo', () => { if (!end) { Snd.tick(); check(n + 1); return; } s.mode = 'play'; closePanel(); keys.clear(); s.guideAt = 0; s.redo = true; done('decon', '검사를 마쳤어요. 집결지로 들어가요.'); }); $('pGo').focus({ preventScroll: true });
  }
  /** 훈련이 중간에 멈춘 경우: 'time' 집결 시간을 넘겼다, 'zone' 통제 구역에 세 번 들어갔다. 다시 시작하면 같은 단계를 처음부터 한다 */
  function fail(kind) {
    s.mode = 'end'; keys.clear(); Snd.quiet(); hush(); Snd.stop(); $('hAct').hidden = true; Q.clear(); msg(); hud(); const i = s.i, mine = s;
    setTimeout(() => {
      if (s !== mine) return; const why = kind === 'time' ? ['집결 시간을 넘겼어요', `발령 후 ${minutes(lv.limit)}분 안에 집결장소에 닿지 못했어요. 초록 안내선을 따라가면 걸어서도 시간 안에 닿아요.`] : ['통제 구역에 세 번 들어갔어요', '노란 선 안쪽은 선량률이 높아 드나들지 못하게 막은 곳이에요. 훈련을 멈추고 처음부터 다시 해요.'];
      panel(`<h2 class="over">${why[0]}</h2><p>${why[1]}</p><div class="row"><button class="main" id="pAgain">다시 하기</button><button class="pill" id="pBack">처음으로</button></div><div class="cmp"><canvas id="oMap" width="680" height="600"></canvas><div><p style="margin:0">여기까지 받은 가상 선량은 ${Dose.text(s.dose)}, ${Dose.xray(s.dose)}에 해당해요.</p><p>${esc(s.c.tip)}</p><p class="sub">흰 선은 내가 간 길이에요. 밝은 색일수록 선량률이 높은 곳이에요.</p></div></div>`);
      drawMap($('oMap'), [{ pts: s.track, color: '#ffffff', w: 6 }], { me: true, fit: true }); on('pAgain', () => brief(i, true)); on('pBack', leave); $('pAgain').focus({ preventScroll: true });
    }, 900);
  }

  /* ── 가족의 전화(선택지) ── 카드를 그리고 푸는 일은 js/cards.js가 한다. '전화 연습' 화면도 같은 카드를 쓴다 */
  function card(n) {
    const all = s.c.cards; Snd.ring(); panel(`${n ? '' : '<p class="away">여기서부터는 발전소 밖에 있는 가족의 전화예요. 나는 발전소에, 가족은 마을에 있어요. 그래서 할 일이 서로 달라요.</p>'}<div id="pCard"></div>`);
    Cards.show($('pCard'), all[n], { next: n + 1 < all.length ? '다음 전화 받기' : '결과 보기', answered: ok => { if (ok) { s.right++; Snd.ok(); } }, done: () => n + 1 < all.length ? card(n + 1) : result() });
  }

  /** 단계를 마친 뒤 보여 주는 핵심 정리(data/scenario.json의 learned) */
  const learned = c => `<h3>이번 단계에서 알아 둘 것</h3><ul class="facts learned">${c.learned.map(([t, src]) => `<li>${esc(t)}<small>출처: ${App.cites(src)}</small></li>`).join('')}</ul>`;
  /** 받은 양의 절반을 어디에서 얼마 동안 받았는지. 별을 못 받은 까닭을 알려 줄 때 쓴다 */
  function hot() {
    const L = s.log.slice().sort((a, b) => b[1] - a[1]), all = L.reduce((t, q) => t + q[1], 0); let sum = 0, n = 0, x = 0, z = 0; while (n < L.length && sum < all * .5) { const q = L[n++]; sum += q[1]; x += q[2] * q[1]; z += q[3] * q[1]; } if (!n) return '';
    const near = lv.site.labels.map(([t, a, b]) => [t, Math.hypot(a - x / sum, b - z / sum)]).sort((a, b) => a[1] - b[1])[0][0];
    return `받은 양의 ${Math.round(sum / all * 100)}%는 ${near} 근처에서 ${Math.max(1, Math.round(n * .25))}초(가상 ${Math.max(1, Math.round(n * .25 * lv.minutesPerSecond))}분) 동안 받았어요. 선량률이 ${Dose.num(L[n - 1][1])} µSv/h를 넘는 곳이에요`;
  }

  /* ── 견학을 마친 화면 ── */
  function tourEnd() {
    s.mode = 'end'; const c = s.c, L = c.live; App.state.stages.tour = { done: true, dose: s.dose, sec: Math.round(s.sec) }; App.save();
    panel(`<h2>견학을 마쳤어요</h2><p>${minutes(s.sec) || 1}분 동안 받은 자연방사선은 ${Dose.text(s.dose)}예요. 사고가 없는 발전소의 선량률은 ${lv.background} µSv/h예요. 서울의 평상시와 비슷하게 정했어요.</p>
      <ul class="facts">${lv.spots.filter(p => p.id !== 'rate').map(p => `<li><b>${esc(p.name)}</b> ${esc(p.text)}</li>`).join('')}</ul>
      ${learned(c)}<p class="sub">${esc(L.text)} <a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.name)}</a></p>
      <div class="row"><button class="main" id="pNext">백색비상 훈련으로</button><button class="pill" id="pBack">처음으로</button></div><p class="sub">다음 훈련은 이곳 1호기 보조건물에서 시작되는 가상의 사고예요.</p>`);
    on('pNext', () => brief(1)); on('pBack', leave);
  }

  /* ── 결과 ── */
  function result() {
    s.mode = 'end'; const st = lv.start, chain = m => { const pts = Route.chain(lv, st, s.team.map(t => t.spot), s.goal, m); return { pts, ...Route.measure(lv, pts, pace) }; };
    let len = 0; for (let i = 1; i < s.track.length; i++) len += Math.hypot(s.track[i].x - s.track[i - 1].x, s.track[i].z - s.track[i - 1].z);
    const pace = Math.min(lv.speed, Math.max(1.5, len / s.sec)); // 비교하는 길도 내 평균 빠르기로 갔다고 놓고 잰다
    const BLUE = '#6cc8ff', mine = { name: '내가 간 길', color: '#ffffff', pts: s.track, len, dose: s.dose, w: 5 }; let R;
    if (lv.windShift) { // 바람이 바뀐 뒤 동쪽으로 계속 갔다면
      const g = Route.find(lv, s.switchAt, lv.goal, 'short'), k = Route.chain(lv, s.switchAt, [lv.decon], s.goal, 'alara'), before = s.track.slice(0, s.trackSwitch).concat(s.switchAt), h = Route.measure(lv, before);
      const make = (name, color, p, dash) => { const m = Route.measure(lv, p, pace); return { name, color, dash, w: 5, pts: before.concat(p), len: h.len + m.len, dose: h.dose + m.dose }; }; R = [mine, make('바뀐 안내를 따른 길', '#3be477', k), make('동쪽으로 계속 갔다면', BLUE, g, [14, 10])];
    } else R = [mine, { name: '초록 안내선대로 간 길', color: '#3be477', w: 5, ...chain('alara') }, { name: s.team.length ? '같은 자리를 들르는 짧은 길' : '가장 짧은 길', color: BLUE, dash: [14, 10], w: 5, ...chain('short') }];
    const main = lv.tasks.every(k => k === 'restricted' ? !s.entered : s.tasks[k]), all = s.right === s.c.cards.length, low = s.dose <= lv.doseGoal, n = low + main + all, max = Math.max(...R.map(r => r.dose)), old = App.state.stages[s.id], next = s.i < ORDER.length - 1;
    if (!old || n >= old.stars) App.state.stages[s.id] = { stars: n, dose: s.dose, sec: Math.round(s.sec), min: minutes(s.sec), right: s.right, cards: s.c.cards.length }; App.save();
    const li = (ok, name, t, how) => `<li class="${ok ? '' : 'off'}">${icon('star')}<span><b>${name}</b> <i>${ok ? '받음' : '아직'}</i><br>${t}${ok || !how ? '' : `<br><small>${how}</small>`}</span></li>`, miss = lv.tasks.filter(k => k !== 'restricted' && !s.tasks[k]).map(taskName), year = App.data.doses.items.find(d => /한국 평균/.test(d.name)), pc = s.dose / 1000 / year.mSv * 100;
    panel(`<h2>${s.c.name} 훈련 결과</h2>
      <p class="key">오늘 받은 가상 선량 ${Dose.text(s.dose)} = ${Dose.xray(s.dose)}, 한국에서 1년 동안 받는 자연방사선의 ${pc >= .01 ? '약 ' + +pc.toPrecision(2) + '%' : '0.01% 미만'}</p>
      <ul class="crit">${li(low, '받는 양 줄이기', low ? `이 훈련의 기준 ${Dose.text(lv.doseGoal)}보다 적게 받았어요` : `기준 ${Dose.text(lv.doseGoal)}보다 많이 받았어요. ${hot()}`, '선량률이 높은 곳은 멀리 돌거나 벽 뒤로 지나가요. 초록 안내선을 따라가면 걸어서도 기준보다 적게 받아요')}${li(main, '안내에 따라 임무 마치기', main ? '할 일을 모두 마쳤고 통제 구역에 들어가지 않았어요' : [s.entered ? `통제 구역에 ${s.entered}번 들어갔어요` : '', miss.length ? `하지 않은 일: ${miss.join(', ')}` : ''].filter(Boolean).join('. '), s.entered ? '노란 선 안쪽은 선량률이 높은 곳이에요. 가까워 보여도 돌아가요' : '훈련 화면에 나오는 할 일을 차례대로 마치면 받아요')}${li(all, '가족에게 행동요령 알려 주기', `전화 ${s.c.cards.length}통 중 ${s.right}통을 행동요령에 맞게 답했어요`, "틀린 전화는 '전화 연습'에서 다시 풀 수 있어요")}</ul>
      <div class="cmp"><canvas id="rMap" width="680" height="600"></canvas><div class="routes">${R.map(r => `<div style="--c:${r.color}"><b>${r.name}</b><span>${Math.round(r.len)} m · ${Dose.text(r.dose)}</span><i style="width:${Math.max(.6, r.dose / max * 100)}%"></i></div>`).join('')}<p class="sub">초록과 파란 길은 내 평균 빠르기로 잰 값이에요. 지도는 밝은 색일수록 선량률이 높아요.</p></div></div>
      <details class="fold"><summary>선량률이 어떻게 변했는지 그래프로 보기</summary><canvas id="rArea" class="area" aria-label="시간에 따른 선량률 그래프"></canvas><p class="sub">가로는 발령 뒤 가상 시간, 세로는 선량률이에요. 색칠한 넓이가 받은 양 ${Dose.text(s.dose)}예요.</p></details>
      <p>${esc(s.c.tip)} <small class="cite">출처: ${App.cites(s.c.tipSource)}</small></p>${App.risk(s.dose)}
      ${learned(s.c)}${lv.windShift ? `<p class="must">${esc(App.data.actions.windNote)}</p>` : ''}
      <div class="row"><button class="pill" id="pShare">결과 카드 만들기</button></div><p class="sub">${esc(App.data.actions.program)}</p>
      <div class="row hold"><button class="main" id="pNext">${next ? App.data.scenario.stages[ORDER[s.i + 1]].name + '으로 계속' : '실제 상황이라면'}</button><button class="pill" id="pAgain">다시 하기</button><button class="pill" id="pBack">처음으로</button></div>`);
    drawMap($('rMap'), [R[2], R[1], R[0]], { fit: true }); const i = s.i, log = s.log.map(q => [q[0] * lv.minutesPerSecond, q[1]]), card = { id: s.id, stars: n, dose: s.dose, min: minutes(s.sec) }; on('pShare', () => Share.open(card));
    $('rArea').parentNode.ontoggle = e => { if (e.target.open) Learn.area($('rArea'), log, '분'); }; on('pNext', () => next ? brief(i + 1) : ending()); on('pAgain', () => brief(i)); on('pBack', leave);
  }
  /** 마지막 화면: 실제 상황에서 안내를 받는 곳 */
  function ending() {
    panel(`<h2>실제 상황이라면</h2><p>여기까지는 가상의 훈련이에요. 실제 방사선 비상 때는 아래에서 오는 안내를 확인하고 그대로 따라요.</p>${Pages.notice()}<p class="must">${esc(App.data.actions.program)}</p><div class="row"><a class="main" href="#quiz">퀴즈와 설문으로</a><a class="pill" href="#learn">방사선 바로 알기</a><button class="pill" id="pBack">처음으로</button></div>`); on('pBack', leave);
  }

  /* ── 화면 반복 ── */
  /** 느린 기기 돕기(js/pace.js). 해상도를 조금씩 맞추고, 하한까지 낮춰도 느리면 단순한 재질로 바꾼다. 화면 배치와 선량 계산은 그대로다 */
  function pace(d) {
    if (!s || s.mode !== 'play' || !Game.adapt) { P.start(); return; } const v = $('visor'), k = gfx(), on = light();
    const r = P.feed(d, { light: on, limit: k === 'smooth' ? .038 : .048, floor: k === 'sharp' ? 1 : k === 'smooth' ? .5 : on ? (soft ? .75 : .6) : Math.min(1, 1 / dots(v.clientWidth, v.clientHeight, 1)) }); if (!r) return;
    if (r === 'light') { App.state.slow = App.state.slow ? 2 : 1; App.save(); world.setLight(true); P.reset(1); }
    else if (r === 'easy') { if (App.state.slow === 1 && k !== 'smooth') { App.state.slow = -1; App.save(); } return; } // 잘못 짚었을 때: 다음 단계부터 원래 재질로 돌아간다. 또 느리면 2가 되어 바뀌지 않는다
    resize();
  }
  function loop(t) { raf = requestAnimationFrame(loop); const d = Math.max(0, (t - last) / 1000 || 0), n = Math.max(1, Math.ceil(Math.min(.4, d) / .05)); last = t; pace(d); for (let i = 0; i < n; i++) tick(Math.min(.4, d) / n); /* 화면이 느려도 게임 속 시간은 제대로 흐르게 짧게 나눠 여러 번 계산한다 */ if (gl && world) gl.render(world.scene, cam); }
  function pause(p) { if (p === paused) return; paused = p; if (p) { cancelAnimationFrame(raf); keys.clear(); Snd.quiet(); hush(); s = null; closePanel(); clear(); $('hud').hidden = true; } else { last = performance.now(); raf = requestAnimationFrame(loop); } }

  window.Game = { init, home, pause, brief, stars, siteMap, peek, level, ORDER, SCORED, tick, get s() { return s; }, get lv() { return lv; }, get world() { return world; }, get gl() { return gl; }, keys, act, jump, toggleRun, toggleXR, toggleView, toggleMore, card, fail, check, Q, say, adapt: true };
})();
