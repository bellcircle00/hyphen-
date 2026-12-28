/* nn.js — 작은 신경망 계산기
 *
 * 학습은 ml/ 폴더의 파이썬(PyTorch)이 하고, 이 파일은 배운 가중치(JSON)를 읽어 답을 내는 계산(순전파)만 한다.
 * 외부 라이브러리를 쓰지 않는다. 파이썬과 답이 같은지는 tests/nn.test.js가 층마다 견준다.
 *
 * 쓰는 법
 *   const net = NN.load(json);   // 가중치 JSON을 읽고 크기가 맞는지 확인한다
 *   NN.run(net, [100]);          // 답(숫자 배열)
 *   NN.trace(net, [100]);        // 층마다의 출력까지. CNN의 특징 지도를 그릴 때 쓴다
 *   NN.count(net);               // 손잡이(가중치와 편향) 수와 계산식
 *   NN.outside(net, [100]);      // 학습 범위를 벗어난 입력의 번호. 비어 있으면 모두 범위 안이다
 *   NN.distance(net, [100]);     // 입력의 조합이 배운 무리에서 얼마나 먼가. net.familiar.limit보다 크면 낯선 조합이다
 *
 * 값 묶음은 { shape, data } 꼴이다. shape는 [개수] 또는 [장수, 세로, 가로]이고,
 * data는 첫 장의 첫 줄부터 차례로 편 숫자 한 줄이다(PyTorch와 같은 순서).
 */
