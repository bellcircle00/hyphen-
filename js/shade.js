/* shade.js — 햇빛 그림자와 벽 근처의 어둑함을 지도 위에서 미리 계산한다. 화면을 만지지 않는 계산만 한다(tests/shade.test.js).
   매 순간 그림자를 다시 그리는 방법은 느린 기기에서 버겁다. 건물은 움직이지 않으므로 스테이지를 시작할 때 한 번만 계산해 둔다.
   방법: 해가 있는 쪽부터 한 줄씩 훑으며 '이 자리에서 몇 m 높이까지 그늘인지'(tall)를 구한다. 앞 칸의 그늘은 한 칸 갈 때마다 해의 기울기만큼 낮아진다.
   선량 계산과는 상관이 없다. 보기 좋게 하려는 빛일 뿐이다. */
(function (root) {
  'use strict';
  const K = 4, MAX = 80; // K: 1 m를 몇 칸으로 나눠 훑는지, MAX: 가장 높은 그늘(m)
  /** 건물 높이를 0.25 m 칸에 칠한다 */
  function heights(lv, extra) {
    const W = lv.w * K, D = lv.d * K, h = new Float32Array(W * D);
    const box = (x, z, w, d, y) => { for (let j = Math.max(0, z * K | 0); j < Math.min(D, (z + d) * K); j++) for (let i = Math.max(0, x * K | 0); i < Math.min(W, (x + w) * K); i++) if (h[j * W + i] < y) h[j * W + i] = y; };
    for (const a of lv.site.halls) box(a.x, a.z, a.w, a.d, a.h);
    for (const b of lv.blocks) if (!'FS'.includes(b.t) && b.h) box(b.x, b.z, b.w, b.d, b.h); // 울타리는 비쳐 보이므로 뺀다
    for (const b of extra || []) box(b[0], b[1], b[2], b[3], b[4]);
    for (const r of lv.site.rounds) for (let j = (r.z - r.r) * K | 0; j < (r.z + r.r) * K; j++) for (let i = (r.x - r.r) * K | 0; i < (r.x + r.r) * K; i++) {
      const q = r.r * r.r - ((i + .5) / K - r.x) ** 2 - ((j + .5) / K - r.z) ** 2; if (q > 0 && i >= 0 && j >= 0 && i < W && j < D) h[j * W + i] = Math.max(h[j * W + i], r.h + (r.t === 'A' ? Math.sqrt(q) : 0)); // 격납건물은 둥근 지붕까지
    }
    return h;
  }
  /** sun: 해가 있는 방향 {x, y, z}. 돌려주는 값은 0.5 m 칸의 lit(땅에 햇빛이 드는 정도 0~1), tall(그늘의 높이 m), near(벽에 둘러싸여 어둑한 정도 0~1) */
  function bake(lv, sun, extra) {
    const W = lv.w * K, D = lv.d * K, h = heights(lv, extra), S = new Float32Array(W * D), flat = Math.hypot(sun.x, sun.z), sz = sun.z > 0 ? 1 : -1, lean = sun.x / Math.abs(sun.z), drop = sun.y / flat * Math.hypot(1, lean) / K;
    // 해 쪽에서 반대쪽으로 비스듬한 줄(c)을 따라간다. 모든 칸은 꼭 한 줄에 속한다
    for (let c = -Math.ceil(Math.abs(lean) * D); c < W + Math.ceil(Math.abs(lean) * D); c++) {
      let top = 0; for (let n = 0; n < D; n++) { const j = sz > 0 ? D - 1 - n : n, i = c - Math.round(lean * n); top -= drop; if (i < 0 || i >= W) continue; const k = j * W + i; if (h[k] > top) top = h[k]; S[k] = top > 0 ? top : 0; }
    }
    const w = lv.w * 2, d = lv.d * 2, N = w * d, lit = new Float32Array(N), tall = new Float32Array(N), q = K / 2;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { let a = 0, m = 0; for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) { const s = S[(j * q + v) * W + i * q + u]; if (s < .06) a++; if (s > m) m = s; } lit[j * w + i] = a / (q * q); tall[j * w + i] = Math.min(MAX, m); }
    // 벽 칸은 자기 높이 때문에 늘 그늘이 된다. 벽면은 바로 앞 칸의 값으로 칠해야 하므로 옆 칸의 값을 세 칸까지 옮겨 적는다
    const wall = new Uint8Array(N); for (let k = 0; k < N; k++) { const c = lv.ch((k % w + .5) / 2, ((k / w | 0) + .5) / 2); wall[k] = 'HBWTA#'.includes(c) ? 1 : 0; }
    for (let r = 0; r < 4; r++) { const did = []; for (let k = 0; k < N; k++) { if (!wall[k]) continue; const i = k % w; let n = 0, a = 0, b = 0; for (const e of [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) if (e >= 0 && e < N && !wall[e]) { n++; a += lit[e]; b += tall[e]; } if (n) did.push([k, a / n, b / n]); } for (const [k, a, b] of did) { lit[k] = a; tall[k] = b; wall[k] = 0; } }
    // 격납건물의 둥근 지붕은 자기 높이 때문에 스스로 그늘지지 않게, 둘레 건물의 높이까지만 그늘로 친다(지붕의 밝고 어두움은 빛의 각도로 나온다)
    for (const r of lv.site.rounds) if (r.t === 'A') { const roof = Math.max(0, ...lv.site.halls.concat(lv.blocks.filter(b => b.t === 'B')).filter(b => r.x > b.x && r.x < b.x + b.w && r.z > b.z && r.z < b.z + b.d).map(b => b.h)); for (let j = (r.z - r.r - 1) * 2 | 0; j < (r.z + r.r + 1) * 2; j++) for (let i = (r.x - r.r - 1) * 2 | 0; i < (r.x + r.r + 1) * 2; i++) if (Math.hypot((i + .5) / 2 - r.x, (j + .5) / 2 - r.z) < r.r + 1) tall[j * w + i] = Math.min(tall[j * w + i], roof); }
    return { w, d, lit, tall, near: around(lv, w, d), max: MAX };
  }
  /** 하늘이 얼마나 가려졌는지: 둘레의 건물을 넓게(12 m), 좁게(3 m) 번지게 해서 어림한다 */
  function around(lv, w, d) {
    const W = lv.w, D = lv.d, src = new Float32Array(W * D), roof = new Uint8Array(W * D); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const c = lv.ch(i + .5, j + .5), k = j * W + i; roof[k] = c === 'h' ? 1 : 0; src[k] = 'HBWTAh#'.includes(c) ? 1 : 0; }
    const blur = (a, r) => { const t = new Float32Array(W * D), o = new Float32Array(W * D); for (let j = 0; j < D; j++) { let s = 0; for (let i = -r; i < W; i++) { if (i + r < W) s += a[j * W + i + r]; if (i - r - 1 >= 0) s -= a[j * W + i - r - 1]; if (i >= 0) t[j * W + i] = s / (2 * r + 1); } } for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j < D; j++) { if (j + r < D) s += t[(j + r) * W + i]; if (j - r - 1 >= 0) s -= t[(j - r - 1) * W + i]; if (j >= 0) o[j * W + i] = s / (2 * r + 1); } } return o; };
    const wide = blur(blur(src, 7), 5), out = new Float32Array(w * d);
    const close = new Float32Array(W * D); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { let n = 0; for (let a = 0; a < 8; a++) for (const q of [1, 2.3]) if ('AHBWT#'.includes(lv.ch(i + .5 + Math.cos(a * .785) * q, j + .5 + Math.sin(a * .785) * q))) n++; close[j * W + i] = n / 16; }
    const at = (a, x, z) => { x = Math.max(0, Math.min(W - 1.001, x)); z = Math.max(0, Math.min(D - 1.001, z)); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * W + i; return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + W] * (1 - u) + a[k + W + 1] * u) * v; };
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const x = i / 2 - .25, z = j / 2 - .25, k = Math.max(0, Math.min(W * D - 1, (j >> 1) * W + (i >> 1))); out[j * w + i] = Math.min(1, at(close, x, z) + (roof[k] ? 0 : Math.max(0, at(wide, x, z) - .06) * .75)); }
    return out;
  }
  const api = { bake, MAX }; root.Shade = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
