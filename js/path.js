/* path.js — 대피 경로 계산
 * 'short': 가장 짧은 길 / 'alara': 선량을 줄인 길(여름학교 발표의 ALARA 아이디어)
 * 1 m 격자 위에서 다익스트라 알고리즘으로 "비용이 가장 작은 길"을 찾는다.
 * alara의 비용은 거리 × (calm + 선량률)이다. calm이 작을수록 멀리 돌아서라도 선량을 피한다.
 */
(function (root) {
  'use strict';
  const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  const HOP = 7;                             // 낮은 장애물을 넘는 수고를 몇 m로 칠지

  /** 벽 옆 칸은 조금 비싸게 쳐서 벽에 붙어 걷지 않게 한다(한 번만 계산) */
  function prepare(lv) {
    if (lv.stepCost) return; const W = lv.w, H = lv.d, c = lv.stepCost = new Float32Array(W * H);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { if (lv.solid(x + .5, z + .5)) continue; let n = 1; for (const d of N8) if (lv.solid(x + d[0] + .5, z + d[1] + .5)) n = 1.6; c[z * W + x] = n; }
  }

  /** s칸에서 퍼져 나가며 칸마다 가장 싼 비용과 바로 앞 칸을 적는다. g칸에 닿으면 멈춘다(g가 -1이면 끝까지) */
  function spread(lv, s, g, mode) {
    prepare(lv); const W = lv.w, H = lv.d, N = W * H, C = lv.stepCost, low = lv.low, short = mode === 'short', rate = short ? null : lv.field(), base = lv.calm;
    const cost = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
    // 최소 힙: 비용이 가장 작은 칸부터 꺼낸다
    let HC = new Float64Array(4096), HK = new Int32Array(4096), n = 0;
    const push = (c, k) => { if (n === HC.length) { const a = new Float64Array(n * 2), b = new Int32Array(n * 2); a.set(HC); b.set(HK); HC = a; HK = b; } let i = n++; while (i) { const p = (i - 1) >> 1; if (HC[p] <= c) break; HC[i] = HC[p]; HK[i] = HK[p]; i = p; } HC[i] = c; HK[i] = k; };
    const pop = () => { const k = HK[0], c = HC[--n], t = HK[n]; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= n) break; if (a + 1 < n && HC[a + 1] < HC[a]) a++; if (HC[a] >= c) break; HC[i] = HC[a]; HK[i] = HK[a]; i = a; } HC[i] = c; HK[i] = t; return k; };

    const done = new Uint8Array(N); cost[s] = 0; push(0, s);
    while (n) {
      const k = pop(); if (k === g) break; if (done[k]) continue; done[k] = 1; const x = k % W, z = (k - x) / W;
      for (const [dx, dz, L] of N8) {
        const a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= W || b >= H) continue; const q = b * W + a;
        if (!C[q] || (dx && dz && (!C[z * W + a] || !C[b * W + x]))) continue;
        const c = cost[k] + (L * C[q] + (low[q] && !low[k] ? HOP : 0)) * (short ? 1 : base + rate[q]); if (c < cost[q]) { cost[q] = c; prev[q] = k; push(c, q); }
      }
    }
    return { cost, prev };
  }
  /** 계단 모양을 부드럽게 다듬는다(벽에 닿거나 장애물에 새로 걸리는 점은 그대로 둔다) */
  function smooth(lv, pts) {
    const bad = (q, p) => { for (const [a, b] of [[.45, .45], [-.45, .45], [.45, -.45], [-.45, -.45]]) if (lv.solid(q.x + a, q.z + b)) return true; return lv.lowAt(q.x, q.z) > 0 && !lv.lowAt(p.x, p.z); };
    for (let r = 0; r < 14; r++) pts = pts.map((p, i) => {
      if (!i || i === pts.length - 1) return p;
      const q = { x: (pts[i - 1].x + p.x * 2 + pts[i + 1].x) / 4, z: (pts[i - 1].z + p.z * 2 + pts[i + 1].z) / 4 };
      return bad(q, p) ? p : q;
    });
    return pts;
  }
  const cell = (lv, p) => Math.floor(p.z) * lv.w + Math.floor(p.x), middle = (lv, k) => { const x = k % lv.w; return { x: x + .5, z: (k - x) / lv.w + .5 }; };

  function find(lv, from, to, mode) {
    const g = cell(lv, to), { cost, prev } = spread(lv, cell(lv, from), g, mode);
    const pts = []; for (let k = g; k !== -1; k = prev[k]) pts.push(middle(lv, k));
    pts.reverse(); if (pts.length < 2 || !Number.isFinite(cost[g])) return [from, to];
    pts[0] = { x: from.x, z: from.z }; pts[pts.length - 1] = { x: to.x, z: to.z }; return smooth(lv, pts);
  }

  /** 집결지에서 거꾸로 한 번만 계산해 두고, 어느 자리에서든 바로 길을 꺼내는 함수를 돌려준다(여러 사람이 함께 쓴다) */
  function flow(lv, to) {
    const { prev } = spread(lv, cell(lv, to), -1, 'alara');
    return from => { const pts = []; let k = cell(lv, from); if (prev[k] === -1) return [{ x: from.x, z: from.z }, to]; for (; k !== -1; k = prev[k]) pts.push(middle(lv, k)); pts[0] = { x: from.x, z: from.z }; return smooth(lv, pts); };
  }

  /** 여러 지점을 차례로 거쳐 가는 길 */
  function chain(level, from, spots, to, mode) {
    let pts = [from], at = from;
    for (const p of spots.concat(to)) { if (Math.hypot(p.x - at.x, p.z - at.z) < 1) continue; pts = pts.concat(find(level, at, p, mode).slice(1)); at = p; }
    return pts;
  }

  /** 경로를 갔을 때 거리(m), 걸린 시간(초), 누적 선량(µSv). speed를 안 주면 달리는 빠르기로 잰다 */
  function measure(level, pts, speed) {
    speed = speed || level.speed; let len = 0, dose = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        dose += level.rate(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) * (L / n / speed) * level.hoursPerSecond;
      }
      len += L;
    }
    return { len, sec: len / speed, dose };
  }

  const api = { find, chain, flow, measure };
  root.Route = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
