/* intro.test.js — '선량이 뭐예요? 30초 설명' 카드(data/intro.json, js/intro.js)를 시험한다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Intro = require('../js/intro.js'), Dose = require('../js/dose.js'), D = require('../data/intro.json'), doses = require('../data/doses.json'), learn = require('../data/learn.json'), ref = r => require('../data/sources.json').list.find(s => s.id === r.split(':')[0]);
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), card = id => D.cards.find(c => c.id === id);

test('카드는 4장이고(XR 1장, 선량 3장), 카드마다 문장은 3개까지, 한 문장은 40자까지다', () => {
  assert.deepEqual(D.cards.map(c => c.id), ['xr', 'words', 'rain', 'bars']);
  for (const c of D.cards) { assert.ok(c.lines.length <= 3 && c.lines.length > 0, c.id); for (const t of c.lines) { assert.ok([...t].length <= 40, t); assert.match(t, /요\.$/); assert.equal(t.split('. ').length, 1, '한 줄에 문장 하나: ' + t); } }
});
test('XR 카드: 고글이 겹쳐 그리는 것은 게임의 고글이 끄고 켜는 것과 같고, 꾸민 것과 계산한 값이라는 것을 밝힌다', () => {
  const c = card('xr'); assert.deepEqual(c.marks.map(m => m[0]), ['색', '초록 길', '글 안내판', '노란 선']); assert.deepEqual(learn.xr.drawn[1].map(m => m[0]), ['색 지도', '초록 길', '글 안내판', '노란 선']);
  assert.match(c.lines.join(' '), /XR 고글을 쓴 것처럼 꾸몄고, 진짜 고글은 없어도/); assert.match(c.lines.join(' '), /계산한 값을 색으로/); assert.match(c.note, /지어낸 것/); assert.match(learn.xr.there[1].flat().join(' '), /고글을 꺼도 사라지지 않아요/); assert.match(learn.xr.diff.join(' '), /간단한 식으로 계산한 가상 값/);
  for (const k of ['off', 'on']) { const f = path.join(__dirname, `../img/xr-${k}.webp`); assert.ok(fs.statSync(f).size < 120e3, k); } assert.deepEqual(learn.xr.source, c.source);
  for (const t of [learn.xr.lead, ...learn.xr.diff.slice(1), learn.xr.wipe, ...learn.xr.drawn[1].concat(learn.xr.there[1]).map(x => x[1])]) for (const s of t.split(/(?<=\.) /)) { assert.ok([...s].length <= 50, s); assert.match(s, /요\.$/); }
});
test('선량 첫 카드: 전구 비유의 짝이 배우기 화면과 같다', () => {
  const like = Object.fromEntries(card('words').marks.map(([a, b]) => [b.replace(/ /g, ''), a])), L = Object.fromEntries(learn.words.list.map(w => [w.name, w.like]));
  assert.deepEqual(like, { 방사선: '나오는 빛', 방사능: '빛을 내는 능력', 방사성물질: '전구' }); assert.equal(L.방사능, like.방사능); assert.equal(L.방사성물질, like.방사성물질); assert.match(L.방사선, new RegExp(like.방사선));
});
test('선량 둘째 카드: 선량률의 단위에만 /h가 붙고, 단위 계단은 1,000배씩이다', () => {
  const c = card('rain'), [rate, sum] = c.marks; assert.equal(rate[1], '선량률'); assert.equal(rate[2], 'µSv/h'); assert.equal(sum[1], '선량'); assert.doesNotMatch(sum[2], /\/h/);
  const n = c.stairs.map(([v]) => Number(v.split(' ')[0].replace(/,/g, ''))); assert.deepEqual(n, [1, 1e3, 1e6]); assert.deepEqual(c.stairs.map(([v]) => v.split(' ')[1]), ['Sv', 'mSv', 'µSv']);
  assert.deepEqual(c.stairs.map(x => x[1]), ['시버트', '밀리시버트', '마이크로시버트']); assert.match(c.note, /우리가 만든 비유/); // 기관 자료에서 찾지 못한 비유는 그렇게 적는다
});
test('셋째 카드: 막대의 값은 doses.json에서 읽고, 길이는 실제 비율 그대로다', () => {
  const c = card('bars'), B = Intro.bars(c.items, doses); assert.ok(B.length >= 3 && B.length <= 4);
  for (const b of B) { const d = doses.items.find(x => x.name === b.name); assert.equal(b.mSv, d.mSv); assert.ok(!d.unit, '급성 영향(Gy)은 섞지 않는다'); assert.ok(ref(d.source).url); }
  const top = B.reduce((a, b) => a.mSv > b.mSv ? a : b); assert.equal(top.width, 100); for (const b of B) assert.ok(Math.abs(b.width / 100 - b.mSv / top.mSv) < 1e-12);
  assert.throws(() => Intro.bars(['없는 것'], doses), /doses\.json에 없는/); assert.doesNotMatch(JSON.stringify(c), /\d mSv.*흉부 CT/); // 막대의 값을 글에 따로 적어 두지 않는다
  const x = doses.items.find(d => d.name === '흉부 X선 1회').mSv, line = c.lines.find(t => /µSv/.test(t)); assert.equal(line, `흉부 X선 1회는 약 ${x} mSv, 곧 ${x * 1000} µSv예요.`); assert.equal(Dose.xray(x * 1000), '흉부 X선 약 1회'); // 훈련 화면의 비교 글과 같은 기준
});
test('출처와 표현: 출처마다 주소와 확인한 날짜가 있고, 가상 값이라고 적고, 판정하는 말이 없다', () => {
  for (const c of D.cards.filter(c => c.source)) { assert.ok(ref(c.source[0]).url, c.id + '의 첫 출처는 기관 자료다'); for (const k of c.source) assert.ok(ref(k), k); }
  assert.match(card('bars').lines.join(), /가상 사고의 교육용 값/); assert.doesNotMatch(JSON.stringify(D), /안전하|위험하|안심|괜찮/);
});
test('연결: 파일을 읽고, 훈련 앞과 배우기 화면과 물음표에서 열고, 기록을 지우면 다시 나온다', () => {
  const app = read('js/app.js'), game = read('js/game.js'), html = read('index.html'); assert.match(app, /names = \[[^\]]*'intro'/); assert.match(app, /empty = \(\) => \(\{[^}]*\}?[^}]*intro: false/); assert.doesNotMatch(app.match(/KEEP = \[[^\]]*\]/)[0], /intro/);
  assert.match(game, /Intro\.once\(\(\) => brief\(i\)\)/); assert.match(game, /if \(s && s\.mode === 'wait'\) return;/); assert.match(read('js/learn.js'), /data-intro="dose"/); for (const f of [game, html]) assert.match(f, /data-intro="xr"/); assert.match(game, /about: \(\) => explain\('xr'\)/); assert.match(read('js/hud.js'), /b\('about', 'goggles', 'XR이 뭐예요\?'\)/); assert.match(html, /id="bDose" aria-label="[^"]*30초 설명/); assert.ok(html.indexOf('js/intro.js') < html.indexOf('js/game.js'));
});
