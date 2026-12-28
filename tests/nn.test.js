// 실행: node --test tests/nn.test.js   (웹의 신경망 계산기 js/nn.js가 파이썬, 강의 예제와 같은 답을 내는지)
// 파이썬의 답은 ml/make_reference.py가 ml/out/reference.json에 저장해 둔 것이다.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const NN = require('../js/nn.js'), ref = JSON.parse(fs.readFileSync(path.join(__dirname, '../ml/out/reference.json'), 'utf8'));
/** 허용 오차 1e-4. 1보다 큰 값은 크기에 견주어 잰다 */
const close = (a, b, m) => assert.ok(Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(b)), `${m}: ${a} ≠ ${b}`);
const zeros = n => new Array(n).fill(0), dense = (a, b) => ({ type: 'dense', in: a, out: b, w: zeros(a * b), b: zeros(b) }), conv = (a, b, k = 3) => ({ type: 'conv2d', in: a, out: b, k, w: zeros(a * b * k * k), b: zeros(b) });

for (const c of ref.cases) test(`파이썬과 견주기: ${c.net.name}의 모든 층`, () => {
  const net = NN.load(c.net); let worst = 0, n = 0;
  assert.equal(NN.count(net).total, c.net.meta.params, '손잡이 수');
  c.rows.forEach((row, r) => {
    const t = NN.trace(net, row.x); assert.equal(t.length, row.steps.length);
    t.forEach((s, i) => { assert.equal(s.data.length, row.steps[i].length, `${i}번째 출력의 개수`); s.data.forEach((v, k) => { close(v, row.steps[i][k], `입력 ${r + 1}, ${i}번째 출력(${s.type}) ${k}번 칸`); worst = Math.max(worst, Math.abs(v - row.steps[i][k]) / Math.max(1, Math.abs(row.steps[i][k]))); n++; }); });
    assert.deepEqual(NN.run(net, row.x), Array.from(t[t.length - 1].data));
  });
  console.log(`${c.net.name}: 값 ${n}개, 가장 큰 차이 ${worst.toExponential(1)}`);
});

test('소프트맥스: 강의 9주차 85쪽의 예와 같고, 합은 1이며, 큰 수에서도 넘치지 않는다', () => {
  const p = NN.softmax([1010, 1012, 1011]); [.090, .665, .245].forEach((v, i) => assert.ok(Math.abs(p[i] - v) < 5e-4));
  const q = NN.softmax([2, 4, 3]); q.forEach((v, i) => close(p[i], v, '같은 수를 더해도 답이 같다'));
  for (const a of [[0, 0, 0], [-1e5, 3, 1e5], [1e300, 1, 2]]) { const s = NN.softmax(a).reduce((x, y) => x + y, 0); assert.ok(Math.abs(s - 1) < 1e-12, a.join()); }
});

test('합성곱: 강의 13주차 41·42쪽의 세로선 돋보기', () => {
  // 가운데 열이 2, 양옆이 −1인 필터. 세로선 위 = 6, 빈 곳 = 0, 가로로 꽉 찬 곳 = 0
  const f = { ...conv(1, 1), w: [-1, 2, -1, -1, 2, -1, -1, 2, -1] }, at = img => NN.run(NN.load({ input: [1, 3, 3], layers: [f] }), img)[0];
  assert.equal(at([0, 1, 0, 0, 1, 0, 0, 1, 0]), 6); assert.equal(at(zeros(9)), 0); assert.equal(at([1, 1, 1, 1, 1, 1, 1, 1, 1]), 0); assert.equal(at([0, 0, 0, 1, 1, 1, 0, 0, 0]), 0);
  // 8×8 그림의 넷째 열에 세로선을 그으면 6×6 지도의 셋째 열만 6이 된다. 그림을 옮기면 지도도 같은 만큼 옮겨 간다
  for (const col of [3, 4]) { const img = zeros(64); for (let r = 0; r < 8; r++) img[r * 8 + col] = 1; const t = NN.trace(NN.load({ input: [1, 8, 8], layers: [f] }), img)[1]; assert.deepEqual([...t.shape], [1, 6, 6]); for (let r = 0; r < 6; r++) assert.equal(t.data[r * 6 + col - 1], 6); }
});

test('풀링: 강의 13주차 44쪽의 묶음, 6×6 → 3×3, 5×5는 끝줄을 버리고 2×2', () => {
  const pool = (n, img) => NN.trace(NN.load({ input: [1, n, n], layers: [{ type: 'maxpool2d', k: 2 }] }), img)[1];
  assert.deepEqual([...pool(2, [4, 0, 6, 0]).data], [6]); assert.deepEqual([...pool(2, [-4, -1, -6, -3]).data], [-1]); // 모두 음수여도 0이 아니라 가장 큰 값
  assert.deepEqual([...pool(6, zeros(36)).shape], [1, 3, 3]);
  const five = pool(5, Array.from({ length: 25 }, (_, i) => i)); assert.deepEqual([...five.shape], [1, 2, 2]); assert.deepEqual([...five.data], [6, 8, 16, 18]);
});

