/* ai.js — '원자력과 AI' 화면(#ai). 글과 숫자는 data/aipage.json, 신경망 계산은 js/nn.js가 맡는다.
   계산하는 함수(AI.…)는 화면 없이도 돌아서 tests/ai.test.js가 그대로 불러 시험한다. */
(function (root) {
  'use strict';
  const NN = root.NN || require('./nn.js'), AI = root.AI = {};
  const $ = id => document.getElementById(id), SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  /** 글을 화면에 넣기 전에 다듬는다: 2-out-of-4는 줄 끝에서 끊기지 않게 묶고, 10⁶ 같은 거듭제곱은 글꼴에 상관없이 같은 크기로 보이게 한다 */
  const esc = s => App.esc(s).replace(/2-out-of-4/g, '<span class="nw">2-out-of-4</span>').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, m => `<sup>${[...m].map(c => SUP.indexOf(c)).join('')}</sup>`);
  const src = (list, more) => `<p class="src">${more ? esc(more) + ' ' : ''}출처: ${list.map(esc).join(', ')}</p>`;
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
      return `<section id="aiTrip"><h2>${esc(d.title)}</h2><p>${esc(d.lead)}</p><p class="terms">${d.terms.map(k => App.term(k)).join('')}</p>
        <div class="seg pick" id="tScene" role="group" aria-label="장면 고르기">${d.scenes.map((s, i) => `<button type="button" data-i="${i}">${esc(s.name)}</button>`).join('')}</div>
        <p class="scene" id="tText"></p>
        <div class="chan">${d.channels.map((c, i) => `<label class="card" id="tC${i}"><span>채널 ${c}<b id="tX${i}"></b></span><select data-c="${i}" aria-label="채널 ${c}의 상태">${d.states.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>`).join('')}</div>
        <div class="sum"><p class="cap">가중합 = x₁ + x₂ + x₃ + x₄ − 1.5 <small>가중치 w = (1, 1, 1, 1), 편향 b = −1.5</small></p>
          <div role="status"><p class="now"><span id="tEq"></span> <strong id="tOut"></strong></p><p id="tNote"></p></div>
          <div class="line" aria-hidden="true"><span>계속 운전</span><span class="right">정지</span><em>문턱 0</em><i id="tDot"></i><ol>${ticks}</ol></div></div>
        <details class="fold"><summary>${esc(d.why.q)}</summary><p>${esc(d.why.a)}</p></details>
        <p class="end">${esc(d.end)}</p>${src(d.source, d.note)}</section>`;
    },
    run(d) {
      let set = [];
      const pick = [...document.querySelectorAll('.chan select')], scenes = [...$('tScene').children];
      const draw = scene => {
        const r = AI.trip(d, set), note = d.notes[AI.tripNote(set)];
        set.forEach((id, i) => { pick[i].value = id; $('tX' + i).textContent = 'x = ' + r.x[i]; $('tC' + i).className = 'card' + (r.x[i] ? ' on' : '') + (id === 'dead' || id === 'false' ? ' bad' : ''); });
        scenes.forEach((b, i) => b.setAttribute('aria-pressed', i === scene));
        $('tText').textContent = scene >= 0 ? d.scenes[scene].text : d.custom;
        $('tEq').textContent = `${r.x.join(' + ')} − 1.5 = ${minus(r.sum)} ${r.stop ? '> 0' : '≤ 0'}`;
        $('tOut').textContent = r.stop ? '→ 원자로 정지' : '→ 계속 운전'; $('tOut').className = r.stop ? 'halt' : '';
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
      return `<section id="aiDecay"><h2>${esc(d.title)}</h2><p>${esc(d.lead)}</p><p class="who">${esc(d.task)}</p><p class="terms">${d.terms.map(k => App.term(k)).join('')}</p>
        <div class="lab"><div><p class="keys"><span class="truth">정답(Way–Wigner 식)</span><span class="ai">신경망</span></p><canvas id="cvD" role="img" aria-label="정지한 뒤 시간에 따른 붕괴열과 신경망의 상대오차 그래프. 값은 아래 표에 있다"></canvas></div>
          <div class="ctl"><label><span>정지한 뒤 지난 시간 <output id="dT"></output></span><input type="range" id="dR" min="0" max="6" step="0.01" value="2"></label>
            <div class="seg five" id="dSeg" role="group" aria-label="시간 고르기">${d.times.map(t => `<button type="button" data-t="${t}">${AI.when(t)}</button>`).join('')}</div>
            <dl class="vals"><div><dt>정답 식</dt><dd id="dA"></dd></div><div><dt>신경망(AI)</dt><dd id="dN"></dd></div><div><dt>상대오차</dt><dd id="dE"></dd></div></dl>
            ${guard('dG')}<p id="dSay"></p></div></div>
        <div class="wide"><table class="tbl" id="dTbl"><thead><tr><th>정지한 뒤</th><th>정답 식</th><th>신경망</th><th>상대오차</th><th>강의의 오차</th></tr></thead><tbody></tbody></table></div>
        <p class="src">${esc(d.compare)}</p><p class="end" id="dSpread"></p>
        <details class="fold"><summary>${esc(d.how.q)}</summary><p id="dHow"></p></details>${src(d.source, d.note)}</section>`;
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
        txt(g, '붕괴열(정지 전 출력의 %)', L, 11, 13, '#fff', 'left'); txt(g, '신경망의 상대오차', L, y2 - 13, 13, '#fff', 'left'); txt(g, '학습 범위', (X(0) + X(edge)) / 2 + 24, T + 15, 13, axis, 'center', 500); txt(g, '범위 밖', (X(edge) + X(6)) / 2, T + 15, 13, axis, 'center', 500);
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
  const sign = v => (v > 0 ? '+' : '') + minus(v.toFixed(2)), share = v => v > .9995 ? '>99.9%' : v > 0 && v < .0005 ? '<0.1%' : (v * 100).toFixed(1) + '%'; // 100%라고 적지 않는다

  const diag = {
    html(d) {
      return `<section id="aiDiag"><h2>${esc(d.title)}</h2><p>${esc(d.lead)}</p><p class="terms">${d.terms.map(k => App.term(k)).join('')}</p>
        <div class="seg pick" id="xScene" role="group" aria-label="장면 고르기">${d.scenes.map((s, i) => `<button type="button" data-i="${i}">${esc(s.name)}</button>`).join('')}</div>
        <p class="scene" id="xText"></p>
        <div class="diag"><div><h3>신호 6개</h3>${d.signals.map((s, i) => `<label class="sig" id="xL${i}"><span>${esc(s)} <output id="xO${i}"></output></span><input type="range" id="xR${i}" data-i="${i}" min="-1" max="1" step="0.01" value="0"><i></i></label>`).join('')}<p class="src">${esc(d.scale)}</p></div>
          <div><h3>AI의 진단</h3><div class="probs" id="xP">${d.names.map(n => `<div><span>${esc(n)}</span><i><b style="width:0"></b></i><strong></strong></div>`).join('')}</div><p class="src" id="xSum"></p>${guard('xG')}<p id="xWarn"></p>
            <h4>${esc(d.why.title)}</h4><p id="xWhyT"></p><ul class="eff" id="xWhy"></ul></div>
          <div><h3>${esc(d.safety.title)}</h3><p>${esc(d.safety.text)}</p><ul class="safe" id="xSafe"></ul><p class="src">${esc(d.safety.note)}</p></div></div>
        <div class="after" id="xAfter" role="status"></div>
        <p class="end" id="xScore"></p><details class="fold"><summary>${esc(d.how.q)}</summary><p id="xHow"></p></details>
        <h3 class="sm">${esc(d.talk.title)}</h3><ol class="steps">${d.talk.list.map(q => `<li><p>${esc(q)}</p></li>`).join('')}</ol><p class="src" id="xOurs"></p>
        <p class="end"><b>${esc(d.talk.end)}</b></p>${src(d.source, d.note)}</section>`;
    },
    async run(d) {
      let net; try { net = await AI.net('diagnosis'); } catch (e) { if ($('xWarn')) $('xWarn').textContent = App.data.aipage.guard.fail; return; }
      if (!$('aiDiag')) return;
      const m = net.meta, w = m.watch, bars = [...$('xP').children], scenes = [...$('xScene').children], k = NN.count(net);
      const n = v => v.toLocaleString('en-US'), sc = w.still.wrong - w.still.missedWrong; // 감시기를 시험한 결과(ml/diagnosis.py가 잰 값)
      const got = { un: n(w.unseen.n), us: n(w.unseen.sure), uc: n(w.unseen.caught), on: n(w.odd.n), ow: w.odd.wrong, oc: w.odd.wrong - w.odd.missedWrong, sn: n(w.still.n), sw: w.still.wrong, sc: sc ? sc + '개를 잡았다' : '하나도 잡지 못했다' };
      let x = [];
      d.signals.forEach((_, i) => { const a = net.range.min[i], b = net.range.max[i]; $('xL' + i).querySelector('i').style.cssText = `left:calc(13px + (100% - 26px) * ${(a + 1) / 2});width:calc((100% - 26px) * ${(b - a) / 2})`; }); // 학습한 범위의 띠
      const draw = scene => {
        const r = AI.diagnose(net, x), S = d.scenes[scene], g = d.why;
        x.forEach((v, i) => { const t = `${sign(v)} ${word(v)}`; $('xR' + i).value = v; $('xR' + i).setAttribute('aria-valuetext', t); $('xO' + i).textContent = t + (S && S.stuck === i ? ' · 멈춘 계기' : ''); $('xL' + i).className = 'sig' + (r.out.includes(i) ? ' far' : '') + (S && S.stuck === i ? ' stuck' : ''); });
        scenes.forEach((b, i) => b.setAttribute('aria-pressed', i === scene)); $('xText').textContent = S ? S.text : d.custom;
        bars.forEach((b, i) => { b.className = i === r.k ? 'top' : ''; b.querySelector('b').style.width = r.p[i] * 100 + '%'; b.querySelector('strong').textContent = share(r.p[i]); });
        $('xSum').textContent = `세 확률의 합은 언제나 1이다(지금 ${r.p.reduce((a, b) => a + b, 0).toFixed(3)}).`;
        watch('xG', r.on, [$('xP')]);
        $('xWarn').textContent = r.out.length ? fill(d.range, { list: r.out.map(i => d.signals[i]).join(', ') }) : r.on ? d.far : d.near;
        const big = r.why.filter(q => Math.abs(q.d) >= .01).slice(0, 3); // 1%포인트보다 적게 바뀌는 신호는 적지 않는다
        $('xWhyT').textContent = big.length ? fill(g.text, { name: d.names[r.k] }) : r.k ? g.flat : g.none;
        $('xWhy').innerHTML = big.map(q => `<li><span>${esc(d.signals[q.i])}</span><i><b style="width:${Math.abs(q.d) * 100}%"></b></i><strong>${q.d > 0 ? '−' : '+'}${(Math.abs(q.d) * 100).toFixed(1)}%p</strong></li>`).join('');
        $('xSafe').innerHTML = AI.safety(d.safety, x).map((f, i) => `<li class="${f.state}"><b>${esc(f.name)}</b> <span>${f.state === 'bad' ? d.safety.bad : f.state === 'ok' ? d.safety.ok : '알 수 없음'}</span><small>${f.state === 'bad' ? f.by.map(([n, way]) => `${esc(d.signals[n])} ${way < 0 ? '낮음' : '높음'}`).join(', ') : esc(d.safety.list[i].unknown || '')}</small></li>`).join('');
        $('xAfter').innerHTML = S && S.after ? `<p>${esc(fill(S.after, got))}</p>${S.stuck !== undefined ? `<p>${esc(d.safety.tmi)}</p>` : ''}` : '';
      };
      $('xScene').onclick = e => { const b = e.target.closest('button'); if (b) { x = [...d.scenes[+b.dataset.i].set]; draw(+b.dataset.i); } };
      d.signals.forEach((_, i) => $('xR' + i).oninput = e => { x[i] = +e.target.value; draw(-1); });
      const T = m.test, miss = T.table.flat().reduce((a, v) => a + v, 0) - T.table.reduce((a, r, i) => a + r[i], 0);
      $('xScore').textContent = fill(d.score, { n: T.n, acc: (T.acc * 100).toFixed(1), miss });
      $('xHow').textContent = fill(d.how.a, { train: n(m.train.n), valid: m.valid.n, test: T.n, knobs: `${k.parts.map(p => `(${p.text})`).join(' + ')} = ${k.total}`, rate: m.train.rate, stopped: m.train.stopped, best: m.train.best, n: T.n, false: w.falseCount });
      x = [...d.scenes[0].set]; draw(0);
      AI.net('decay').then(n => { if ($('xOurs')) $('xOurs').textContent = fill(d.talk.ours, { err: minus(n.meta.test.table[4].err) }); }).catch(() => {});
    }
  };

  /* ── 화면: 절을 차례로 쌓는다 ── */
  if (root.Pages) root.Pages.ai = () => {
    const d = App.data.aipage;
    $('body').innerHTML = `<section><h1>${esc(d.title)}</h1><p>${esc(d.lead)}</p><p class="must">${esc(d.must)}</p><p class="who">${esc(d.who)}</p>${src(d.leadSource)}</section>${trip.html(d.trip)}${decay.html(d.decay)}${diag.html(d.diag)}`;
    trip.run(d.trip); decay.run(d.decay); diag.run(d.diag);
  };

  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
