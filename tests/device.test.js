/* device.test.js — 기기에 맞추기: 터치 화면이 확대되지 않게 막는 것과, 느린 기기를 돕는 것이 빠지지 않았는지 본다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), css = read('css/style.css'), app = read('js/app.js'), game = read('js/game.js'), world = read('js/world.js');

test('확대 막기: 모든 요소에서 두 번 두드리기와 두 손가락 확대를 막는다', () => {
  assert.match(read('index.html'), /name="viewport" content="[^"]*maximum-scale=1, user-scalable=no/); assert.match(css, /\n\*\{touch-action:pan-x pan-y\}/);
  // auto나 manipulation이 하나라도 있으면 그 상자에서 확대된 뒤, 훈련 화면에서는 되돌릴 수 없게 된다
  for (const m of css.matchAll(/([^{}]*)\{[^{}]*touch-action:([^;}]*)/g)) if (!/zoomed/.test(m[1])) assert.match(m[2], /^(none|pan-y|pan-x pan-y)$/, m[1].trim().slice(-60));
});
test('확대 막기: 사파리의 확대 신호도 막고, 이미 확대되었으면 훈련 화면에서도 오므려 되돌릴 수 있다', () => {
  for (const e of ['gesturestart', 'gesturechange', 'dblclick']) assert.ok(app.includes(`'${e}'`), e); assert.match(app, /if \(!big\(\)\) x\.preventDefault\(\)/); assert.match(css, /\.zoomed #visor,\.zoomed #visor \*\{touch-action:pinch-zoom!important\}/);
});
test('느린 기기: 가벼운 화면을 고를 수 있고, 사람이 끈 것을 다시 켜지 않는다', () => {
  assert.match(game, /\['light', '가벼운 화면'/); assert.match(app, /KEEP = \[[^\]]*'light'/); assert.match(game, /App\.state\.light === undefined && \(mid/); assert.match(world, /w\.setLight = on/);
});
test('느린 기기: 화면이 1초에 3장만 그려져도 게임 속 시간은 실제와 같게 흐르고, 한 번에 0.05초보다 크게 건너뛰지 않는다', () => {
  const m = game.match(/n = (Math\.max\(1, Math\.ceil\(Math\.min\(\.4, d\) \/ \.05\)\))/); assert.ok(m); const n = new Function('d', 'return ' + m[1]);
  for (const d of [.016, .042, .1, .3, .39]) { const step = Math.min(.4, d) / n(d); assert.ok(step <= .0501, d + ''); assert.ok(Math.abs(step * n(d) - d) < 1e-9); } assert.ok(n(60) <= 9, '다른 탭에 다녀와도 한꺼번에 많이 계산하지 않는다');
});
