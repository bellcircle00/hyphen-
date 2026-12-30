/* plain.test.js — 화면의 글이 쉬운지 시험한다. 읽는 사람은 원자력을 모르는 중학생부터 일반 성인까지다.
   기본 화면의 글은 한 문장 50자까지, '~요'체, 식과 그리스 문자 없이 쓴다. 깊은 내용은 App.deep(더 자세히) 안에 접어 둔다. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), data = f => require('../data/' + f + '.json');
/* 접혀 있거나 화면에 글로 나오지 않는 자리. */
const HIDE = /^(_.*|deep|deepSource|more|source|factSource|leadSource|tipSource|url|id|check|checked|alt|eq)$/;
const FOLD = { doses: /^(risk)$/, learn: /^(concrete)$/, scenario: /^(radio|calls|wind|rerouted)$/, terms: /^$/, intro: /^$/, site: /^(labels)$/, quiz: /^(survey)$/, sources: /^(org|title|short|topic|year|lang)$/ };
/** 바로 보이는 글을 [자리, 문장]으로 모은다 */
function shown(name) {
  const out = [], see = (o, at) => { if (typeof o === 'string') { if (/[가-힣]/.test(o)) for (const q of o.replace(/([.!?]["'”’)]*)\s+/g, '$1\n').split('\n')) out.push([at, q]); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!HIDE.test(k) && !FOLD[name].test(k)) see(v, at + '.' + k); };
  see(data(name), name); return out;
}
const FILES = ['learn', 'terms', 'scenario', 'quiz', 'site', 'intro'];

test('기본 화면의 문장은 50자까지다', () => {
  let n = 0; for (const f of FILES) for (const [at, q] of shown(f)) { n++; assert.ok([...q].length <= 50, `${at}: ${[...q].length}자 ${q}`); } console.log('기본 화면의 글', n + '문장'); assert.ok(n > 400);
});
test("기본 화면의 문장은 '~요'로 끝난다", () => {
  for (const f of [...FILES, 'sources']) for (const [at, q] of shown(f)) if (!/myth\.list\.\d+\.wrong$/.test(at)) /* 오해는 사실과 헷갈리지 않게 따온 말로 적는다 */ assert.doesNotMatch(q, /[가-힣]다\.?$/, at);
  for (const f of ['pages', 'learn', 'game', 'hud', 'cards', 'share', 'app']) { const code = read(`js/${f}.js`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;}])\/\/ .*$/gm, '$1'); assert.doesNotMatch(code, /[가-힣]다\.[ <'`"\\]/, f); }
});
test('식과 그리스 문자는 접어 둔 곳에만 있다', () => {
  for (const f of FILES) for (const [at, q] of shown(f)) { assert.doesNotMatch(q.replace(/µ/g, ''), /[α-ωΑ-Ω∑√]/, at + ': ' + q); if (f !== 'terms') assert.doesNotMatch(q, /[가-힣\w] = |[⁰¹²³⁴-⁹₀-₉]/, at + ': ' + q); }
});
test('더 자세히: 앱 전체가 같은 접는 칸을 쓰고, 지운 것이 아니라 접어 둔 것이다', () => {
  assert.match(read('js/app.js'), /App\.deep = .*<span>더 자세히<\/span>/); for (const f of ['index.html', 'js/app.js']) assert.doesNotMatch(read(f), /수업 내용\)/, f); assert.match(read('js/learn.js'), /App\.deep\(/); assert.match(read('js/pages.js'), /App\.deep\(/);
  const learn = data('learn'), n = JSON.stringify(learn).match(/"deep":\[/g).length; assert.ok(n >= 12, n); for (const k of ['units', 'rate', 'decide', 'twoKinds', 'acute', 'shelter', 'power', 'guard']) assert.ok(learn[k].deep.length, k);
});
test('수업 내용은 따로 모은 화면이 아니라 시설 설명과 배우기에 쉬운 말로 녹아 있다', () => {
  for (const f of ['index.html', 'js/app.js', 'js/pages.js', 'js/learn.js']) assert.doesNotMatch(read(f), /#ai\b|aipage|원자력과 AI/, f);
  const G = Object.fromEntries(data('site').guide.map(g => [g.id, g.text])), L = data('learn'), hard = /신경망|퍼셉트론|가중치|외삽|합성곱|소프트맥스|2-out-of-4|LOCA|SGTR|지발중성자|다중성|독립성/;
  assert.match(G.containment, /제어봉/); assert.match(G.safety, /제어실.*센서 4개.*2개 이상/); assert.match(G.diesel, /멈춘 뒤에도 한동안 열/); assert.match(L.guard.stop.text, /2개 이상/); assert.match(L.guard.tmi, /계기/);
  for (const f of FILES) for (const [at, q] of shown(f)) assert.doesNotMatch(q, hard, at);
});
test('낱말 풀이: 화면에 나오는 전문용어마다 풀이가 있다', () => {
  const T = data('terms'), all = Object.entries(T).filter(([k]) => k[0] !== '_').map(([, t]) => t.name).join(' ');
  for (const w of ['선량률', '선량', '시버트', '베크렐', '그레이', '피폭', '오염', '외부피폭', '내부피폭', '차폐', '반가층', 'ALARA', 'LNT', '확률적 영향', '결정론적 영향', '자연방사선', '옥내대피', '오염검사', '제염', '대기안정도', '플룸', '격납건물', '증기발생기', '핵분열', '제어봉', '붕괴열', '트립', 'XR', '몬테카를로', 'INES', '비상계획구역']) assert.ok(all.includes(w), w);
  for (const f of ['learn', 'pages']) for (const m of read(`js/${f}.js`).matchAll(/terms\(\[([^\]]+)\]/g)) for (const k of m[1].match(/\w+/g)) assert.ok(T[k], k);
});
test('오해 vs 사실: 오해 한 줄 → 사실 두 줄 → 기관 자료 출처. 약품은 공식 문구 한 줄뿐이다', () => {
  const m = data('learn').myth.list, S = data('sources').list, js = read('js/learn.js'); assert.ok(m.length >= 4 && m.length <= 6); assert.match(data('learn').myth.lead, new RegExp({ 4: '네', 5: '다섯', 6: '여섯' }[m.length] + ' 가지'));
  for (const x of m) { assert.ok([...x.wrong].length <= 40, x.wrong); assert.equal((x.right || []).length, x.quote ? 0 : 2, x.id); assert.ok(x.source.length); for (const r of x.source) assert.ok(S.find(s => s.id === r).url, `${x.id}: ${r}`); assert.doesNotMatch(JSON.stringify(x), /안전하|위험하|안심/); }
  const med = m.filter(x => /약품/.test(JSON.stringify(x))); assert.equal(med.length, 1); assert.ok(med[0].quote); assert.match(js, /x\.quote \? \[App\.data\.actions\.notice\.medicine\] : x\.right/); assert.match(js, /class="wrong"[\s\S]*class="right"[\s\S]*src\(x\.source\)/);
});
test('여름학교의 생각: 만든 것과 아직 생각뿐인 것을 나누어 적고, 사고 등급과 비상 단계를 섞지 않는다', () => {
  const L = data('learn'), g = L.goggle, all = JSON.stringify([g, L.worker, L.zone, L.ines]); assert.match(g.note, /가상 값/); assert.match(g.note, /아직 만들지 않았어요/); assert.match(g.deep.join(' '), /몬테카를로.*게임은 이 방법 대신/); assert.match(g.hopeNote, /효과를 확인한 결과는 아니에요/); assert.equal(g.hope.length, 4); assert.match(g.case, /후지부치.*병원.*제안했어요/); assert.match(g.deep.join(' '), /원전 비상에서도 똑같다는 뜻은 아니에요/);
  for (const id of ['white', 'blue', 'red']) { const l = g.stages[id].list; assert.ok(l.some(x => x[1]) && l.some(x => !x[1]), id); assert.ok(L.worker.list[id].length === 2 && L.stage.when[id], id); } assert.match(g.steps[2].text, /\{m\}.*\{k\}/);
  assert.deepEqual(L.ines.list.map(r => r[0]), [7, 6, 5, 4, 3, 2, 1, 0]); for (const [v, kind] of L.ines.list) assert.equal(/사고/.test(kind), v >= 4); assert.match(L.ines.lead, /서로 다른 말/); assert.match(L.worker.note, /방사선비상계획/); assert.doesNotMatch(all, /안전한 길|안전 경로|안전하다|위험하다/);
});
