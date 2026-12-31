/* shade.test.js — 미리 계산한 그림자(js/shade.js)가 해의 방향과 높이에 맞는지, 사진과 소품 파일이 빠짐없이 있는지 본다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), Shade = require('../js/shade.js');
const file = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(file(f), 'utf8');

/** 가로세로 60 m의 빈 땅에 높이 10 m, 너비 10 m인 건물 하나(x 25~35, z 25~35)를 세운다 */
const lv = { w: 60, d: 60, ch: (x, z) => x < 0 || z < 0 || x >= 60 || z >= 60 ? '#' : x >= 25 && x < 35 && z >= 25 && z < 35 ? 'H' : '.', site: { halls: [{ x: 25, z: 25, w: 10, d: 10, h: 10 }], rounds: [] }, blocks: [] };
const at = (r, a, x, z) => a[(z * 2 | 0) * r.w + (x * 2 | 0)];

test('그림자: 해의 반대쪽에 생기고, 길이는 건물 높이를 해의 기울기로 나눈 값이다', () => {
  for (const up of [35, 45, 60]) {
    const a = up * Math.PI / 180, r = Shade.bake(lv, { x: 0, y: Math.sin(a), z: Math.cos(a) }), long = 10 / Math.tan(a); // 해는 z가 큰 쪽(남쪽)에 있다
    assert.equal(at(r, r.lit, 30, 25 - long + 1), 0, `${up}°: 그늘 안`); assert.equal(at(r, r.lit, 30, 25 - long - 1), 1, `${up}°: 그늘 밖`); assert.equal(at(r, r.lit, 30, 38), 1, '해가 드는 쪽'); assert.equal(at(r, r.lit, 45, 30), 1, '옆쪽');
    assert.ok(Math.abs(at(r, r.tall, 30, 25 - long / 2) - 5) < .6, '그늘의 가운데에서는 건물 높이의 반까지 그늘이다');
  }
});
test('그림자: 비스듬히 비치면 비스듬히 눕는다', () => {
  const r = Shade.bake(lv, { x: .5, y: Math.SQRT1_2, z: .5 }); assert.equal(at(r, r.lit, 22, 22), 0); assert.equal(at(r, r.lit, 38, 38), 1); assert.equal(at(r, r.lit, 22, 38), 1); assert.equal(at(r, r.lit, 38, 22), 1);
});
test('어둑함: 벽 바로 앞이 넓은 마당보다 어둡고, 모든 값은 정해진 범위에 있다', () => {
  const r = Shade.bake(lv, { x: .3, y: .8, z: .5 }); assert.ok(at(r, r.near, 30, 24.3) > at(r, r.near, 30, 8)); assert.equal(r.w, 120); assert.equal(r.d, 120);
  for (const k of ['lit', 'near']) assert.ok(r[k].every(v => v >= 0 && v <= 1), k); assert.ok(r.tall.every(v => v >= 0 && v <= r.max));
});
test('그림자는 선량 계산에 쓰지 않는다', () => { for (const f of ['js/dose.js', 'js/path.js', 'js/plume.js', 'js/levels.js']) if (fs.existsSync(file(f))) assert.doesNotMatch(read(f), /Shade/, f); });
test('사진과 소품: 코드가 읽는 파일이 모두 있고, 만든 사람이 적혀 있고, 전체 크기가 정해 둔 만큼을 넘지 않는다', () => {
  const src = read('js/photos.js'), list = k => src.match(new RegExp(k + ' = \\[([^\\]]*)\\]'))[1].match(/\w+/g), sky = [...src.match(/SKY = \{([^}]*)\}/)[1].matchAll(/'([\w-]+)'/g)].map(m => m[1]), props = JSON.parse(read('models/props.json')), note = read('img/tex/LICENSE.txt');
  const need = [...list('COLOR').map(k => `img/tex/${k}.webp`), ...list('BUMP').map(k => `img/tex/${k}-n.webp`), ...new Set(sky.map(k => `img/tex/${k}.webp`)), ...new Set(Object.values(props).map(p => `models/p-${p.tex}.webp`))]; let sum = fs.statSync(file('models/props.json')).size;
  for (const f of need) { assert.ok(fs.existsSync(file(f)), f); sum += fs.statSync(file(f)).size; } assert.ok(sum < 2.6e6, `${(sum / 1e6).toFixed(2)} MB`); // 휴대폰 데이터로도 열 수 있게
  assert.deepEqual(fs.readdirSync(file('img/tex')).filter(f => f.endsWith('.webp')).map(f => 'img/tex/' + f).filter(f => !need.includes(f)), [], '쓰지 않는 사진');
  for (const k of [...list('COLOR'), ...sky, ...Object.keys(props)]) assert.match(note, new RegExp(`(^|[\\n ])${k}[,:]`), k + '의 만든 사람'); assert.match(note, /CC0/);
});
