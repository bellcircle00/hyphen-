/* reactor.js — 수업용 흉내 원자로. '원자로 출력 맞추기' 체험(#ai의 마지막 절)이 쓴다
 *
 * 강의자료 14주차 18~20쪽과 같은 방법(지발중성자 1군, 즉발 도약 근사)이며, 실제 원자로의 값이 아니다.
 *   핵분열 여유(반응도)  ρ = rod × 제어봉을 뺀 양 + heat × (T − P0)
 *   진짜 출력            P = β·c / (β − ρ)          중성자 대부분은 바로 나오므로 출력은 ρ를 곧바로 따라간다
 *   늦게 나오는 중성자    dc/dt = λ (P − c)          0.65%가 몇 초 늦게 나와 출력이 천천히 자란다
 *   온도                 dT/dt = (P − T) / warm     출력으로 바꿔 적은 온도. 데워지는 데 15초쯤 걸린다
 *   계기                 dM/dt = (P − M) / lag      진짜 출력을 천천히 뒤쫓는다
 *
 * 강의에 적힌 값: β 0.65%, heat −6 pcm/%, warm 15초, lag 3초, 트립 110%
 * 강의에 없어 결과가 맞도록 정한 값: λ = 0.08 /초, rod = 10 pcm/% (1 pcm = 0.00001)
 * 다시 나온 값(강의의 값)
 *   10초 동안 초당 1%씩 빼고 멈춤, 되먹임 없음 → 트립 48.0초(48초)
 *   같은 조작, 되먹임 있음 → 66.7%에서 멈춤(66.6%)
 *   초당 5%로 계속 빼기 → 진짜 출력 110%일 때 계기 80.5%(81%)
 * 셋 모두 tests/reactor.test.js가 확인한다.
 */
(function (root) {
  'use strict';
  const K = { P0: 50, beta: .0065, lambda: .08, rod: 10e-5, heat: -6e-5, warm: 15, lag: 3, trip: 110, reach: 50 }; // reach: 제어봉은 출발 자리에서 ±50%까지만 움직인다
  const DT = .01; // 계산 간격(초)

  /** 출력 50%로 고르게 돌아가는 원자로. x 제어봉을 뺀 양(%), v 제어봉 속도(%/초), P 진짜 출력, M 계기, T 온도, c 늦게 나오는 중성자(모두 출력 %로 적는다) */
  const start = () => ({ t: 0, x: 0, v: 0, P: K.P0, M: K.P0, T: K.P0, c: K.P0, trip: false });

  /** DT초를 진행한다. speed: 제어봉 속도(+ 빼기, − 넣기), heat: 온도 되먹임을 켰는가 */
  function step(s, speed, heat) {
    if (s.trip) return s;
    const from = s.x; s.x = Math.max(-K.reach, Math.min(K.reach, s.x + speed * DT)); s.v = (s.x - from) / DT;
    const rho = K.rod * s.x + (heat ? K.heat * (s.T - K.P0) : 0);
    s.P = K.beta * s.c / (K.beta - rho);
    s.c += DT * K.lambda * (s.P - s.c); s.T += DT * (s.P - s.T) / K.warm; s.M += DT * (s.P - s.M) / K.lag;
    s.t = Math.round((s.t + DT) * 100) / 100; s.trip = s.P >= K.trip; // 110%를 넘으면 보호계통이 멈춘다
    return s;
  }

  /** 정해진 조작을 끝까지 돌린다. plan(t): 그때의 제어봉 속도. each(s): 간격마다 부를 함수 */
  function play(plan, heat, seconds, each) { const s = start(); while (s.t < seconds && !s.trip) { step(s, plan(s.t), heat); if (each) each(s); } return s; }

  const api = { K, DT, start, step, play };
  root.Reactor = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
