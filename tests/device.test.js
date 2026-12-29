/* device.test.js — 기기에 맞추기: 터치 화면이 확대되지 않게 막는 것과, 느린 기기를 돕는 것이 빠지지 않았는지 본다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), Pace = require('../js/pace.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), css = read('css/style.css'), app = read('js/app.js'), game = read('js/game.js'), world = read('js/world.js');

test('확대 막기: 모든 요소에서 두 번 두드리기와 두 손가락 확대를 막는다', () => {
  assert.match(read('index.html'), /name="viewport" content="[^"]*maximum-scale=1, user-scalable=no/); assert.match(css, /\n\*\{touch-action:pan-x pan-y\}/);
  // auto나 manipulation이 하나라도 있으면 그 상자에서 확대된 뒤, 훈련 화면에서는 되돌릴 수 없게 된다
  for (const m of css.matchAll(/([^{}]*)\{[^{}]*touch-action:([^;}]*)/g)) if (!/zoomed/.test(m[1])) assert.match(m[2], /^(none|pan-y|pan-x pan-y)$/, m[1].trim().slice(-60));
});
test('확대 막기: 사파리의 확대 신호도 막고, 이미 확대되었으면 훈련 화면에서도 오므려 되돌릴 수 있다', () => {
  for (const e of ['gesturestart', 'gesturechange', 'dblclick']) assert.ok(app.includes(`'${e}'`), e); assert.match(app, /if \(!big\(\)\) x\.preventDefault\(\)/); assert.match(css, /\.zoomed #visor,\.zoomed #visor \*\{touch-action:pinch-zoom!important\}/);
});
/** 가짜 기기로 60초를 돌린다. 한 장에 걸리는 시간 = 고정 비용 + 점 수(q의 제곱)에 비례하는 비용. 화면은 1/60초의 배수로만 바뀐다 */
function run(P, { fixed, full, plain }, { limit = .048, low = .75, light = false, hitch = 0 } = {}) {
  let t = 0, sizes = 0, late = 0, turned = 0; while (t < 60) { let d = fixed + (light ? plain : full) * P.q * P.q; d = Math.ceil(d * 60 - 1e-6) / 60; if (t < hitch) d = .4; t += d; const r = P.feed(d, { light, limit, floor: light ? low : 1 }); if (r === 'light') { light = true; turned++; P.reset(1); } if (r === 'size') { sizes++; if (t > 30) late++; } } return { light, sizes, late, turned, fps: 1 / (Math.ceil((fixed + (light ? plain : full) * P.q * P.q) * 60 - 1e-6) / 60) };
}
test('화질 조절: 빠른 기기는 처음 화질을 그대로 쓰고, 처음에 잠깐 멈칫해도 낮아지지 않는다', () => {
  for (const hitch of [0, 1.8]) { const P = Pace.make(), r = run(P, { fixed: .003, full: .009, plain: .004 }, { hitch }); assert.equal(P.q, 1); assert.equal(r.light, false); assert.equal(r.sizes, 0); }
});
test('화질 조절: 느린 기기는 단순한 재질로 바꾸고, 필요한 만큼만 낮추고, 오르내리기를 되풀이하지 않는다', () => {
  const mid = Pace.make(), a = run(mid, { fixed: .006, full: .07, plain: .018 }); assert.equal(a.light, true); assert.equal(mid.q, 1, '단순한 재질로 충분하면 해상도는 그대로'); assert.equal(a.turned, 1);
  const weak = Pace.make(), b = run(weak, { fixed: .014, full: .28, plain: .058 }); assert.ok(weak.q >= .75 && weak.q < .95, weak.q + ''); assert.ok(b.fps >= 20, b.fps + ''); assert.equal(b.late, 0, '30초 뒤에는 더 바뀌지 않는다');
  const poor = Pace.make(); run(poor, { fixed: .05, full: .9, plain: .3 }); assert.equal(poor.q, .75, '아무리 느려도 자동은 여기까지만 낮춘다');
  const busy = Pace.make(), c = run(busy, { fixed: .062, full: .02, plain: .004 }); assert.equal(busy.q, 1, '낮춰도 빨라지지 않는 기기는 선명한 채로 둔다'); assert.equal(c.late, 0);
});
test('화질 조절: 여유가 생기면 다시 선명해지고, 아주 넉넉하면 알려 준다', () => {
  const P = Pace.make(); P.reset(.7); let easy = 0, up = 0; for (let t = 0; t < 40; t += 1 / 60) { const r = P.feed(1 / 60, { light: true, limit: .048, floor: .75 }); if (r === 'size') up++; if (r === 'easy') easy++; } assert.equal(P.q, 1); assert.ok(up >= 4 && easy > 0);
});
test('화질 설정: 세 가지를 고를 수 있고, 기록을 지워도 남고, 예전 기록은 지운다', () => {
  for (const [v, name] of [['auto', '자동'], ['sharp', '선명하게'], ['smooth', '부드럽게']]) assert.ok(game.includes(`['${v}', '${name}']`), name); assert.match(app, /KEEP = \[[^\]]*'gfx', 'slow'/); assert.match(app, /delete App\.state\.light/); assert.match(game, /floor: k === 'sharp' \? 1 : k === 'smooth' \? \.5 : on \? \(soft \? \.75 : \.6\)/); assert.match(world, /w\.setLight = on/);
});
test('느린 기기: 화면이 1초에 3장만 그려져도 게임 속 시간은 실제와 같게 흐르고, 한 번에 0.05초보다 크게 건너뛰지 않는다', () => {
  const m = game.match(/n = (Math\.max\(1, Math\.ceil\(Math\.min\(\.4, d\) \/ \.05\)\))/); assert.ok(m); const n = new Function('d', 'return ' + m[1]);
  for (const d of [.016, .042, .1, .3, .39]) { const step = Math.min(.4, d) / n(d); assert.ok(step <= .0501, d + ''); assert.ok(Math.abs(step * n(d) - d) < 1e-9); } assert.ok(n(60) <= 9, '다른 탭에 다녀와도 한꺼번에 많이 계산하지 않는다');
});
