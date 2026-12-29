/* survey.test.js — 설문: 문항, 참여번호, 답이 채워진 구글 폼 주소, 예전 기록 읽기 */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Survey = require('../js/survey.js'), sv = require('../data/quiz.json').survey, learn = require('../data/learn.json'), read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
/** 폼을 이은 것처럼 꾸민 설정(가짜 번호) */
const wired = () => { const s = structuredClone(sv); for (const k of ['pre', 'post']) { delete s[k].as; s[k].url = 'https://docs.google.com/forms/d/e/TEST-form_' + k + '/viewform'; Survey.fields(s, k).forEach((f, i) => s[k].entry[f.id] = String(1000 + i)); } return s; };

test('문항: 사전·사후 공통은 5점 7개와 O/X 4개, 사전은 모두 14번만 고르면 끝난다', () => {
  assert.equal(sv.items.length, 7); assert.equal(sv.keys.length, 7); assert.ok(sv.ox.length >= 3 && sv.ox.length <= 4); assert.deepEqual(sv.low.map(i => sv.items[i]), ['방사선이라는 말을 들으면 불안하다.', '원자력은 전문가만 이해할 수 있는 어려운 분야다.']); assert.match(read('js/pages.js'), /'불안하다'와 '어려운 분야다'는 점수가 내려가는 쪽/);
  assert.ok(Survey.fields(sv, 'pre').length - 1 <= 14); assert.deepEqual(sv.pre.ask.map(f => f.id), ['age', 'major', 'device']); assert.deepEqual(sv.post.ask.map(f => f.id), ['easy', 'look', 'best', 'hard']);
  for (const o of sv.ox) { assert.match(o.answer, /^[OX]$/); assert.ok(learn.myth.list.find(m => m.id === o.myth), o.myth); } assert.equal(new Set(sv.ox.map(o => o.answer)).size, 2, '답이 한쪽으로만 몰리지 않는다'); assert.doesNotMatch(JSON.stringify(sv.ox), /약품/);
  for (const k of ['pre', 'post']) assert.deepEqual(Object.keys(sv[k].entry), Survey.fields(sv, k).map(f => f.id), k + '의 entry 칸');
});
test('익명: 이름·연락처·학번을 묻지 않고, 그만둘 수 있고, 통계로만 쓴다고 적는다', () => {
  const n = sv.notice.join(' '); assert.match(n, /이름, 연락처, 학번을 묻지 않는 익명/); assert.match(n, /언제든 그만둘 수 있어요/); assert.match(n, /동아리 보고서에 통계로만/); for (const f of ['js/app.js', 'js/pages.js']) assert.match(read(f), /Survey\.notice\(/);
  for (const k of ['pre', 'post']) for (const f of Survey.fields(sv, k)) assert.doesNotMatch(f.text, /이름|전화|이메일|학번|학교/);
});
test('참여번호: K7Q2-31 모양이고, 헷갈리는 글자가 없고, 거의 겹치지 않는다', () => {
  const L = Array.from({ length: 3000 }, () => Survey.code(n => Math.floor(Math.random() * n))); for (const c of L) assert.match(c, /^[A-HJKMNP-Z][2-9][A-HJKMNP-Z][2-9]-[2-9]{2}$/); assert.ok(new Set(L).size > 2985);
});
test('폼을 잇지 않으면 단추를 숨기고, 일부만 적어도 숨긴다', () => {
  for (const k of ['pre', 'post']) { const blank = !sv[k].url && Object.values(sv[k].entry).every(v => !v); assert.ok(blank || Survey.ready(sv, k), k + ': url과 entry는 모두 비우거나 모두 채운다'); }
  const s = wired(); assert.ok(Survey.ready(s, 'pre') && Survey.ready(s, 'post')); s.pre.entry.ox2 = ''; assert.ok(!Survey.ready(s, 'pre')); s.post.url = 'https://forms.gle/abc'; assert.ok(!Survey.ready(s, 'post')); s.post.url = 'https://example.com/forms/d/e/x/viewform'; assert.ok(!Survey.ready(s, 'post'));
});
test('채워진 주소: 칸마다 제 답이 들어가고, 한글과 특수 글자도 그대로이고, 빈 답은 빠진다', () => {
  const s = wired(), v = { q: [5, 2, 3, 4, 1, 2, 3], ox: ['O', 'O', 'X', 'X'], easy: 4, look: 5, best: '카드 & 그림 100%?', hard: '' }, u = new URL(Survey.link(s, 'post', Survey.flat('K7Q2-31', v))), at = id => u.searchParams.get('entry.' + s.post.entry[id]);
  assert.equal(u.origin + u.pathname, s.post.url); assert.equal(u.searchParams.get('usp'), 'pp_url'); assert.equal(at('code'), 'K7Q2-31'); assert.deepEqual(['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'].map(at), ['5', '2', '3', '4', '1', '2', '3']); assert.deepEqual(['ox1', 'ox2', 'ox3', 'ox4'].map(at), v.ox); assert.equal(at('easy'), '4'); assert.equal(at('best'), v.best); assert.equal(at('hard'), null);
  const p = { q: [1, 1, 1, 1, 1], ox: ['X', 'O', 'X', 'X'], age: '60대 이상', major: '아니요', device: '휴대폰' }; assert.match(decodeURIComponent(Survey.link(s, 'pre', Survey.flat('A2B3-45', p)).replace(/\+/g, ' ')), /=60대 이상&.*=아니요&.*=휴대폰$/);
});
test('폼의 보기 글자가 앱과 다르면(o, x) 폼의 글자로 바꿔 보낸다', () => {
  const s = wired(); s.pre.as = { O: 'o', X: 'x' }; const u = new URL(Survey.link(s, 'pre', Survey.flat('A2B3-45', { q: [1, 1, 1, 1, 1, 1, 1], ox: ['X', 'O', 'X', 'X'], age: '10대', major: '예', device: 'PC' }))), at = id => u.searchParams.get('entry.' + s.pre.entry[id]);
  assert.deepEqual(['ox1', 'ox2', 'ox3', 'ox4'].map(at), ['x', 'o', 'x', 'x']); assert.equal(at('device'), 'PC'); assert.equal(at('code'), 'A2B3-45');
});
test("도우미: '미리 채워진 링크'에서 칸 번호를 읽고, 차례가 다르거나 빠지면 알려 준다", () => {
  const s = wired(); for (const k of ['pre', 'post']) { const link = Survey.link(s, k, Survey.sample(s, k)); assert.deepEqual(Survey.parse(sv, k, ' ' + link + ' '), { url: s[k].url, entry: s[k].entry }); assert.throws(() => Survey.parse(sv, k, link.replace(/&entry\.1003=[^&]*/, '')), /개를 모두 채운 뒤/); assert.throws(() => Survey.parse(sv, k, link.replace('entry.1001=1', 'entry.1001=2')), /2번째 문항/); }
  assert.throws(() => Survey.parse(sv, 'pre', 'https://forms.gle/abc'), /미리 채워진 링크/); assert.throws(() => Survey.parse(sv, 'pre', '안녕'), /링크가 아니에요/); assert.throws(() => Survey.parse(sv, 'pre', 'https://docs.google.com/forms/d/e/abc/viewform?usp=header'), /응답용 주소예요/);
});
test('예전 기록도 읽고(O/X가 없던 때, 5문항만 묻던 때), O/X 맞힌 수를 센다', () => {
  const five = { q: [1, 2, 3, 4, 5], ox: ['X', 'O', 'X', 'X'] }, seven = { q: [1, 2, 3, 4, 5, 3, 2], ox: [] }; assert.deepEqual(Survey.both(sv, five, seven), [0, 1, 2, 3, 4]); assert.deepEqual(Survey.both(sv, seven, seven), [0, 1, 2, 3, 4, 5, 6]);
  const s = wired(); assert.ok(!Survey.link(s, 'pre', Survey.flat('A2B3-45', five)).includes('entry.' + s.pre.entry.q6)); const T = Survey.table(sv, [{ code: 'A2B3-45', pre: five, post: null, stars: [null, null, null] }]); assert.equal(T[1][T[0].indexOf('전_원자력의 낯섦')], '');
  assert.deepEqual(Survey.fix([1, 2, 3, 4, 5, 3, 2]), { q: [1, 2, 3, 4, 5, 3, 2], ox: [] }); assert.equal(Survey.fix(null), null); const v = { q: [1], ox: ['X', 'O', 'X', 'X'] }; assert.equal(Survey.fix(v), v);
  assert.equal(Survey.right(sv, v), 4); assert.equal(Survey.right(sv, { q: [], ox: ['O', 'O', 'X', 'O'] }), 2); assert.equal(Survey.right(sv, { q: [], ox: [] }), null);
});
test('엑셀용 표: 칸 이름과 값의 수가 맞고, 전후가 한 줄에 있다', () => {
  const T = Survey.table(sv, [{ code: 'K7Q2-31', pre: { q: [5, 2, 3, 4, 1], ox: ['O', 'O', 'X', 'X'], age: '20대', major: '예', device: 'PC' }, post: { q: [3, 4, 4, 5, 2], ox: ['X', 'O', 'X', 'X'], easy: 4, look: 5, best: '', hard: '' }, quiz: 7, quizOf: 8, phone: 5, stars: [3, null, 2] }, { pre: { q: [1, 1, 1, 1, 1], ox: [] }, post: null, quiz: null, phone: null, stars: [null, null, null] }]);
  assert.equal(new Set(T.map(r => r.length)).size, 1); assert.equal(new Set(T[0]).size, T[0].length); const at = (r, h) => T[r][T[0].indexOf(h)]; assert.equal(at(1, '참여번호'), 'K7Q2-31'); assert.equal(at(1, '전_불안감'), 5); assert.equal(at(1, '후_불안감'), 3); assert.equal(at(1, '전_OX1'), 'O'); assert.equal(at(1, '후_OX1'), 'X'); assert.equal(at(1, '청색 별'), ''); assert.equal(at(2, '참여번호'), '번호없음-2'); assert.equal(at(2, '후_불안감'), '');
});
test('화면: 답은 보내기 전에 저장하고, 정답은 마친 뒤에만 보이고, 보내기는 진짜 링크다', () => {
  const app = read('js/app.js'), js = read('js/survey.js'), pages = read('js/pages.js'); assert.match(app, /App\.state\.pre = v; App\.state\.asked = true; App\.save\(\); const send = Survey\.send/); assert.match(js, /target="_blank" rel="noopener" href="\$\{App\.esc\(Survey\.link/); assert.match(pages, /정답은 마친 뒤 설문까지 답하면/); assert.match(js, /어디로도|toHere/); assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|sendBeacon/);
});
