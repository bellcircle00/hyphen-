/* sources.test.js — 출처를 시험한다. 출처는 모두 data/sources.json에 있고, 다른 파일은 id로만 가리킨다. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), data = f => require('../data/' + f + '.json'), S = data('sources'), byId = new Map(S.list.map(s => [s.id, s]));
const FILES = ['learn', 'actions', 'doses', 'scenario', 'site', 'terms', 'aipage', 'intro', 'levels'];
/** 데이터에 적힌 출처를 [파일의 자리, 출처들]로 모은다. learned는 [글, 출처들]의 모양이다 */
const refs = [];
for (const f of FILES) (function see(o, at) { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) if (/^(source|\w+Source)$/.test(k)) refs.push([at + '.' + k, [].concat(v)]); else if (k === 'learned') v.forEach(([t, r]) => refs.push([at + '.learned ' + t, r])); else see(v, at + '.' + k); })(data(f), f);
/** 코드에 직접 적힌 출처 */
for (const f of ['app', 'learn', 'pages', 'game', 'hud', 'intro']) for (const m of read(`js/${f}.js`).matchAll(/App\.cites\((\[[^\]]*'\]|'[^']+')\)|App\.cites\(c\.items .*?concat\(('[^)]*')\)/g)) refs.push(['js/' + f, [...(m[1] || m[2]).matchAll(/'([^']+)'/g)].map(x => x[1])]);

test('목록: id가 겹치지 않고, 기관 자료마다 이름·주소·확인한 날짜·확인한 내용이 있다', () => {
  assert.equal(byId.size, S.list.length); assert.deepEqual(Object.keys(S.groups), ['kr', 'intl', 'abroad', 'class']);
  for (const s of S.list) { assert.ok(s.group in S.groups && s.org && s.short && s.title, s.id); if (s.group === 'class') { assert.ok(!s.url); continue; } assert.match(s.url, /^https:\/\//, s.id); assert.ok(s.note && s.topic, s.id); assert.match(s.checked, /^\d{4}-\d\d-\d\d$/, s.id); }
  assert.equal(new Set(S.list.filter(s => s.url).map(s => s.title + s.org)).size, S.list.filter(s => s.url).length); console.log('기관 자료', S.list.filter(s => s.url).length + '개, 출처를 단 곳', refs.length + '곳');
});
test('참조: 적힌 출처는 모두 목록에 있고, 목록의 자료는 모두 쓰인다', () => {
  const used = new Set(); assert.ok(refs.length > 80, refs.length);
  for (const [at, list] of refs) { assert.ok(list.length, at); for (const r of list) { const [id, page] = r.split(':'), s = byId.get(id); assert.ok(s, `${at}: ${r}`); used.add(id); assert.equal(!!page, s.group === 'class', `${at}: 강의자료에만 쪽수를 적는다 ${r}`); } }
  assert.deepEqual(S.list.map(s => s.id).filter(id => !used.has(id)), [], '쓰이지 않는 자료');
});
test('주 출처: 일반 사실은 기관 자료를 앞에 쓰고, 수업자료만 쓰는 곳은 정해져 있다', () => {
  const only = []; for (const [at, list] of refs) { const g = list.map(r => byId.get(r.split(':')[0]).group === 'class'); assert.ok(g.every((x, i) => !i || x || !g[i - 1]), at + ': 수업자료는 끝에 적는다'); if (g.every(Boolean)) only.push(at); }
  console.log('수업자료만 쓰는 곳', only.join(' ')); for (const at of only) assert.match(at, /^(aipage\.(leadSource|plume\.source|lead)|doses\.items\.\d+\.source|terms\.(network|perceptron|weight|extrapolation|softmax|conv|pool|delayed|tempco)\.source)/, at); assert.equal(only.filter(a => a.startsWith('doses')).length, 2);
});
test("'확인 필요' 목록이 있고, 출처 모음 화면이 그대로 보여 준다", () => {
  assert.ok(S.need.length >= 5); for (const [what, why] of S.need) assert.ok(what && why); const all = JSON.stringify(S.need); for (const w of ['바나나', '복부 CT', '비']) assert.ok(all.includes(w), w);
  const pages = read('js/pages.js'); assert.match(pages, /Pages\.sources = /); assert.match(pages, /S\.need\.map/); assert.match(read('js/app.js'), /PAGES = \[[^\]]*'sources'/); assert.match(read('index.html'), /href="#sources"/);
});
test('보고서용 출처 표(docs/report-materials/sources.md)가 목록과 같다', async () => {
  const { sourcesText } = await import('../docs/report-materials/make-sources.mjs'); assert.equal(read('docs/report-materials/sources.md'), sourcesText(), 'node docs/report-materials/make-sources.mjs를 다시 돌린다');
});
