/* notice.test.js — 안내 글의 차례(js/notice.js)와 휴대폰 안내 상자의 글(data/scenario.json의 guide)을 시험한다 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Notice = require('../js/notice.js'), scenario = require('../data/scenario.json'), levels = require('../data/levels.json');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), make = (n = 42) => Notice.make(() => n);

test('긴 글은 문장 끝에서만 나누고, 글자를 빠뜨리지 않는다', () => {
  const t = '안내 말씀 드립니다. 백색비상이 발령되었습니다. 지금은 0.15 µSv/h입니다. "이쪽이에요! 이쪽!" 하고 외쳤다.', P = Notice.pages(t, 30);
  assert.equal(P.join(' '), t); assert.ok(P.length > 1); assert.ok(P.every(p => !/^\d/.test(p)), '숫자의 점에서 나누지 않는다');
  for (const c of Object.values(scenario.stages)) for (const s of [c.radio, c.boom, c.wind, c.rerouted, ...(c.calls || []).map(x => x[1])].filter(Boolean)) assert.equal(Notice.pages(s, 42).join(' '), s);
});
test('겹친 글은 하나씩 차례로 나오고, 읽을 시간만큼 떠 있다', () => {
  const Q = make(); Q.push({ text: '첫째 글이에요.' }, 0); Q.push({ text: '둘째 글이에요.' }, .1); assert.equal(Q.now.text, '첫째 글이에요.'); assert.equal(Q.left, 1);
  Q.tick(1); assert.equal(Q.now.text, '첫째 글이에요.'); Q.tick(Notice.seconds('첫째 글이에요.') + .01); assert.equal(Q.now.text, '둘째 글이에요.'); Q.tick(20); assert.equal(Q.busy, false);
  assert.ok(Notice.seconds('가') >= 2.6); assert.ok(Notice.seconds('가'.repeat(42)) > 4.5);
});
test('누르면 다음 장으로 넘어가고, 잘못 두 번 눌린 것은 무시한다', () => {
  const Q = make(12); Q.push({ text: '첫째 문장이에요. 둘째 문장이에요. 셋째 문장이에요.' }, 0); assert.equal(Q.now.n, 3); Q.next(1); assert.equal(Q.now.i, 1); Q.next(1.1); assert.equal(Q.now.i, 1); Q.next(2); assert.equal(Q.now.i, 2); Q.next(3); assert.equal(Q.busy, false);
});
test('급한 글은 먼저 나오지만 보던 글은 최소 시간을 지키고, 다 못 읽은 글은 다시 나온다', () => {
  const Q = make(); Q.push({ text: '평범한 안내 방송이에요. 길이가 어느 정도 있어요.' }, 0); Q.push({ text: '기다리는 글이에요.' }, 0); Q.push({ text: '통제 구역에 들어왔어요.', front: true, warn: true }, .5);
  Q.tick(1); assert.match(Q.now.text, /평범한/); Q.tick(1.7); assert.match(Q.now.text, /통제/); assert.ok(Q.now.warn); Q.tick(10); assert.match(Q.now.text, /평범한/); Q.tick(30); assert.match(Q.now.text, /기다리는/);
});
test('같은 종류의 글(key)은 하나만 남고, 지나간 글은 기록에서 다시 볼 수 있다', () => {
  const Q = make(); Q.push({ text: '고글을 껐어요.', key: 'xr' }, 0); Q.push({ text: '고글을 켰어요.', key: 'xr' }, 1); assert.equal(Q.now.text, '고글을 켰어요.'); assert.equal(Q.left, 0);
  Q.clear(); assert.equal(Q.busy, false); assert.deepEqual(Q.log.map(m => m.text), ['고글을 껐어요.', '고글을 켰어요.']); for (let i = 0; i < 60; i++) Q.push({ text: 'ㄱ' + i }, 2); assert.equal(Q.log.length, 40);
});
test('할 일마다 안내 상자의 글이 있고, 늘 보이는 문장은 짧다', () => {
  const G = scenario.guide, need = new Set(levels.levels.flatMap(l => l.tasks).filter(k => k !== 'restricted')); need.add('end');
  for (const k of need) { assert.ok(G[k], k); assert.ok([...G[k].now].length <= 26, G[k].now); assert.match(G[k].now, /요\.$/); for (const s of Notice.pages(G[k].more, 1)) { assert.ok([...s].length <= 45, s); assert.match(s, /요\.$/); } }
  assert.deepEqual(Object.keys(G).filter(k => !need.has(k)), []);
});
test('휴대폰 안내 상자: 위쪽 줄 바로 밑에 있고, 접을 수 있고, 접어 두어도 경고와 새 할 일은 펴서 보여 준다', () => {
  const css = read('css/style.css'), hud = read('js/hud.js'), html = read('index.html'); assert.match(css, /\.compact #hGuide\{[^}]*top:calc\(var\(--hb\)/); assert.match(html, /<button[^>]*id="gFold"[^>]*aria-controls="gText"[^>]*aria-expanded="true"/);
  // 화면을 만지지 않는 판단(Hud.folded)만 떼어 내 돌려 본다
  const body = hud.match(/Hud\.folded = (\(c, now\) => \{[\s\S]*?\n  \});/)[1], run = new Function('App', `let job = '', until = 0, hush = ''; const f = ${body}; return { f, hush: t => { hush = t; } };`), App = { state: { fold: true } }, H = run(App), task = { kind: 'task', text: '팀원을 불러요. (0/3명)' }, warn = { kind: 'msg', warn: true, text: '통제 구역이에요.' };
  assert.equal(H.f(task, 0), false, '새 할 일은 펴서 보여 준다'); assert.equal(H.f(task, 6001), true); assert.equal(H.f({ ...task, text: '팀원을 불러요. (1/3명)' }, 7000), true, '세는 수만 바뀌면 그대로 접어 둔다');
  assert.equal(H.f(warn, 8000), false, '경고는 펴서 보여 준다'); H.hush(warn.text); assert.equal(H.f(warn, 8100), true, '그 경고를 접으면 접힌다'); H.f(task, 9000); assert.equal(H.f(warn, 9100), false, '다음에 또 나오면 다시 편다'); assert.equal(H.f({ kind: 'msg', text: '알림' }, 9200), true);
  App.state.fold = false; assert.equal(H.f(task, 20000), false);
});
test('글자는 14 px보다 작게 쓰지 않고(그림 속 글자는 빼고), 글꼴은 기기의 것을 쓴다', () => {
  const css = read('css/style.css'); for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) for (const f of m[2].matchAll(/font-size:([\d.]+)px/g)) if (+f[1] < 14) assert.match(m[1], /text|onion/, m[1].trim());
  assert.doesNotMatch(read('index.html') + css, /fonts\.(googleapis|gstatic)|@import|@font-face/); assert.match(read('index.html'), /viewport-fit=cover/);
});
test('화면 요소의 이름(id)이 파일 사이에서 겹치지 않는다', () => {
  const where = {}; for (const f of ['index.html', ...fs.readdirSync(path.join(__dirname, '../js')).map(f => 'js/' + f)]) for (const m of read(f).matchAll(/\bid="([A-Za-z]\w*)"/g)) (where[m[1]] = where[m[1]] || new Set()).add(f);
  const same = Object.entries(where).filter(([, s]) => s.size > 1).map(([k, s]) => k + ': ' + [...s].join(', ')); assert.deepEqual(same.sort(), ['pNext: js/cards.js, js/game.js']); // 이 둘은 번갈아 나와서 함께 있지 않다
});
