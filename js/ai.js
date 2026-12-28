/* ai.js — '원자력과 AI' 화면(#ai). 글과 숫자는 data/aipage.json, 신경망 계산은 js/nn.js가 맡는다.
   계산하는 함수(AI.…)는 화면 없이도 돌아서 tests/ai.test.js가 그대로 불러 시험한다. */
(function (root) {
  'use strict';
  const NN = root.NN || require('./nn.js'), AI = root.AI = {};
  const $ = id => document.getElementById(id), esc = s => App.esc(s).replace(/2-out-of-4/g, '<span class="nw">2-out-of-4</span>'); // 줄 끝에서 끊기지 않게 묶는다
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

  /* ── 화면: 절을 차례로 쌓는다 ── */
  if (root.Pages) root.Pages.ai = () => {
    const d = App.data.aipage;
    $('body').innerHTML = `<section><h1>${esc(d.title)}</h1><p>${esc(d.lead)}</p><p class="must">${esc(d.must)}</p><p class="who">${esc(d.who)}</p>${src(d.leadSource)}</section>${trip.html(d.trip)}`;
    trip.run(d.trip);
  };

  if (typeof module !== 'undefined') module.exports = AI;
})(typeof window !== 'undefined' ? window : globalThis);
