/* cards.js — 가족의 전화(선택지) 카드. 훈련 마지막의 전화와 '전화 연습' 화면이 함께 쓴다.
   대사와 선택지는 data/scenario.json, 답을 고른 뒤 나오는 행동요령은 data/actions.json의 문구다. */
(function () {
  'use strict';
  const esc = s => App.esc(s), Cards = window.Cards = {};
  /** 모든 단계의 카드를 한 줄로 모은다: [{ stage: 'white', name: '백색비상', card }]. '전화 연습'에만 나오는 extra는 after번째 훈련 카드 뒤에 끼워 넣는다 */
  Cards.all = () => Object.entries(App.data.scenario.stages).flatMap(([stage, c]) => (c.cards || []).flatMap((card, i) => [card, ...(c.extra || []).filter(e => e.after === i + 1)]).map(card => ({ stage, name: c.name, card })));
  /** box 안에 카드 한 장을 그린다. o.answered(맞음)는 답을 골랐을 때, o.done()은 다음 버튼을 눌렀을 때 부른다 */
  Cards.show = function (box, c, o) {
    box.innerHTML = `<div class="call">${icon('phone')}<div><b>${esc(c.from)}</b><p>${esc(c.say)}</p></div></div><div class="opts">${c.options.map((x, i) => `<button data-i="${i}">${esc(x.text)}</button>`).join('')}</div><div class="after"></div>`;
    const bs = [...box.querySelectorAll('.opts button')]; bs.forEach((b, i) => b.onclick = () => {
      const x = c.options[i], k = c.options.findIndex(q => q.ok); o.answered(!!x.ok);
      bs.forEach((q, j) => { q.disabled = true; if (j === k) { q.className = 'ok'; q.insertAdjacentHTML('afterbegin', icon('check')); } else if (j === i) { q.className = 'no'; q.insertAdjacentHTML('afterbegin', icon('close')); } });
      const w = box.querySelector('.after'); w.innerHTML = `<div class="why"><b>${x.ok ? '행동요령에 맞는 답이에요.' : '행동요령과 달라요.'}</b> ${esc(x.why)}${x.ok ? '' : `<p><b>맞는 답: ${esc(c.options[k].text)}</b><br>${esc(c.options[k].why)}</p>`}</div>${App.quote(c.action)}<div class="row"><button class="main" id="pNext">${esc(o.next)}</button></div>`;
      const n = w.querySelector('#pNext'); n.onclick = o.done; n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' });
    });
  };
})();
