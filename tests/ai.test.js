// 실행: node --test tests/ai.test.js   ('원자력과 AI' 화면의 계산과 글을 본다)
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const AI = require('../js/ai.js'), P = require('../data/aipage.json'), terms = require('../data/terms.json'), T = P.trip, ids = T.states.map(s => s.id);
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
  for (const s of [...P.leadSource, ...T.source]) assert.match(s, /강의자료 \d+주차 [\d·]+쪽/); for (const k of T.terms) assert.ok(terms[k].text && terms[k].source, k);
  const html = file('index.html'), app = file('js/app.js'); assert.equal(html.split('href="#ai"').length, 3, '상단 메뉴와 첫 화면'); assert.match(app, /PAGES = \[[^\]]*'ai'/); assert.match(app, /'aipage'/);
  assert.ok(html.indexOf('js/nn.js') < html.indexOf('js/ai.js')); assert.doesNotMatch(file('js/ai.js'), /THREE|https?:/); // AI 화면은 3D를 부르지 않고, 밖의 파일을 받지 않는다
});
