/* survey.js — 시작 전·마친 뒤 설문. 답을 받고, 참여번호와 함께 구글 폼 주소에 미리 채워 준다. 서버가 없으므로 보내는 것은 참여자가 새 창에서 '제출'을 눌러야 끝난다.
   문항과 폼 설정은 data/quiz.json의 survey에 있다. 폼 만드는 방법은 docs/survey-setup.md */
(function () {
  'use strict';
  const LETTER = 'ABCDEFGHJKMNPQRSTUVWXYZ', DIGIT = '23456789'; // 헷갈리는 글자(0과 O, 1과 I와 L)는 쓰지 않는다
  const Survey = {
    /** 무작위 익명 참여번호. 예: K7Q2-31. 이름이나 기기 정보로 만들지 않으므로 누구인지 알 수 없다 */
    code(rand) {
      const r = rand || (n => crypto.getRandomValues(new Uint32Array(1))[0] % n), pick = s => s[r(s.length)];
      return pick(LETTER) + pick(DIGIT) + pick(LETTER) + pick(DIGIT) + '-' + pick(DIGIT) + pick(DIGIT);
    },
    /** 폼에 들어가는 칸을 차례대로: 참여번호, 5점 문항, O/X 문항, 전이나 후에만 묻는 것 */
    fields(sv, kind) {
      return [{ id: 'code', text: '참여번호', type: 'text' }, ...sv.items.map((text, i) => ({ id: 'q' + (i + 1), text, type: 'scale' })), ...sv.ox.map((o, i) => ({ id: 'ox' + (i + 1), text: o.text, type: 'pick', options: ['O', 'X'] })), ...sv[kind].ask];
    },
    /** 폼 주소와 칸 번호가 모두 적혀 있을 때만 '응답 보내기'를 보인다 */
    ready(sv, kind) { const c = sv[kind]; return /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/.test(c.url) && Survey.fields(sv, kind).every(f => /^\d+$/.test(c.entry[f.id] || '')); },
    /** 답이 미리 채워진 폼 주소. 빈 답은 넣지 않는다. 보기는 폼에 적힌 글자(as)로 바꿔 보낸다 */
    link(sv, kind, answers) {
      const c = sv[kind], q = new URLSearchParams({ usp: 'pp_url' }); for (const f of Survey.fields(sv, kind)) { const v = answers[f.id]; if (v !== undefined && v !== null && v !== '') q.set('entry.' + c.entry[f.id], f.type === 'pick' && c.as && c.as[v] || v); }
      return c.url + '?' + q;
    },
    /** 저장한 답 { q, ox, 나머지 }을 폼의 칸 이름으로 펼친다 */
    flat(code, v) { const o = { code }; v.q.forEach((x, i) => o['q' + (i + 1)] = x); v.ox.forEach((x, i) => o['ox' + (i + 1)] = x); for (const [k, x] of Object.entries(v)) if (k !== 'q' && k !== 'ox') o[k] = x; return o; },
    /** O/X가 없던 때의 기록(점수 7개의 목록)을 지금 모양으로 바꾼다. 5문항만 묻던 때의 기록은 뒤의 두 점수가 비어 있다 */
    fix(v) { return Array.isArray(v) ? { q: v.slice(), ox: [] } : v; },
    /** 전후에 모두 답한 5점 문항의 자리 */
    both(sv, a, b) { return sv.items.map((_, i) => i).filter(i => a.q[i] && b.q[i]); },
    /** 맞힌 O/X 수. 예전 기록처럼 O/X가 없으면 null */
    right(sv, v) { return v && v.ox.length ? sv.ox.filter((o, i) => v.ox[i] === o.answer).length : null; },

    /** 이 기기에 모인 응답을 표로 바꾼다(엑셀용 파일). 첫 줄은 칸 이름이고, analysis/survey_analysis.py도 이 이름으로 읽는다 */
    table(sv, log) {
      const name = f => /^q\d/.test(f.id) ? sv.keys[f.id[1] - 1] : /^ox\d/.test(f.id) ? 'OX' + f.id[2] : f.text, cols = [['pre', '전_'], ['post', '후_']].flatMap(([k, t]) => Survey.fields(sv, k).slice(1).map(f => [t + name(f), k, f.id])), cell = v => v === null || v === undefined ? '' : v;
      return [['참여번호', ...cols.map(c => c[0]), '퀴즈', '퀴즈 문항 수', '전화 연습', '백색 별', '청색 별', '적색 별'], ...log.map((r, n) => { const F = { pre: r.pre ? Survey.flat('', r.pre) : {}, post: r.post ? Survey.flat('', r.post) : {} }; return [r.code || '번호없음-' + (n + 1), ...cols.map(([, k, id]) => cell(F[k][id])), cell(r.quiz), cell(r.quiz) === '' ? '' : r.quizOf || 8, cell(r.phone), ...r.stars.map(cell)]; })];
    },

    /* ── 폼을 이을 때만 쓰는 것(docs/survey-link.html) ── */
    /** '미리 채워진 링크'를 만들 때 넣을 답. 칸마다 되도록 다른 답을 넣어 차례가 맞는지 확인한다 */
    sample(sv, kind) { let n = 0, m = 0; return Object.fromEntries(Survey.fields(sv, kind).map(f => [f.id, f.id === 'code' ? 'TEST-00' : f.type === 'scale' ? String(n++ % 5 + 1) : f.type === 'pick' ? f.options[f.id.startsWith('ox') ? [0, 1, 1, 0][m++ % 4] : f.options.length - 1] : f.id])); },
    /** 미리 채워진 링크에서 폼 주소와 칸 번호를 읽는다. 답의 차례가 다르면 까닭을 적어 던진다 */
    parse(sv, kind, text) {
      let u; try { u = new URL(text.trim()); } catch (e) { throw new Error('링크가 아니에요. https://로 시작하는 주소를 통째로 붙여 넣어 주세요.'); }
      if (u.hostname !== 'docs.google.com' || !/^\/forms\/d\/e\/[\w-]+\/viewform$/.test(u.pathname)) throw new Error("구글 폼의 '미리 채워진 링크'가 아니에요. 주소가 docs.google.com/forms/d/e/…/viewform 이어야 해요.");
      const got = [...u.searchParams].filter(([k]) => /^entry\.\d+$/.test(k)), F = Survey.fields(sv, kind), want = Survey.sample(sv, kind);
      if (!got.length) throw new Error("답이 들어 있지 않은 응답용 주소예요. 폼 편집 화면의 ⋮ 메뉴에서 '미리 채워진 링크 가져오기'를 눌러 만든 주소가 필요해요.");
      if (got.length !== F.length) throw new Error(`답이 채워진 문항이 ${got.length}개예요. ${F.length}개를 모두 채운 뒤 링크를 다시 만들어 주세요.`);
      F.forEach((f, i) => { if (got[i][1] !== want[f.id]) throw new Error(`${i + 1}번째 문항(${f.text})의 답이 '${got[i][1]}'이에요. '${want[f.id]}'(으)로 채웠는지, 문항의 차례가 같은지 확인해 주세요.`); });
      return { url: u.origin + u.pathname, entry: Object.fromEntries(F.map((f, i) => [f.id, got[i][0].slice(6)])) };
    },

    /* ── 화면 ── */
    /** 문항을 그린다. kind는 pre나 post */
    form(sv, kind) {
      const esc = App.esc, F = Survey.fields(sv, kind).slice(1), radio = (f, list, wide) => `<fieldset><legend>${F.indexOf(f) + 1}. ${esc(f.text)}</legend><div class="pts${wide ? ' free' : ''}" style="--n:${list.length}">${list.map(([v, t]) => `<label><input type="radio" name="${kind}-${f.id}" value="${esc(v)}"${f.id === 'device' && v === Survey.device() ? ' checked' : ''}>${esc(t)}</label>`).join('')}</div></fieldset>`;
      const draw = f => f.type === 'scale' ? radio(f, sv.scale.map((t, i) => [String(i + 1), t])) : f.type === 'pick' ? radio(f, f.options.map(t => [t, t]), true) : `<label class="write"><span>${F.indexOf(f) + 1}. ${esc(f.text)} <small>안 써도 돼요</small></span><textarea name="${kind}-${f.id}" rows="2" maxlength="200"></textarea></label>`;
      const part = (title, text, list) => list.length ? `<h3 class="sm">${esc(title)}</h3><p class="sub">${esc(text)}</p><div class="likert">${list.map(draw).join('')}</div>` : '', is = re => F.filter(f => re.test(f.id));
      return `<div id="sv-${kind}">${part('지금 드는 생각', '정답은 없어요. 그대로 골라 주세요.', is(/^q\d/))}${part('맞으면 O, 틀리면 X', '잘 모르면 짐작한 쪽을 골라 주세요.', is(/^ox\d/))}${part(sv[kind].title, sv[kind].text, F.filter(f => !/^(q|ox)\d/.test(f.id)))}</div>`;
    },
    /** 화면의 답을 읽는다. 고르지 않은 문항이 있으면 그 자리로 옮기고 null */
    read(sv, kind) {
      const v = { q: [], ox: [] };
      for (const f of Survey.fields(sv, kind).slice(1)) {
        const name = `[name="${kind}-${f.id}"]`, e = document.querySelector(f.type === 'text' ? name : name + ':checked');
        if (f.type !== 'text' && !e) { const x = document.querySelector(name).closest('fieldset'); x.scrollIntoView({ block: 'center' }); x.classList.add('miss'); x.onchange = () => x.classList.remove('miss'); return null; }
        const a = f.type === 'scale' ? +e.value : e.value.trim(); if (/^q\d/.test(f.id)) v.q.push(a); else if (/^ox\d/.test(f.id)) v.ox.push(a); else v[f.id] = a;
      }
      return v;
    },
    device: () => matchMedia('(pointer: coarse)').matches ? '휴대폰' : 'PC',
    /** 익명 안내. 폼이 이어져 있지 않으면 답이 이 기기에만 남는다고 적는다 */
    notice(sv, kind) { return `<ul class="facts">${sv.notice.concat(Survey.ready(sv, kind) ? sv.toForm : sv.toHere).map(t => `<li>${App.esc(t)}</li>`).join('')}</ul>`; },
    /** '응답 보내기' 단추. 폼이 이어져 있고 답이 있을 때만 나온다. 진짜 링크라서 새 창이 막히지 않는다 */
    send(sv, kind) {
      const st = App.state, v = st[kind]; if (!v || !v.ox.length || !Survey.ready(sv, kind)) return '';
      return `<div class="send"><p>${App.esc(sv.how)}</p><p>참여번호 <b>${App.esc(st.code)}</b></p><a class="${st.sent[kind] ? 'pill' : 'main'}" data-send="${kind}" target="_blank" rel="noopener" href="${App.esc(Survey.link(sv, kind, Survey.flat(st.code, v)))}">${st.sent[kind] ? '다시 열기' : '응답 보내기'}</a><p class="sub" role="status">${st.sent[kind] ? App.esc(sv.sent) : ''}</p></div>`;
    },
    /** 보내기 단추를 누르면 눌렀다고 적어 둔다. 제출했는지는 알 수 없으므로 '다시 열기'를 남긴다 */
    listen() { document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('[data-send]'); if (!a) return; App.state.sent[a.dataset.send] = true; App.save(); a.className = 'pill'; a.textContent = '다시 열기'; a.nextElementSibling.textContent = App.data.quiz.survey.sent; }); }
  };
  if (typeof module !== 'undefined') module.exports = Survey; else window.Survey = Survey;
})();
