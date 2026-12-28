/* notice.js — 안내 글의 차례. 방송, 외침, 임무 알림이 겹쳐도 한 번에 하나씩만 보여 준다.
   화면을 그리지 않고 차례만 정하므로, 훈련(js/game.js)과 시험(tests/notice.test.js)이 함께 쓴다.
   - 긴 글은 문장 단위로 나눠 여러 장으로 보여 준다.
   - 한 장은 읽을 시간만큼 떠 있고, 눌러서 먼저 넘길 수 있다.
   - 급한 글(front)은 기다리는 글보다 먼저 나온다. 그래도 보고 있던 글은 MIN초는 남는다.
   - 지나간 글은 log에 모아 '알림 기록'에서 다시 본다. */
(function (root) {
  'use strict';
  const Notice = {}, MIN = 1.6, KEEP = 40; // 한 장이 떠 있는 최소 시간(초), 기록에 남기는 글의 수

  /** 문장 끝(. ! ?) 뒤에서만 나누고, 한 장에 limit자까지 담는다. 0.15처럼 숫자 안의 점에서는 나누지 않는다 */
  Notice.pages = function (text, limit) {
    const P = []; let cur = '';
    for (const t of String(text).trim().replace(/([.!?]["'”’]?)\s+/g, '$1\n').split('\n')) { if (cur && cur.length + 1 + t.length > limit) { P.push(cur); cur = t; } else cur = cur ? cur + ' ' + t : t; }
    if (cur) P.push(cur); return P;
  };
  /** 읽을 시간(초): 걸으면서 읽으므로 글자마다 0.085초씩 넉넉히 준다 */
  Notice.seconds = t => Math.max(2.6, 1.4 + t.length * .085);

  /** 새 차례표. limit()은 지금 화면에서 한 장에 담을 글자 수 */
  Notice.make = function (limit) {
    let now = null, wait = [], id = 0, log = [];
    const Q = {
      get now() { return now; }, get busy() { return !!now; }, get left() { return wait.length; }, get log() { return log; },
      /** 글 넣기. m: { text, from 말한 사람, warn 노란 테두리, front 먼저, key 같은 글은 하나만, sec 최소 시간, when 기록에 적을 시각 }, t: 지금 시각(초) */
      push(m, t) {
        if (m.key) { wait = wait.filter(p => p.key !== m.key); if (now && now.key === m.key) now = null; }
        const L = Notice.pages(m.text, limit()), n = ++id, P = L.map((text, i) => ({ id: n, text, from: m.from || '', warn: !!m.warn, front: !!m.front, key: m.key, i, n: L.length, sec: Math.max(L.length > 1 ? 0 : m.sec || 0, Notice.seconds(text)) }));
        log.push({ text: String(m.text), from: m.from || '', warn: !!m.warn, when: m.when || '' }); if (log.length > KEEP) log = log.slice(-KEEP);
        if (m.front) { let k = wait.findIndex(p => !p.front); if (k < 0) k = wait.length; wait.splice(k, 0, ...P); } else wait.push(...P);
        if (!now) Q.next(t, true);
      },
      /** 시간이 지나면 다음 장으로 넘긴다. 화면을 바꿔야 하면 true */
      tick(t) {
        if (!now) return false; const w = wait[0];
        if (t >= now.till) { Q.next(t, true); return true; }
        if (w && w.front && w.id !== now.id && t >= now.at + MIN) { const old = now, half = (t - now.at) / (now.till - now.at) < .6; Q.next(t, true); if (half && !old.front) { let k = wait.findIndex(p => !p.front); if (k < 0) k = wait.length; wait.splice(k, 0, old); } return true; } // 다 읽지 못한 글은 급한 글 다음에 다시 보여 준다
        return false;
      },
      /** 다음 장으로. 눌러서 넘길 때는 잘못 두 번 눌린 것을 무시한다 */
      next(t, auto) { if (!auto && now && t - now.at < .25) return; now = wait.shift() || null; if (now) { now.at = t; now.till = t + now.sec; } },
      /** 떠 있던 글을 처음부터 다시 보여 준다(조작 연습이 자리를 쓰는 동안 가려져 있던 글) */
      again(t) { if (now) { now.at = t; now.till = t + now.sec; } },
      /** 떠 있는 글과 기다리는 글을 지운다. 기록은 남는다 */
      clear() { now = null; wait = []; }
    };
    return Q;
  };
  root.Notice = Notice; if (typeof module !== 'undefined') module.exports = Notice;
})(typeof window !== 'undefined' ? window : globalThis);
