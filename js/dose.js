/* dose.js — 선량 계산과 히트맵 색. 게임 화면·미니맵·선량계가 모두 이 파일 하나만 쓴다.
   선량 = 선량률 × 시간, 선량률 = 자연방사선 + 선원(거리·차폐) + 연기(플룸). 자세한 흐름은 docs/code-guide.md에 있다. */
(function (root) {
  'use strict';
  const Plume = root.Plume || require('./plume.js');

  /** 거리: 점선원 역제곱 법칙. S는 1 m 거리의 선량률 */
  const inverseSquare = (S, r) => S / Math.pow(Math.max(r, 0.5), 2);
  /** 차폐: 반가층 n겹을 지나면 (1/2)^n 만 남는다 */
  const halfLayers = n => Math.pow(0.5, n);
  /** 시간: 선량 = 선량률(/h) × 시간(h) */
  const dose = (rate, hours) => rate * hours;

  /* 색 눈금: 보라 → 자주 → 주황 → 노랑. 값이 클수록 한 방향으로 밝아져서, 색을 구별하기 어려운 사람도 밝기로 읽을 수 있다
     (과학 그래프에서 쓰는 viridis 계열의 inferno 색표를 어두운 끝만 잘라 썼다). 초록은 안내선에만 쓴다. */
  const RAMP = [
    [0.00, [45, 14, 98]], [0.20, [95, 22, 120]], [0.40, [155, 44, 104]], [0.55, [205, 66, 72]],
    [0.70, [240, 112, 32]], [0.85, [251, 180, 44]], [1.00, [252, 250, 160]]
  ];
  function ramp(t) {
    t = Math.min(1, Math.max(0, t));
    for (let i = 1; i < RAMP.length; i++) {
      if (t <= RAMP[i][0]) {
        const a = RAMP[i - 1], b = RAMP[i], k = (t - a[0]) / (b[0] - a[0]);
        return a[1].map((v, j) => Math.round(v + (b[1][j] - v) * k));
      }
    }
    return RAMP[RAMP.length - 1][1];
  }
  const css = t => 'rgb(' + ramp(t).join(',') + ')';
  /** 선량률을 로그 눈금 0~1로 바꾼다 */
  const norm = (d, scale) => Math.min(1, Math.max(0,
    Math.log10(Math.max(d, 1e-9) / scale[0]) / Math.log10(scale[1] / scale[0])));

  /** 표시용 숫자. 게임 안의 값은 모두 µSv(선량률은 µSv/h)로 통일해서 보여 준다. */
  const num = v => v >= 1000 ? Number(v.toPrecision(3)).toLocaleString('en-US') : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
  const text = uSv => uSv > 0 && uSv < .01 ? '0.01 µSv 미만' : num(uSv) + ' µSv';
  /** 비교 기준처럼 딱 떨어지는 값: 0.0001 mSv → 0.1 µSv */
  const neat = mSv => mSv >= .01 ? +mSv.toPrecision(2) + ' mSv' : +(mSv * 1000).toPrecision(2) + ' µSv';

  /** 흉부 X선 1회(강의자료 39쪽, 0.1 mSv = 100 µSv)로 바꿔 말하기 */
  const XRAY = 100;
  function xray(uSv) {
    const n = uSv / XRAY; if (!(n > 0)) return '흉부 X선 0회';
    if (n >= 1) return `흉부 X선 약 ${Number(n.toPrecision(2)).toLocaleString('en-US')}회`;
    if (n > .75) return '흉부 X선 약 1회';
    if (n < 1e-4) return '흉부 X선 1회의 1/10,000 미만';
    return `흉부 X선 1회의 약 1/${Math.max(2, Number((1 / n).toPrecision(1 / n < 20 ? 1 : 2))).toLocaleString('en-US')}`;
  }
  /** 추가 암 위험(%)의 대략적인 추정: 선량(Sv) × 1 Sv당 위험(%). 적은 양에서도 비례한다고 가정한 값(LNT)이다 */
  const risk = (uSv, percentPerSv) => uSv / 1e6 * percentPerSv;
  const percent = v => v < 1e-4 ? '0.0001% 미만' : '약 ' + Number(v.toPrecision(2)).toFixed(5).replace(/0+$/, '').replace(/\.$/, '') + '%';

  /** 선량률을 색이 아니라 말로도 알려 준다: 평상시(자연방사선)의 몇 배인지. 안전·위험을 판정하는 말은 쓰지 않는다 */
  const state = (rate, base) => rate < base * 1.5 ? '평상시와 비슷' : `평상시의 약 ${Number((rate / base).toPrecision(rate / base < 10 ? 1 : 2)).toLocaleString('en-US')}배`;

  /* 부지 격자(1 m 칸)의 글자. 막히는 칸과, 방사선을 줄여 주는 칸 */
  const SOLID = 'AHBWTFS#', SHIELD = 'AHBW#';
  const code = c => c.charCodeAt(0), table = str => { const t = new Uint8Array(128); for (const c of str) t[code(c)] = 1; return t; };
  const IS_SOLID = table(SOLID), IS_SHIELD = table(SHIELD), ROOF = code('h');

  class Level {
    /** raw: levels.json의 한 스테이지, site: site.json의 부지, common: 네 스테이지가 함께 쓰는 값 */
    constructor(raw, site, common) {
      Object.assign(this, common, raw);
      this.site = site; this.w = site.w; this.d = site.d; this.blocks = site.blocks.concat(raw.extra || []);
      this.plume = raw.plume ? Object.assign({}, raw.plume) : null;
      if (this.plume) this.plume.max = Plume.peak(this.plume, 900).c;
      this.paint();
    }
    /** 건물 목록을 1 m 격자에 칠한다 */
    paint() {
      const W = this.w, D = this.d, g = this.grid = new Uint8Array(W * D).fill(code('.')), low = this.low = new Float32Array(W * D);
      const box = (x, z, w, d, c) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < D) g[j * W + i] = code(c); };
      for (const h of this.site.halls) {
        box(h.x, h.z, h.w, h.d, 'H'); box(h.x + 1, h.z + 1, h.w - 2, h.d - 2, 'h');
        for (const a of h.walls) box(...a, '#'); for (const a of h.gaps.concat(h.doors)) box(...a, 'h');
      }
      for (const r of this.site.rounds) for (let j = Math.floor(r.z - r.r); j <= r.z + r.r; j++) for (let i = Math.floor(r.x - r.r); i <= r.x + r.r; i++) if (Math.hypot(i + .5 - r.x, j + .5 - r.z) < r.r + .2) g[j * W + i] = code(r.t);
      for (const b of this.blocks) {
        if (b.t !== 'L') { box(b.x, b.z, b.w, b.d, b.t); continue; }
        for (let j = b.z; j < b.z + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) if (!IS_SOLID[g[j * W + i]]) low[j * W + i] = b.h;
      }
    }
    at(x, z) { const i = Math.floor(x), j = Math.floor(z); return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i; }
    ch(x, z) { const k = this.at(x, z); return k < 0 ? '#' : String.fromCharCode(this.grid[k]); }
    solid(x, z) { const k = this.at(x, z); return k < 0 || IS_SOLID[this.grid[k]] === 1; }
    /** 낮은 장애물의 높이(m). 없으면 0 */
    lowAt(x, z) { const k = this.at(x, z); return k < 0 ? 0 : this.low[k]; }
    /** 카메라가 올라갈 수 있는 높이: 문틀 아래, 천장 배관 아래. 건물 밖은 끝이 없다 */
    ceiling(x, z) {
      const hit = r => x >= r[0] && x < r[0] + r[2] && z >= r[1] && z < r[1] + r[3];
      for (const h of this.site.halls) { if (!hit([h.x, h.z, h.w, h.d])) continue; const big = h.hi > 10; return h.doors.some(hit) ? (big ? 4.4 : 3.2) : h.gaps.some(hit) ? 2.8 : big ? h.hi - 1.6 : 3.6; }
      return Infinity;
    }
    roofed(x, z) { const k = this.at(x, z); return k >= 0 && this.grid[k] === ROOF; }
    /** 선원에서 (x,z)까지 직선이 콘크리트를 지나는 길이(m). 직선이 지나는 칸을 하나씩 따라가며 잰다 */
    wallLength(sx, sz, x, z) {
      const dx = x - sx, dz = z - sz, L = Math.hypot(dx, dz); if (L < 1e-6) return 0;
      const g = this.grid, W = this.w, ix = dx > 0 ? 1 : -1, iz = dz > 0 ? 1 : -1, ux = Math.abs(L / dx), uz = Math.abs(L / dz);
      let i = Math.floor(sx), j = Math.floor(sz), tx = (dx > 0 ? i + 1 - sx : sx - i) * ux, tz = (dz > 0 ? j + 1 - sz : sz - j) * uz, t = 0, hit = 0; if (!(tx >= 0)) tx = Infinity; if (!(tz >= 0)) tz = Infinity;
      while (t < L) {
        const n = Math.min(tx, tz, L); if (n > 1.6 && IS_SHIELD[g[j * W + i]]) hit += n - Math.max(t, 1.6);   // 선원이 놓인 벽면(1.6 m 안쪽)은 세지 않는다
        t = n; if (tx < tz) { tx += ux; i += ix; } else { tz += uz; j += iz; }
      }
      return hit;
    }
    /** 고정 선원이 (x,z)에 만드는 선량률 */
    pointRate(x, z) {
      let sum = 0;
      for (const s of this.sources || []) {
        const v = inverseSquare(s.S, Math.max(1, Math.hypot(x - s.x, z - s.z))); if (v < this.scale[0] * .01) continue; // 1 m보다 가까이는 재지 않는다
        sum += v * halfLayers(this.wallLength(s.x, s.z, x, z) * this.hvlPerMeter);
      }
      return sum;
    }
    /** 연기(플룸)가 (x,z)에 만드는 선량률. 실내에서는 shelter만큼 줄어든다 */
    plumeRate(x, z) {
      const p = this.plume; if (!p) return 0; const w = Plume.toWind(x - p.x, z - p.z, p.toDeg);
      return p.peakRate * Plume.conc(p, w.x, w.y) / p.max * (this.roofed(x, z) ? this.shelter || 1 : 1);
    }
    /** 벽과 지붕이 하나도 없다고 치고 계산한 선량률. 지금 값과 견주면 차폐가 얼마나 줄여 주는지 알 수 있다 */
    openRate(x, z) {
      let sum = this.background; for (const s of this.sources || []) sum += inverseSquare(s.S, Math.max(1, Math.hypot(x - s.x, z - s.z)));
      if (this.plume) sum += this.plumeRate(x, z) / (this.roofed(x, z) ? this.shelter || 1 : 1); return sum;
    }
    /** (x,z)에서의 선량률(µSv/h) = 자연방사선 + 사고로 더해진 가상 값 */
    rate(x, z) { return this.background + this.pointRate(x, z) + this.plumeRate(x, z); }
    /** 모든 칸의 선량률. 고정 선원은 한 번만 계산하고, 바람이 바뀌면 연기만 다시 계산한다 */
    field() {
      const W = this.w, D = this.d, N = W * D;
      if (!this.base) { this.base = new Float32Array(N); for (let k = 0; k < N; k++) if (!IS_SOLID[this.grid[k]]) this.base[k] = this.pointRate(k % W + .5, (k / W | 0) + .5); }
      const tag = this.plume ? this.plume.toDeg : 0; if (this.now && this.nowTag === tag) return this.now;
      const f = this.now = new Float32Array(N); this.nowTag = tag; for (let k = 0; k < N; k++) f[k] = this.background + this.base[k] + (this.plume ? this.plumeRate(k % W + .5, (k / W | 0) + .5) : 0);
      return f;
    }
    /** 히트맵 텍스처용 격자(0~255). 벽 칸은 옆 칸 값을 받아 벽면에도 색이 묻게 한다 */
    bake() {
      const W = this.w, D = this.d, f = this.field(), out = new Uint8Array(W * D);
      for (let k = 0; k < W * D; k++) {
        let v = f[k]; if (IS_SOLID[this.grid[k]]) { const x = k % W; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = x + a, j = (k / W | 0) + b; if (i >= 0 && j >= 0 && i < W && j < D && !IS_SOLID[this.grid[j * W + i]]) v = Math.max(v, f[j * W + i]); } }
        out[k] = 255 * norm(v, this.scale);
      }
      return out;
    }
    /** 게임 속 1초를 실제 몇 시간으로 셀지 */
    get hoursPerSecond() { return this.minutesPerSecond / 60; }
  }

  const api = { inverseSquare, halfLayers, dose, RAMP, ramp, css, norm, num, text, neat, XRAY, xray, risk, percent, state, Level };
  root.Dose = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
