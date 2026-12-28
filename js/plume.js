/* plume.js — 가우시안 플룸(연기 퍼짐) 계산
 *
 * 계획안 ③의 지면 농도식(지면 반사 포함)을 그대로 쓴다.
 *   C(x,y,0) = Q / (π u σy σz) · exp(-y²/2σy²) · exp(-H²/2σz²)
 *   Q: 방출률, u: 풍속(m/s), H: 방출 높이(m), x: 바람 방향 거리(m), y: 옆으로 벗어난 거리(m)
 * σy, σz는 대기안정도(A~F)별 Briggs 개활지 식. 결과는 교육용 "상대값"으로만 쓴다.
 */
(function (root) {
  'use strict';
  const p = Math.pow;
  const SIGMA = {
    A: { y: x => 0.22 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.20 * x },
    B: { y: x => 0.16 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.12 * x },
    C: { y: x => 0.11 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.08 * x * p(1 + 0.0002 * x, -0.5) },
    D: { y: x => 0.08 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.06 * x * p(1 + 0.0015 * x, -0.5) },
    E: { y: x => 0.06 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.03 * x * p(1 + 0.0003 * x, -1) },
    F: { y: x => 0.04 * x * p(1 + 0.0001 * x, -0.5), z: x => 0.016 * x * p(1 + 0.0003 * x, -1) }
  };

  /** 지면 농도. 바람이 불어오는 쪽(x ≤ 0)은 0이다. */
  function conc(o, x, y) {
    if (x <= 0) return 0;
    const s = SIGMA[o.cls], sy = s.y(x), sz = s.z(x);
    return o.Q / (Math.PI * o.u * sy * sz) *
      Math.exp(-(y * y) / (2 * sy * sy)) * Math.exp(-(o.H * o.H) / (2 * sz * sz));
  }

  /** 중심축(y=0)에서 농도가 가장 큰 지점을 찾는다. */
  function peak(o, max) {
    let best = { x: 0, c: 0 };
    for (let i = 1; i <= 600; i++) {
      const x = max * p(i / 600, 2), c = conc(o, x, 0);
      if (c > best.c) best = { x, c };
    }
    return best;
  }

  /** 지도 좌표(dx, dy)를 바람 기준 좌표로 바꾼다. toDeg: 바람이 불어 "가는" 방향(0=동, 90=남) */
  function toWind(dx, dy, toDeg) {
    const a = toDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }

  /* ── 센서 지도: 바람 방향을 짐작하는 신경망(CNN)의 입력 ──
     웹(js/ai.js)과 학습 데이터(ml/make_plume_maps.mjs)가 이 함수를 함께 쓴다. 그래야 배운 지도와 화면의 지도가 같은 방법으로 만들어진다 */
  const REF = peak({ Q: 1, u: 1, H: 50, cls: 'D' }, 5000).c; // 상대 농도 100의 기준: 풍속 1 m/s, 안정도 D, 높이 50 m일 때 가장 진한 곳
  const SCALE = [.05, 100];                                  // 화면의 지도에 색을 칠하는 범위(상대 농도)
  const MAP = { n: 16, cell: 250, part: 5 };                 // 16×16칸, 한 칸 250 m(전체 4 km), 칸마다 5×5곳을 계산해 평균한다

  /** 칸마다의 상대 농도. list: 방출 [{ Q, u, H, cls, toDeg, x, y }], x·y는 지도 가운데에서 동쪽·남쪽으로 벗어난 거리(m). 첫 줄이 북쪽이다 */
  function grid(list) {
    const { n, cell, part } = MAP, out = new Float64Array(n * n);
    for (const s of list) for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      let sum = 0;
      for (let a = 0; a < part; a++) for (let b = 0; b < part; b++) {
        const w = toWind((c - n / 2 + (b + .5) / part) * cell - s.x, (r - n / 2 + (a + .5) / part) * cell - s.y, s.toDeg);
        sum += conc(s, w.x, w.y);
      }
      out[r * n + c] += sum / (part * part) / REF * 100;
    }
    return out;
  }

  /** 센서가 잰 값으로 바꾼다: 칸마다 ±20% 안에서 흔들리고, 열에 하나는 빠져 0이 된다. 그다음 log₁₀을 취해 SCALE의 아래 끝을 0, 위 끝을 1로 맞춘다.
      rnd: 0~1의 난수를 내는 함수 */
  function sense(map, rnd) {
    const lo = Math.log10(SCALE[0]), hi = Math.log10(SCALE[1]);
    return Array.from(map, v => { const shake = .8 + .4 * rnd(), lost = rnd() < .1; return lost || !(v > 0) ? 0 : Math.min(1, Math.max(0, (Math.log10(v * shake) - lo) / (hi - lo))); });
  }

  /** 씨앗을 정하면 늘 같은 차례로 나오는 난수(mulberry32) */
  function random(seed) {
    return () => { seed = seed + 0x6D2B79F5 | 0; let a = Math.imul(seed ^ seed >>> 15, 1 | seed); a = a + Math.imul(a ^ a >>> 7, 61 | a) ^ a; return ((a ^ a >>> 14) >>> 0) / 4294967296; };
  }

  const api = { SIGMA, conc, peak, toWind, REF, SCALE, MAP, grid, sense, random };
  root.Plume = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
