// 실행: node --test tests/ai.test.js   ('원자력과 AI' 화면의 계산과 글을 본다)
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const AI = require('../js/ai.js'), P = require('../data/aipage.json'), terms = require('../data/terms.json'), T = P.trip, ids = T.states.map(s => s.id);
const NN = require('../js/nn.js'), D = P.decay, json = require('../data/ai/decay.json'), net = NN.load(json), at = t => AI.decay(net, D.formula, t);
const G = P.diag, gj = require('../data/ai/diagnosis.json'), gnet = NN.load(gj), look = x => AI.diagnose(gnet, x), NAME = G.names;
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
  for (const s of [...P.leadSource, ...T.source, ...D.source, G.source[0]]) assert.match(s, /강의자료 \d+주차 [\d·~]+쪽/); for (const k of [...T.terms, ...D.terms, ...G.terms]) assert.ok(terms[k].text && terms[k].source, k);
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
  for (const f of list) { const p = path.join(dir, f), j = JSON.parse(fs.readFileSync(p, 'utf8')); sum += fs.statSync(p).size; assert.ok((j.range || j.monitor) && j.meta.valid && j.meta.test && j.meta.date, f); assert.equal(NN.count(NN.load(j)).total, j.meta.params); }
  assert.ok(sum <= 100 * 1000, sum); assert.match(P.guard.out, /학습 범위 밖 — AI 출력을 믿지 마세요/);
});

test('사고 진단: 파이썬과 확률, 거리, 감시기가 같다(시험 데이터 12개, 처음 보는 사고 6개, 센서 고장 6개)', () => {
  const rows = require('../ml/out/diagnosis_check.json').rows; assert.equal(rows.length, 24);
  rows.forEach((r, i) => { const a = look(r.x); a.p.forEach((v, k) => assert.ok(Math.abs(v - r.p[k]) <= 1e-4, `${i}번 ${NAME[k]}: ${v} ≠ ${r.p[k]}`)); assert.ok(Math.abs(a.far - r.far) <= 1e-3 * Math.max(1, r.far), `${i}번 거리: ${a.far} ≠ ${r.far}`); assert.equal(a.on, r.on, i + '번 감시기'); });
  assert.ok(rows.slice(12, 18).every(r => r.on)); // 처음 보는 사고는 모두 켜진다
  const edge = look([0, 0, -.17, 0, 0, 0]); assert.deepEqual([edge.on, edge.out], [true, [2]]); assert.ok(edge.far < gnet.familiar.limit); // 조합은 낯익어도 신호 하나가 범위를 벗어나면 켜진다
});

