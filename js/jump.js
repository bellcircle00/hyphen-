/* jump.js — 점프의 높이와 시간. 주인공과 대피하는 사람들이 함께 쓴다.
   발을 구르며 무릎을 굽히고(prep) → 떠 있다가(air) → 무릎을 굽혀 디딘다(land). 세 토막의 빠르기가 끊기지 않고 이어진다 */
(function (root) {
  'use strict';
  const VY = 4.5, G = 13, PREP = .16, LAND = .26; // 도약 빠르기(m/s), 중력(m/s²), 발 구르는 시간(초), 착지해서 몸을 펴는 시간(초)
  /** 시작 빠르기 a, 끝 빠르기 b로 T초 동안 움직였다가 제자리로 돌아오는 부드러운 곡선 (u는 0~1) */
  const curve = (u, T, a, b) => T * (a * u * (u - 1) * (u - 1) + b * u * u * (u - 1));
  const Jump = {
    VY, G, PREP, LAND, height: VY * VY / (2 * G),
    make: () => ({ y: 0, vy: 0, ground: true, prep: 0, land: 0, hit: 0, u: 0, dip: 0, from: 0, count: 0 }),
    /** 뛰기 시작. 이미 떠 있거나 발을 구르는 중이면 아무 일도 없다 */
    start(o) { if (!o.ground || o.prep > 0 || o.land > LAND * .55) return false; o.prep = PREP; o.land = 0; o.count++; return true; },
    /** 한 순간 진행. floor는 발밑의 높이. u는 공중에서 얼마나 지났는지(0~1), dip은 무릎을 굽혀 낮아진 높이 */
    step(o, dt, floor) {
      let t = dt; o.dip = 0;
      if (o.ground && !o.prep && o.y > floor + .32) { o.ground = false; o.vy = 0; o.from = o.y; o.count++; } // 턱에서 내려섰다
      if (o.prep > 0) { if (o.prep > t) { o.prep -= t; o.dip = curve(1 - o.prep / PREP, PREP, 0, VY); o.y = floor; return; } t -= o.prep; o.prep = 0; o.ground = false; o.vy = VY; o.from = o.y; }
      if (!o.ground) {
        o.y += o.vy * t - G * t * t / 2; o.vy -= G * t; o.u = Math.max(0, Math.min(1, (VY - o.vy) / (2 * VY)));
        if (o.y > floor || o.vy > 0) return;
        t = Math.min(t, (floor - o.y) / Math.max(.1, -o.vy)); o.hit = Math.min(6, -o.vy); o.vy = 0; o.ground = true; o.land = LAND; // 닿은 뒤 남은 시간은 딛는 동작으로 넘긴다
      }
      o.y = floor; if (o.land > 0) { o.land = Math.max(0, o.land - t); o.dip = curve(1 - o.land / LAND, LAND, -o.hit, 0); }
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Jump; else root.Jump = Jump;
})(typeof window !== 'undefined' ? window : globalThis);
