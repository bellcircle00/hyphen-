// 실행: node --test tests/ai.test.js   ('원자력과 AI' 화면의 계산과 글을 본다)
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const AI = require('../js/ai.js'), P = require('../data/aipage.json'), terms = require('../data/terms.json'), T = P.trip, ids = T.states.map(s => s.id);
const NN = require('../js/nn.js'), D = P.decay, json = require('../data/ai/decay.json'), net = NN.load(json), at = t => AI.decay(net, D.formula, t);
const file = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), n = (set, id) => set.filter(s => s === id).length;

test('2-out-of-4: 입력 16가지 진리표가 모두 맞는다(강의 9주차 45쪽)', () => {
  assert.deepEqual([T.weights, T.bias], [[1, 1, 1, 1], -1.5]); let stops = 0;
  for (let k = 0; k < 16; k++) { // k를 2진수 네 자리로 보면 채널 4개의 신호가 된다
    const x = [k & 1, k >> 1 & 1, k >> 2 & 1, k >> 3 & 1], r = AI.trip(T, x.map(v => v ? 'trip' : 'ok')), on = x[0] + x[1] + x[2] + x[3];
    assert.deepEqual(r.x, x); assert.equal(r.sum, on - 1.5); assert.equal(r.stop, on >= 2, x.join('')); stops += r.stop;
  }
  assert.equal(stops, 11); // 신호 2개 6가지 + 3개 4가지 + 4개 1가지
});

test('편향의 범위: −2 < b ≤ −1이면 같은 논리, 벗어나면 다른 논리가 된다', () => {
  const same = b => [0, 1, 2, 3, 4].every(on => AI.trip({ ...T, bias: b }, [0, 1, 2, 3].map(i => i < on ? 'trip' : 'ok')).stop === on >= 2);
  for (const b of [-1.99, -1.5, -1]) assert.ok(same(b), b); for (const b of [-2, -.99, -2.5, 0]) assert.ok(!same(b), b);
});

test('고른 상태 256가지: 고장이 신호로 바르게 바뀌고, 설명이 그 상황과 맞는다', () => {
  const used = new Set(), weak = ['calmWeak', 'oneFalseWeak', 'missed'];
  for (let k = 0; k < 256; k++) {
    const set = [0, 2, 4, 6].map(s => ids[k >> s & 3]), r = AI.trip(T, set), key = AI.tripNote(set), on = n(set, 'trip') + n(set, 'false'), m = set.join();
    used.add(key); assert.ok(T.notes[key], key); assert.equal(r.stop, on >= 2, m);
    assert.equal(/정지한다\.|정지한다 |원자로가 정지/.test(T.notes[key].split('다만')[0]) && !/신호를 내면 정지한다/.test(T.notes[key]), r.stop, `${m}: 설명과 결과가 어긋난다`);
    assert.equal(weak.includes(key), on < 2 && n(set, 'trip') + n(set, 'ok') < 2 && n(set, 'dead') + n(set, 'false') >= 3 && n(set, 'dead') >= 3, m); // 이상이 생겨도 정지하지 못하는 상태에만 그렇게 적는다
    if (T.notes[key].includes('{ok}')) assert.ok(n(set, 'ok') > 0, m); if (T.notes[key].includes('{dead}')) assert.ok(n(set, 'dead') > 0, m);
    if (key === 'spurious') assert.equal(n(set, 'trip'), 0); if (key === 'mixed') assert.equal(n(set, 'trip'), 1);
  }
  assert.deepEqual([...used].sort(), Object.keys(T.notes).sort(), '쓰이지 않는 설명이 없다');
});

test('장면 셋: 거짓 신호 하나는 정지 안 함, 실제 이상은 정지, 한 채널이 고장 나도 나머지로 정지', () => {
  assert.deepEqual(T.scenes.map(s => [AI.trip(T, s.set).stop, AI.tripNote(s.set)]), [[false, 'oneFalse'], [true, 'stop'], [true, 'stopDead']]);
  T.scenes.forEach(s => { assert.equal(s.set.length, 4); s.set.forEach(id => assert.ok(ids.includes(id))); });
});

test('화면의 틀: 교육용 표시, AI는 보조, 출처와 용어, 메뉴 연결', () => {
  assert.equal(P.must, '합성 데이터로 학습한 교육용 모형 · 실제 원전 판단에 쓰지 않음'); assert.match(P.lead, /대신하지 않고/); assert.match(P.who, /AI가 정하지 않는다.*방재요원/); assert.match(T.end, /사람이 정하고 증명/);
  for (const s of [...P.leadSource, ...T.source, ...D.source]) assert.match(s, /강의자료 \d+주차 [\d·~]+쪽/); for (const k of [...T.terms, ...D.terms]) assert.ok(terms[k].text && terms[k].source, k);
  const html = file('index.html'), app = file('js/app.js'); assert.equal(html.split('href="#ai"').length, 3, '상단 메뉴와 첫 화면'); assert.match(app, /PAGES = \[[^\]]*'ai'/); assert.match(app, /'aipage'/);
  assert.ok(html.indexOf('js/nn.js') < html.indexOf('js/ai.js')); assert.doesNotMatch(file('js/ai.js'), /THREE|https?:/); // AI 화면은 3D를 부르지 않고, 밖의 파일을 받지 않는다
});