test('사고 진단: 장면마다의 답과 감시기, 확률의 합 1', () => {
  const [ok, small, large, sgtr, unseen, broken] = G.scenes.map(s => look(s.set));
  for (const s of G.scenes) assert.ok(Math.abs(look(s.set).p.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  assert.deepEqual([ok, small, large, sgtr].map((r, i) => [r.k, r.on]), G.scenes.slice(0, 4).map(s => [s.real, false])); // 배운 종류는 맞히고 감시기가 꺼져 있다
  assert.equal(NAME[unseen.k], '정상'); assert.ok(unseen.p[0] > .9 && unseen.on && unseen.out.length === 3); // 처음 보는 사고: 그럴듯하게 틀리고, 감시기가 켜진다
  assert.equal(NAME[broken.k], 'LOCA'); assert.equal(NAME[G.scenes[5].real], 'SGTR'); assert.ok(broken.on && !broken.out.length && broken.far > gnet.familiar.limit); assert.equal(broken.why[0].i, G.scenes[5].stuck); // 센서 고장: 멈춘 계기가 틀린 까닭이고, 범위가 아니라 조합으로 잡는다
  const fixed = [...G.scenes[5].set]; fixed[3] = 0; assert.equal(NAME[look(fixed).k], 'SGTR'); assert.equal(look(fixed).on, false); // 그 계기만 고치면 맞힌다
});

test('왜 그렇게 봤나: LOCA는 격납건물 압력·방사선, SGTR은 2차측 방사선이 앞에 나온다', () => {
  const S = G.signals, lead = i => look(G.scenes[i].set).why.map(w => S[w.i]); assert.deepEqual(lead(1).slice(0, 2).sort(), ['격납건물 방사선', '격납건물 압력']); assert.equal(lead(3)[0], '2차측 방사선');
  const e = gj.meta.effect, first = k => S[e[k].indexOf(Math.max(...e[k]))]; assert.deepEqual([first('LOCA'), first('SGTR')], ['격납건물 방사선', '2차측 방사선']); // 시험 데이터 전체의 평균에서도 같다
  const x = G.scenes[1].set, r = look(x); for (const w of r.why) { const z = [...x]; z[w.i] = 0; assert.ok(Math.abs(w.d - (r.p[r.k] - look(z).p[r.k])) < 1e-12); }
});

test('사고 진단의 성능: 적어 둔 값이 표와 맞고, 웹에서 새로 만든 데이터로 재어도 비슷하다', () => {
  const m = gj.meta, t = m.test.table, sum = t.flat().reduce((a, b) => a + b, 0), hit = t.reduce((a, r, i) => a + r[i], 0); assert.equal(sum, m.test.n); assert.ok(Math.abs(hit / sum - m.test.acc) < 1e-4); assert.ok(m.test.acc >= .95);
  assert.equal(sum - hit, t[1][0] + t[2][0], '틀린 것은 모두 사고를 정상으로 본 것이라는 화면의 글'); assert.deepEqual([m.params, NN.count(gnet).parts.map(p => p.n)], [163, [112, 51]]); assert.deepEqual([m.train.n, m.valid.n, m.test.n, m.train.rate], [2100, 450, 450, .01]); assert.equal(m.train.stopped - m.train.best, 20);
  // ml/diagnosis.py의 설명대로 데이터를 따로 만들어 다시 잰다(난수가 다르므로 처음 보는 데이터다)
  let s = 7; const rnd = () => { s = s + 0x6D2B79F5 | 0; let a = Math.imul(s ^ s >>> 15, 1 | s); a = a + Math.imul(a ^ a >>> 7, 61 | a) ^ a; return ((a ^ a >>> 14) >>> 0) / 4294967296; }, nor = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const MOVE = [[0, 0, 0, 0, 0, 0], [-.9, -.9, .8, .85, 0, 0], [-.65, -.8, 0, 0, .85, .6]], make = (move, size) => move.map(v => Math.max(-1, Math.min(1, v * size * (1 + .15 * nor()) + .05 * nor())));
  let right = 0, alarm = 0, caught = 0, calm = 0; const N = 3000; for (let i = 0; i < N; i++) { const r = look(make(MOVE[i % 3], .1 + .9 * rnd())); right += r.k === i % 3; alarm += r.on; }
  for (let i = 0; i < 500; i++) { const r = look(make([.5, .35, 0, 0, 0, -.9], .5 + .5 * rnd())); caught += r.on; calm += r.k === 0 && r.p[0] >= .9; }
  console.log(`새 데이터 ${N}개: 정확도 ${(100 * right / N).toFixed(1)}%, 헛경보 ${(100 * alarm / N).toFixed(1)}%, 처음 보는 사고 500개 중 감시기 ${caught}개, '정상' 확신 ${calm}개`);
  assert.ok(right / N >= .95 && Math.abs(right / N - m.test.acc) < .02); assert.ok(alarm / N < .03); assert.equal(caught, 500); assert.ok(calm / 500 > .95);
});

test('안전 기능 6가지: 이름이 강의 14주차 16쪽과 같고, AI의 답과 상관없이 신호로만 정한다', () => {
  assert.deepEqual(G.safety.list.map(f => f.name), ['미임계', '노심 냉각', '열제거원', '원자로냉각재계통 건전성', '격납건물', '냉각재 재고량']);
  const bad = x => AI.safety(G.safety, x).filter(f => f.state === 'bad').map(f => f.name), at = i => bad(G.scenes[i].set); assert.deepEqual(at(0), []); assert.equal(AI.safety(G.safety, G.scenes[0].set)[0].state, 'unknown');
  assert.deepEqual(at(1), ['노심 냉각', '원자로냉각재계통 건전성', '격납건물', '냉각재 재고량']); assert.deepEqual(at(3), ['노심 냉각', '원자로냉각재계통 건전성', '냉각재 재고량']); assert.deepEqual(at(4), ['노심 냉각', '열제거원', '원자로냉각재계통 건전성']); // AI가 '정상'이라고 한 처음 보는 사고도 잡는다
  for (const f of ['원자로냉각재계통 건전성', '냉각재 재고량']) assert.ok(at(5).includes(f)); assert.deepEqual(bad([-.3, 0, 0, 0, 0, 0]), ['원자로냉각재계통 건전성']); assert.deepEqual(bad([0, -.3, 0, 0, 0, 0]), ['냉각재 재고량']); // 압력과 수위가 함께 낮을 때만 노심 냉각을 벗어난 것으로 본다
  assert.deepEqual(bad([0, 0, 0, 0, 0, -.14]), []); assert.deepEqual(bad([0, 0, 0, 0, 0, -.15]), ['노심 냉각', '열제거원']);
  assert.doesNotMatch(AI.safety.toString(), /NN|diagnose|\bnet\b/); assert.match(G.safety.note, /실제 비상운전절차서의 기준이 아니다/);
});

test('사고 진단의 글: 토론 질문 셋, 비상 단계는 AI가 정하지 않는다, 숫자는 모두 잰 값', () => {
  const w = gj.meta.watch, js = file('js/ai.js'), all = JSON.stringify(G); assert.equal(G.talk.list.length, 3); assert.match(G.talk.list[0], /“LOCA 90 %”/); assert.match(G.talk.list[1], /−28 %/); assert.match(G.talk.list[2], /보조로 둘 것인가/); assert.equal(G.talk.end, '비상 단계는 정해진 기준과 절차로 발령하며, 이 AI가 정하지 않는다.');
  for (const q of new Set(all.match(/\{[a-z]+\}/g))) assert.ok(new RegExp(`\\b${q.slice(1, -1)}\\b ?[:,}]`).test(js), q); // 글의 빈칸은 모두 js/ai.js가 채운다
  assert.ok(w.still.missedSizeMax <= .3, '놓친 것은 모두 작은 사고라는 글'); assert.ok(w.unseen.as[0] === w.unseen.n && w.odd.wrong >= w.odd.missedWrong && w.falseCount === Math.round(w.falseAlarm * gj.meta.test.n)); assert.doesNotMatch(all, /안전하다|위험하다/);
});

/* ── CNN: 연기 지도에서 방향 읽기 ── */
const Plume = require('../js/plume.js'), W = P.plume, wj = require('../data/ai/plume.json'), wnet = NN.load(wj), CLS = 'ABCDEF';
const read = (o, scene, seed) => AI.readMap(wnet, Plume.sense(Plume.grid(AI.sources(o, scene)), Plume.random(seed)));

test('CNN: 파이썬과 확률, 감시기의 거리와 켜짐이 같다(지도 16장)', () => {
  const rows = require('../ml/out/plume_check.json').rows; assert.equal(rows.length, 16);
  rows.forEach((r, i) => { const a = AI.readMap(wnet, r.map); a.p.forEach((v, k) => assert.ok(Math.abs(v - r.p[k]) <= 1e-4, `${i}번 ${W.ways[k]}: ${v} ≠ ${r.p[k]}`)); assert.ok(Math.abs(a.far - r.far) <= 1e-3 * Math.max(1, r.far), `${i}번 거리: ${a.far} ≠ ${r.far}`); assert.equal(a.on, r.on, i + '번 감시기'); });
  assert.ok(rows.some(r => r.on) && rows.some(r => !r.on));
});

test('센서 지도: 칸의 자리와 방향이 맞고, 잡음과 빠진 센서, 눈금이 설명과 같다', () => {
  const one = (toDeg, more = {}) => Plume.grid([{ Q: 1, u: 3, H: 50, cls: 'D', toDeg, x: 0, y: 0, ...more }]), at = (m, r, c) => m[r * 16 + c], sum = a => a.reduce((x, y) => x + y, 0), east = one(0), south = one(90);
  for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { assert.ok(Math.abs(at(east, r, c) - at(south, c, 15 - r)) < 1e-9); assert.ok(Math.abs(at(east, r, c) - at(east, 15 - r, c)) < 1e-9); if (c < 8) assert.equal(at(east, r, c), 0); } // 동풍의 반대쪽만 진하고, 90° 돌리면 지도도 90° 돈다
  // 한 칸의 값은 그 칸 안의 평균이다: 훨씬 촘촘하게 다시 잰 평균과 견준다
  let s = 0; for (let a = 0; a < 200; a++) for (let b = 0; b < 200; b++) s += Plume.conc({ Q: 1, u: 3, H: 50, cls: 'D' }, 1000 + (a + .5) * 1.25, (b + .5) * 1.25); assert.ok(Math.abs(at(east, 8, 12) / (s / 40000 / Plume.REF * 100) - 1) < .02);
  const moved = one(0, { x: 250, y: 500 }); assert.ok(Math.abs(at(moved, 10, 12) - at(east, 8, 11)) < 1e-9); const both = Plume.grid([{ Q: 1, u: 3, H: 50, cls: 'D', toDeg: 0, x: 0, y: 0 }, { Q: 1, u: 3, H: 50, cls: 'D', toDeg: 90, x: 0, y: 0 }]); assert.ok(both.every((v, i) => Math.abs(v - east[i] - south[i]) < 1e-9));
  assert.ok(Math.abs(Plume.peak({ Q: 1, u: 1, H: 50, cls: 'D' }, 5000).c / Plume.REF - 1) < 1e-12); // 화면의 상대 농도와 같은 기준
  const flat = Plume.sense(new Array(20000).fill(2), Plume.random(5)), on = flat.filter(v => v > 0), back = on.map(v => 10 ** (Math.log10(.05) + v * (Math.log10(100) - Math.log10(.05)))); assert.ok(Math.abs(1 - on.length / flat.length - .1) < .01); assert.ok(Math.min(...back) >= 1.6 - 1e-9 && Math.max(...back) <= 2.4 + 1e-9 && Math.min(...back) < 1.61 && Math.max(...back) > 2.39 && Math.abs(sum(back) / back.length - 2) < .02);
  assert.deepEqual(Plume.sense([0, .03, 1e6], () => .5), [0, 0, 1]); assert.deepEqual(Plume.sense([5, 5], Plume.random(1)), Plume.sense([5, 5], Plume.random(1)));
});

test('CNN: 풍향의 이름과 정답 방향이 맞는다(북서풍은 남동쪽으로)', () => {
  const to = from => W.ways[AI.toward({ from })]; assert.deepEqual([315, 0, 90, 180, 270, 45, 355, 20, 25].map(to), ['남동', '남', '서', '북', '동', '남서', '남', '남', '남서']);
  for (let from = 0; from < 360; from += 5) { const [s] = AI.sources({ from, u: 3, cls: 'D' }, W.scenes[0]), m = AI.outline(Array.from(Plume.grid([s]))), deg = (Math.atan2(m[3], m[2]) * 180 / Math.PI + 360) % 360, d = Math.abs(deg - (from + 90) % 360); assert.ok(Math.min(d, 360 - d) < 6, `${from}°: ${deg}`); } // 지도에서 연기가 놓인 쪽과도 맞는다
});

test('CNN의 성능: 웹에서 새로 만든 지도로 재어도 적어 둔 값과 비슷하고, 한 번에 50 ms가 안 걸린다', () => {
  const r = Plume.random(77), f = (a, b) => a + (b - a) * r(), m = wj.meta, N = 1500; let hit = 0, alarm = 0, n = 0, ms = 0;
  while (n < N) {
    const deg = 5 * Math.floor(r() * 72), map = Plume.sense(Plume.grid([{ Q: 1, u: f(1, 8), H: f(30, 100), cls: CLS[Math.floor(r() * 6)], toDeg: deg, x: f(-250, 250), y: f(-250, 250) }]), r); if (map.filter(v => v > 0).length < 3) continue;
    const t = performance.now(), a = AI.readMap(wnet, map); ms += performance.now() - t; n++; hit += a.k === Math.round(deg / 45) % 8; alarm += a.on; assert.ok(Math.abs(a.p.reduce((x, y) => x + y, 0) - 1) < 1e-12);
  }
  console.log(`새 지도 ${N}장: 정확도 ${(100 * hit / N).toFixed(1)}%, 감시기 ${(100 * alarm / N).toFixed(1)}%, 한 장 ${(ms / N).toFixed(2)} ms`);
  assert.ok(Math.abs(hit / N - m.test.acc) < .025); assert.ok(alarm / N < .03); assert.ok(ms / N < 50);
  assert.equal(m.test.side.reduce((a, b) => a + b, 0), m.test.n); assert.ok(Math.abs(m.test.side[0] / m.test.n - m.test.acc) < 1e-4); assert.equal(m.caught.near.wrong, m.test.n - m.test.side[0]); assert.deepEqual([m.train.n, m.valid.n, m.test.n], [5600, 1200, 1200]); assert.equal(m.train.stopped - m.train.best, 20);
});

test('CNN의 장면: 배운 조건은 맞히고, 거의 없음과 두 곳은 감시기가 켜진다(풍향 72 × 풍속 3 × 안정도 6)', () => {
  const rate = W.scenes.map(S => { let n = 0, on = 0, ok = 0; for (const cls of CLS) for (const u of [1, 3, 8]) for (let from = 0; from < 360; from += 5) { const o = { from, u, cls }, a = read(o, S, 1); n++; on += a.on; ok += a.k === AI.toward(o); } return { on: on / n, ok: ok / n }; });
  console.log('장면마다 감시기가 켜진 비율과 맞힌 비율', rate.map(r => `${(100 * r.on).toFixed(1)}%·${(100 * r.ok).toFixed(1)}%`).join(' / '));
  assert.ok(rate[0].on < .02 && rate[0].ok > .93); assert.ok(rate[1].on > .75 && rate[1].ok < .5); assert.equal(rate[2].on, 1); assert.ok(rate[3].on > .98);
  const first = W.scenes.map(S => read({ from: 315, u: 3, cls: 'D' }, S, 1)); assert.deepEqual(first.map(a => a.on), [false, true, true, true]); assert.equal(W.ways[first[0].k], '남동'); assert.ok(first[2].few && !first[0].few); // 화면을 처음 열었을 때의 바람
  assert.ok(first[0].steps.length === 10 && String(first[0].steps[2].shape) === '8,14,14' && String(first[0].steps[3].shape) === '8,7,7'); // 화면이 그리는 특징 지도의 크기
});

test('CNN의 글: 손잡이 계산, 이동 실험의 설명이 잰 값과 맞고, 방재요원 안내로 끝난다', () => {
  const m = wj.meta, k = NN.count(wnet), H = m.shift, js = file('js/ai.js'), all = JSON.stringify(W); assert.deepEqual([k.parts.map(p => p.n), k.total, m.flat.params], [[80, 1168, 520], 1768, 256 * 32 + 32 + 32 * 8 + 8]);
  for (const [, a, b] of W.knobs.rows) for (const t of [a, b]) { const [l, r] = t.split(' = '); assert.equal(Function('return ' + l.replace(/×/g, '*'))(), +r.replace(',', ''), t); } assert.equal(NN.count(NN.load({ input: [1, 28, 28], layers: [{ type: 'conv2d', in: 1, out: 32, k: 3, w: new Array(288).fill(0), b: new Array(32).fill(0) }] })).total, 320);
  assert.ok(H.flat[3] - H.cnn[3] > .05, '펴서 넣은 신경망이 덜 떨어졌다는 글'); assert.ok(H.cnn[0] - H.cnn[3] > H.flat[0] - H.flat[3]); assert.ok(Math.abs(m.once.shift[3] - H.flat[3]) < .03, '줄이기를 한 번만 하면 비슷하다는 글'); assert.ok(Math.min(H.cnnWide[3], H.flatWide[3]) > .8); assert.ok(m.seeds.cnn.every((v, i) => v < m.seeds.flat[i]) && m.seeds.cnnFar.every((v, i) => v < m.seeds.flatFar[i]), '씨앗을 바꿔도 같은 순서');
  assert.ok(m.caught.faint.caught === m.caught.faint.n && m.caught.two.caught / m.caught.two.n > .8); assert.equal(H.n[3], m.caught.far[3].n); assert.ok(Math.abs(1 - m.caught.far[3].wrong / H.n[3] - H.cnn[3]) < 1e-4);
  assert.equal(W.end, 'AI가 바람 방향을 짐작해도, 대피 방향과 시점은 지자체 방재요원의 안내를 따른다.'); for (const q of new Set(all.match(/\{[a-z0-9]+\}/g))) assert.ok(new RegExp(`\\b${q.slice(1, -1)}\\b ?[:,}]`).test(js), q); assert.doesNotMatch(all, /안전하다|위험하다/);
  for (const t of W.terms) assert.ok(terms[t].source || terms[t].text, t); for (const t of ['conv', 'pool']) assert.match(terms[t].source, /13주차/); assert.match(js, /AI\.wind[\s\S]*guard\('wG'\)/); assert.match(file('js/pages.js'), /AI\.wind\.html[\s\S]*AI\.wind\.run/);
});
test('퀴즈의 원자력과 AI 문제: 답과 해설의 숫자를 다시 계산해도 맞고, 강의 쪽수가 있다', () => {
  const Q = require('../data/quiz.json').quiz.filter(q => q.part), find = w => { const q = Q.find(x => x.q.includes(w)); assert.ok(q, w); return q; }, right = q => q.options[q.answer];
  for (const q of Q) { assert.match(q.why, /강의자료 \d+주차 \d+/, q.q); assert.equal(q.options.length, 3); }
  const vote = AI.trip(T, ['trip', 'trip', 'ok', 'ok']), one = AI.trip(T, ['trip', 'ok', 'ok', 'ok']); assert.ok(vote.stop && !one.stop);
  assert.equal(right(find('트립 신호')), `합이 ${vote.sum}이므로 정지한다`); assert.ok(find('트립 신호').no[0].includes(String(one.sum).replace('-', '−')));
  const sm = find('SGTR의 확률'), [a, b] = [...sm.q.matchAll(/(\d+)%/g)].map(m => +m[1]); assert.equal(right(sm), 100 - a - b + '%'); const p = look([-1, -.8, .8, .8, 0, 0]).p; assert.ok(Math.abs(p[0] + p[1] + p[2] - 1) < 1e-12);
  const far = at(1e6); assert.ok(find('11.6일').q.includes(AI.when(1e6)) && find('11.6일').q.includes(AI.when(1e4))); assert.ok(far.out && Math.abs(far.err) > 20 && !at(1e4).out); assert.match(right(find('11.6일')), /크게 틀릴 수 있는/);
  const first = NN.count(wnet).parts[0].n, c = find('돋보기 8장'); assert.equal(first, 80); assert.equal(right(c), `그대로 ${first}개다`); assert.ok(c.why.includes('8 × (9 + 1) = 80'));
  const move = wj.meta.shift; assert.ok(/위치 이동 실험에서는 CNN이 더 많이 틀렸다/.test(c.real) && move.cnn[3] < move.flat[3]);
  assert.match(right(find('증상 기반')), /안전 기능 6가지/); assert.match(right(find('증상 기반')), /무너지는 기능부터/); assert.equal(G.safety.list.length, 6);
});
test('용어 풀이: 7단계까지의 새 낱말이 모두 있고 강의 쪽수가 적혀 있다', () => {
  for (const [k, name] of [['perceptron', '퍼셉트론'], ['softmax', '소프트맥스'], ['loca', 'LOCA'], ['sgtr', 'SGTR'], ['extrapolation', '외삽'], ['conv', '합성곱'], ['pool', '풀링'], ['decayheat', '붕괴열'], ['delayed', '지발중성자'], ['tempco', '음의 온도 계수']]) { assert.ok(terms[k].name.includes(name), k); assert.match(terms[k].source, /강의자료 \d+주차/, k); }
});
