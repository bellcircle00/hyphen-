/* ai.js — '더 알아보기: 원자력과 AI' 화면(#ai). 글과 숫자는 data/aipage.json, 신경망 계산은 js/nn.js가 맡는다.
   절마다 두 겹이다: 결론 한 줄과 조작해 보는 부분은 바로 보이고, 식과 수업 내용은 맨 아래에 접어 둔다(App.deep).
   계산하는 함수(AI.…)는 화면 없이도 돌아서 tests/ai.test.js가 그대로 불러 시험한다. */
(function (root) {
  'use strict';
  const NN = root.NN || require('./nn.js'), RX = root.Reactor || require('./reactor.js'), AI = root.AI = {};
  const $ = id => document.getElementById(id), SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  /** 글을 화면에 넣기 전에 다듬는다: 2-out-of-4는 줄 끝에서 끊기지 않게 묶고, 10⁶ 같은 거듭제곱은 글꼴에 상관없이 같은 크기로 보이게 한다 */
  const esc = s => App.esc(s).replace(/2-out-of-4/g, '<span class="nw">2-out-of-4</span>').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => `<sup>${[...m].map(c => SUP.indexOf(c)).join('')}</sup>`);
  const src = (list, more) => `<p class="src">${more ? esc(more) + ' ' : ''}출처: ${list.map(esc).join(', ')}</p>`;
  /** 절의 머리: 제목, 일반인용 결론 한 줄, 쉬운 설명 */
  const head = d => `<h2>${esc(d.title)}</h2><p class="first">${esc(d.first)}</p><p>${esc(d.lead)}</p>`;
  /** 접어 두는 수업 내용: 설명(d.deep), 용어 단추, 나머지(표, 식, 학습 방법) */
  const deep = (d, more) => App.deep(d.deep.map(t => `<p>${esc(t)}</p>`).join('') + `<p class="terms">${d.terms.map(k => App.term(k)).join('')}</p>` + more);
  /** 감시기가 장면마다 얼마나 잡았는지(잰 값) */
  const caught = (d, got) => d.scenes.filter(q => q.more).map(q => `<li><b>${esc(q.name)}</b> ${esc(fill(q.more, got))}</li>`).join('');
  const scenes = (d, id) => `<div class="seg pick" id="${id}" role="group" aria-label="장면 고르기">${d.scenes.map((s, i) => `<button type="button" data-i="${i}">${esc(s.name)}</button>`).join('')}</div>`;
  /** 숫자를 화면에 적을 때 음수 앞에 하이픈 대신 빼기표(−)를 쓴다 */
  const minus = v => String(v).replace('-', '−');

  /* ── ① 보호계통 2-out-of-4 = 퍼셉트론 하나 ── */
  /** 채널 4개의 상태로 가중합과 결과를 낸다. d는 aipage.json의 trip, set은 상태 이름 4개 */
  AI.trip = (d, set) => {
    const x = set.map(id => d.states.find(s => s.id === id).x);
    // 입력 4개, 뉴런 1개짜리 층 하나가 곧 퍼셉트론이다
    const net = NN.load({ input: [4], layers: [{ type: 'dense', in: 4, out: 1, w: d.weights, b: [d.bias] }] });
    const sum = NN.run(net, x)[0];
    return { x, sum, stop: sum > 0 }; // 합이 0을 넘으면 정지
  };
  /** 지금 상태에 맞는 설명의 이름(aipage.json의 trip.notes)을 고른다 */
  AI.tripNote = set => {
    const n = id => set.filter(s => s === id).length, real = n('trip'), fake = n('false'), dead = n('dead'), on = real + fake;
    if (on === 0) return !dead ? 'calm' : dead <= 2 ? 'calmDead' : 'calmWeak';
    if (on === 1) return real ? (dead === 3 ? 'missed' : 'oneTrip') : !dead ? 'oneFalse' : dead < 3 ? 'oneFalseDead' : 'oneFalseWeak';
    if (!real) return 'spurious';
    if (real === 1) return 'mixed';
    return dead ? 'stopDead' : on === 4 ? 'stopAll' : 'stop';
  };

  const trip = {
    html(d) {
      const ticks = [0, 1, 2, 3, 4].map(n => `<li style="left:${10 + n * 20}%"><b>${minus(n + d.bias)}</b><small>신호 ${n}개</small></li>`).join('');
      return `<section id="aiTrip">${head(d)}${scenes(d, 'tScene')}
        <p class="scene" id="tText"></p>
        <div class="chan">${d.channels.map((c, i) => `<label class="card" id="tC${i}"><span>센서 ${c}<b id="tX${i}"></b></span><select data-c="${i}" aria-label="센서 ${c}의 상태">${d.states.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="sum" role="status"><p class="now"><span id="tCnt"></span> <strong id="tOut"></strong></p><p id="tNote"></p></div>
        <p class="end">${esc(d.end)}</p>
        ${deep(d, `<div class="sum"><p class="cap">가중합 = x₁ + x₂ + x₃ + x₄ − 1.5 <small>가중치 w = (1, 1, 1, 1), 편향 b = −1.5</small></p><p class="eq" id="tEq"></p>
          <div class="line" aria-hidden="true"><span>계속 운전</span><span class="right">정지</span><em>문턱 0</em><i id="tDot"></i><ol>${ticks}</ol></div></div>
          <h3 class="sm">${esc(d.why.q)}</h3><p>${esc(d.why.a)}</p>`)}${src(d.source, d.note)}</section>`;
    },
    run(d) {
      let set = [];
      const pick = [...document.querySelectorAll('.chan select')], buttons = [...$('tScene').children];
      const draw = scene => {
        const r = AI.trip(d, set), note = d.notes[AI.tripNote(set)];
        set.forEach((id, i) => { pick[i].value = id; $('tX' + i).textContent = r.x[i] ? '신호 있음' : '신호 없음'; $('tC' + i).className = 'card' + (r.x[i] ? ' on' : '') + (id === 'dead' || id === 'false' ? ' bad' : ''); });
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === scene));
        $('tText').textContent = scene >= 0 ? d.scenes[scene].text : d.custom;
        $('tEq').textContent = `${r.x.join(' + ')} − 1.5 = ${minus(r.sum)} ${r.stop ? '> 0' : '≤ 0'}`;
        $('tCnt').textContent = `신호를 낸 센서 ${r.x.reduce((a, b) => a + b, 0)}개`; $('tOut').textContent = r.stop ? '→ 원자로를 멈춰요' : '→ 계속 운전해요'; $('tOut').className = r.stop ? 'halt' : '';
        $('tNote').textContent = note.replace('{ok}', set.filter(s => s === 'ok').length).replace('{dead}', set.filter(s => s === 'dead').length);
        $('tDot').style.left = 40 + r.sum * 20 + '%'; $('tDot').className = r.stop ? 'halt' : '';
      };
      $('tScene').onclick = e => { const b = e.target.closest('button'); if (b) { set = [...d.scenes[+b.dataset.i].set]; draw(+b.dataset.i); } };
      pick.forEach((s, i) => s.onchange = () => { set[i] = s.value; draw(-1); });
      set = [...d.scenes[0].set]; draw(0);
    }
  };

  /* ── 공통: 가중치 읽기와 학습 범위 감시기 ── */
  const fill = (t, o) => Object.entries(o).reduce((a, [k, v]) => a.replaceAll(`{${k}}`, v), t); // 글의 {빈칸}을 실제로 잰 값으로 채운다
  const nets = {};
  /** data/ai/이름.json을 한 번만 받아 신경망으로 만든다. 이 화면을 열 때만 받는다 */
  AI.net = name => nets[name] = nets[name] || fetch(`data/ai/${name}.json`).then(r => { if (!r.ok) throw new Error(name); return r.json(); }).then(NN.load).catch(e => { delete nets[name]; throw e; });
  /** 감시기의 틀. AI 출력 바로 옆에 둔다 */
  const guard = id => `<div class="guard" id="${id}"><p role="status"><b>${esc(App.data.aipage.guard.name)}</b> <span></span></p><small>${esc(App.data.aipage.must)}</small></div>`;
  /** 범위 밖이면 경고를 띄우고, AI가 낸 값(outputs)을 흐리게 한다 */
  const watch = (id, out, outputs) => { const g = App.data.aipage.guard, s = $(id).querySelector('span'), t = out ? g.out : g.in; $(id).classList.toggle('out', out); if (s.textContent !== t) s.textContent = t; outputs.forEach(e => e.classList.toggle('dim', out)); };

  /* ── ② 붕괴열 신경망 ── */
  /** 정답 식(Way–Wigner): 정지하고 t초 뒤의 붕괴열이 정지 전 출력의 몇 %인가 */
  AI.wayWigner = (f, t) => 100 * f.c * (Math.pow(t, -f.p) - Math.pow(t + f.T0, -f.p));
  /** 시각 하나의 정답, 신경망의 답, 상대오차(%), 학습 범위 밖인지 */
  AI.decay = (net, f, t) => { const truth = AI.wayWigner(f, t), nn = NN.run(net, [t])[0]; return { t, truth, nn, err: 100 * (nn / truth - 1), out: NN.outside(net, [t]).length > 0 }; };
  /** 초를 읽기 쉬운 시간으로: 45초, 1분 40초, 2.8시간, 11.6일 */
  AI.when = t => { if (t < 59.5) return (t < 9.95 ? +t.toFixed(1) : Math.round(t)) + '초'; if (t < 3600) { const s = Math.round(t); return `${Math.floor(s / 60)}분${s % 60 ? ` ${s % 60}초` : ''}`; } return t < 86400 ? (t / 3600).toFixed(1) + '시간' : (t / 86400).toFixed(1) + '일'; };
  const power = t => t < 1000 ? t + '초' : `10<sup>${Math.round(Math.log10(t))}</sup>초`;
  const pct = v => (v > 0 ? '+' : '') + minus(v.toFixed(1)) + '%', val = v => minus(v.toFixed(3)) + '%';

  const decay = {
    html(d) {
      return `<section id="aiDecay">${head(d)}<p>${esc(d.task)}</p>
        <div class="lab"><div><p class="keys"><span class="truth">정답</span><span class="ai">AI의 답</span></p><canvas id="cvD" role="img" aria-label="원자로를 멈춘 뒤 시간에 따라 남은 열과, AI가 틀린 정도의 그래프. 고른 시간의 값은 아래 숫자에 있어요"></canvas></div>
          <div class="ctl"><label><span>멈춘 뒤 지난 시간 <output id="dT"></output></span><input type="range" id="dR" min="0" max="6" step="0.01" value="2"></label>
            <div class="seg five" id="dSeg" role="group" aria-label="시간 고르기">${d.times.map(t => `<button type="button" data-t="${t}">${AI.when(t)}</button>`).join('')}</div>
            <dl class="vals"><div><dt>정답</dt><dd id="dA"></dd></div><div><dt>AI의 답</dt><dd id="dN"></dd></div><div><dt>틀린 정도</dt><dd id="dE"></dd></div></dl>
            ${guard('dG')}<p id="dSay"></p></div></div>
        ${deep(d, `<div class="wide"><table class="tbl" id="dTbl"><thead><tr><th>정지한 뒤</th><th>정답 식</th><th>신경망</th><th>상대오차</th><th>강의의 오차</th></tr></thead><tbody></tbody></table></div>
        <p>${esc(d.compare)}</p><p id="dSpread"></p><h3 class="sm">${esc(d.how.q)}</h3><p id="dHow"></p>`)}${src(d.source, d.note)}</section>`;
    },
    async run(d) {
      let net; const F = App.data.aipage.guard.fail;
      try { net = await AI.net('decay'); } catch (e) { if ($('dSay')) $('dSay').textContent = F; return; }
      if (!$('cvD')) return; // 받는 동안 다른 화면으로 옮겼다
      const { fit, txt } = Learn, at = x => AI.decay(net, d.formula, Math.pow(10, x)), line = Array.from({ length: 241 }, (_, i) => ({ x: i / 40, ...at(i / 40) })), m = net.meta, edge = Math.log10(net.range.max[0]);
      const low = Math.floor(Math.min(...line.map(p => p.err)) / 20) * 20; let now;
      const draw = fit($('cvD'), .74, (g, W, H) => {
        const L = 50, R = 14, T = 24, B = 26, gap = 34, h1 = Math.round((H - T - B - gap) * .6), y2 = T + h1 + gap, h2 = H - B - y2, X = x => L + x / 6 * (W - L - R), Y = v => T + h1 * (1 - v / 6.5), E = v => y2 + h2 * (10 - v) / (10 - low), axis = '#cfd9dd';
        g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(200,220,228,.13)'; for (const [y, h] of [[T, h1], [y2, h2]]) g.fillRect(X(0), y, X(edge) - X(0), h); // 회색 띠: 학습한 범위
        const grid = (y, t, on) => { g.strokeStyle = on ? 'rgba(200,220,228,.5)' : 'rgba(200,220,228,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); txt(g, t, L - 7, y, 12, axis, 'right', 500); };
        for (const v of [0, 2, 4, 6]) grid(Y(v), v + '%', !v); for (let v = 0; v >= low; v -= 20) grid(E(v), minus(v) + '%', !v);
        for (let x = 0; x <= 6; x += W < 420 ? 2 : 1) txt(g, AI.when(Math.pow(10, x)), Math.min(X(x), W - R - 12), H - B + 14, 12, axis, 'center', 500);
        txt(g, '남은 열(멈추기 전 출력의 %)', L, 11, 13, '#fff', 'left'); txt(g, 'AI가 틀린 정도', L, y2 - 13, 13, '#fff', 'left'); txt(g, '배운 범위', (X(0) + X(edge)) / 2 + 24, T + 15, 13, axis, 'center', 500); txt(g, '배우지 않은 범위', (X(edge) + X(6)) / 2, T + 15, 13, axis, 'center', 500);
        const path = (f, c, w, a, b, dash) => { g.beginPath(); line.filter(p => p.x >= a && p.x <= b).forEach((p, i) => i ? g.lineTo(X(p.x), f(p)) : g.moveTo(X(p.x), f(p))); g.strokeStyle = c; g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
        path(p => Y(p.truth), '#aeb9bd', 7, 0, 6); for (const f of [p => Y(p.nn), p => E(p.err)]) { path(f, '#ff6a35', 2, 0, edge); path(f, '#ff6a35', 2, edge, 6, [5, 5]); } // 범위 밖의 AI 출력은 점선
        const x = X(now.x), dot = (y, c) => { g.fillStyle = c; g.strokeStyle = '#0f1417'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); };
        g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke(); dot(Y(now.truth), '#e4eaec'); dot(Y(now.nn), '#ff6a35'); dot(E(now.err), '#ff6a35');
      });
      const set = x => {
        now = { x, ...at(x) }; $('dR').value = x; const w = AI.when(now.t); $('dT').textContent = w; $('dR').setAttribute('aria-valuetext', w);
        $('dA').textContent = val(now.truth); $('dN').textContent = val(now.nn); $('dE').textContent = pct(now.err); $('dSay').textContent = now.out ? d.outside : d.inside.replace('{max}', net.meta.test.maxErr.toFixed(1));
        watch('dG', now.out, [$('dN')]); $('dSeg').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', Math.abs(Math.log10(+b.dataset.t) - x) < .005)); draw();
      };
      $('dR').oninput = e => set(+e.target.value); $('dSeg').onclick = e => { if (e.target.dataset.t) set(Math.log10(+e.target.dataset.t)); };
      const cv = $('cvD'), to = e => { const r = cv.getBoundingClientRect(); set(Math.round(Math.max(0, Math.min(6, (e.clientX - r.left - 50) / (r.width - 64) * 6)) * 100) / 100); }; cv.onpointerdown = to; cv.onpointermove = e => { if (e.buttons || e.pointerType === 'mouse') to(e); };
      $('dTbl').tBodies[0].innerHTML = d.times.map((t, i) => { const r = AI.decay(net, d.formula, t); return `<tr class="${r.out ? 'out' : ''}"><td>${power(t)}${t >= 60 ? ` <small>${AI.when(t)}</small>` : ''}${r.out ? '<small>범위 밖</small>' : ''}</td><td>${val(r.truth)}</td><td>${val(r.nn)}</td><td>${pct(r.err)}</td><td>${pct(d.lecture[i])}</td></tr>`; }).join('');
      const s = m.spread, k = NN.count(net);
      $('dSpread').innerHTML = fill(esc(d.spread), { seeds: s.seeds, inside: s.insideMax, min: minus(s.farMin), max: minus(s.farMax), negative: s.negative });
      $('dHow').innerHTML = fill(esc(d.how.a), { train: m.train.points, valid: m.valid.points, knobs: `${k.parts.map(p => `(${p.text})`).join(' + ')} = ${k.total}`, batch: m.train.batch, epochs: m.train.epochs.toLocaleString('en-US'), rate: m.train.rate });
      set(2);
    }
  };

  /* ── ③ 사고 진단 보조 AI ── */
  const top = p => p.indexOf(Math.max(...p));
  /** 신호 6개를 진단한다. p 확률 3개, k 가장 높은 종류, out 범위를 벗어난 신호, far 낯선 정도, on 감시기, why 신호마다의 영향(큰 것부터) */
  AI.diagnose = (net, x) => {
    const p = NN.run(net, x), k = top(p), out = NN.outside(net, x), far = NN.distance(net, x);
    const why = x.map((v, i) => { const back = [...x]; back[i] = 0; return { i, d: p[k] - NN.run(net, back)[k] }; }).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)); // 하나씩 정상값으로 되돌려 본다
    return { p, k, out, far, on: out.length > 0 || far > net.familiar.limit, why };
  };
  /** 안전 기능 6가지의 상태. 신호만 보고 정하며 AI의 답은 쓰지 않는다. when은 '이 조건이 모두 맞으면'의 목록이고, 하나라도 맞으면 벗어난 것이다 */
  AI.safety = (s, x) => s.list.map(f => {
    if (f.unknown) return { name: f.name, state: 'unknown', by: [] };
    const hit = f.when.filter(all => all.every(([i, way]) => x[i] * way >= s.limit)).flat();
    return { name: f.name, state: hit.length ? 'bad' : 'ok', by: hit.filter(([i], n) => hit.findIndex(h => h[0] === i) === n) };
  });
  const word = v => Math.abs(v) < .1 ? '정상 근처' : `${Math.abs(v) < .5 ? '조금' : '크게'} ${v < 0 ? '낮음' : '높음'}`;
  const share = v => v > .9995 ? '99.9% 이상' : v > 0 && v < .0005 ? '0.1% 미만' : (v * 100).toFixed(1) + '%'; // 100%라고 적지 않는다

  const diag = {
    html(d) {
      const S = d.safety;
      return `<section id="aiDiag">${head(d)}${scenes(d, 'xScene')}
        <p class="scene" id="xText"></p>
        <div class="diag"><div><h3>AI의 답</h3><div class="probs" id="xP">${d.easy.map(n => `<div><span>${esc(n)}</span><i><b style="width:0"></b></i><strong></strong></div>`).join('')}</div>${guard('xG')}<p id="xWarn"></p><div class="after" id="xAfter" role="status"></div></div>
          <div><h3>계기 6개</h3>${d.easySignals.map((s, i) => `<label class="sig" id="xL${i}"><span>${esc(s)} <output id="xO${i}"></output></span><input type="range" id="xR${i}" data-i="${i}" min="-1" max="1" step="0.01" value="0"><i></i></label>`).join('')}<p class="src">${esc(d.scale)}</p></div></div>
        <p class="end">${esc(S.easy)} <b>${esc(d.talk.end)}</b></p>
        ${deep(d, `<div class="wide"><table class="tbl"><thead><tr><th>화면의 이름</th><th>수업의 이름</th></tr></thead><tbody>${d.easySignals.map((s, i) => [s, d.signals[i]]).concat(d.easy.map((s, i) => [s, d.names[i]])).filter(([a, b]) => a !== b).map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
        <p id="xSum"></p><div class="diag"><div><h3>${esc(d.why.title)}</h3><p id="xWhyT"></p><ul class="eff" id="xWhy"></ul></div>
          <div><h3>${esc(S.title)}</h3><p>${esc(S.text)}</p><ul class="safe" id="xSafe"></ul><p class="src">${esc(S.note)}</p></div></div>
        <p>${esc(S.tmi)}</p><h3 class="sm">감시기는 얼마나 잡았나요?</h3><ul class="facts" id="xMore"></ul><p id="xScore"></p><h3 class="sm">${esc(d.how.q)}</h3><p id="xHow"></p>
        <h3 class="sm">${esc(d.talk.title)}</h3><ol class="steps">${d.talk.list.map(q => `<li><p>${esc(q)}</p></li>`).join('')}</ol><p id="xOurs"></p>`)}${src(d.source, d.note)}</section>`;
    },
    async run(d) {
      let net; try { net = await AI.net('diagnosis'); } catch (e) { if ($('xWarn')) $('xWarn').textContent = App.data.aipage.guard.fail; return; }
      if (!$('aiDiag')) return;
      const m = net.meta, w = m.watch, bars = [...$('xP').children], buttons = [...$('xScene').children], k = NN.count(net);
      const n = v => v.toLocaleString('en-US'), sc = w.still.wrong - w.still.missedWrong; // 감시기를 시험한 결과(ml/diagnosis.py가 잰 값)
      const got = { un: n(w.unseen.n), us: n(w.unseen.sure), uc: n(w.unseen.caught), on: n(w.odd.n), ow: w.odd.wrong, oc: w.odd.wrong - w.odd.missedWrong, sn: n(w.still.n), sw: w.still.wrong, sc: sc ? sc + '개를 잡았어요' : '하나도 잡지 못했어요' };
      let x = [];
      d.signals.forEach((_, i) => { const a = net.range.min[i], b = net.range.max[i]; $('xL' + i).querySelector('i').style.cssText = `left:calc(13px + (100% - 26px) * ${(a + 1) / 2});width:calc((100% - 26px) * ${(b - a) / 2})`; }); // 학습한 범위의 띠
      const draw = scene => {
        const r = AI.diagnose(net, x), S = d.scenes[scene], g = d.why;
        x.forEach((v, i) => { const t = word(v); $('xR' + i).value = v; $('xR' + i).setAttribute('aria-valuetext', t); $('xO' + i).textContent = t + (S && S.stuck === i ? ' · 멈춘 계기' : ''); $('xL' + i).className = 'sig' + (r.out.includes(i) ? ' far' : '') + (S && S.stuck === i ? ' stuck' : ''); });
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === scene)); $('xText').textContent = S ? S.text : d.custom;
        bars.forEach((b, i) => { b.className = i === r.k ? 'top' : ''; b.querySelector('b').style.width = r.p[i] * 100 + '%'; b.querySelector('strong').textContent = share(r.p[i]); });
        $('xSum').textContent = `세 확률의 합은 언제나 1이에요(지금 ${r.p.reduce((a, b) => a + b, 0).toFixed(3)}).`;
        watch('xG', r.on, [$('xP')]);
        $('xWarn').textContent = r.out.length ? fill(d.range, { list: r.out.map(i => d.easySignals[i]).join(', ') }) : r.on ? d.far : d.near;
        const big = r.why.filter(q => Math.abs(q.d) >= .01).slice(0, 3); // 1%포인트보다 적게 바뀌는 신호는 적지 않는다
        $('xWhyT').textContent = big.length ? fill(g.text, { name: d.names[r.k] }) : r.k ? g.flat : g.none;
        $('xWhy').innerHTML = big.map(q => `<li><span>${esc(d.signals[q.i])}</span><i><b style="width:${Math.abs(q.d) * 100}%"></b></i><strong>${q.d > 0 ? '−' : '+'}${(Math.abs(q.d) * 100).toFixed(1)}%p</strong></li>`).join('');
        $('xSafe').innerHTML = AI.safety(d.safety, x).map((f, i) => `<li class="${f.state}"><b>${esc(f.name)}</b> <span>${f.state === 'bad' ? d.safety.bad : f.state === 'ok' ? d.safety.ok : '알 수 없음'}</span><small>${f.state === 'bad' ? f.by.map(([n, way]) => `${esc(d.signals[n])} ${way < 0 ? '낮음' : '높음'}`).join(', ') : esc(d.safety.list[i].unknown || '')}</small></li>`).join('');
        $('xAfter').innerHTML = S && S.after ? `<p>${esc(S.after)}</p>` : '';
      };
      $('xScene').onclick = e => { const b = e.target.closest('button'); if (b) { x = [...d.scenes[+b.dataset.i].set]; draw(+b.dataset.i); } };
      d.signals.forEach((_, i) => $('xR' + i).oninput = e => { x[i] = +e.target.value; draw(-1); });
      const T = m.test, miss = T.table.flat().reduce((a, v) => a + v, 0) - T.table.reduce((a, r, i) => a + r[i], 0);
      $('xMore').innerHTML = caught(d, got); $('xScore').textContent = fill(d.score, { n: T.n, acc: (T.acc * 100).toFixed(1), miss });
      $('xHow').textContent = fill(d.how.a, { train: n(m.train.n), valid: m.valid.n, test: T.n, knobs: `${k.parts.map(p => `(${p.text})`).join(' + ')} = ${k.total}`, rate: m.train.rate, stopped: m.train.stopped, best: m.train.best, n: T.n, false: w.falseCount });
      x = [...d.scenes[0].set]; draw(0);
      AI.net('decay').then(n => { if ($('xOurs')) $('xOurs').textContent = fill(d.talk.ours, { err: minus(n.meta.test.table[4].err) }); }).catch(() => {});
    }
  };

  /* ── ④ 연기 지도에서 방향 읽기: CNN ── */
  /** 감시기가 보는 지도의 모양 9가지. ml/plume_cnn.py의 outline과 같은 계산이다:
      신호의 합, 신호가 잡힌 칸 수, 신호의 가운데(가로, 세로), 퍼진 정도(가로, 세로, 비스듬히), 가장 진한 곳(가로, 세로) */
  AI.outline = map => {
    const n = Math.sqrt(map.length), mean = (w, f) => { let s = 0, t = 0; w.forEach((v, i) => { s += v; t += v * f(i % n - (n - 1) / 2, Math.floor(i / n) - (n - 1) / 2); }); return s ? t / s : 0; };
    const cx = mean(map, x => x), cy = mean(map, (x, y) => y), strong = map.map(v => v ** 4); // 네제곱을 무게로 쓰면 진한 칸이 거의 전부를 차지한다
    return [map.reduce((a, v) => a + v, 0), map.filter(v => v > 0).length, cx, cy, mean(map, x => (x - cx) ** 2), mean(map, (x, y) => (y - cy) ** 2), mean(map, (x, y) => (x - cx) * (y - cy)), mean(strong, x => x), mean(strong, (x, y) => y)];
  };
  /** 바람 조절(o: from 불어오는 쪽, u 풍속, cls 안정도)과 장면으로 방출 목록을 만든다. 장면의 at은 방출 지점 [동쪽, 남쪽] km, q는 방출률 */
  AI.sources = (o, scene) => scene.at.map(([x, y]) => ({ Q: scene.q, u: o.u, H: 50, cls: o.cls, toDeg: (o.from + 90) % 360, x: x * 1000, y: y * 1000 }));
  /** 연기가 흘러가는 쪽의 번호(0 = 동, 1 = 남동 … 7 = 북동) */
  AI.toward = o => Math.round((o.from + 90) % 360 / 45) % 8;
  /** 센서 지도 하나를 읽는다. steps 층마다의 출력, lit 신호가 잡힌 칸 수, on 감시기 */
  AI.readMap = (net, map) => {
    const steps = NN.trace(net, map), p = Array.from(steps[steps.length - 1].data), f = AI.outline(map), m = net.monitor, out = NN.outside(m, f), far = NN.distance(m, f);
    return { steps, p, k: top(p), lit: f[1], few: f[1] < m.range.min[1], far, on: out.length > 0 || far > m.familiar.limit };
  };

  /** 숫자 한 장을 작은 캔버스에 한 칸 = 한 점으로 그린다. 크기는 CSS가 늘린다 */
  const paint = (cv, data, from, color) => { const n = cv.width, g = cv.getContext('2d'), im = g.createImageData(n, n); for (let i = 0; i < n * n; i++) im.data.set([...color(data[from + i]), 255], i * 4); g.putImageData(im, 0, 0); };
  const DARK = [27, 39, 45], LIGHT = [240, 246, 248], glow = t => DARK.map((v, i) => v + (LIGHT[i] - v) * t); // 특징 지도의 색: 어두움(반응 없음) → 밝음(크게 반응)
  /** 여덟 방향 나침반. 꽃잎의 길이가 확률이다. 위가 북쪽 */
  const compass = (p, k, ways) => `<svg viewBox="-125 -118 250 236" role="img" aria-label="${ways.map((w, i) => `${w} ${share(p[i])}`).join(', ')}"><circle r="84" class="rim"/>${p.map((v, i) => { const a = i * 45, r = 8 + 76 * v, t = a * Math.PI / 180, x = Math.cos(t) * 101, y = Math.sin(t) * 101; return `<g class="${i === k ? 'top' : ''}"><path d="M0 0L${r} ${-r * .24}Q${r * 1.06} 0 ${r} ${r * .24}Z" transform="rotate(${a})"/><text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${ways[i]}</text></g>`; }).join('')}</svg>`;

  const wind = {
    html(d) {
      const canvas = (n, k, what) => Array.from({ length: k }, (_, i) => `<canvas width="${n}" height="${n}" role="img" aria-label="${what} ${i + 1}"></canvas>`).join(''), name = i => `<h3>${esc(d.steps[i].title)}</h3>`, say = i => `<p class="src">${esc(d.steps[i].text)}</p>`;
      const K = d.knobs, H = d.shift;
      return `<section id="aiPlume">${head(d)}${scenes(d, 'wScene')}
        <p class="scene" id="wText"></p>
        <div class="turn"><label><span>${esc(d.turn)} <output id="wFrom"></output></span><input type="range" id="wR" min="0" max="355" step="5"></label><button type="button" class="pill small" id="wAgain">${esc(d.again)}</button></div>
        <div class="cnn"><div>${name(0)}<div class="map" id="wIn">${canvas(16, 1, '센서 지도')}</div>${say(0)}</div>
          <div>${name(3)}<div class="rose" id="wP"></div><p id="wSay"><b></b> <span></span></p>${say(3)}${guard('wG')}<p id="wWarn"></p><div class="after" id="wAfter" role="status"></div></div></div>
        <p class="end"><b>${esc(d.end)}</b></p>
        ${deep(d, `<div class="cnn"><div>${name(1)}<div class="maps" id="wF">${canvas(14, 8, '첫 층 특징 지도')}</div>${say(1)}</div><div>${name(2)}<div class="maps" id="wS">${canvas(7, 8, '줄인 지도')}</div>${say(2)}<p>돋보기와 줄이기를 한 번 더 한 뒤, 여덟 방향의 확률을 내요. 합은 1이에요.</p></div></div>
        <h3 class="sm">감시기는 얼마나 잡았나요?</h3><ul class="facts" id="wMore"></ul><p id="wScore"></p>
        <h3 class="sm">${esc(K.title)}</h3><table class="tbl num"><thead><tr>${K.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${K.rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table><p id="wKnob"></p>
        <h3 class="sm">${esc(H.title)}</h3><table class="tbl num"><thead><tr>${H.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody id="wShift"></tbody></table><p class="src">${esc(H.note)}</p><div id="wWhy"></div>
        <h3 class="sm">${esc(d.how.q)}</h3><p id="wHow"></p>`)}${src(d.source, d.note)}</section>`;
    },
    async run(d) {
      const o = { from: 315, u: 3, cls: 'D' }, name = Pages.windName; // 바람: 불어오는 쪽, 풍속, 대기안정도
      let net; try { net = await AI.net('plume'); } catch (e) { if ($('wWarn')) $('wWarn').textContent = App.data.aipage.guard.fail; return; }
      if (!$('aiPlume')) return;
      const m = net.meta, n = v => v.toLocaleString('en-US'), pc = v => (v * 100).toFixed(1), buttons = [...$('wScene').children], C = m.caught, far = C.far[3], K = NN.count(net), H = { ...m.shift, once: m.once.shift };
      const got = { fn: n(far.n), fw: n(far.wrong), fc: n(far.caught), fm: n(far.missedWrong), en: n(C.faint.n), ew: n(C.faint.wrong), ec: n(C.faint.caught), tn: n(C.two.n), tw: n(C.two.wrong), tc: n(C.two.caught), tm: n(C.two.missedWrong) };
      const input = $('wIn').querySelector('canvas'), first = [...$('wF').children], small = [...$('wS').children]; let scene = 0, seed = 1;
      const draw = () => {
        const S = d.scenes[scene], r = AI.readMap(net, Plume.sense(Plume.grid(AI.sources(o, S)), Plume.random(seed))), real = AI.toward(o);
        buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === scene)); $('wText').textContent = S.text; $('wR').value = o.from; $('wFrom').textContent = name(o.from); $('wR').setAttribute('aria-valuetext', name(o.from));
        paint(input, r.steps[0].data, 0, v => v > 0 ? Dose.ramp(v) : DARK);
        $('wIn').querySelectorAll('i').forEach(e => e.remove()); $('wIn').insertAdjacentHTML('beforeend', S.at.map(([x, y]) => `<i style="left:${50 + x * 25}%;top:${50 + y * 25}%"></i>`).join('')); // 지도의 폭 4 km = 100%
        const max = Math.max(...r.steps[2].data) || 1; // 특징 지도 8장은 같은 색 눈금을 쓴다. steps: 0 입력, 1 돋보기, 2 꺾기, 3 줄이기
        first.forEach((c, i) => paint(c, r.steps[2].data, i * 196, v => glow(v / max))); small.forEach((c, i) => paint(c, r.steps[3].data, i * 49, v => glow(v / max)));
        $('wP').innerHTML = compass(r.p, r.k, d.ways); $('wSay').querySelector('b').textContent = `${fill(d.say, { way: d.ways[r.k] })} ${share(r.p[r.k])}`; $('wSay').querySelector('span').textContent = `${fill(d.real, { way: d.ways[real] })} ${r.k === real ? d.right : d.wrong}`;
        watch('wG', r.on, [$('wP'), $('wSay').querySelector('b')]);
        $('wWarn').textContent = r.few ? fill(d.few, { n: r.lit, least: net.monitor.range.min[1] }) : r.on ? d.odd : d.near;
        $('wAfter').innerHTML = S.after ? `<p>${esc(S.after)}</p>` : '';
      };
      $('wScene').onclick = e => { const b = e.target.closest('button'); if (b) { scene = +b.dataset.i; draw(); } };
      $('wAgain').onclick = () => { seed++; draw(); }; $('wR').oninput = e => { o.from = +e.target.value; draw(); };
      $('wShift').innerHTML = Object.entries(d.shift.rows).map(([k, t]) => `<tr><td>${esc(t)}</td>${H[k].map(v => `<td>${pc(v)}%</td>`).join('')}</tr>`).join('');
      $('wWhy').innerHTML = d.shift.text.map(t => `<p>${esc(fill(t, { c3: pc(H.cnn[3]), f3: pc(H.flat[3]), o3: pc(H.once[3]), cw: pc(H.cnnWide[3]), fw: pc(H.flatWide[3]) }))}</p>`).join('');
      $('wKnob').textContent = fill(d.knobs.text, { flat: n(m.flat.params), cnn: n(K.total) });
      $('wMore').innerHTML = caught(d, got); $('wScore').textContent = fill(d.score, { n: n(m.test.n), acc: pc(m.test.acc), miss: C.near.wrong, side: m.test.side[1], quiet: C.near.missedWrong });
      $('wHow').textContent = fill(d.how.a, { skipped: m.train.skipped, train: n(m.train.n), valid: n(m.valid.n), test: n(m.test.n), knobs: `${K.parts.map(p => `(${p.text})`).join(' + ')} = ${n(K.total)}`, rate: m.train.rate, stopped: m.train.stopped, best: m.train.best, false: C.near.caught });
      draw();
    }
  };

  /* ── ⑤ 원자로 출력 맞추기 체험(AI가 아니라 js/reactor.js의 식) ── */
  /** 지금 상황에 맞는 설명의 이름(aipage.json의 reactor.notes). s 원자로, slope 최근 1초 동안 출력이 변한 양(%), heat 되먹임, held 목표 안에서 지킨 시간(초), hold 목표 시간 */
  AI.driveNote = (s, slope, heat, held, hold) => {
    if (s.trip) return 'trip';
    if (hold && held >= hold) return heat ? 'goal' : 'goalOff';
    if (!s.t) return 'ready';
    if (s.v) return s.v > 0 ? 'pull' : 'push';
    if (Math.abs(slope) > .03) return slope > 0 ? 'rise' : 'fall';
    return heat && s.x > .5 ? 'braked' : 'steady';
  };
  /** 강의와 견줄 값. 화면을 열 때마다 모형을 돌려서 낸다 */
  AI.driveTable = () => {
    const pull = t => t < 10 ? 1 : 0, K = RX.K, gauge = t => (80 - 30 * Math.exp(-t / K.lag)).toFixed(1); // 50 → 80%로 뛴 뒤의 계기
    return { trip: RX.play(pull, false, 200).t.toFixed(1), settle: RX.play(pull, true, 60).P.toFixed(1), lag: RX.play(() => 5, true, 60).M.toFixed(1), step: [3, 6, 9].map(gauge).join(', '), lambda: K.lambda, rod: +(K.rod * 1e5).toFixed(3) };
  };

  const drive = {
    html(d) {
      return `<section id="aiReactor">${head(d)}<p class="must">${esc(d.must)}</p>${scenes(d, 'rScene')}
        <p class="scene" id="rText"></p>
        <div class="lab"><div><p class="keys"><span class="real">진짜 출력</span><span class="gauge">계기</span><span class="move">제어봉을 움직인 동안</span></p><canvas id="cvR" role="img" aria-label="진짜 출력과 계기의 바늘, 시간에 따른 변화 그래프. 값은 아래 숫자와 설명에 있어요"></canvas>
            <dl class="vals"><div><dt>진짜 출력</dt><dd id="rP"></dd></div><div><dt>계기</dt><dd id="rM"></dd></div><div><dt>뺀 제어봉</dt><dd id="rX"></dd></div></dl><p id="rSay" role="status"></p></div>
          <div class="ctl"><label><span>제어봉 속도 <output id="rV"></output></span><input type="range" id="rR" min="-5" max="5" step="0.5" value="0"><small><i>넣기</i><i>멈춤</i><i>빼기</i></small></label>
            <div class="row"><button type="button" class="main" id="rStop">제어봉 멈추기</button><button type="button" class="pill" id="rNew">처음부터</button></div>
            <label class="tick"><input type="checkbox" id="rHeat" checked><span>${esc(d.heat.name)}<small>${esc(d.heat.text)}</small></span></label>
          </div></div>
        <div class="three">${d.why.map(([h, t]) => `<div><h3>${esc(h)}</h3><p>${esc(t)}</p></div>`).join('')}</div>
        <p class="end">${esc(d.end)}</p>
        ${deep(d, `<h3 class="sm">${esc(d.table.title)}</h3><div class="wide"><table class="tbl"><thead><tr>${d.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody id="rTbl"></tbody></table></div>
        <h3 class="sm">${esc(d.how.q)}</h3><p id="rHow"></p>`)}${src(d.source)}</section>`;
    },
    run(d) {
      const { fit, txt } = Learn, G = d.goal, cv = $('cvR'), still = matchMedia('(prefers-reduced-motion:reduce)'), one = v => minus(v.toFixed(1)) + '%';
      let s, track, ghost, scene, speed, held, done, timer = 0, last, over, note;
      const ask = v => v ? `초당 ${Math.abs(v)}% ${v > 0 ? '빼기' : '넣기'}` : '멈춤';
      const draw = fit(cv, innerWidth < 480 ? .96 : .64, (g, W, H) => {
        const blue = '#5ba0ff', real = '#e4eaec', axis = '#cfd9dd', r = Math.min(W * .27, H * .3), cx = W / 2, cy = r + 26, Q = v => Math.PI * (1 + Math.min(120, v) / 120); // 바늘: 왼쪽 끝이 0%, 오른쪽 끝이 120%
        g.clearRect(0, 0, W, H); g.lineCap = 'butt';
        const arc = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(cx, cy, r - w / 2, Q(a), Q(b)); g.stroke(); };
        arc(0, 120, 'rgba(200,220,228,.2)', 10); arc(110, 120, '#ff5b4d', 10); if (!scene) arc(G.at - G.near, G.at + G.near, '#3be477', 10);
        for (let v = 0; v <= 120; v += 20) txt(g, v, cx + (r + 14) * Math.cos(Q(v)), cy + (r + 14) * Math.sin(Q(v)), 12, axis, 'center', 500);
        const hand = (v, c, w, len) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + len * Math.cos(Q(v)), cy + len * Math.sin(Q(v))); g.stroke(); };
        hand(s.P, real, 2.5, r - 3); hand(s.M, blue, 5.5, r - 17); g.fillStyle = '#0f1417'; g.strokeStyle = blue; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill(); g.stroke();
        // 시간 그래프
        const L = 46, R = 14, T = cy + 42, B = 26, span = d.scenes[scene].span, t0 = Math.max(0, s.t - span), X = t => L + (t - t0) / span * (W - L - R), Y = v => T + (H - B - T) * (1 - v / 120);
        g.fillStyle = 'rgba(91,160,255,.17)'; for (let i = 1, a = 0; i <= track.length; i++) { const on = i < track.length && track[i].v; if (on && !a) a = i; if (!on && a) { const x = Math.max(L, X(track[a - 1].t)), e = X(track[i - 1].t); if (e > x) g.fillRect(x, T, e - x, H - B - T); a = 0; } }
        for (const v of [0, 40, 80, 120]) { g.strokeStyle = v ? 'rgba(200,220,228,.16)' : 'rgba(200,220,228,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); txt(g, v + '%', L - 7, Y(v), 12, axis, 'right', 500); }
        const step = span < 20 ? 2 : W < 420 ? 20 : 10; for (let t = Math.ceil(t0 / step) * step; t <= t0 + span + .01; t += step) txt(g, t + '초', Math.min(X(t), W - R - 9), H - B + 14, 12, axis, 'center', 500);
        g.strokeStyle = '#ff5b4d'; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(L, Y(RX.K.trip)); g.lineTo(W - R, Y(RX.K.trip)); g.stroke(); g.setLineDash([]); txt(g, '자동 정지 110%', L + 6, Y(RX.K.trip) - 10, 12, '#ff9b91', 'left', 700);
        if (!scene) { g.fillStyle = 'rgba(59,228,119,.24)'; g.fillRect(L, Y(G.at + G.near), W - L - R, Y(G.at - G.near) - Y(G.at + G.near)); }
        const line = (list, k, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; g.setLineDash(dash || []); g.beginPath(); list.filter(p => p.t >= t0).forEach((p, i) => i ? g.lineTo(X(p.t), Y(p[k])) : g.moveTo(X(p.t), Y(p[k]))); g.stroke(); g.setLineDash([]); };
        if (ghost) { line(ghost, 'P', 'rgba(200,220,228,.55)', 1.5, [2, 5]); const e = ghost.find(p => p.t >= 30), up = !$('rHeat').checked; txt(g, up ? d.ghost.off : d.ghost.on, X(30) - (up ? 0 : 8), Y(e.P) + (up ? 15 : -6), 12, axis, up ? 'left' : 'right', 500); }
        line(track, 'P', real, 2.5); line(track, 'M', blue, 2.5, [7, 5]);
        for (const [v, c] of [[s.P, real], [s.M, blue]]) { g.fillStyle = c; g.strokeStyle = '#0f1417'; g.lineWidth = 2; g.beginPath(); g.arc(X(s.t), Y(v), 5, 0, 7); g.fill(); g.stroke(); }
      });
      const show = () => {
        $('rP').textContent = one(s.P); $('rM').textContent = one(s.M); $('rX').textContent = one(s.x) + (Math.abs(s.x) >= RX.K.reach ? ' 끝' : '');
        const back = track[Math.max(0, track.length - 11)], n = AI.driveNote(s, s.P - back.P, $('rHeat').checked, held, scene ? 0 : G.hold);
        const t = fill(d.notes[n], { m: s.M.toFixed(1), t: s.t.toFixed(1) }); if (n !== note) { note = n; $('rSay').textContent = t; } // 상황이 바뀔 때만 고쳐 적어, 화면 낭독기가 숫자를 끝없이 읽지 않게 한다
        draw();
      };
      const lever = v => { speed = v; $('rR').value = v; $('rV').textContent = ask(v); $('rR').setAttribute('aria-valuetext', ask(v)); };
      /** 모형을 초만큼 진행한다. 0.1초마다 그래프에 쓸 점을 남긴다 */
      const go = sec => {
        const S = d.scenes[scene], heat = $('rHeat').checked;
        for (over += sec; over >= RX.DT && !done; over -= RX.DT) {
          if (scene) { const v = s.t < S.until ? S.pull : 0; if (v !== speed) lever(v); }
          RX.step(s, speed, heat); if (s.trip || Math.round(s.t * 100) % 10 === 0) { track.push({ t: s.t, P: s.P, M: s.M, v: s.v }); if (track.length > 700) track.shift(); }
          held = !scene && Math.abs(s.P - G.at) <= G.near && Math.abs(s.M - G.at) <= G.near ? held + RX.DT : 0;
          done = s.trip || held >= G.hold || (scene && s.t >= S.end);
        }
        if (done) lever(0); show(); // 끝나면 막대를 가운데로 돌려, 다시 잡아 시작할 수 있게 한다
      };
      const loop = now => {
        timer = 0; if (!cv.isConnected || done) return; // 다른 화면으로 옮겼거나 끝났다
        const b = cv.getBoundingClientRect(), seen = b.bottom > 0 && b.top < innerHeight; // 그래프가 화면 밖에 있으면 시간을 멈춘다
        if (seen) go(Math.min(.1, Math.max(0, now - last) / 1000) * d.scenes[scene].fast); last = now; if (!done) timer = requestAnimationFrame(loop);
      };
      const play = () => { if (!timer && !done) { last = performance.now(); timer = requestAnimationFrame(loop); } };
      const start = i => {
        cancelAnimationFrame(timer); timer = 0; scene = i; s = RX.start(); track = [{ t: 0, P: s.P, M: s.M, v: 0 }]; ghost = null; held = over = 0; done = false; note = ''; lever(0);
        const S = d.scenes[i], heat = $('rHeat').checked; $('rText').textContent = S.text; [...$('rScene').children].forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('rStop').disabled = i > 0; // 장면은 정해진 조작을 끝까지 보여 준다
        if (S.compare) { ghost = [{ t: 0, P: s.P }]; RX.play(t => t < S.until ? S.pull : 0, !heat, S.end, q => { if (Math.round(q.t * 100) % 50 === 0) ghost.push({ t: q.t, P: q.P }); }); }
        show(); if (!i) return; if (still.matches || App.state.calm) go(S.end + 1); else play(); // 움직임을 줄이는 설정이면 결과를 바로 보여 준다
      };
      $('rScene').onclick = e => { const b = e.target.closest('button'); if (b) start(+b.dataset.i); };
      const take = v => { if (scene || done) start(0); lever(v); play(); }; // 장면을 보다가 막대를 잡으면 직접 맞추기를 처음부터 시작한다
      $('rR').oninput = e => take(+e.target.value); $('rStop').onclick = () => { if (!done) lever(0); }; $('rNew').onclick = () => start(scene); $('rHeat').onchange = () => start(scene);
      const v = AI.driveTable(); $('rTbl').innerHTML = d.table.rows.map(r => `<tr>${r.map(c => `<td>${fill(esc(c), v)}</td>`).join('')}</tr>`).join(''); $('rHow').textContent = fill(d.how.a, v);
      start(0);
    }
  };

  if (root.Pages) root.Pages.ai = () => {
    const d = App.data.aipage, L = [['aiTrip', d.trip], ['aiDecay', d.decay], ['aiDiag', d.diag], ['aiPlume', d.plume], ['aiReactor', d.reactor]], quiz = App.data.quiz.quiz.filter(q => q.part);
    $('body').innerHTML = `<section><h1>${esc(d.title)}</h1><p>${esc(d.skip)}</p><p>${esc(d.lead)}</p><p>${esc(d.guard.lead)}</p><p class="must">${esc(d.must)}</p><p class="who">${esc(d.who)}</p>${src(d.leadSource)}
      <nav class="toc" aria-label="이 화면의 차례">${L.map(([id, s]) => `<button type="button" class="pill small" data-to="${id}">${esc(s.title)}</button>`).join('')}<button type="button" class="pill small" data-to="aiQuiz">확인 문제</button></nav></section>${trip.html(d.trip)}${decay.html(d.decay)}${diag.html(d.diag)}${wind.html(d.plume)}${drive.html(d.reactor)}
      <section id="aiQuiz"><h2>확인 문제 ${quiz.length}개</h2><p>접어 둔 수업 내용까지 읽은 사람을 위한 문제예요. 내 기록에는 남지 않아요.</p>${App.deep(Pages.questions(quiz))}</section>`;
    document.querySelector('.toc').onclick = e => { const b = e.target.closest('[data-to]'); if (b) $(b.dataset.to).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches || App.state.calm ? 'auto' : 'smooth' }); };
    trip.run(d.trip); decay.run(d.decay); diag.run(d.diag); wind.run(d.plume); drive.run(d.reactor); Pages.answer($('aiQuiz'), quiz);
  };

  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
