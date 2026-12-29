/* pace.js — 화질 조절. 화면 한 장을 그리는 데 걸린 시간을 보고 해상도(q, 1이 가장 선명)를 조금씩 내리거나 올린다.
   너무 많이 낮추면 흐려서 글자를 읽을 수 없으므로 하한(floor)이 있다. 화면을 만지지 않는 계산만 하므로 tests/device.test.js가 느린 기기를 흉내 내어 시험한다 */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const Pace = {
    make() {
      let took = [], skip = 1, run = 0, top = 1.1, from = null, hold = false; // from: 낮추기 시작할 때의 해상도와 시간. hold: 낮춰도 소용없던 기기. top: 느렸던 해상도. 다시 올릴 때 여기까지는 가지 않아야 오르내리기를 되풀이하지 않는다
      const P = {
        q: 1,
        /** 훈련을 시작할 때. 처음 1초는 준비하느라 멈칫하므로 보지 않는다 */
        start() { took = []; skip = 1; run = 0; },
        /** 화질 설정이나 재질이 바뀌었을 때 처음부터 다시 맞춘다 */
        reset(q) { P.q = q; top = 1.1; from = null; hold = false; P.start(); },
        /** d: 이번 화면에 걸린 초. o.floor: 하한, o.light: 이미 단순한 재질인지, o.limit: 이보다 오래 걸리면 느린 것(초).
            돌려주는 말 — size: 해상도가 바뀜, light: 단순한 재질로 바꿀 때, easy: 아주 넉넉함, 빈 글: 그대로 */
        feed(d, o) {
          took.push(Math.min(d, 1)); const sum = took.reduce((a, b) => a + b, 0); if (sum < 1 || (took.length < 8 && sum < 2.2)) return '';
          const mid = took.sort((a, b) => a - b)[took.length >> 1]; took = []; if (skip > 0) { skip--; return ''; } // 가운데 값이라 잠깐 멈칫한 것에는 바뀌지 않는다
          if (mid > o.limit) {
            run = Math.max(1, run + 1);
            if (from && P.q <= o.floor + .005 && mid > from.mid * .85) { P.q = from.q; from = null; hold = true; return 'size'; } // 점의 수가 아니라 다른 일이 오래 걸리는 기기. 흐리게만 되므로 되돌린다
            if (!hold && P.q > o.floor + .005) { from = from || { q: P.q, mid }; top = P.q; P.q = Math.max(o.floor, P.q * clamp(Math.sqrt(o.limit * .9 / mid), .8, .94)); return 'size'; }
            if (P.q <= o.floor + .005) from = null;
            if (!o.light && run >= 2) { run = 0; return 'light'; }
          } else if (mid < .026) {
            run = Math.min(-1, run - 1); if (P.q >= 1) return run <= -4 ? 'easy' : '';
            if (run <= -2 && P.q * 1.07 < top * .97) { run = 0; P.q = Math.min(1, P.q * 1.07); return 'size'; }
          } else run = 0;
          return '';
        }
      };
      return P;
    }
  };
  if (typeof module !== 'undefined') module.exports = Pace; else window.Pace = Pace;
})();
