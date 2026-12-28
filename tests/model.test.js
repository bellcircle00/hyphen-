// 실행: node --test tests/model.test.js   (선량 계산의 독립 검증과 교육 내용의 짜임 검사)
// 게임 코드의 결과를 게임 코드로 확인하면 같은 실수를 못 찾는다. 그래서 기댓값은 이 파일에서 다른 방법으로 다시 계산한다.
// 모델의 가정과 아직 확인하지 못한 것은 docs/model-review.md에 있다.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Plume = require('../js/plume.js'), Dose = require('../js/dose.js'), Route = require('../js/path.js');
const read = n => JSON.parse(fs.readFileSync(path.join(__dirname, '../data', n + '.json'), 'utf8'));
const L = read('levels'), site = read('site'), learn = read('learn'), actions = read('actions'), doses = read('doses'), quiz = read('quiz'), scenario = read('scenario'), terms = read('terms');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8'), make = id => new Dose.Level(L.levels.find(l => l.id === id), site, L.common);
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e * Math.max(1e-12, Math.abs(b)), `${m || ''} ${a} ≠ ${b}`);
/** 늘 같은 순서로 나오는 난수(시험을 다시 해도 같은 자리를 본다) */
const dice = (() => { let s = 20261226; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const spots = (lv, n) => { const o = []; while (o.length < n) { const p = { x: dice() * lv.w, z: dice() * lv.d }; if (!lv.solid(p.x, p.z)) o.push(p); } return o; };

/* ── 다시 계산하는 식들. js/dose.js, js/plume.js의 함수를 부르지 않는다 ── */
const WALL = 'AHBW#';
/** 직선을 5 mm씩 나아가며 벽 속에 있는 길이를 더한다(게임은 칸의 경계를 따라가며 잰다) */
function wall(lv, s, p) { const d = Math.hypot(p.x - s.x, p.z - s.z), n = Math.ceil(d / .005); let hit = 0; for (let i = 0; i < n; i++) { const t = (i + .5) / n; if (t * d > 1.6 && WALL.includes(lv.ch(s.x + (p.x - s.x) * t, s.z + (p.z - s.z) * t))) hit += d / n; } return hit; }
/** 가우시안 플룸 지면 농도. σ는 Briggs 개활지 C등급 식을 손으로 옮겨 적었다 */
function smoke(o, x, y) { if (x <= 0) return 0; const sy = .11 * x / Math.sqrt(1 + .0001 * x), sz = .08 * x / Math.sqrt(1 + .0002 * x); return Math.exp(-.5 * (y / sy) ** 2 - .5 * (o.H / sz) ** 2) / (Math.PI * sy * sz * o.u); }
/** 자연방사선 + 점선원 + 연기 */
function expected(lv, p) {
  let r = .15; for (const s of lv.sources || []) { const d = Math.max(1, Math.hypot(p.x - s.x, p.z - s.z)), v = s.S / d ** 2; if (v >= .001) r += v * 2 ** (-5 * wall(lv, s, p)); }
  const o = lv.plume; if (o) { const a = o.toDeg * Math.PI / 180, dx = p.x - o.x, dz = p.z - o.z; let top = 0; for (let x = .05; x < 900; x += .05) top = Math.max(top, smoke(o, x, 0)); r += o.peakRate * smoke(o, dx * Math.cos(a) + dz * Math.sin(a), dz * Math.cos(a) - dx * Math.sin(a)) / top * (lv.roofed(p.x, p.z) ? .1 : 1); }
  return r;
}

test('선량률: 역제곱 × 차폐 + 연기 + 자연방사선을 따로 계산한 값과 같다', () => {
  for (const id of ['tour', 'white', 'blue', 'red']) { const lv = make(id); let worst = 0; for (const p of spots(lv, id === 'red' ? 60 : 150)) { const a = lv.rate(p.x, p.z), b = expected(lv, p); worst = Math.max(worst, Math.abs(a / b - 1)); } console.log(id, '가장 큰 차이', (worst * 100).toFixed(2) + '%'); assert.ok(worst < .03, id); }
});
test('실내: 연기 속에 있는 건물 안에서는 연기에서 오는 몫이 가상 계수 0.1배다', () => {
  let n = 0; for (const to of [-35, 20]) { const lv = make('red'); lv.sources = []; lv.plume.toDeg = to; // 바람이 바뀌기 전과 뒤
    const P = []; for (let x = .5; x < lv.w; x += 7) for (let z = .5; z < lv.d; z += 7) if (lv.roofed(x, z) && lv.plumeRate(x, z) > 1) P.push({ x, z }); for (const p of P.slice(0, 15)) { near(lv.rate(p.x, p.z), expected(lv, p), .01, to + '°'); n++; } }
  console.log('연기 속 실내 자리', n + '곳'); assert.ok(n >= 10);
});
test('거리: 벽이 없으면 선량률 × 거리²이 어디서나 같다', () => {
  const lv = new Dose.Level({ ...L.levels[0], sources: [{ x: 100, z: 100, S: 5000 }] }, { ...site, blocks: [], halls: [], rounds: [] }, L.common);
  for (const r of [1, 2, 4, 5, 10, 20]) near((lv.rate(100 + r, 100) - .15) * r * r, 5000, 1e-9, r + ' m');
  near(lv.rate(100.2, 100) - .15, 5000, 1e-9, '1 m보다 가까이는 1 m 값으로 막는다');
});
test('차폐: 콘크리트가 1 m 늘 때마다 가상 반가층 5겹만큼(1/32) 줄고, 벽이 없을 때보다 커지지 않는다', () => {
  const one = w => new Dose.Level({ ...L.levels[0], sources: [{ x: 100.5, z: 100.5, S: 5000 }], extra: w ? [{ t: 'W', x: 104, z: 90, w, d: 20, h: 3 }] : [] }, { ...site, blocks: [], halls: [], rounds: [] }, L.common).pointRate(120.5, 100.5);
  near(one(1) / one(0), 1 / 32, 1e-9); near(one(2) / one(0), 1 / 1024, 1e-9);
  for (const id of ['white', 'blue', 'red']) { const lv = make(id); for (const p of spots(lv, 400)) assert.ok(lv.openRate(p.x, p.z) >= lv.rate(p.x, p.z) - 1e-9, id); }
});
test("'벽이 없다면' 값: 역제곱과 연기만 더한 값과 같다", () => {
  const lv = make('red'); lv.plume = null; for (const p of spots(lv, 60)) near(lv.openRate(p.x, p.z), .15 + lv.sources.reduce((t, s) => t + s.S / Math.max(1, (p.x - s.x) ** 2 + (p.z - s.z) ** 2), 0), 1e-9);
});
test('플룸: 옆 방향으로 더한 값이 이론식 √(2/π)·Q/(uσz)·exp(-H²/2σz²)과 같다', () => {
  for (const cls of 'ABCDEF') for (const x of [200, 1000, 3000]) { const o = { Q: 1, u: 3, H: 50, cls }, sz = Plume.SIGMA[cls].z(x), sy = Plume.SIGMA[cls].y(x); let sum = 0; const h = sy / 50; for (let y = -8 * sy; y <= 8 * sy; y += h) sum += Plume.conc(o, x, y) * h; near(sum, Math.sqrt(2 / Math.PI) / (o.u * sz) * Math.exp(-(50 ** 2) / (2 * sz * sz)), 1e-3, cls + x); }
});
test('풍향: 연기는 바람이 가는 쪽 축에서 가장 진하고, 불어오는 쪽에는 없다', () => {
  for (const to of [-35, 0, 20, 45, 90, 200]) { const a = to * Math.PI / 180, at = (d, t) => { const w = Plume.toWind(d * Math.cos(a + t), d * Math.sin(a + t), to); return Plume.conc({ Q: 1, u: 3, H: 8, cls: 'C' }, w.x, w.y); }; assert.ok(at(100, 0) > at(100, .1) && at(100, .1) > at(100, .3)); near(at(100, .1), at(100, -.1), 1e-9); assert.equal(at(100, Math.PI), 0); }
});
test('누적 선량: 선량률 × 시간을 짧게 나누어 더하며, 나누는 간격을 바꿔도 거의 같다', () => {
  near(Dose.dose(30, 10 / 60), 5, 1e-12); // 강의자료 38쪽의 관계: 30 µSv/h에서 10분 = 5 µSv
  for (const id of ['white', 'blue', 'red']) {
    const lv = make(id), P = Route.chain(lv, lv.start, (lv.team || []).map(t => t.spot), lv.goal, 'alara'), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    // 게임처럼 dt마다 앞으로 가며 더한다. 1초는 가상 30초다
    const ride = dt => { let s = 0, i = 1, sum = 0; while (s < S.at(-1)) { while (S[i] < s) i++; const k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); sum += lv.rate(P[i - 1].x + (P[i].x - P[i - 1].x) * k, P[i - 1].z + (P[i].z - P[i - 1].z) * k) * dt * 30 / 3600; s += 2.1 * dt; } return sum; };
    const a = ride(1 / 60), b = ride(.05), m = Route.measure(lv, P, 2.1).dose; console.log(id, '1/60초', a.toFixed(4), '1/20초', b.toFixed(4), '결과 화면의 안내선', m.toFixed(4)); near(b, a, .02, id); near(m, a, .02, id);
  }
});
test('단위: µSv·mSv·비율 표시가 손으로 바꾼 값과 같다', () => {
  assert.equal(Dose.neat(.0001), '0.1 µSv'); assert.equal(Dose.neat(.1), '0.1 mSv'); assert.equal(Dose.neat(2.4), '2.4 mSv'); assert.equal(Dose.num(12000), '12,000'); assert.equal(Dose.text(.004), '0.01 µSv 미만');
  assert.equal(Dose.xray(50), '흉부 X선 1회의 약 1/2'); assert.equal(Dose.state(.15, .15), '평상시와 비슷'); assert.equal(Dose.state(15, .15), '평상시의 약 100배'); near(Dose.risk(100000, doses.risk.perSv), .55, 1e-9); // 100 mSv × 5.5%/Sv = 0.55%
});
test('배우기: 출처마다 이름·주소·대조한 날짜가 있고, 쓰인 출처 이름이 모두 있다', () => {
  for (const [k, s] of Object.entries(learn.sources)) { assert.ok(s.name && /^https:\/\//.test(s.url), k); assert.match(s.checked, /^\d{4}-\d\d-\d\d$/, k); }
  const see = o => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'source') for (const s of [].concat(v)) assert.ok(learn.sources[s] || actions.sources[s] || doses.sources[s] || /강의자료|가상|구청|시청|행정안전부/.test(s), '출처 없음: ' + s); else see(v); } }; const { sources, ...rest } = learn; see(rest);
  assert.equal(learn.tabs.length, 7); near(learn.nature.list.reduce((t, r) => t + (r.mSv ?? r[1]), 0), 2.4, 1e-9, '자연방사선 합'); const f = learn.shelter.list.map(r => r[1]); assert.deepEqual(f, [...f].sort((a, b) => b - a)); assert.ok(learn.shelter.air.high < 1);
});
test('실제 콘크리트: 반가층을 감쇠계수로 다시 계산해도 게임의 가상 벽보다 얇다', () => {
  // 0.5배가 될 때까지 0.01 cm씩 늘려 가며 찾는다(화면은 ln2 공식으로 계산한다)
  const half = mu => { let x = 0; while (Math.exp(-mu * learn.concrete.density * x) > .5) x += .01; return x; }, H = learn.concrete.list.map(r => half(r[1])), game = 100 / L.common.hvlPerMeter;
  [3.7, 5.2, 11.2].forEach((v, i) => near(H[i], v, .06, learn.concrete.list[i][0] + ' MeV')); for (const h of H) assert.ok(h < game); assert.match(learn.wall, /가상 값/);
});
test('퀴즈: 틀린 답마다 까닭이 있고, 실제로 왜 중요한지가 있다', () => {
  assert.equal(quiz.quiz.length, 13); assert.equal(quiz.quiz.filter(q => q.part === '원자력과 AI').length, 5); assert.ok(!quiz.quiz.slice(0, 8).some(q => q.part)); // 앞의 8문제는 퀴즈 화면, 뒤의 5문제는 '더 알아보기'의 확인 문제
  for (const q of quiz.quiz) { assert.equal(q.no.length, q.options.length, q.q); q.options.forEach((o, i) => assert.equal(!!q.no[i], i !== q.answer, q.q + ' / ' + o)); assert.ok(q.why && q.real); if (q.action) assert.ok(actions.actions[q.action]); }
  assert.equal(quiz.survey.items.length, 7); assert.equal(quiz.survey.keys.length, 7);
});
test('전화: 맞는 답은 하나, 답마다 까닭이 있고, 행동요령은 확인된 출처에서 온다', () => {
  let n = 0; for (const [id, st] of Object.entries(scenario.stages)) for (const c of [...(st.cards || []), ...(st.extra || [])]) { n++; assert.equal(c.options.filter(o => o.ok).length, 1, c.say); for (const o of c.options) assert.ok(o.why, id + ' / ' + o.text); assert.ok(actions.actions[c.action], c.action); assert.ok(c.from || c.who, c.say); }
  assert.equal(n, 11);
});
test('훈련이 끝나면 단계마다 핵심 지식을 3~5개 알려 주고, 저마다 출처가 있다', () => {
  for (const [id, st] of Object.entries(scenario.stages)) { assert.ok(st.learned.length >= 3 && st.learned.length <= 5, id); for (const [t, s] of st.learned) assert.ok(t && s, id); }
});
test('반드시 보여야 하는 설명: 배너, 교육용 프로그램 안내, 바람 모델 안내', () => {
  assert.ok(html.includes('훈련·교육용 · 실제 상황 아님')); assert.ok(html.replace(/\s+/g, ' ').includes(actions.program)); assert.match(actions.windNote, /바람 방향만으로 행동을 결정하지 말고, 관계 기관과 방재 당국의 공식 안내를 따라야 합니다/); assert.match(learn.wall, /가상 값/);
  for (const f of ['js/pages.js', 'js/game.js']) assert.ok(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').includes('windNote'), f); for (const k of ['bq', 'dose', 'expose', 'hvl', 'plume']) assert.ok(terms[k].text, k);
});
test('폭발음은 끝없이 되풀이되지 않는다: 청색 1번, 적색 2번 이하', () => {
  const n = id => (L.levels.find(l => l.id === id).booms || []).length; assert.ok(n('blue') <= 1 && n('red') <= 2); for (const id of ['blue', 'red']) assert.ok(scenario.stages[id].boom, '폭발음의 까닭을 알려 주는 글');
});