(function (root) {
  'use strict';
  const size = shape => shape.reduce((a, n) => a * n, 1);
  const stop = text => { throw new Error('nn.js: ' + text); };

  /** 소프트맥스: 점수를 합이 1인 확률로 바꾼다. 가장 큰 값을 먼저 빼도 답은 같고, 지수가 넘치지 않는다(강의자료 9주차 85쪽) */
  function softmax(a) {
    let max = -Infinity; for (const v of a) if (v > max) max = v;
    const e = Float64Array.from(a, v => Math.exp(v - max));
    let sum = 0; for (const v of e) sum += v;
    return e.map(v => v / sum);
  }

  /* ── 층의 종류 ──
     shape: 들어온 크기를 확인하고 나가는 크기를 알려 준다
     knobs: 손잡이 수와 계산식(손잡이가 있는 층만)
     run:   실제 계산 */
  const LAYER = {
    /** 모든 입력을 모든 뉴런에 잇는 층. 뉴런마다 가중합 + 편향을 낸다 */
    dense: {
      shape(L, s) { if (s.length !== 1 || s[0] !== L.in) stop(`dense 층은 입력 ${L.in}개를 기다리는데 [${s}]가 들어왔다`); return [L.out]; },
      knobs: L => ({ w: L.in * L.out, b: L.out, text: `${L.in}×${L.out}+${L.out}` }),
      run(L, x) {
        const y = new Float64Array(L.out);
        for (let o = 0; o < L.out; o++) {
          let sum = L.b[o];
          for (let i = 0; i < L.in; i++) sum += L.w[o * L.in + i] * x.data[i];
          y[o] = sum;
        }
        return y;
      }
    },

    /** 합성곱: 작은 돋보기(필터)를 한 칸씩 옮기며 겹친 칸끼리 곱해 더한다. 가장자리를 덧대지 않으므로 크기 = 그림 − 필터 + 1 (강의자료 13주차 41·42쪽) */
    conv2d: {
      shape(L, s) {
        if (s.length !== 3 || s[0] !== L.in) stop(`conv2d 층은 그림 ${L.in}장을 기다리는데 [${s}]가 들어왔다`);
        if (s[1] < L.k || s[2] < L.k) stop(`그림 ${s[1]}×${s[2]}이 필터 ${L.k}×${L.k}보다 작다`);
        return [L.out, s[1] - L.k + 1, s[2] - L.k + 1];
      },
      knobs: L => ({ w: L.out * L.in * L.k * L.k, b: L.out, text: L.in === 1 ? `${L.out}×(${L.k * L.k}+1)` : `${L.out}×(${L.in}×${L.k * L.k}+1)` }),
      run(L, x, [C, H, W]) {
        const [, h, w] = x.shape, k = L.k, y = new Float64Array(C * H * W);
        for (let o = 0; o < C; o++) for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
          let sum = L.b[o];
          for (let i = 0; i < L.in; i++) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++)
            sum += L.w[((o * L.in + i) * k + a) * k + b] * x.data[(i * h + r + a) * w + c + b];
          y[(o * H + r) * W + c] = sum;
        }
        return y;
      }
    },

    /** 최대 풀링: k×k 묶음마다 가장 큰 값만 남긴다. 나누어떨어지지 않는 끝줄은 버린다(PyTorch와 같다. 강의자료 13주차 44쪽) */
    maxpool2d: {
      shape(L, s) {
        if (s.length !== 3) stop(`maxpool2d 층은 그림을 기다리는데 [${s}]가 들어왔다`);
        if (s[1] < L.k || s[2] < L.k) stop(`그림 ${s[1]}×${s[2]}이 풀링 ${L.k}×${L.k}보다 작다`);
        return [s[0], Math.floor(s[1] / L.k), Math.floor(s[2] / L.k)];
      },
      run(L, x, [C, H, W]) {
        const [, h, w] = x.shape, k = L.k, y = new Float64Array(C * H * W);
        for (let o = 0; o < C; o++) for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
          let max = -Infinity;
          for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) max = Math.max(max, x.data[(o * h + r * k + a) * w + c * k + b]);
          y[(o * H + r) * W + c] = max;
        }
        return y;
      }
    },

    /** 펴기: 값은 그대로 두고 한 줄로 본다 */
    flatten: { shape: (L, s) => [size(s)], run: (L, x) => x.data },
    /** 꺾기: 음수를 0으로 */
    relu: { shape: (L, s) => s, run: (L, x) => x.data.map(v => v > 0 ? v : 0) },
    /** −1과 1 사이로 부드럽게 누르기 */
    tanh: { shape: (L, s) => s, run: (L, x) => x.data.map(Math.tanh) },
    softmax: { shape(L, s) { if (s.length !== 1) stop('softmax 앞에는 flatten이나 dense가 있어야 한다'); return s; }, run: (L, x) => softmax(x.data) }
  };

  /** 가중치 JSON을 읽는다. 층끼리 크기가 맞지 않거나 숫자가 빠졌으면 몇 번째 층인지 알려 주며 멈춘다 */
  function load(json) {
    if (!json || !Array.isArray(json.input) || !Array.isArray(json.layers)) stop('input과 layers가 있는 JSON이 아니다');
    const net = { name: json.name, input: json.input, norm: json.norm || null, range: json.range || null, familiar: json.familiar || null, meta: json.meta || {}, layers: [] };
    if (net.norm) for (const key of ['sub', 'div']) if (![1, size(net.input)].includes(net.norm[key].length)) stop(`norm.${key}의 개수가 입력 수와 다르다`);
    if (net.range) for (const key of ['min', 'max']) if (net.range[key].length !== size(net.input)) stop(`range.${key}의 개수가 입력 수와 다르다`);
    if (net.familiar) { const n = size(net.input); if (!(net.familiar.limit > 0) || !net.familiar.groups.every(g => g.mean.length === n && g.inv.length === n * n)) stop('familiar의 개수가 입력 수와 다르다'); }
    if (json.monitor) net.monitor = load(json.monitor); // 감시기가 입력을 그대로 보지 않고 따로 뽑은 특징을 볼 때(CNN). 층이 없는 작은 모델 꼴로 범위와 무리만 적는다
    let shape = json.input;
    json.layers.forEach((L, i) => {
      const kind = LAYER[L.type]; if (!kind) stop(`${i + 1}번째 층 '${L.type}'은 모르는 종류다`);
      try {
        const to = kind.shape(L, shape), one = { ...L, to };
        if (kind.knobs) {
          const n = kind.knobs(L);
          for (const key of ['w', 'b']) {
            const list = L[key] || [];
            if (list.length !== n[key]) stop(`${key}가 ${n[key]}개여야 하는데 ${list.length}개다`);
            if (!list.every(Number.isFinite)) stop(`${key}에 숫자가 아닌 값이 있다`); // 바꾸기 전에 본다. 바꾼 뒤에는 null이 0이 되어 알 수 없다
            one[key] = Float64Array.from(list);
          }
        }
        net.layers.push(one); shape = to;
      } catch (e) { throw new Error(`${e.message} (${i + 1}번째 층)`); }
    });
    return net;
  }

  /** 입력 다듬기: 필요하면 log₁₀을 취하고, (값 − sub) ÷ div로 0 근처의 비슷한 크기로 맞춘다(강의자료 13주차 24쪽) */
  function normalize(net, x) {
    if (x.length !== size(net.input)) stop(`입력이 ${size(net.input)}개여야 하는데 ${x.length}개다`);
    if (!x.every(Number.isFinite)) stop('입력에 숫자가 아닌 값이 있다');
    const n = net.norm, v = Float64Array.from(x);
    if (!n) return v;
    if (n.log10 && !v.every(a => a > 0)) stop('log10을 취하는 입력은 0보다 커야 한다');
    const at = (list, i) => list[list.length === 1 ? 0 : i];
    return v.map((a, i) => ((n.log10 ? Math.log10(a) : a) - at(n.sub, i)) / at(n.div, i));
  }

  /** 층마다의 출력을 모두 돌려준다. 첫 번째는 다듬은 입력이다 */
  function trace(net, x) {
    const out = [{ type: 'input', shape: net.input, data: normalize(net, x) }];
    for (const L of net.layers) out.push({ type: L.type, shape: L.to, data: LAYER[L.type].run(L, out[out.length - 1], L.to) });
    return out;
  }

  /** 마지막 답만 보통 배열로 돌려준다 */
  const run = (net, x) => { const t = trace(net, x); return Array.from(t[t.length - 1].data); };

  /** 손잡이 수. parts에는 층마다의 계산식이 있다. 예: { text: '1×16+16', n: 32 } */
  function count(net) {
    const parts = net.layers.filter(L => LAYER[L.type].knobs).map(L => { const k = LAYER[L.type].knobs(L); return { type: L.type, text: k.text, n: k.w + k.b }; });
    return { total: parts.reduce((a, p) => a + p.n, 0), parts };
  }

  /** 학습 범위 감시기: 배운 범위(range)를 벗어난 입력이 몇 번째인지 알려 준다. 신경망은 스스로 모른다고 하지 않으므로 따로 살핀다(강의자료 9주차 129쪽) */
  function outside(net, x) {
    if (!net.range) stop('학습 범위(range)가 적혀 있지 않은 모델이다');
    if (x.length !== size(net.input)) stop(`입력이 ${size(net.input)}개여야 하는데 ${x.length}개다`);
    return Array.from(x, (v, i) => v >= net.range.min[i] && v <= net.range.max[i] ? -1 : i).filter(i => i >= 0); // 숫자가 아닌 값도 범위 밖으로 본다
  }

  /** 가장 가까운 무리까지의 거리(마할라노비스 거리). 신호 하나하나는 범위 안이어도 조합이 낯설면 커진다.
      무리가 흩어진 방향과 정도(inv: 공분산의 역행렬)를 견주어 재므로, 1이면 흔한 만큼 떨어진 것이고 클수록 드물다 */
  function distance(net, x) {
    if (!net.familiar) stop('배운 분포(familiar)가 적혀 있지 않은 모델이다');
    if (x.length !== size(net.input)) stop(`입력이 ${size(net.input)}개여야 하는데 ${x.length}개다`);
    const n = x.length;
    return Math.min(...net.familiar.groups.map(g => { let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += (x[i] - g.mean[i]) * g.inv[i * n + j] * (x[j] - g.mean[j]); return Math.sqrt(Math.max(0, s)); }));
  }

  const api = { softmax, load, normalize, run, trace, count, outside, distance };
  root.NN = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
