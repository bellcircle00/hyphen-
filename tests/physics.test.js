// 실행: node --test tests/physics.test.js   (계획안의 "물리 검증" 항목: 역제곱·차폐·플룸·경로 + 단계별 선량과 연출 규칙)
const test = require('node:test'), assert = require('node:assert');
const Plume = require('../js/plume.js'), Dose = require('../js/dose.js'), Route = require('../js/path.js'), Jump = require('../js/jump.js');
const data = require('../data/levels.json'), site = require('../data/site.json'), doses = require('../data/doses.json');
const WALK = 2.1, make = raw => new Dose.Level(raw, site, data.common), by = id => data.levels.find(l => l.id === id), scored = data.levels.filter(l => l.id !== 'tour');
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), a + ' ≠ ' + b);
const show = (n, m) => console.log(n, m.len.toFixed(0) + ' m', m.sec.toFixed(0) + ' s', Dose.text(m.dose), Dose.xray(m.dose));

test('거리가 2배면 선량률은 1/4', () => near(Dose.inverseSquare(100, 4) / Dose.inverseSquare(100, 2), 0.25));
test('반가층 3겹이면 1/8', () => near(Dose.halfLayers(3), 0.125));
test('Briggs D등급 1 km: σy 76.3 m, σz 37.9 m', () => { near(Plume.SIGMA.D.y(1000), 76.3, 1e-2); near(Plume.SIGMA.D.z(1000), 37.9, 1e-2); });
test('플룸: 풍속 2배면 농도 1/2, 좌우 대칭, 바람 위쪽은 0', () => {
  const o = { Q: 1, u: 2, H: 30, cls: 'D' };
  near(Plume.conc({ ...o, u: 4 }, 800, 0) / Plume.conc(o, 800, 0), 0.5);
  assert.equal(Plume.conc(o, 800, 50), Plume.conc(o, 800, -50)); assert.equal(Plume.conc(o, -10, 0), 0);
});
test('화면이 부르는 계산이 모두 있다: 계산 파일을 정리하다가 쓰는 것을 지우지 않게 한다', () => {
  const fs = require('node:fs'), dir = require('node:path').join(__dirname, '../js/'); let n = 0;
  for (const f of fs.readdirSync(dir)) for (const [, m, k] of fs.readFileSync(dir + f, 'utf8').matchAll(/\b(Plume|Dose|Route|Jump)\.([A-Za-z]\w*)/g)) { n++; assert.ok({ Plume, Dose, Route, Jump }[m][k] !== undefined, `${f}: ${m}.${k}`); }
  assert.ok(n > 40, n); near(Plume.conc({ Q: 1, u: 1, H: 50, cls: 'D' }, Plume.peak({ Q: 1, u: 1, H: 50, cls: 'D' }, 5000).x, 0), Plume.REF);
});
test('플룸: σy만큼 옆으로 가면 중심의 e^-0.5', () => {
  const o = { Q: 1, u: 2, H: 0, cls: 'C' }; near(Plume.conc(o, 500, Plume.SIGMA.C.y(500)) / Plume.conc(o, 500, 0), Math.exp(-0.5));
});
test('벽 두께: 1 m 벽을 수직으로 지나면 1 m, 45도로 지나면 √2 m', () => {
  const lv = new Dose.Level({ ...data.levels[0], sources: [], extra: [{ t: 'W', x: 300, z: 60, w: 1, d: 30, h: 3 }] }, { ...site, blocks: [], halls: [], rounds: [] }, data.common);
  near(lv.wallLength(290, 75, 310, 75), 1, 1e-6); near(lv.wallLength(290, 65, 310, 85), Math.SQRT2, 1e-6); assert.equal(lv.wallLength(290, 95, 310, 95), 0);
});
test('비교 기준: 기관 자료로 확인한 값이고, 급성 영향은 Gy로 적는다', () => {
  assert.deepEqual(doses.items.map(d => d.mSv).sort((a, b) => a - b), [0.0001, 0.005, 0.01, 0.1, 0.1, 1, 2.4, 3, 6.6, 7, 20, 100, 100, 1000, 4000]); assert.deepEqual(doses.items.filter(d => /^class/.test(d.source)).map(d => d.name), ['바나나 1개', '복부 CT 1회']);
  for (const d of doses.items) assert.equal(d.unit === 'Gy', d.mSv >= 1000, d.name);
  assert.equal(Dose.xray(1000), '흉부 X선 약 10회'); assert.equal(Dose.xray(10), '흉부 X선 1회의 약 1/10'); assert.equal(Dose.text(2.5), '2.50 µSv'); near(Dose.risk(1000, doses.risk.perSv), .0055, 1e-9); assert.equal(Dose.percent(.0055), '약 0.0055%'); assert.equal(Dose.percent(.55), '약 0.55%'); assert.equal(Dose.percent(1e-5), '0.0001% 미만'); assert.deepEqual(doses.risk.source, ['hpa', 'cancer']);
});
for (const raw of data.levels) test('지도 ' + raw.id + ': 자리가 벽 속이 아니고, 도달 가능, 안내선 선량 ≤ 최단 선량', () => {
  const lv = make(raw), spots = (lv.team || []).map(t => t.spot), ok = p => assert.ok(!lv.solid(p.x, p.z), JSON.stringify(p));
  [lv.start, lv.goal, lv.goal2, lv.decon, ...spots, ...(lv.spots || []), ...(lv.team || []), ...(lv.people || [])].filter(Boolean).forEach(ok); assert.ok(lv.w * lv.d === 102000);
  const a = Route.measure(lv, Route.chain(lv, lv.start, spots, lv.goal, 'alara')), b = Route.measure(lv, Route.chain(lv, lv.start, spots, lv.goal, 'short'));
  show(raw.id + ' 안내선', a); show(raw.id + ' 최단', b);
  assert.ok(a.len > 100 && b.len > 100); assert.ok(a.dose <= b.dose * 1.02); assert.ok(b.len <= a.len + 1);
  for (const p of Route.chain(lv, lv.start, spots, lv.goal, 'alara')) ok(p);
});
for (const raw of data.levels) test('함께 뛰는 사람들 ' + raw.id + ': 출발 자리가 비어 있고 모두 집결지까지 갈 수 있다', () => {
  const lv = make(raw), free = p => { for (const a of [-.35, .35]) for (const b of [-.35, .35]) assert.ok(!lv.solid(p.x + a, p.z + b) && !lv.lowAt(p.x + a, p.z + b), JSON.stringify(p)); }; (lv.people || []).forEach(free);
  for (const g of [lv.goal, lv.goal2].filter(Boolean)) { const go = Route.flow(lv, g); for (const [x, z] of lv.crowd || []) { free({ x, z }); const p = go({ x, z }), e = p[p.length - 1]; assert.ok(p.length > 5 && Math.hypot(e.x - g.x, e.z - g.z) < 1.5, raw.id + x); for (const q of p) assert.ok(!lv.solid(q.x, q.z)); } }
});
test('청색: 안내선이 지나는 자리에서 팀원을 모두 부를 수 있다', () => {
  const lv = make(by('blue')); for (const t of lv.team) assert.ok(Math.hypot(t.x - t.spot.x, t.z - t.spot.z) < lv.callRadius);
});
test('적색: 안내선이 바람 변화 구역을 지나고, 바뀐 뒤 동문은 정문보다 선량이 크다', () => {
  const lv = make(by('red')), q = lv.windShift.area, a = Route.find(lv, lv.start, lv.goal, 'alara'), i = a.findIndex(p => p.x > q.x && p.x < q.x + q.w && p.z > q.z && p.z < q.z + q.d); assert.ok(i > 0);
  lv.plume.toDeg = lv.windShift.toDeg; const e = Route.measure(lv, Route.find(lv, a[i], lv.goal, 'short')), k = Route.measure(lv, Route.chain(lv, a[i], [lv.decon], lv.goal2, 'alara'));
  show('바뀐 뒤 동문', e); show('바뀐 뒤 정문', k); assert.ok(e.dose > 20 * k.dose);
});
test('별 기준과 시간 제한: 걸어서 안내선을 가면 지킬 수 있고, 짧은 길은 달려도 넘는다', () => {
  for (const raw of scored) {
    const lv = make(raw), spots = (lv.team || []).map(t => t.spot), g = Route.chain(lv, lv.start, spots, lv.goal, 'alara'), a = Route.measure(lv, g, WALK), b = Route.measure(lv, Route.chain(lv, lv.start, spots, lv.goal, 'short')); let sec = a.sec, dose = a.dose;
    if (lv.windShift) { const q = lv.windShift.area, i = g.findIndex(p => p.x > q.x && p.x < q.x + q.w && p.z > q.z && p.z < q.z + q.d), h = Route.measure(lv, g.slice(0, i + 1), WALK); lv.plume.toDeg = lv.windShift.toDeg; const k = Route.measure(lv, Route.chain(lv, g[i], [lv.decon], lv.goal2, 'alara'), WALK); sec = h.sec + k.sec; dose = h.dose + k.dose; }
    console.log(raw.id, '걸어서', sec.toFixed(0) + ' s /', lv.limit + ' s,', Dose.text(dose), '기준', Dose.text(lv.doseGoal), '짧은 길', Dose.text(b.dose));
    assert.ok(sec * 1.4 < lv.limit, '걸어서 가고도 시간이 40% 남아야 한다'); assert.ok(dose * 1.3 < lv.doseGoal); assert.ok(b.dose > lv.doseGoal * 1.5);
  }
});
test('가상 선량률은 단계 순서대로 커지고, 부지 안 최댓값도 12 mSv/h를 넘지 않는다', () => {
  const top = data.levels.map(raw => { const lv = make(raw); if (lv.windShift) lv.plume.toDeg = lv.windShift.toDeg; let m = 0; for (let x = .5; x < lv.w; x += 1) for (let z = .5; z < lv.d; z += 1) if (!lv.solid(x, z)) m = Math.max(m, lv.rate(x, z)); return m; }); console.log('부지 안 최댓값', top.map(v => Dose.num(v) + ' µSv/h').join(', '));
  near(top[0], data.common.background, 1e-6); for (let i = 1; i < top.length; i++) assert.ok(top[i] > top[i - 1]); assert.ok(top.at(-1) <= 12000);
  const S = scored.map(raw => { const lv = make(raw); return Route.measure(lv, Route.chain(lv, lv.start, (lv.team || []).map(t => t.spot), lv.goal, 'short')).dose; }); assert.ok(S[0] < S[1] && S[1] < S[2]);
});
test('백색비상과 견학에는 폭발, 증기, 뛰는 사람이 없다', () => { for (const id of ['tour', 'white']) { const l = by(id); assert.equal(l.crisis, 0); for (const k of ['booms', 'steam', 'fire', 'crowd']) assert.ok(!(l[k] || []).length, id + ' ' + k); } assert.equal(by('tour').siren, 0); });
test('점프: 구르기·공중·딛기의 빠르기가 끊기지 않고, 가장 높은 장애물을 넘는다', () => {
  const o = Jump.make(), dt = 1 / 240; let before = 0, v = 0, top = 0, jerk = 0, low = 0; assert.ok(Jump.start(o)); assert.ok(!Jump.start(o), '구르는 중에는 다시 뛰지 않는다');
  for (let i = 0; i < 400; i++) { Jump.step(o, dt, 0); const y = o.y + o.dip, now = (y - before) / dt; jerk = Math.max(jerk, Math.abs(now - v)); v = now; before = y; top = Math.max(top, o.y); low = Math.min(low, y); }
  console.log('점프 높이', top.toFixed(2), 'm, 무릎 굽힘', (-low).toFixed(2), 'm, 1/240초 사이 빠르기 변화 최대', jerk.toFixed(2), 'm/s'); near(top, Jump.height, .01); assert.ok(jerk < .7, '갑자기 솟구치면 안 된다'); near(before, 0, 1e-6);
  const tall = Math.max(...site.blocks.filter(b => b.t === 'L').map(b => b.h)); assert.ok(top + .3 > tall + .1, tall + ' m 장애물');
});
test('점프 높이는 화면이 느려도(초당 20장) 거의 같다', () => { const o = Jump.make(); let top = 0; Jump.start(o); for (let i = 0; i < 40; i++) { Jump.step(o, .05, 0); top = Math.max(top, o.y); } near(top, Jump.height, .03); });
test('출처: 화면에 나오는 행동요령은 모두 원문 주소와 대조한 날짜가 있다', () => {
  const A = require('../data/actions.json'), SRC = require('../data/sources.json').list, S = require('../data/scenario.json'), Q = require('../data/quiz.json');
  for (const [k, a] of Object.entries(A.actions)) { const s = SRC.find(s => s.id === a.source); assert.ok(s, k); assert.match(s.url, /^https:\/\//); assert.match(s.checked, /^\d{4}-\d\d-\d\d$/); }
  for (const st of Object.values(S.stages)) { for (const c of st.cards || []) { assert.ok(A.actions[c.action], c.action); assert.ok(st.tipSource); assert.equal(c.options.filter(o => o.ok).length, 1); } } for (const q of Q.quiz) if (q.action) assert.ok(A.actions[q.action], q.action); 
  for (const g of site.guide) assert.ok(g.source, g.name); for (const [k, t] of Object.entries(require('../data/terms.json'))) if (k[0] !== '_') assert.ok(t.name && t.text, k);
});

test('배우기의 지도: 덜 받는 길은 조금 더 멀지만 훨씬 적게 받고, 통제 구역에 들어가지 않는다', () => {
  const lv = make(by('blue')), go = m => { const p = Route.find(lv, lv.start, lv.goal, m); return Object.assign({ p }, Route.measure(lv, p)); }, near = go('short'), low = go('alara'), inside = p => lv.restricted.some(r => p.x > r.x && p.x < r.x + r.w && p.z > r.z && p.z < r.z + r.d);
  show('짧은 길', near); show('덜 받는 길', low); assert.ok(low.len > near.len && low.len < near.len * 1.25); assert.ok(near.dose > low.dose * 5); assert.ok(near.p.some(inside) && !low.p.some(inside));
});