test('붕괴열의 정답 식: 강의 9주차 126쪽의 표, 정지 직후 약 6%와 하루 뒤 약 0.5%', () => {
  const w = t => AI.wayWigner(D.formula, t); D.times.forEach((t, i) => assert.equal(w(t).toFixed(3), ['6.064', '2.320', '0.830', '0.466', '0.237'][i], t));
  assert.equal(Math.round(w(1)), 6); assert.equal(w(86400).toFixed(1), '0.5'); assert.match(D.lead, /약 6%, 하루 뒤에도 약 0\.5%/);
});

test('붕괴열 신경망: 파이썬이 잰 값과 같고, 학습 범위 안의 오차는 1% 이내다', () => {
  json.meta.test.table.forEach((r, i) => { const a = at(r.t); assert.equal(r.t, D.times[i]); assert.ok(Math.abs(a.nn - r.nn) <= 1e-4 * Math.max(1, r.nn), `${r.t}: ${a.nn} ≠ ${r.nn}`); assert.ok(Math.abs(a.err - r.err) < .02, `${r.t}: ${a.err} ≠ ${r.err}`); });
  let worst = 0; for (let k = 0; k <= 4000; k++) worst = Math.max(worst, Math.abs(at(Math.pow(10, k / 1000)).err)); // 파이썬보다 열 배 촘촘히 훑는다
  assert.ok(worst < 1, worst); assert.ok(Math.abs(worst - json.meta.test.maxErr) < .01, `${worst} ≠ ${json.meta.test.maxErr}`);
});

test('학습 범위 밖: 멀리 갈수록 더 틀리고, 감시기가 켜진다', () => {
  let last = Math.abs(at(1e4).err); for (let x = 4.25; x <= 6; x += .25) { const e = Math.abs(at(Math.pow(10, x)).err); assert.ok(e > last, x); last = e; } assert.ok(last > 5 * json.meta.test.maxErr);
  for (const t of [1, 1.01, 100, 9999, 1e4]) assert.equal(at(t).out, false, t); for (const t of [.99, 10001, 1e5, 1e6]) assert.equal(at(t).out, true, t);
  for (let k = 0; k <= 600; k++) assert.equal(at(Math.pow(10, k / 100)).out, k > 400, '손잡이 막대의 눈금 ' + k); // 막대가 멈추는 601곳 모두
});

test('붕괴열 신경망의 짜임이 강의 9주차 124쪽의 표와 같다', () => {
  const m = json.meta, k = NN.count(net); assert.deepEqual([k.total, m.params, k.parts.map(p => p.n)], [321, 321, [32, 272, 17]]); assert.deepEqual(json.layers.map(l => l.type), ['dense', 'tanh', 'dense', 'tanh', 'dense']);
  assert.deepEqual([m.train.points, m.valid.points, m.train.batch, m.train.rate, m.train.epochs, m.seed], [48, 12, 8, .02, 3000, 0]); assert.deepEqual([json.range, json.norm], [{ min: [1], max: [1e4] }, { log10: true, sub: [2], div: [2] }]);
  assert.deepEqual([NN.normalize(net, [1])[0], NN.normalize(net, [1e4])[0]], [-1, 1]); assert.ok(m.spread.farMin < m.spread.farMax && m.spread.negative >= 1 === m.spread.farMin < -100);
  assert.deepEqual(D.lecture, [-.4, .1, -.3, -6.9, -28.4]); // 126쪽 표의 상대오차
  const text = [D.spread, D.how.a, D.inside].join(), keys = new Set(text.match(/\{\w+\}/g)), js = file('js/ai.js'); for (const q of keys) assert.ok(js.includes(q.slice(1, -1) + ':') || js.includes(`'${q}'`), q); // 빈칸은 모두 실제로 잰 값으로 채운다
});

test('시간 적기: 강의와 같은 2.8시간, 1.2일, 11.6일', () => {
  assert.deepEqual([1, 1.5, 45, 59.8, 100, 120, 3599.9, 1e4, 1e5, 1e6, 8640000].map(AI.when), ['1초', '1.5초', '45초', '1분', '1분 40초', '2분', '60분', '2.8시간', '1.2일', '11.6일', '100.0일']);
});

test('웹이 읽는 가중치는 모두 합쳐 100 KB를 넘지 않고, 실제로 잰 성능이 적혀 있다', () => {
  const dir = path.join(__dirname, '../data/ai'), list = fs.readdirSync(dir); let sum = 0;
  for (const f of list) { const p = path.join(dir, f), j = JSON.parse(fs.readFileSync(p, 'utf8')); sum += fs.statSync(p).size; assert.ok(j.range && j.meta.valid && j.meta.test && j.meta.date, f); assert.equal(NN.count(NN.load(j)).total, j.meta.params); }
  assert.ok(sum <= 100 * 1000, sum); assert.match(P.guard.out, /학습 범위 밖 — AI 출력을 믿지 마세요/);
});
