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

  /* '바람과 대피' 화면의 기준 */
  const REF = peak({ Q: 1, u: 1, H: 50, cls: 'D' }, 5000).c; // 상대 농도 100의 기준: 풍속 1 m/s, 안정도 D, 높이 50 m일 때 가장 진한 곳
  const SCALE = [.05, 100];                                  // 화면의 지도에 색을 칠하는 범위(상대 농도)

  const api = { SIGMA, conc, peak, toWind, REF, SCALE };
  root.Plume = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
