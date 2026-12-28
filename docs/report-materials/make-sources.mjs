// 출처 표 만들기: node docs/report-materials/make-sources.mjs
// data/sources.json을 읽어 sources.md를 만든다. sources.md는 손으로 고치지 않고, JSON을 고친 뒤 이것을 다시 돌린다.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const S = JSON.parse(readFileSync(new URL('../../data/sources.json', import.meta.url), 'utf8'));
const cell = t => String(t || '-').replace(/\|/g, '/').replace(/\s+/g, ' ');

/** 출처 표의 글. 시험(tests/sources.test.js)도 이 함수로 파일이 최신인지 본다 */
export function sourcesText() {
  const orgs = new Set(S.list.filter(s => s.url).map(s => s.org)), out = [
    '# 출처 표', '',
    '`data/sources.json`에서 자동으로 만든 표다. 고칠 때는 JSON을 고치고 `node docs/report-materials/make-sources.mjs`를 돌린다.', '',
    `- 기관 자료 ${S.list.filter(s => s.url).length}개(기관과 기관의 부서 ${orgs.size}곳), 수업자료 ${S.list.filter(s => !s.url).length}개`,
    '- 웹 자료는 확인한 날에 원문을 직접 열어 화면의 글과 숫자를 대조했다.',
    '- 같은 내용의 쉬운 화면은 앱의 "출처 모음"(#sources)이다.'];
  let n = 0;
  for (const [g, name] of Object.entries(S.groups)) {
    const list = S.list.filter(s => s.group === g);
    out.push('', `## ${name} (${list.length}개)`, '', '| 번호 | 기관 | 자료 | 연도 | 어디에 썼나 | 확인한 날 |', '|---|---|---|---|---|---|');
    for (const s of list) out.push(`| ${++n} | ${cell(s.org)} | ${s.url ? `[${cell(s.title)}](${s.url})` : cell(s.title)} | ${cell(s.year)} | ${s.topic ? `**${cell(s.topic)}** ` : ''}${cell(s.note)} | ${cell(s.checked)} |`);
  }
  out.push('', `## 확인 필요 (${S.need.length}개)`, '', '원문을 확인하지 못해 화면에도 "확인 필요"로 적은 것이다. 보고서에 쓰려면 먼저 원문을 찾는다.', '', '| 무엇 | 까닭 |', '|---|---|');
  for (const [what, why] of S.need) out.push(`| ${cell(what)} | ${cell(why)} |`);
  return out.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { writeFileSync(new URL('sources.md', import.meta.url), sourcesText()); console.log('sources.md를 만들었다'); }
