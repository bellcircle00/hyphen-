/* reactor.test.js — 수업용 흉내 원자로(js/reactor.js)와 '원자로 출력 맞추기' 체험을 시험한다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const R = require('../js/reactor.js'), AI = require('../js/ai.js'), D = require('../data/aipage.json').reactor, terms = require('../data/terms.json');
const pull = t => t < 10 ? 1 : 0, within = (a, b, part) => assert.ok(Math.abs(a / b - 1) <= part, `${a}와 ${b}의 차이가 ${part * 100}%를 넘는다`);

test('강의 14주차 18쪽: 되먹임이 없으면 10초 빼고 멈춰도 계속 올라 48초쯤 트립한다', () => {
  const at10 = R.play(pull, false, 10), s = R.play(pull, false, 200);
  assert.ok(s.trip && !at10.trip); within(s.t, 48, .01); within(at10.P, 63, .02); // 63%는 18쪽 그래프에서 읽은 10초의 출력
  let last = 0; R.play(pull, false, 200, q => { assert.ok(q.P > last); last = q.P; }); // 멈춘 뒤에도 한 번도 내려가지 않는다
});
test('강의 14주차 19쪽: 되먹임이 있으면 같은 조작이 66.6% 근처에서 멈춘다', () => {
  within(R.play(pull, true, 60).P, 66.6, .005); const s = R.play(pull, true, 600); assert.ok(!s.trip); within(s.P, 66.6, .005);
  within(s.P, 50 + R.K.rod * 10 / -R.K.heat, 1e-3); // 다 멈춘 자리는 제어봉의 효과와 되먹임이 상쇄되는 곳이다
});
test('강의 14주차 20쪽: 최고 속도로 빼면 진짜 110%일 때 계기는 81%쯤이고, 계기는 3·6·9초에 63·86·95%를 따라간다', () => {
  const s = R.play(() => 5, true, 60); assert.ok(s.trip); within(s.M, 81, .01); within(s.t, 7, .05); // 20쪽 그래프의 트립은 7초쯤
  R.play(() => 5, true, 60, q => assert.ok(q.M < q.P));
  for (const [t, part, gauge] of [[3, 63, 69], [6, 86, 76], [9, 95, 78.5]]) { const k = 1 - Math.exp(-t / R.K.lag); within(100 * k, part, .01); within(50 + 30 * k, gauge, .01); }
});
test('식을 다른 방법으로 풀어도 같다: 즉발 중성자까지 넣은 식을 아주 잘게 나누어 계산', () => {
  // 즉발 도약 근사 없이 dn/dt = (ρ−β)/Λ·n + λC 를 그대로 푼다(Λ = 0.00002초)
  const K = R.K, Len = 2e-5, dt = 1e-4; let n = 50, C = K.beta * 50 / Len / K.lambda, T = 50, M = 50, x = 0, t = 0;
  while (n < 110 && t < 60) { x += 5 * dt; const rho = K.rod * x + K.heat * (T - 50); const N = (n + dt * K.lambda * C) / (1 - dt * (rho - K.beta) / Len); C += dt * (K.beta / Len * N - K.lambda * C); n = N; T += dt * (n - T) / K.warm; M += dt * (n - M) / K.lag; t += dt; }
  const s = R.play(() => 5, true, 60); within(s.t, t, .01); within(s.M, M, .01);
});
test('계산 간격과 끝: 가만히 두면 50% 그대로, 넣으면 내려가고, 제어봉은 ±50%에서 멈추고, 트립 뒤에는 움직이지 않는다', () => {
  const calm = R.play(() => 0, true, 100); for (const v of [calm.P, calm.M, calm.T]) assert.ok(Math.abs(v - 50) < 1e-9);
  const down = R.play(() => -5, true, 60); assert.equal(down.x, -50); assert.equal(down.v, 0); assert.ok(down.P > 0 && down.P < 10 && !down.trip);
  const s = R.play(() => 5, false, 60), t = s.t; R.step(s, 5, false); assert.equal(s.t, t);
});
test('직접 맞추기: 계기만 보고 천천히 조작하면 80%에 맞출 수 있고, 급하게 빼면 트립한다', () => {
  const G = D.goal, s = R.start(); let held = 0;
  while (s.t < 120 && held < G.hold) { const e = G.at - s.M; R.step(s, Math.abs(e) < 1.5 ? 0 : Math.max(-1, Math.min(1, e * .12)), true); held = Math.abs(s.P - G.at) <= G.near && Math.abs(s.M - G.at) <= G.near ? held + R.DT : 0; }
  assert.ok(held >= G.hold && s.t < 60, '맞추지 못했다: ' + s.t);
  const rash = R.play(() => 5, true, 60); assert.ok(rash.trip && rash.M < G.at + G.near); // 계기가 목표에 닿기 전에 이미 110%를 넘는다
  // 되먹임이 없을 때는 제어봉을 처음 자리로 되돌려야 출력이 머문다
  const back = R.play(t => t < 20 ? 1 : t < 40 ? -1 : 0, false, 60); assert.ok(Math.abs(back.x) < 1e-9 && !back.trip); const P = back.P; for (let i = 0; i < 3000; i++) R.step(back, 0, false); assert.ok(Math.abs(back.P - P) < .01);
});
test('설명: 상황마다 맞는 글을 고르고, 없는 글은 없다', () => {
  const s = (o) => ({ t: 5, x: 5, v: 0, P: 60, M: 58, trip: false, ...o }), used = new Set(), N = (o, slope, heat, held) => { const k = AI.driveNote(s(o), slope, heat, held || 0, D.goal.hold); assert.ok(D.notes[k], k); used.add(k); return k; };
  assert.equal(N({ t: 0 }, 0, true), 'ready'); assert.equal(N({ v: 1 }, 1, true), 'pull'); assert.equal(N({ v: -1 }, 1, true), 'push'); assert.equal(N({}, .5, true), 'rise'); assert.equal(N({}, -.5, true), 'fall');
  assert.equal(N({}, 0, true), 'braked'); assert.equal(N({}, 0, false), 'steady'); assert.equal(N({ x: 0 }, 0, true), 'steady'); assert.equal(N({ trip: true, v: 5 }, 1, true, 10), 'trip'); assert.equal(N({}, 0, true, 10), 'goal'); assert.equal(N({}, 0, false, 10), 'goalOff');
  assert.equal(AI.driveNote(s({}), 0, true, 99, 0), 'braked'); // 장면에는 목표가 없다
  assert.deepEqual([...used].sort(), Object.keys(D.notes).sort()); // 쓰이지 않는 글도 없다
});
test('글: 모형값 표시, AI가 아님, 강의 쪽수, 표와 상수는 실제로 계산한 값', () => {
  assert.match(D.must, /수업용 모형값 · 실제 원자로와 다름/); assert.match(D.must, /AI가 아니라/); assert.match(D.end, /면허를 가진 운전원/); assert.match(D.source.join(), /14주차/); for (const k of D.terms) assert.ok(terms[k] && terms[k].source, k);
  const v = AI.driveTable(); within(+v.trip, 48, .1); within(+v.settle, 66.6, .1); within(+v.lag, 81, .1); assert.equal(v.step, '69.0, 75.9, 78.5'); assert.equal(v.lambda, .08); assert.equal(v.rod, 10);
  const all = JSON.stringify([D.table, D.how]); for (const m of all.matchAll(/\{([a-z]+)\}/g)) assert.ok(m[1] in v, m[1]);
  assert.match(D.notes.goal, new RegExp(`${D.goal.at - D.goal.near}~${D.goal.at + D.goal.near}% 안에 ${D.goal.hold}초`)); assert.match(D.scenes[0].text, new RegExp(`${D.goal.at}%에 맞추고 ${D.goal.hold}초`));
  for (const s of D.scenes.slice(1)) assert.match(s.text, new RegExp(`초당 ${s.pull}%`)); assert.match(D.scenes[1].text, new RegExp(`${D.scenes[1].until}초 동안.*${D.scenes[1].fast}배 빨라요`));
  assert.doesNotMatch(JSON.stringify(D), /안전하다|위험하다|게임 오버/); assert.ok(fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').indexOf('js/reactor.js') < fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').indexOf('js/ai.js'));
});
