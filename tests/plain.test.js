/* plain.test.js — 화면의 글이 쉬운지 시험한다. 읽는 사람은 원자력을 모르는 중학생부터 일반 성인까지다.
   기본 화면의 글은 한 문장 50자까지, '~요'체, 식과 그리스 문자 없이 쓴다. 깊은 내용은 App.deep(더 자세히) 안에 접어 둔다. */
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), data = f => require('../data/' + f + '.json');
/* 접혀 있거나 화면에 글로 나오지 않는 자리. aipage의 이름들은 js/ai.js가 deep() 안에 넣는 것이다 */
const HIDE = /^(_.*|deep|deepSource|more|source|factSource|leadSource|tipSource|url|id|check|checked|alt|eq)$/;
const FOLD = { aipage: /^(how|table|shift|knobs|safety|talk|why|compare|spread|score|formula|names|signals|constants)$/, doses: /^(risk)$/, learn: /^(concrete)$/, scenario: /^(radio|calls|wind|rerouted)$/, terms: /^$/, intro: /^$/, site: /^(labels)$/, quiz: /^(survey)$/, sources: /^(org|title|short|topic|year|lang)$/ };
/** 바로 보이는 글을 [자리, 문장]으로 모은다 */
function shown(name) {
  const out = [], see = (o, at) => { if (typeof o === 'string') { if (/[가-힣]/.test(o)) for (const q of o.replace(/([.!?]["'”’)]*)\s+/g, '$1\n').split('\n')) out.push([at, q]); } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (!HIDE.test(k) && !FOLD[name].test(k) && !(o.part || o.ai)) see(v, at + '.' + k); };
  see(data(name), name); return out;
}
const FILES = ['learn', 'aipage', 'terms', 'scenario', 'quiz', 'site', 'intro'];
/** 지시서에 적힌 문장 그대로 쓰는 것 */
const GIVEN = ['원전은 센서 하나가 잘못 울려도 멈추지 않고, 진짜 이상은 놓치지 않도록 여러 겹으로 확인해요.'];

test('기본 화면의 문장은 50자까지다', () => {
  let n = 0; for (const f of FILES) for (const [at, q] of shown(f)) { n++; if (!GIVEN.includes(q)) assert.ok([...q].length <= 50, `${at}: ${[...q].length}자 ${q}`); } console.log('기본 화면의 글', n + '문장'); assert.ok(n > 500);
});
test("기본 화면의 문장은 '~요'로 끝난다", () => {
  for (const f of [...FILES, 'sources']) for (const [at, q] of shown(f)) if (!/myth\.list\.\d+\.wrong$/.test(at)) /* 오해는 사실과 헷갈리지 않게 따온 말로 적는다 */ assert.doesNotMatch(q, /[가-힣]다\.?$/, at);
  for (const f of ['pages', 'learn', 'ai', 'game', 'hud', 'cards', 'share', 'app']) { const code = read(`js/${f}.js`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;}])\/\/ .*$/gm, '$1'); assert.doesNotMatch(code, /[가-힣]다\.[ <'`"\\]/, f); }
});
test('식과 그리스 문자는 접어 둔 곳에만 있다', () => {
  for (const f of FILES) for (const [at, q] of shown(f)) { assert.doesNotMatch(q.replace(/µ/g, ''), /[α-ωΑ-Ω∑√]/, at + ': ' + q); if (f !== 'terms') assert.doesNotMatch(q, /[가-힣\w] = |[⁰¹²³⁴-⁹₀-₉]/, at + ': ' + q); }
});
test('더 자세히: 앱 전체가 같은 접는 칸을 쓰고, 지운 것이 아니라 접어 둔 것이다', () => {
  assert.match(read('js/app.js'), /App\.deep = .*더 자세히 <small>\(원자력공학과 수업 내용\)/); assert.match(read('js/learn.js'), /App\.deep\(/); assert.match(read('js/pages.js'), /App\.deep\(/);
  const learn = data('learn'), n = JSON.stringify(learn).match(/"deep":\[/g).length; assert.ok(n >= 12, n); for (const k of ['units', 'rate', 'decide', 'twoKinds', 'acute', 'shelter', 'power', 'guard']) assert.ok(learn[k].deep.length, k);
  const P = data('aipage'); for (const k of ['trip', 'decay', 'diag', 'plume', 'reactor']) { assert.ok(P[k].deep.length, k); assert.match(P[k].source.join(), /class-ai:\d+주차/, k); }
});
test("'더 알아보기: 원자력과 AI'는 메뉴의 끝에 있고, 퀴즈와 바람 화면에 섞이지 않는다", () => {
  const html = read('index.html'), nav = html.match(/<nav>(.*?)<\/nav>/)[1], go = html.match(/<div class="go">(.*?)<\/div>/)[1];
  for (const t of [nav, go]) assert.match(t, /<a[^>]*href="#ai">더 알아보기: 원자력과 AI<\/a>$/); assert.match(read('js/pages.js'), /quiz\.filter\(q => !q\.part\)/); assert.match(data('aipage').skip, /꼭 필요하지는 않아요/);
});
test('#ai의 절마다 첫 줄은 일반인용 결론이다', () => {
  const P = data('aipage'), js = read('js/ai.js'); assert.match(js, /head = d => `<h2>\$\{esc\(d\.title\)\}<\/h2><p class="first">\$\{esc\(d\.first\)\}/);
  assert.equal(P.trip.first, GIVEN[0]); assert.equal(P.decay.first, '원자로를 꺼도 한동안 열이 나서 계속 식혀야 해요.'); assert.equal(P.diag.first, 'AI도 처음 보는 상황에서는 그럴듯하게 틀려요. 그래서 사람과 정해진 절차가 최종 판단을 해요.'); assert.equal(P.plume.first, '선량 지도의 모양을 보고 바람 방향을 짐작할 수 있지만, 대피는 공식 안내를 따라요.'); assert.match(P.reactor.first, /운전원/);
});
test('낱말 풀이: 화면에 나오는 전문용어마다 풀이가 있다', () => {
  const T = data('terms'), all = Object.entries(T).filter(([k]) => k[0] !== '_').map(([, t]) => t.name).join(' ');
  for (const w of ['선량률', '선량', '시버트', '베크렐', '그레이', '피폭', '오염', '외부피폭', '내부피폭', '차폐', '반가층', 'ALARA', 'LNT', '확률적 영향', '결정론적 영향', '자연방사선', '옥내대피', '오염검사', '제염', '대기안정도', '플룸', '격납건물', '증기발생기', '핵분열', '제어봉', '붕괴열', '신경망', '트립', '보호계통', '퍼셉트론', '가중치', '편향', '외삽', 'LOCA', 'SGTR', '소프트맥스', '합성곱', '풀링', '지발중성자', '온도 계수']) assert.ok(all.includes(w), w);
  for (const f of ['learn', 'pages', 'ai']) for (const m of read(`js/${f}.js`).matchAll(/terms\(\[([^\]]+)\]/g)) for (const k of m[1].match(/\w+/g)) assert.ok(T[k], k); for (const P of Object.values(data('aipage'))) for (const k of (P && P.terms) || []) assert.ok(T[k], k);
});
test('오해 vs 사실: 오해 한 줄 → 사실 두 줄 → 기관 자료 출처. 약품은 공식 문구 한 줄뿐이다', () => {
  const m = data('learn').myth.list, S = data('sources').list, js = read('js/learn.js'); assert.ok(m.length >= 4 && m.length <= 6); assert.match(data('learn').myth.lead, new RegExp({ 4: '네', 5: '다섯', 6: '여섯' }[m.length] + ' 가지'));
  for (const x of m) { assert.ok([...x.wrong].length <= 40, x.wrong); assert.equal((x.right || []).length, x.quote ? 0 : 2, x.id); assert.ok(x.source.length); for (const r of x.source) assert.ok(S.find(s => s.id === r).url, `${x.id}: ${r}`); assert.doesNotMatch(JSON.stringify(x), /안전하|위험하|안심/); }
  const med = m.filter(x => /약품/.test(JSON.stringify(x))); assert.equal(med.length, 1); assert.ok(med[0].quote); assert.match(js, /x\.quote \? \[App\.data\.actions\.notice\.medicine\] : x\.right/); assert.match(js, /class="wrong"[\s\S]*class="right"[\s\S]*src\(x\.source\)/);
});