test('손잡이 수: 강의에 나온 값과 같고, 계산식을 함께 준다', () => {
  const n = (input, ...layers) => NN.count(NN.load({ input, layers }));
  assert.equal(n([1], dense(1, 20), { type: 'relu' }, dense(20, 1)).total, 61); // 12주차 28쪽
  assert.equal(n([1], dense(1, 16), dense(16, 16), dense(16, 1)).total, 321); // 9주차 124쪽
  assert.equal(n([1, 28, 28], conv(1, 32)).total, 320); assert.equal(n([1, 28, 28], { type: 'flatten' }, dense(784, 32)).total, 25120); // 13주차 46쪽
  assert.equal(n([1, 16, 16], conv(1, 8)).total, 80); assert.equal(n([256], dense(256, 32)).total, 8224); assert.equal(n([6], dense(6, 16), dense(16, 3)).total, 163);
  for (const c of ref.cases) for (const p of NN.count(NN.load(c.net)).parts) assert.equal(Function('return ' + p.text.replaceAll('×', '*'))(), p.n, p.text); // 화면에 적을 식을 그대로 계산해도 같은 수
});

test('잘못된 가중치나 입력이면 엉뚱한 답을 내지 않고 멈춘다', () => {
  const bad = (json, re) => assert.throws(() => NN.load(json), re);
  bad({ input: [2], layers: [dense(2, 3), dense(4, 1)] }, /2번째 층/); bad({ input: [2], layers: [{ ...dense(2, 3), w: zeros(5) }] }, /w가 6개여야/); bad({ input: [1], layers: [{ ...dense(1, 1), w: [null] }] }, /숫자가 아닌/);
  bad({ input: [1], layers: [{ ...dense(1, 1), b: [NaN] }] }, /숫자가 아닌/); bad({ input: [1], layers: [{ type: 'lstm' }] }, /모르는 종류/); bad({ input: [1, 2, 2], layers: [conv(1, 1)] }, /보다 작다/); bad({ input: [2], norm: { sub: [0, 0, 0], div: [1] }, layers: [] }, /norm\.sub/); bad(null, /JSON/);
  const net = NN.load({ input: [1], norm: { log10: true, sub: [2], div: [2] }, layers: [dense(1, 1)] });
  assert.throws(() => NN.run(net, [0]), /0보다 커야/); assert.throws(() => NN.run(net, [1, 2]), /입력이 1개/); for (const x of [NaN, null, '3', undefined]) assert.throws(() => NN.run(net, [x]), /숫자가 아닌/);
});

test('학습 범위 감시기: 벗어난 입력의 번호를 알려 준다', () => {
  const net = NN.load({ input: [3], range: { min: [0, -1, 10], max: [1, 1, 20] }, layers: [] });
  assert.deepEqual(NN.outside(net, [0, 1, 20]), []); assert.deepEqual(NN.outside(net, [-.01, 0, 15]), [0]); assert.deepEqual(NN.outside(net, [.5, 1.01, 9]), [1, 2]); assert.deepEqual(NN.outside(net, [NaN, 0, 15]), [0]);
  assert.throws(() => NN.outside(net, [1]), /입력이 3개/); assert.throws(() => NN.outside(NN.load({ input: [1], layers: [] }), [1]), /학습 범위/); assert.throws(() => NN.load({ input: [2], range: { min: [0], max: [1, 1] }, layers: [] }), /range\.min/);
});

test('낯선 정도: 가장 가까운 무리까지의 마할라노비스 거리', () => {
  // 손으로 계산할 수 있는 예: 가로 표준편차 2, 세로 표준편차 1인 무리와 (10, 0)에 있는 동그란 무리
  const net = NN.load({ input: [2], layers: [], familiar: { limit: 3, groups: [{ mean: [0, 0], inv: [.25, 0, 0, 1] }, { mean: [10, 0], inv: [1, 0, 0, 1] }] } });
  assert.equal(NN.distance(net, [0, 0]), 0); assert.equal(NN.distance(net, [2, 0]), 1); assert.equal(NN.distance(net, [0, 2]), 2); assert.equal(NN.distance(net, [9, 0]), 1);
  // 두 신호가 함께 움직이는 무리(상관 0.9): 같은 쪽으로 2씩은 흔하고, 반대쪽으로 2씩은 드물다
  const r = .9, q = 1 / (1 - r * r), pair = NN.load({ input: [2], layers: [], familiar: { limit: 3, groups: [{ mean: [0, 0], inv: [q, -r * q, -r * q, q] }] } }); assert.ok(NN.distance(pair, [2, 2]) < 2.2); assert.ok(NN.distance(pair, [2, -2]) > 8);
  assert.throws(() => NN.distance(net, [1]), /입력이 2개/); assert.throws(() => NN.distance(NN.load({ input: [1], layers: [] }), [1]), /배운 분포/); assert.throws(() => NN.load({ input: [2], layers: [], familiar: { limit: 1, groups: [{ mean: [0], inv: [1] }] } }), /familiar/);
});
