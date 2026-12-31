/* world.js — 3D 장면. site.json의 건물 목록을 읽어 발전소 부지·실내·사람을 세운다.
 * 히트맵: 선량 격자(Level.bake)를 텍스처로 올리고, 모든 벽·바닥 재질이 그 값을 읽어 색을 덧칠한다.
 */
(function () {
  'use strict';
  const T = THREE, FONT = '"Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif';
  const C = { green: '#3be477', yellow: '#ffd02e', red: '#ff4a3d', blue: '#4b94ff', white: '#eef3f5' };

  /* ── 난수·무늬 ─────────────────────────────────────── */
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  /** 부드러운 얼룩 무늬(타일처럼 이어진다) */
  function noise(n, cells) {
    const g = Array.from({ length: cells * cells }, rnd), out = new Float32Array(n * n), s = t => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * cells, v = y / n * cells, i = u | 0, j = v | 0, a = s(u - i), b = s(v - j), q = (c, d) => g[(d % cells) * cells + (c % cells)];
      out[y * n + x] = (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    }
    return out;
  }
  function fbm(n, cells, oct) {
    const out = new Float32Array(n * n); let amp = 0.5, sum = 0;
    for (let o = 0; o < oct; o++) { const k = noise(n, cells << o); for (let i = 0; i < out.length; i++) out[i] += k[i] * amp; sum += amp; amp /= 2; }
    for (let i = 0; i < out.length; i++) out[i] /= sum;
    return out;
  }
  function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
  function texture(c, repeat) {
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; if (World.soft) t.minFilter = T.LinearMipmapNearestFilter; } return t; // 그래픽 장치가 없으면 벽과 바닥의 그림을 한 겹만 읽는다(30% 빠름). 간판은 그대로라 글자가 또렷하다
  }
  /** 사진(js/photos.js)을 n×n번 깔고 색을 입힌 뒤, 그 위에 이음매·띠·물 자국을 그린다 */
  function photo(name, size, n, tint, extra) {
    return canvas(size, size, (g, w) => {
      const p = Photos.img[name], q = w / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.drawImage(p, i * q, j * q, q, q);
      if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(0, 0, w, w); g.globalCompositeOperation = 'source-over'; } if (extra) extra(g, w);
    });
  }
  /** 위에서 아래로 흐른 물 자국 */
  function drips(g, w, n, top, long, dark) { for (let i = 0; i < n; i++) { const x = rnd() * w, y = top(i), l = long * (.3 + rnd() * .7), s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, `rgba(48,42,34,${dark})`); s.addColorStop(1, 'rgba(48,42,34,0)'); g.fillStyle = s; g.fillRect(x, y, 2 + rnd() * 7, l); } }
  const line = (g, x0, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };

  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const wet = fbm(256, 4, 4), spot = fbm(512, 5, 5), seam = 'rgba(38,40,42,.55)';
    TEX = {
      // 실내 복도 벽(4 m × 천장 높이): 위는 밝은 칠, 아래는 때가 덜 타는 연녹색 칠, 사이에 초록 띠(발표자료 백색비상 화면), 걸레받이
      corridor: texture(photo('plaster', 1024, 2, '#efece2', (g, w) => {
        g.globalCompositeOperation = 'multiply'; g.fillStyle = '#c3d2c4'; g.fillRect(0, w * .7, w, w * .3); g.globalCompositeOperation = 'source-over';
        g.fillStyle = 'rgba(30,104,72,.9)'; g.fillRect(0, w * .672, w, w * .03); g.fillStyle = 'rgba(52,58,58,.88)'; g.fillRect(0, w * .968, w, w * .032); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, w * .966, w, 2);
        line(g, 2, 0, 2, w * .966, 3, 'rgba(60,62,60,.32)'); line(g, 6, 0, 6, w * .966, 2, 'rgba(255,255,255,.4)'); drips(g, w, 9, () => 0, w * .3, .1);
        for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(50,46,40,${.05 + rnd() * .1})`; g.fillRect(rnd() * w, w * (.86 + rnd() * .1), 20 + rnd() * 110, 1.5 + rnd() * 2.5); }
      }), true),
      plank: texture(photo('plank', 512, 1, '#e8dcc6'), true),
      concrete: texture(photo('concrete', 1024, 1), true),
      block: texture(photo('concrete', 512, 1, '#e6e4de', (g, w) => { for (let r = 0; r < 4; r++) { line(g, 0, r * w / 4 + 2, w, r * w / 4 + 2, 5, seam); const o = r % 2 ? w / 4 : 0; for (let i = 0; i < 3; i++) line(g, o + i * w / 2, r * w / 4, o + i * w / 2, (r + 1) * w / 4, 5, seam); } }), true),
      steel: texture(canvas(512, 512, (g, w) => { g.translate(w / 2, w / 2); g.rotate(Math.PI / 2); g.drawImage(Photos.img.shutter, -w / 2, -w / 2, w, w); }), true),
      wall: texture(photo('concrete', 1024, 1), true),
      siding: texture(photo('siding', 512, 1), true),
      tank: texture(photo('plaster', 512, 1, null, (g, w) => { line(g, 0, 2, w, 2, 4, 'rgba(70,76,78,.5)'); line(g, 0, 6, w, 6, 2, 'rgba(255,255,255,.5)'); line(g, 2, 0, 2, w, 3, 'rgba(70,76,78,.4)'); drips(g, w, 12, () => 0, w * .7, .12); }), true),
      floor: texture(photo('slab', 1024, 1, null, (g, w) => { line(g, 0, 2, w, 2, 4, seam); line(g, 2, 0, 2, w, 4, seam); line(g, 0, w / 2, w, w / 2, 3, 'rgba(38,40,42,.4)'); line(g, w / 2, 0, w / 2, w, 3, 'rgba(38,40,42,.4)'); }), true),
      // 실내 바닥: 방수 칠(에폭시)을 한 매끈한 바닥, 로비는 60 cm 타일
      epoxy: texture(photo('epoxy', 512, 1, null, (g, w) => { for (let i = 0; i < 30; i++) { g.strokeStyle = `rgba(40,44,44,${.03 + rnd() * .05})`; g.lineWidth = 1 + rnd() * 3; g.beginPath(); const x = rnd() * w, y = rnd() * w; g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 80 - 40, y + rnd() * 80 - 40, x + rnd() * 220 - 110, y + rnd() * 220 - 110); g.stroke(); } }), true),
      tile: texture(photo('plaster', 1024, 2, null, (g, w) => { const q = w / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = rnd(); g.fillStyle = v > .5 ? `rgba(255,255,255,${(v - .5) * .16})` : `rgba(60,64,64,${(.5 - v) * .16})`; g.fillRect(i * q, j * q, q, q); } for (let i = 0; i < 1700; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '70,74,74' : '255,255,255'},.16)`; g.fillRect(rnd() * w, rnd() * w, 3, 3); } for (let i = 0; i < 4; i++) { line(g, 0, i * q + 1, w, i * q + 1, 3, 'rgba(72,74,72,.5)'); line(g, i * q + 1, 0, i * q + 1, w, 3, 'rgba(72,74,72,.5)'); } }), true),
      // 로비 천장: 60 cm 텍스 천장판과 알루미늄 틀
      ceil: texture(photo('plaster', 512, 1, null, (g, w) => { for (let i = 0; i < 1500; i++) { g.fillStyle = 'rgba(90,90,86,.22)'; g.fillRect(rnd() * w, rnd() * w, 2, 2); } for (let i = 0; i < 2; i++) { line(g, 0, i * w / 2 + 3, w, i * w / 2 + 3, 6, 'rgba(235,236,232,1)'); line(g, 0, i * w / 2 + 7, w, i * w / 2 + 7, 2, 'rgba(80,82,80,.55)'); line(g, i * w / 2 + 3, 0, i * w / 2 + 3, w, 6, 'rgba(235,236,232,1)'); line(g, i * w / 2 + 7, 0, i * w / 2 + 7, w, 2, 'rgba(80,82,80,.55)'); } }), true),
      asphalt: texture(photo('asphalt', 1024, 1), true),
      grass: texture(photo('grass', 1024, 1), true),
      gravel: texture(photo('gravel', 512, 1), true),
      pine: texture(Photos.img.pine),
      // 넓은 면의 얼룩: 빨강은 뭉게뭉게한 얼룩, 초록은 벽을 타고 내린 자국. 같은 사진이 되풀이되는 티를 없앤다
      grime: (() => { const c = canvas(512, 512, (g, w) => { const d = g.createImageData(w, w); for (let x = 0; x < w; x++) { let run = 0; for (let y = 0; y < w; y++) { const k = y * w + x; run = Math.max(run * .994, spot[((y * 3) % w) * w + (x * 5) % w] > .66 ? spot[(x * 7) % w] : 0); d.data.set([Math.max(0, Math.min(255, 128 + (spot[k] - .5) * 520)), 255 * run, 0, 255], k * 4); } } g.putImageData(d, 0, 0); }), q = new T.CanvasTexture(c); q.wrapS = q.wrapT = T.RepeatWrapping; return q; })(),
      // 젖은 바닥: 거칠기가 낮은 곳이 물웅덩이처럼 하늘을 비춘다
      wet: (() => { const t = new T.CanvasTexture(canvas(256, 256, (g, w) => { const d = g.createImageData(w, w); for (let i = 0; i < w * w; i++) { const v = wet[i] < .43 ? 40 : Math.min(225, 40 + (wet[i] - .43) * 1700); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); })); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(.45, .45); return t; })(),
      fence: texture(canvas(128, 128, (g, w) => { g.strokeStyle = 'rgba(150,160,165,.9)'; g.lineWidth = 2.4; for (let i = -w; i < w * 2; i += 21.333) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + w, w); g.moveTo(i + w, 0); g.lineTo(i, w); g.stroke(); } }), true),
      puff: new T.CanvasTexture(canvas(128, 128, (g, w) => { const s = g.createRadialGradient(64, 64, 4, 64, 64, 62); s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(.5, 'rgba(255,255,255,.35)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, w, w); }))
    };
    return TEX;
  }

  /* ── 재질: 히트맵과 햇빛 그림자 ─────────────────────── */
  // uDose 한 장에 넷을 담는다. R 선량(색), G 벽 근처의 어둑함, B 땅에 드는 햇빛, A 그늘의 높이(js/shade.js). 그래서 그림자를 넣어도 그림을 더 읽지 않는다
  const U = { uDose: { value: null }, uB: { value: new T.Vector2(1, 1) }, uXR: { value: 1 }, uFall: { value: 0.03 }, uAO: { value: 1 }, uGrime: { value: null } };
  const glslRamp = 'vec3 heat(float t){vec3 c=vec3(' + Dose.RAMP[0][1].map(v => (v / 255).toFixed(3)) + ');' +
    Dose.RAMP.slice(1).map((s, i) => `c=mix(c,vec3(${s[1].map(v => (v / 255).toFixed(3))}),clamp((t-${Dose.RAMP[i][0].toFixed(3)})/${(s[0] - Dose.RAMP[i][0]).toFixed(3)},0.,1.));`).join('') + 'return c;}';
  const lights = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=sunK;');
  /** 재질에 그림자를 넣는다. o.hot이 있으면 선량 색도 칠한다. o.kind: floor 바닥(벽 근처가 어둑함), wall 벽(아래쪽이 어둑함), dirt: 넓은 얼룩 */
  function shaded(m, o) {
    const u = { uHot: o.hot, uAmt: { value: o.amount === undefined ? .8 : o.amount } }, H = !!o.hot, k = o.kind || ''; m.userData.shade = true;
    m.onBeforeCompile = (s, plain) => {
      Object.assign(s.uniforms, U, H ? u : {}); const dirt = o.dirt && plain !== true; // 단순한 재질에서는 얼룩을 빼서 그림을 한 번 덜 읽는다
      s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpz=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpz=instanceMatrix*wpz;\n#endif\nvWp=(modelMatrix*wpz).xyz;');
      s.fragmentShader = 'varying vec3 vWp;uniform sampler2D uDose;uniform vec2 uB;' + (dirt ? 'uniform sampler2D uGrime;' : '') + (H ? 'uniform float uXR,uFall,uHot,uAO,uAmt;' + glslRamp : '') + '\n' + s.fragmentShader
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec4 dq=texture2D(uDose,vWp.xz/uB);
          float sunK=${k === 'floor' ? 'dq.b' : 'mix(dq.b,clamp(vWp.y-dq.a*80.+.5,0.,1.),clamp(vWp.y*1.25-.12,0.,1.))'};
          ${dirt ? (k === 'wall' ? 'vec2 gq=texture2D(uGrime,vec2(vWp.x+vWp.z,vWp.y)*vec2(.041,.05)).rg;diffuseColor.rgb*=(.9+.2*gq.r)*(1.-.2*gq.g);' : 'float gq=texture2D(uGrime,vWp.xz*.023).r;diffuseColor.rgb*=.82+.36*gq;') : ''}`)
        .replace('#include <lights_fragment_begin>', lights)
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          ${k === 'floor' ? 'gl_FragColor.rgb*=1.-.45*dq.g;' : k === 'wall' ? 'gl_FragColor.rgb*=mix(.7,1.,smoothstep(-.1,1.1,vWp.y));' : ''}
          ${H ? `float ht=dq.r-max(0.,vWp.y-2.2)*uFall; ht=max(ht,uHot);
          float ha=smoothstep(.03,.56,ht)*uXR*uAmt;
          if(ha>0.){float lum=dot(gl_FragColor.rgb,vec3(.3,.59,.11));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,heat(ht)*(.38+1.55*lum),ha);}` : ''}`);
    };
    m.customProgramCacheKey = () => 'shade' + (H ? 1 : 0) + k + (o.dirt ? 1 : 0); return m;
  }
  /** 선량 색이 묻는 재질. kind를 주지 않으면 바닥은 ao, 나머지는 그냥 물건으로 본다 */
  function heatMat(opt, hot, ao, amount, kind) { const o = Object.assign({ roughness: .85, metalness: 0 }, opt), dirt = o.dirt; delete o.dirt; return shaded(new T.MeshStandardMaterial(o), { hot: { value: hot || 0 }, amount, kind: kind || (ao ? 'floor' : ''), dirt }); }
  const std = o => shaded(new T.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o)), {});
  const glow = (c, o) => new T.MeshBasicMaterial(Object.assign({ color: c }, o));

  /* ── 도형 ──────────────────────────────────────────── */
  /** 상자 여러 개를 하나로 합친다. 무늬는 실제 크기(tile m)에 맞춰 반복된다. */
  function boxes(list, tu, tv) {
    const P = [], N = [], UV = [], I = [];
    const quad = (a, b, c, d, n, uv) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); UV.push(...uv); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    for (const [x0, y0, z0, x1, y1, z1] of list) {
      const h = [y0 / tv, y1 / tv], f = (a, b) => [a / tu, h[0], b / tu, h[0], b / tu, h[1], a / tu, h[1]];
      quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], f(x0, x1));
      quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], f(-x1, -x0));
      quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], f(-z1, -z0));
      quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], f(z0, z1));
      quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [x0 / tu, z1 / tv, x1 / tu, z1 / tv, x1 / tu, z0 / tv, x0 / tu, z0 / tv]);
      quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0 / tu, z0 / tv, x1 / tu, z0 / tv, x1 / tu, z1 / tv, x0 / tu, z1 / tv]);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I); return g;
  }
  /** 격자의 한 구역에서 같은 글자가 모인 칸을 큰 직사각형들로 묶는다 */
  function cells(lv, ch, x, z, w, d) {
    const used = new Uint8Array(w * d), out = [], c = ch.charCodeAt(0), has = (i, j) => i < w && j < d && !used[j * w + i] && lv.grid[(z + j) * lv.w + x + i] === c;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      if (!has(i, j)) continue; let i1 = i, j1 = j; while (has(i1 + 1, j)) i1++;
      grow: for (;;) { for (let k = i; k <= i1; k++) if (!has(k, j1 + 1)) break grow; j1++; }
      for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) used[b * w + a] = 1;
      out.push({ x0: x + i, z0: z + j, x1: x + i1 + 1, z1: z + j1 + 1 });
    }
    return out;
  }
  /** 막대 여러 개([시작, 끝, 반지름])를 하나로 합친다: 배관, 난간, 철탑, 전선 */
  function rods(list, n) {
    const P = [], N = [], I = [], up = new T.Vector3(0, 1, 0), sx = new T.Vector3(1, 0, 0), v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), q = new T.Vector3();
    for (const [p0, p1, r] of list) {
      v.subVectors(p1, p0).normalize(); a.crossVectors(v, Math.abs(v.y) > .9 ? sx : up).normalize(); b.crossVectors(v, a); const k = P.length / 3;
      for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; q.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); for (const p of [p0, p1]) { P.push(p.x + q.x * r, p.y + q.y * r, p.z + q.z * r); N.push(q.x, q.y, q.z); } const j = (i + 1) % n; I.push(k + i * 2, k + j * 2, k + i * 2 + 1, k + j * 2, k + j * 2 + 1, k + i * 2 + 1); }
      if (n > 6 && r > .1) for (const [p, e] of [[p0, -1], [p1, 1]]) { const c = P.length / 3; P.push(p.x, p.y, p.z); N.push(v.x * e, v.y * e, v.z * e); for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; q.copy(a).multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)); P.push(p.x + q.x * r, p.y + q.y * r, p.z + q.z * r); N.push(v.x * e, v.y * e, v.z * e); const j = (i + 1) % n; e > 0 ? I.push(c, c + 1 + i, c + 1 + j) : I.push(c, c + 1 + j, c + 1 + i); } } // 굵은 막대는 양 끝을 막는다
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  const flat = (x0, z0, x1, z1, y, tile, up) => { const g = new T.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(up === false ? Math.PI / 2 : -Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); return g; };
  function pipe(a, b, r, mat) { const v = new T.Vector3().subVectors(b, a), m = new T.Mesh(new T.CylinderGeometry(r, r, v.length(), 10), mat); m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()); return m; }

  /* ── 표지판 ────────────────────────────────────────── */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  /** XR 안내판(항상 카메라를 본다) */
  function arPanel(text, icon, color, wide, above) {
    const W = 512, H = 168, c = canvas(W, H, g => {
      rr(g, 5, 5, W - 10, H - 10, 20); g.fillStyle = 'rgba(8,20,28,.82)'; g.fill(); g.lineWidth = 6; g.strokeStyle = color; g.stroke();
      drawIcon(g, icon, 28, 40, 88, color); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.font = `700 52px ${FONT}`;
      const L = text.split('\n'); L.forEach((s, i) => g.fillText(s, 140, H / 2 + (i - (L.length - 1) / 2) * 60, W - 160));
    });
    const s = new T.Sprite(new T.SpriteMaterial({ map: texture(c), depthTest: !above, depthWrite: false, transparent: true, fog: false }));
    s.scale.set(wide, wide * H / W, 1); if (above) s.renderOrder = 9; return s;
  }
  function board(w, h, draw, emissive) {
    const t = texture(canvas(Math.round(w * 220), Math.round(h * 220), draw));
    return new T.Mesh(new T.PlaneGeometry(w, h), emissive ? glow('#fff', { map: t }) : heatMat({ map: t, roughness: .6 }, 0, false, .34));
  }
  const center = (g, s, x, y, size, color, weight) => { g.font = `${weight || 700} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  function warnTri(g, x, y, s, bg, fg) { g.beginPath(); g.moveTo(x, y - s * .56); g.lineTo(x + s * .6, y + s * .46); g.lineTo(x - s * .6, y + s * .46); g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * .12; g.strokeStyle = fg; g.stroke(); g.fillStyle = bg; g.fill(); drawIcon(g, 'trefoil', x - s * .27, y - s * .14, s * .54, fg); }

  function isolationDoor(red) {
    const G = new T.Group(), W = 2.1, H = 2.75;
    const frame = heatMat({ color: red ? '#3b2623' : '#5f6466', roughness: .5, metalness: .5 });
    G.add(new T.Mesh(boxes([[-W / 2 - .28, 0, -.1, -W / 2, H + .3, .22], [W / 2, 0, -.1, W / 2 + .28, H + .3, .22], [-W / 2, H, -.1, W / 2, H + .3, .22]], 2, 2), frame));
    const d = board(W, H, (g, w, h) => {
      g.fillStyle = red ? '#46201b' : '#7f8587'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'multiply'; g.drawImage(Photos.img.plaster, 0, 0, w, w); g.drawImage(Photos.img.plaster, 0, w, w, w); g.globalCompositeOperation = 'source-over'; drips(g, w, 14, () => rnd() * h * .6, h * .3, .16);
      g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 6; rr(g, 16, 16, w - 32, h - 24, 18); g.stroke(); rr(g, w * .2, h * .77, w * .6, h * .17, 8); g.stroke();
      if (red) { g.strokeStyle = '#ff5a48'; g.lineWidth = 5; rr(g, w * .14, h * .2, w * .72, h * .5, 8); g.fillStyle = 'rgba(30,4,2,.75)'; g.fill(); g.stroke(); center(g, '고선량 구역', w / 2, h * .28, 58, '#ff7a6a'); warnTri(g, w / 2, h * .46, 120, '#2a0603', '#ff5a48'); center(g, '접근금지', w / 2, h * .62, 64, '#ff7a6a'); }
      else {
        rr(g, w * .3, h * .16, w * .4, h * .13, 14); g.fillStyle = '#1b2326'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#565c5e'; g.stroke();
        g.fillStyle = '#d9d9d2'; g.fillRect(w * .24, h * .065, w * .52, h * .07); center(g, '설비격리구역', w / 2, h * .1, 42, '#15191a');
        warnTri(g, w / 2, h * .42, 130, '#f8c91c', '#15191a'); g.fillStyle = '#e2e0d6'; g.fillRect(w * .19, h * .55, w * .62, h * .17); center(g, '방사선관리구역', w / 2, h * .59, 44, '#15191a'); center(g, '출입통제', w / 2, h * .67, 54, '#c4210f', 900);
      }
      g.fillStyle = '#c9ccca'; rr(g, w * .06, h * .5, w * .1, h * .03, 6); g.fill();
    });
    d.position.set(0, H / 2, .06); G.add(d); return G;
  }

  /* ── 차량(사람은 people.js, crowd.js) ─────────────────────────────────────── */
  /** 내 얼굴에 XR 고글을 씌운다. 머리뼈에 붙어서 고개를 따라 움직인다 */
  function visor(p) {
    const h = p.userData.bone('Head'), G = new T.Group(), add = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); G.add(o); return o; }, dark = std({ color: '#15181b', roughness: .55 });
    add(new T.BoxGeometry(.165, .075, .06), dark, 0, 0, -.012); add(new T.BoxGeometry(.145, .05, .012), std({ color: '#0a1512', roughness: .12, metalness: .3, emissive: '#2fd873', emissiveIntensity: .38 }), 0, 0, -.045); for (const x of [-.083, .083]) add(new T.BoxGeometry(.012, .03, .15), dark, x, .002, .07);
    p.updateMatrixWorld(true); const c = h.getWorldPosition(new T.Vector3()); G.position.set(c.x, c.y + .075, c.z - .115); p.add(G); p.updateMatrixWorld(true); h.attach(G);
  }

  function vehicle(v) {
    const G = new T.Group(), bus = v.type === 'bus', L = bus ? 9 : 5.6, W = bus ? 2.5 : 2.1, H = bus ? 3 : 2.5;
    const side = canvas(1024, 340, (g, w, h) => {
      g.fillStyle = bus ? '#d9dcd8' : '#eef0ec'; g.fillRect(0, 0, w, h); g.fillStyle = bus ? '#de4a12' : '#2f9e58'; g.fillRect(0, h * .56, w, h * .13); if (!bus) { g.fillStyle = '#e8b51c'; g.fillRect(0, h * .69, w, h * .07); }
      g.fillStyle = '#1c2730'; if (bus) for (let i = 0; i < 7; i++) { rr(g, 28 + i * 141, h * .13, 124, h * .36, 10); g.fill(); } else { rr(g, w * .06, h * .14, w * .24, h * .34, 10); g.fill(); rr(g, w * .74, h * .14, w * .2, h * .34, 10); g.fill(); }
      center(g, bus ? '비상 대피 버스' : '구급차', w * (bus ? .5 : .52), h * (bus ? .84 : .33), bus ? 52 : 66, bus ? '#22282b' : '#c4210f', 900);
    });
    const sm = std({ map: texture(side), roughness: .4 }), body = std({ color: bus ? '#d9dcd8' : '#eef0ec', roughness: .4 }), b = new T.Mesh(new T.BoxGeometry(L, H - .45, W), [body, body, body, body, sm, sm]); b.position.y = H / 2 + .2; G.add(b);
    const glass = std({ color: '#141d24', roughness: .15 }), dark = std({ color: '#101214' });
    for (const s of [-1, 1]) { const w = new T.Mesh(new T.PlaneGeometry(W * .86, H * .34), glass); w.position.set(s * (L / 2 + .012), H * .68, 0); w.rotation.y = s * Math.PI / 2; G.add(w); for (const lx of [-.62, .62]) { const l = new T.Mesh(new T.CircleGeometry(.13, 12), glow(s > 0 ? '#fff4d0' : '#ff3524')); l.position.set(s * (L / 2 + .016), .82, lx * W * .55); l.rotation.y = s * Math.PI / 2; G.add(l); } }
    for (const x of [-L * .32, L * .32]) for (const z of [-W / 2 + .05, W / 2 - .05]) { const w = new T.Mesh(new T.CylinderGeometry(.46, .46, .28, 18), dark); w.rotation.x = Math.PI / 2; w.position.set(x, .46, z); G.add(w); }
    if (!bus) { G.userData.beacons = [-.5, .5].map((z, i) => { const m = new T.Mesh(new T.BoxGeometry(.3, .16, .6), glow(i ? '#37ff7a' : '#ff3b2a')); m.position.set(L * .28, H + .06, z); G.add(m); return m; }); }
    G.position.set(v.x, 0, v.z); G.rotation.y = v.turn; return G;
  }

  /* ── 배기통·하늘 ─────────────────────────── */
  function stack(S, x, z, h, hot, y0) {
    const m = heatMat({ color: '#8f9694', roughness: .5, metalness: .3 }, hot, false, hot ? .8 : 0), g = new T.Group();
    g.add(new T.Mesh(new T.CylinderGeometry(1.05, 1.5, h, 20).translate(0, h / 2, 0), m));
    for (let i = 1; i < 6; i++) { const r = new T.Mesh(new T.TorusGeometry(1.52 - i * .075, .12, 6, 24), m); r.rotation.x = Math.PI / 2; r.position.y = h * i / 6; g.add(r); }
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78, b = h * .55; g.add(pipe(new T.Vector3(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6), new T.Vector3(Math.cos(a) * 1.2, b, Math.sin(a) * 1.2), .13, m)); for (let k = 1; k < 4; k++) { const q = k / 4, R = 3.6 - 2.4 * q, a2 = a + Math.PI / 2; g.add(pipe(new T.Vector3(Math.cos(a) * R, b * q, Math.sin(a) * R), new T.Vector3(Math.cos(a2) * R, b * q, Math.sin(a2) * R), .07, m)); } }
    g.position.set(x, y0, z); S.add(g); return m;
  }
  /* 하늘: 사진(js/photos.js)과 빛. low는 지평선의 색(안개), at은 사진에서 해가 있는 자리(0~1), up은 해의 높이(도), sun·sky는 햇빛과 하늘빛의 세기, tint는 사진에 입히는 색 */
  const SKY = {
    clear: { top: [58, 112, 178], low: [206, 222, 232], at: .596, up: 51, sun: 4, sky: 2.1, warm: '#fff0d6', cool: '#cfe0f5', floor: '#8a8272', tint: '#ffffff', haze: 'rgba(206,224,238,.2)' },   // 평상시 견학: 맑은 날
    yard: { top: [98, 105, 118], low: [186, 188, 192], at: .223, up: 55, sun: 1.5, sky: 2.3, warm: '#fbf3e4', cool: '#ccd4de', floor: '#54524d', tint: '#f2f4f8' },   // 백색비상: 흐린 날
    storm: { top: [40, 46, 57], low: [132, 130, 130], at: .457, up: 40, sun: 1, sky: 2.5, warm: '#e9e6dd', cool: '#bcc6d4', floor: '#43413e', tint: '#aab2bf' },   // 청색비상: 짙게 흐린 하늘
    smoke: { top: [36, 32, 34], low: [134, 108, 92], at: .457, up: 40, sun: .7, sky: 2.1, warm: '#ffd9b8', cool: '#c4bdb8', floor: '#43392f', tint: '#a88f80' }      // 적색비상: 연기에 가린 하늘
  }; SKY.plant = SKY.yard;
  const HORIZON = 1064 / 2048; // 하늘 사진은 위에서부터 지평선 조금 아래까지만 있다
  /** 하늘 사진 한 장으로 둥근 하늘(dome)과, 물건에 비칠 하늘(env)을 만든다. 사진의 해가 햇빛이 오는 쪽(turn)에 오게 돌린다 */
  function skyPair(name, turn) {
    const s = SKY[name], p = Photos.skyOf(name), W = p ? p.width : 512, H = p ? p.height : 266, shift = ((turn - s.at) % 1 + 1) % 1;
    const c = canvas(W, H, (g, w, h) => {
      if (p) for (const k of [0, -1]) g.drawImage(p, (shift + k) * w, 0); else { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, `rgb(${s.top})`); q.addColorStop(1, `rgb(${s.low})`); g.fillStyle = q; g.fillRect(0, 0, w, h); }
      if (p) { g.globalCompositeOperation = 'multiply'; g.fillStyle = s.tint; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; if (s.haze) { g.fillStyle = s.haze; g.fillRect(0, 0, w, h); } }
    });
    const a = c.getContext('2d').getImageData(0, Math.round(H * .955), W, 3).data, low = [0, 0, 0]; for (let i = 0; i < a.length; i++) if (i % 4 < 3) low[i % 4] += a[i] / (a.length / 4);
    return { dome: c, low, env: canvas(512, 256, (g, w, h) => { g.fillStyle = `rgb(${low.map(v => v * .42 | 0)})`; g.fillRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h * HORIZON); }) };
  }

  /* ── 초록 안내선 ───────────────────────────────────── */
  const guideMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 1 }, uL: { value: 1 } },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float uT,uA,uL;void main(){float s=abs(v.x),p=mod(v.y-uT*2.2,3.4);
      float body=smoothstep(.2,.14,s),head=p<1.1?smoothstep(.05,-.02,s-(1.1-p)/1.1*.92):0.;
      float g=exp(-s*s*5.)*.34;float a=max(max(body*.62,head),g)*smoothstep(.2,1.6,v.y)*smoothstep(0.,1.,uL-v.y);
      gl_FragColor=vec4(mix(vec3(.05,.85,.3),vec3(.6,1.,.7),max(head*.55,body*.4)),a*uA);}`
  });
  function guideMesh(pts, lv) {
    const P = [], V = [], I = []; let d = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L * .52, nz = (b.x - a.x) / L * .52;
      if (i) d += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const y = .07 + lv.lowAt(p.x, p.z); P.push(p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz); V.push(1, d, -1, d); if (i) { const k = i * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(V, 2)); g.setIndex(I); guideMat.uniforms.uL.value = d;
    const m = new T.Mesh(g, guideMat); m.frustumCulled = false; m.renderOrder = 3; return m;
  }

  /* ── 조립: site.json의 건물 목록으로 발전소 부지 전체를 세운다 ──────────── */
  function build(lv, renderer) {
    seed = 7; const X = textures(), S = new T.Scene(), xr = new T.Group(), site = lv.site, NW = lv.w, ND = lv.d; S.add(xr);
    const w = { scene: S, level: lv, xr, npcs: [], smoke: [], anim: [], heat: null, guide: null, light: false }, V = (a, b, c) => new T.Vector3(a, b, c), red = lv.hotUnit; Crowd.build(w, lv);
    const still = [], mesh = (g, m) => { const o = new T.Mesh(g, m); S.add(o); still.push(o); return o; }, lamps = [];

    const sky = SKY[lv.sky], clear = lv.sky === 'clear', sunAt = V(-60, 92.2 * Math.tan(sky.up * Math.PI / 180), 70), soft = World.soft;
    // 히트맵(R), 벽 근처의 어둑함(G), 햇빛(B), 그늘의 높이(A)를 한 장의 그림에 담는다(0.5 m = 1칸). 선량은 1 m 칸으로 계산한 값을 그대로 이어 붙인다
    const cars = (lv.vehicles || []).map(v => { const L = v.type === 'bus' ? 9 : 5.6, Q = v.type === 'bus' ? 2.5 : 2.1, side = Math.abs(Math.sin(v.turn)) > .7, a = side ? Q : L, b = side ? L : Q; return [v.x - a / 2, v.z - b / 2, a, b, 2.6]; });
    const sh = Shade.bake(lv, sunAt, cars), TW = sh.w, TD = sh.d, data = new Uint8Array(TW * TD * 4); for (let k = 0; k < TW * TD; k++) { data[k * 4 + 1] = sh.near[k] * 255; data[k * 4 + 2] = sh.lit[k] * 255; data[k * 4 + 3] = Math.min(255, sh.tall[k] / sh.max * 255); }
    const tex = new T.DataTexture(data, TW, TD); tex.magFilter = tex.minFilter = T.LinearFilter;
    w.refreshHeat = () => {
      const h = w.heat = lv.bake(), at = (i, j) => h[Math.max(0, Math.min(ND - 1, j)) * NW + Math.max(0, Math.min(NW - 1, i))];
      for (let j = 0; j < TD; j++) for (let i = 0; i < TW; i++) { const a = i >> 1, b = j >> 1, c = i & 1 ? a + 1 : a - 1, d = j & 1 ? b + 1 : b - 1; data[(j * TW + i) * 4] = (at(a, b) * 9 + (at(c, b) + at(a, d)) * 3 + at(c, d)) / 16; } tex.needsUpdate = true;
    };
    w.refreshHeat(); U.uDose.value = tex; U.uB.value.set(NW, ND); U.uFall.value = .05; U.uGrime.value = X.grime;

    /* 하늘·빛·안개 */
    const heaven = skyPair(lv.sky, .5 + Math.atan2(sunAt.z, sunAt.x) / (2 * Math.PI)), st = texture(heaven.env); st.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(renderer), sheen = pm.fromEquirectangular(st); S.environment = sheen.texture; pm.dispose(); st.dispose();
    S.fog = new T.Fog(new T.Color(`rgb(${heaven.low.map(v => v | 0)})`), red ? 40 : clear ? 140 : 80, red ? 380 : clear ? 1100 : 640);
    const dg = new T.SphereGeometry(900, 48, 16, 0, Math.PI * 2, 0, Math.PI * HORIZON); dg.scale(-1, 1, 1); const dt0 = texture(heaven.dome); dt0.wrapS = T.RepeatWrapping; dt0.generateMipmaps = false; dt0.minFilter = T.LinearFilter;
    const dome0 = new T.Mesh(dg, new T.MeshBasicMaterial({ map: dt0, fog: false, depthWrite: false })); dome0.renderOrder = 9; dome0.rotation.y = Math.PI; dome0.position.set(NW / 2, 0, ND / 2); S.add(dome0);
    const LIT = [1, 1, .95, .88][lv.crisis || 0], hemi = new T.HemisphereLight(sky.cool, sky.floor, sky.sky), sun = new T.DirectionalLight(sky.warm, sky.sun); sun.position.copy(sunAt); S.add(hemi, sun);

    /* 땅·바다·산 */
    const deco = (m, k) => { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -k; return m; };
    const bump = (k, s) => ({ normalMap: Photos.bump[k], normalScale: new T.Vector2(s, s) }), wetness = { roughness: 1, roughnessMap: X.wet, envMapIntensity: .8 };
    mesh(flat(0, 19, NW, ND, 0, 5), heatMat(Object.assign({ map: X.asphalt, color: clear ? '#a5a5a2' : '#86898c', dirt: true }, bump('asphalt', .8), clear ? { roughness: .95, envMapIntensity: .35 } : wetness), 0, true)); // 맑은 날에는 마른 바닥, 흐린 날에는 젖은 바닥
    const green = clear ? '#b3b39a' : '#8f9384', land = std({ map: X.grass, color: green, roughness: 1, envMapIntensity: .3 }); for (const a of [[-500, 19, 0, 900], [NW, 19, NW + 500, 900], [0, ND, NW, 900]]) mesh(flat(...a, -.03, 9), land);
    const sea = mesh(flat(-900, -900, NW + 900, 19, -1.5, 40), std({ color: clear ? '#24485a' : '#31434d', roughness: .16, metalness: .1, envMapIntensity: 1.1 })); sea.material.fog = true;
    mesh(boxes([[-500, -2, 18, NW + 500, .28, 20]], 4, 4), heatMat({ map: X.concrete }));
    hills(); paint(); lawns();

    /* 건물 */
    const skin = {
      concrete: heatMat(Object.assign({ map: X.wall, color: '#f3efe4', roughness: .9, envMapIntensity: .45, dirt: true }, bump('concrete', .9)), 0, false, .8, 'wall'), siding: heatMat(Object.assign({ map: X.siding, color: '#f0f3f2', roughness: .5, metalness: .2, envMapIntensity: .6, dirt: true }, bump('siding', .9)), 0, false, .8, 'wall'),
      office: heatMat({ map: X.tank, color: '#ece4d4', roughness: .75, envMapIntensity: .45, dirt: true }, 0, false, .8, 'wall'), block: heatMat({ map: X.block, color: '#cfccc4', roughness: .92, envMapIntensity: .3, dirt: true }, 0, false, .8, 'wall')
    };
    const tile = { concrete: 7.2, siding: 3, office: 4, block: 3 }, trim = std({ color: '#454f56', roughness: .55, metalness: .3 }), band = std({ map: X.siding, color: '#2f6f94', roughness: .5, metalness: .15 }), steel = std({ color: '#8b959a', metalness: .6, roughness: .42 }), pale = std({ color: '#b9b7af', roughness: .8 }), yellow = std({ color: '#d0a11d', roughness: .5 }), white = std({ color: '#e8eae6', roughness: .5 }), black = std({ color: '#1b2023', roughness: .6 });
    const glassy = std({ color: clear ? '#46606f' : '#475a66', roughness: .1, metalness: .75, envMapIntensity: 1.25 });
    /* 3D 소품(js/photos.js): 자리만 모아 두었다가 같은 것끼리 한 번에 그린다 */
    const far = [], places = {}, put = (k, x, y, z, turn, s) => { const m = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), turn || 0), e = Array.isArray(s) ? s : [s || 1, s || 1, s || 1]; (places[k] = places[k] || []).push(m.compose(V(x, y, z), q, V(...e))); };
    for (const b of lv.blocks) block(b);
    for (const h of site.halls) hall(h);
    for (const r of site.rounds) r.t === 'A' ? containment(r) : tank(r);
    for (const c of site.stacks) stack(S, c.x, c.z, c.h, c.unit === red ? .95 : 0, c.y);
    yard(); fences(); marks(); props(); trees();
    for (const v of lv.vehicles || []) { const m = vehicle(v); S.add(m); if (m.userData.beacons) w.anim.push(t => m.userData.beacons.forEach((b, i) => b.visible = ((t * 3 + i) | 0) % 2 === 0)); }

    /** 바다를 등진 세 방향을 둘러싼 산 */
    function hills() {
      const f = fbm(128, 5, 4), P = [], I = [], path = []; for (let z = 0; z <= 420; z += 30) path.push([-130, z, -1, 0]); for (let a = 0; a <= 8; a++) path.push([-130 + 60 * (1 - Math.cos(a * .196)), 420 + 60 * Math.sin(a * .196), -Math.cos(a * .196), Math.sin(a * .196)]);
      for (let x = -40; x <= NW + 40; x += 30) path.push([x, 480, 0, 1]); for (let a = 8; a >= 0; a--) path.push([NW + 130 - 60 * (1 - Math.cos(a * .196)), 420 + 60 * Math.sin(a * .196), Math.cos(a * .196), Math.sin(a * .196)]); for (let z = 420; z >= 0; z -= 30) path.push([NW + 130, z, 1, 0]);
      const row = [[0, 0], [45, .42], [110, .8], [190, 1], [330, .7]], n = row.length; path.forEach(([x, z, nx, nz], i) => { const e = Math.min(1, i / 5, (path.length - 1 - i) / 5); row.forEach(([o, k], j) => { const h = (22 + 95 * f[((j * 17 + 5) % 128) * 128 + (i * 3) % 128]) * k * (.25 + .75 * e); P.push(x + nx * o, h - .5, z + nz * o); if (i && j) { const a = i * n + j; I.push(a - n - 1, a - 1, a, a - n - 1, a, a - n); } }); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const uv = []; for (let i = 0; i < P.length; i += 3) uv.push((P[i] + P[i + 1]) / 26, (P[i + 2] + P[i + 1]) / 26); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); mesh(g, std({ map: X.grass, color: clear ? '#7d8566' : '#5b6250', roughness: 1, side: T.DoubleSide, envMapIntensity: .3 })); w.slope = { P, n, rows: path.length };
    }
    /** 도로 표시: 점선 차선, 가장자리 선, 콘크리트 바닥, 횡단보도 */
    function paint() {
      const pad = deco(heatMat(Object.assign({ map: X.floor, color: clear ? '#d3cfc4' : '#a9aaa8', dirt: true }, bump('slab', .8), clear ? { roughness: .92, envMapIntensity: .4 } : wetness), 0, true), 1); for (const a of [[10, 19, 330, 38], [132, 50, 208, 96], [36, 92, 134, 98], [206, 92, 304, 98], [10, 104, 36, 184], [304, 104, 330, 184], [242, 208, 318, 236], [156, 238, 190, 288]]) mesh(flat(...a, .012, 6), pad);
      const L = [], dash = (x0, z0, x1, z1) => { const n = Math.hypot(x1 - x0, z1 - z0), h = x1 > x0; for (let k = 0; k < n; k += 5) h ? L.push([x0 + k, 0, z0 - .08, Math.min(x1, x0 + k + 3), .024, z0 + .08]) : L.push([x0 - .08, 0, z0 + k, x0 + .08, .024, Math.min(z1, z0 + k + 3)]); };
      dash(20, 44, 322, 44); dash(12, 193, 328, 193); dash(136, 100, 136, 180); dash(204, 100, 204, 180); dash(172, 200, 172, 236); dash(236, 214, 236, 284); dash(12, 284, 160, 284); mesh(boxes(L, 1, 1), deco(heatMat({ map: X.asphalt, color: '#e6b62a', roughness: .75 }), 3));
      const W = [], side = (x0, z0, x1, z1) => W.push([x0, 0, z0, x1, .022, z1]); side(12, 187, 126, 187.15); side(12, 199, 126, 199.15); side(224, 199, 236, 199.15); side(20, 39.5, 322, 39.65); side(20, 48.6, 322, 48.75); for (let i = 0; i < 7; i++) { W.push([130 + i * 1.8, 0, 183, 130.9 + i * 1.8, .022, 186.5], [198 + i * 1.8, 0, 183, 198.9 + i * 1.8, .022, 186.5], [165 + i * 1.8, 0, 200, 165.9 + i * 1.8, .022, 203.5]); } mesh(boxes(W, 1, 1), deco(heatMat({ map: X.asphalt, color: '#f1f3ef', roughness: .75 }), 3));
    }
    /** 길이 아닌 곳: 턱을 두른 잔디밭과, 스위치야드의 자갈 */
    function lawns() {
      const L = [[126, 226, 152, 278], [196, 262, 230, 286], [7.2, 40, 9.6, 184], [330.4, 40, 332.8, 178], [7.2, 206, 20, 272], [240, 264, 318, 282], [226, 240, 233, 260]], c = [], gm = deco(heatMat({ map: X.grass, color: green, roughness: 1, envMapIntensity: .3, dirt: true }, 0, true), 6);
      for (const [x0, z0, x1, z1] of L) { mesh(flat(x0, z0, x1, z1, .05, 5), gm); c.push([x0 - .16, 0, z0 - .16, x1 + .16, .1, z0], [x0 - .16, 0, z1, x1 + .16, .1, z1 + .16], [x0 - .16, 0, z0, x0, .1, z1], [x1, 0, z0, x1 + .16, .1, z1]); }
      mesh(boxes(c, 2, 2), heatMat({ map: X.concrete, color: '#cfcdc6', roughness: .9 })); mesh(flat(23, 207, 117, 274, .03, 4), deco(heatMat({ map: X.gravel, color: clear ? '#c9c6be' : '#93948f', roughness: 1, envMapIntensity: .3, dirt: true }, 0, true), 5));
    }
    /** 벽 네 면에 창이나 비늘창을 붙인다. f(벽 방향, 벽을 따라 잰 자리) → [시작, 끝, 아래, 위] 목록 */
    function onWalls(x0, z0, x1, z1, out, f) {
      const o = []; for (const s of 'nsew') { const wide = 'ns'.includes(s), L = wide ? x1 - x0 : z1 - z0; for (const [a, b, y0, y1] of f(s, L) || []) o.push(s === 'n' ? [x0 + a, y0, z0 - out, x0 + b, y1, z0] : s === 's' ? [x0 + a, y0, z1, x0 + b, y1, z1 + out] : s === 'w' ? [x0 - out, y0, z0 + a, x0, y1, z0 + b] : [x1, y0, z0 + a, x1 + out, y1, z0 + b]); } return o;
    }
    /** 사무실 창: 층마다 이어진 유리와 알루미늄 창틀 */
    function windows(x0, z0, x1, z1, h) {
      const n = Math.max(1, Math.floor((h - .6) / 3.6)), g = [], f = []; for (let k = 0; k < n; k++) { const y = 1 + k * 3.6;
        g.push(...onWalls(x0, z0, x1, z1, .03, (s, L) => [[1.2, L - 1.2, y, y + 1.8]])); f.push(...onWalls(x0, z0, x1, z1, .1, (s, L) => { const o = [[1.1, L - 1.1, y - .1, y], [1.1, L - 1.1, y + 1.8, y + 1.9]], m = Math.round((L - 2.4) / 1.5); for (let i = 0; i <= m; i++) { const a = 1.2 + (L - 2.4) * i / m; o.push([a - .04, a + .04, y, y + 1.8]); } return o; })); }
      mesh(boxes(g, 2, 2), glassy); mesh(boxes(f, 1, 1), white);
    }
    /** 공장 건물의 겉: 빗물 내림관, 비늘창(환기), 사람이 드나드는 철문. 내림관은 가까이서 길을 막는 기둥처럼 보이지 않게 가늘고 벽과 비슷한 색으로 한다 */
    function details(x0, z0, x1, z1, h) {
      const r = [], q = []; for (const [x, z, ax] of [[x0 + 2, z0, 0], [x1 - 2, z0, 0], [x0 + 2, z1, 0], [x1 - 2, z1, 0], [x0, z0 + 2, 1], [x0, z1 - 2, 1], [x1, z0 + 2, 1], [x1, z1 - 2, 1]]) { const e = ax ? (x === x0 ? -.06 : .06) : 0, u = ax ? 0 : z === z0 ? -.06 : .06; r.push([V(x + e, .1, z + u), V(x + e, h, z + u), .05]); for (let y = 2; y < h; y += 4) r.push([V(x + e, y, z + u), V(x + e, y + .1, z + u), .065]); } mesh(rods(r, 8), pale);
      const y = Math.min(h - 2.6, 7.4); if (h > 6) { const b = onWalls(x0, z0, x1, z1, .05, (s, L) => { const o = []; for (let a = 7; a < L - 8; a += 16) o.push([a, a + 2.4, y, y + 1.5]); return o; }), v = onWalls(x0, z0, x1, z1, .11, (s, L) => { const o = []; for (let a = 7; a < L - 8; a += 16) { for (let k = 0; k < 7; k++) o.push([a, a + 2.4, y + .06 + k * .21, y + .15 + k * .21]); o.push([a - .08, a, y - .08, y + 1.58], [a + 2.4, a + 2.48, y - .08, y + 1.58]); } return o; }); mesh(boxes(b, 1, 1), black); mesh(boxes(v, 1, 1), steel); }
    }
    function sign(text, dir, x0, z0, x1, z1, h) {
      const L = 'ns'.includes(dir) ? x1 - x0 : z1 - z0, H = h > 20 ? 3.4 : h > 6 ? 2 : 1.1, W = Math.min(L - 1, text.length * H * .82 + H * .8), k = Math.min(64, 900 / W);
      const t = texture(canvas(Math.round(W * k), Math.round(H * k), (g, a, b) => { g.fillStyle = '#e9ece8'; g.fillRect(0, 0, a, b); g.fillStyle = '#1d5f86'; g.fillRect(0, b * .9, a, b * .1); center(g, text, a / 2, b * .48, b * .62, '#17242b', 900); })), m = new T.Mesh(new T.PlaneGeometry(W, H), heatMat({ map: t, roughness: .6 }, 0, false, .34)), y = h > 20 ? 11 : Math.min(h - H * .7, 6.2);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, p = { n: [cx, z0 - .15, Math.PI], s: [cx, z1 + .15, 0], w: [x0 - .15, cz, -Math.PI / 2], e: [x1 + .15, cz, Math.PI / 2] }[dir]; m.position.set(p[0], y, p[1]); m.rotation.y = p[2]; S.add(m);
    }
    /** 지붕 난간과 환기 설비 */
    function roof(x0, z0, x1, z1, h, mat, t) {
      mesh(boxes([[x0 - .25, h, z0 - .25, x1 + .25, h + .9, z0 + .3], [x0 - .25, h, z1 - .3, x1 + .25, h + .9, z1 + .25], [x0 - .25, h, z0, x0 + .3, h + .9, z1], [x1 - .3, h, z0, x1 + .25, h + .9, z1]], t, t), mat);
      const u = []; if (x1 - x0 > 25) for (let x = x0 + 6; x < x1 - 6; x += 13) u.push([x, h, z0 + 5, x + 3.2, h + 2.1, z0 + 8], [x + 5, h, z1 - 8, x + 7, h + 1.5, z1 - 5]); if (u.length) mesh(boxes(u, 2, 2), steel);
    }
    function block(b) {
      const x0 = b.x, z0 = b.z, x1 = b.x + b.w, z1 = b.z + b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (b.t === 'B' && b.k !== 'turbine') {
        const m = skin[b.skin], t = tile[b.skin]; mesh(boxes([[x0, 0, z0, x1, b.h, z1]], t, t), m); roof(x0, z0, x1, z1, b.h, trim, 2); b.skin === 'office' ? windows(x0, z0, x1, z1, b.h) : details(x0, z0, x1, z1, b.h); if (b.skin === 'siding') mesh(boxes([[x0 - .06, b.h - 4.5, z0 - .06, x1 + .06, b.h - 2.6, z1 + .06], [x0 - .06, 0, z0 - .06, x1 + .06, 1.2, z1 + .06]], 4, 4), band);
        if (b.k === 'dry') { const v = []; for (let i = 0; i < 4; i++) for (const y of [.7, 5.4]) v.push([x0 + 1.6 + i * 3, y, z0 - .05, x0 + 3.2 + i * 3, y + .7, z1 + .05]); mesh(boxes(v, 1, 1), std({ color: '#15191b' })); }
        if (b.skin === 'concrete' && b.h >= 9 && b.h < 20) { const v = []; for (let z = z0 + 3; z < z1 - 3; z += 6) v.push([x0 - .06, 0, z, x1 + .06, 3.4, z + 2.8]); mesh(boxes(v, 2, 2), w.shut = w.shut || heatMat({ map: X.steel, color: '#9aa6ab', roughness: .5, metalness: .25 })); }
        if (b.sign) for (const f of b.sign[1]) sign(b.sign[0], f, x0, z0, x1, z1, b.h);
      } else if (b.t === 'W') mesh(boxes([[x0, 0, z0, x1, b.h, z1]], 3, 3), skin.block);
      else if (b.k === 'box') mesh(boxes([[x0 + .1, 0, z0 + .1, x1 - .1, b.h, z1 - .1]], 3, 2.7), w.box = w.box || heatMat(Object.assign({ map: X.siding, color: '#3f7187', roughness: .55, metalness: .2, dirt: true }, bump('siding', 1)), 0, false, .8, 'wall'));
      else if (b.k === 'trafo') trafo(cx, cz); else if (b.k === 'turbine') turbine(b);
      else if (b.t === 'L') low(b, cx, cz);
    }
    /** 점프로 넘는 낮은 장애물 */
    function low(b, cx, cz) {
      if (b.k === 'crate') { mesh(boxes([[b.x + .06, 0, b.z + .06, b.x + b.w - .06, b.h, b.z + b.d - .06]], 2, 2), w.crate = w.crate || heatMat({ map: X.plank, roughness: .85 })); const e = .1, f = []; for (const x of [b.x + .03, b.x + b.w - .03 - e]) for (const z of [b.z + .03, b.z + b.d - .03 - e]) f.push([x, 0, z, x + e, b.h + .02, z + e]); for (const y of [0, b.h - .1]) f.push([b.x + .03, y, b.z + .03, b.x + b.w - .03, y + .1, b.z + .06], [b.x + .03, y, b.z + b.d - .06, b.x + b.w - .03, y + .1, b.z + b.d - .03], [b.x + .03, y, b.z + .03, b.x + .06, y + .1, b.z + b.d - .03], [b.x + b.w - .06, y, b.z + .03, b.x + b.w - .03, y + .1, b.z + b.d - .03]); mesh(boxes(f, 1, 1), w.crate2 = w.crate2 || heatMat({ map: X.plank, color: '#c9b28c', roughness: .85 })); return; }
      if (b.k === 'pipe') { // 벽을 뚫고 나와 복도를 가로질러 맞은편 벽으로 들어가는 배관 두 줄: 받침대, 이음 테, 벽 마감 판, 밟지 말라는 노란 띠
        const m = heatMat({ map: X.tank, color: '#cfd4d3', roughness: .38, metalness: .45 }), r = [], k = [], y = [], P2 = [[b.x + .55, .36, .3], [b.x + 1.42, .32, .24]], z0 = b.z - .1, z9 = b.z + b.d + .1;
        for (const [x, h, q] of P2) { r.push([V(x, h, z0), V(x, h, z9), q]); for (const z of [z0 + .12, z9 - .2]) k.push([V(x, h, z), V(x, h, z + .08), q + .13]); for (const z of [2, 4]) k.push([V(x, h, b.z + z - .05), V(x, h, b.z + z + .05), q + .025]); for (const z of [2.7, 3.3]) y.push([V(x, h, b.z + z - .16), V(x, h, b.z + z + .16), q + .012]); }
        mesh(rods(r, 18), m); mesh(rods(k, 18), steel); mesh(rods(y, 18), heatMat({ color: '#e0b01c', roughness: .5 })); mesh(boxes([1.1, 4.9].flatMap(z => [[b.x + .1, 0, b.z + z - .07, b.x + 1.85, .12, b.z + z + .07], [b.x + .1, 0, b.z + z - .07, b.x + .2, .4, b.z + z + .07], [b.x + 1.75, 0, b.z + z - .07, b.x + 1.85, .4, b.z + z + .07]]), 1, 1), steel); return;
      }
      const B = Photos.props.barrier, wide = b.w >= b.d, L = wide ? b.w : b.d; if (B) { const n = Math.round(L / 1.56); for (let i = 0; i < n; i++) put('barrier', wide ? b.x + (i + .5) * L / n : cx, 0, wide ? cz : b.z + (i + .5) * L / n, wide ? 0 : Math.PI / 2, [L / n / B.size[0] * .995, b.h / B.size[1], 1]); return; }
      const a = [], c = []; for (let i = 0, k = 0; k < L - .2; i++, k += 2) { const e = Math.min(L, k + 1.92), q = (r, y0, y1) => wide ? [b.x + k, y0, cz - r, b.x + e, y1, cz + r] : [cx - r, y0, b.z + k, cx + r, y1, b.z + e]; (i % 2 ? c : a).push(q(.34, 0, .24), q(.2, .24, .5), q(.13, .5, b.h)); }
      mesh(boxes(a, 2, 2), w.barA = w.barA || heatMat({ color: '#d9dad5', roughness: .8 })); if (c.length) mesh(boxes(c, 2, 2), w.barB = w.barB || heatMat({ color: '#d2551f', roughness: .75 }));
    }
    function trafo(x, z) {
      const p = [[x - 2.6, .3, z - 1.7, x + 2.6, 3.4, z + 1.7], [x - 3.2, 0, z - 2.2, x + 3.2, .3, z + 2.2]], q = []; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.push([x - 2.2 + i * .7, .6, z + s * 1.75 - .02, x - 2 + i * .7, 3, z + s * 2.7]); mesh(boxes(p, 2, 2), w.tr = w.tr || heatMat({ color: '#7d8a83', roughness: .5, metalness: .3 })); mesh(boxes(q, 1, 1), w.tr);
      mesh(rods([[V(x - 2.2, 4.3, z - 1.2), V(x + 2.2, 4.3, z - 1.2), .55], ...[-1.5, 0, 1.5].flatMap(d => [[V(x + d, 3.3, z + .4), V(x + d, 5.4, z + .4), .16], [V(x + d, 5.4, z + .4), V(x + d, 12, z + .4), .035]])], 8), w.bush = w.bush || std({ color: '#6b4a3a', roughness: .35 }));
    }
    /** 터빈발전기: 고압터빈 1, 저압터빈 3, 발전기 1 */
    function turbine(b) {
      const z = b.z + b.d / 2, y = 4.4, m1 = heatMat({ map: X.tank, color: '#7fb2ad', roughness: .35, metalness: .15 }), m2 = heatMat({ map: X.tank, color: '#8fb6cf', roughness: .35, metalness: .15 }), foil = heatMat({ map: X.tank, color: '#d5dadb', roughness: .28, metalness: .8, envMapIntensity: 1.1 }); mesh(boxes([[b.x, 0, b.z, b.x + b.w, 2.6, b.z + b.d]], 5, 5), heatMat({ map: X.wall, color: '#c4c6c0', roughness: .8 }, 0, false, .8, 'wall')); mesh(boxes([[b.x - .1, 2.6, b.z - .1, b.x + b.w + .1, 2.8, b.z + b.d + .1]], 2, 2), steel);
      const cyl = (x0, x1, r, m) => { const g = new T.CylinderGeometry(r, r, x1 - x0, 28); g.rotateZ(Math.PI / 2); g.translate((x0 + x1) / 2, y, z); mesh(g, m); for (const x of [x0, x1]) { const c = new T.CylinderGeometry(r * 1.05, r * 1.05, .3, 28); c.rotateZ(Math.PI / 2); c.translate(x, y, z); mesh(c, steel); } const k = [], q = []; for (let i = 1; i < 4; i++) { const x = x0 + (x1 - x0) * i / 4; k.push([V(x - .06, y, z), V(x + .06, y, z), r + .06]); } mesh(rods(k, 28), m); q.push([x0 + .1, y - .16, z - r - .28, x1 - .1, y + .16, z + r + .28]); mesh(boxes(q, 2, 2), m); const n = []; for (let x = x0 + .4; x < x1 - .2; x += .55) for (const s of [-1, 1]) n.push([V(x, y + .16, z + s * (r + .16)), V(x, y + .3, z + s * (r + .16)), .06]); mesh(rods(n, 6), black); };
      cyl(b.x + 2, b.x + 9, 1.9, m2); for (let i = 0; i < 3; i++) cyl(b.x + 11 + i * 10.4, b.x + 19.6 + i * 10.4, 3.1, m1); cyl(b.x + 43, b.x + 54, 2.1, m2);
      const r = [[V(b.x + 3, y, z), V(b.x + 53, y, z), .5]]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) r.push([V(b.x + 15 + i * 10.4, y + 2.6, z), V(b.x + 15 + i * 10.4, 13, z + s * 3), .55]); r.push([V(b.x + 5, 13, z - 3), V(b.x + 40, 13, z - 3), .6], [V(b.x + 5, 13, z + 3), V(b.x + 40, 13, z + 3), .6]); mesh(rods(r, 16), foil); const j = []; for (const s of [-3, 3]) for (let x = b.x + 6; x < b.x + 40; x += 2.4) j.push([V(x, 13, z + s), V(x + .1, 13, z + s), .64]); mesh(rods(j, 16), steel);
      const q = []; for (const s of [b.z + .3, b.z + b.d - .3]) { q.push([V(b.x, 3.9, s), V(b.x + b.w, 3.9, s), .05], [V(b.x, 3.4, s), V(b.x + b.w, 3.4, s), .04]); for (let x = b.x; x <= b.x + b.w; x += 2.9) q.push([V(x, 2.8, s), V(x, 3.9, s), .05]); } mesh(rods(q, 5), yellow);
    }
    function containment(r) {
      const hot = r.unit === red ? .95 : 0, A = hot ? .8 : 0, t1 = X.wall.clone(), t2 = X.wall.clone(); t1.repeat.set(21, 7.5); t2.repeat.set(21, 5); t1.needsUpdate = t2.needsUpdate = true; w.own = (w.own || []).concat(t1, t2);
      const c = new T.CylinderGeometry(r.r, r.r, r.h, 72, 1, true); c.translate(r.x, r.h / 2, r.z); const cm = heatMat({ map: t1, color: '#f1ede3', roughness: .88, envMapIntensity: .45, dirt: true }, 0, false, .8); mesh(c, cm); const d = new T.SphereGeometry(r.r, 72, 20, 0, Math.PI * 2, 0, Math.PI / 2); d.translate(r.x, r.h, r.z); mesh(d, heatMat({ map: t2, color: '#f1ede3', roughness: .88, envMapIntensity: .45, dirt: true }, hot, false, A));
      if (hot) { const u = new T.CylinderGeometry(r.r + .06, r.r + .06, r.h - 27, 72, 1, true); u.translate(r.x, 27 + (r.h - 27) / 2, r.z); mesh(u, heatMat({ map: t1, color: '#f1ede3', roughness: .88, envMapIntensity: .45, dirt: true }, hot, false, A)); }
      for (const y of [27.5, r.h - .4]) { const g = new T.TorusGeometry(r.r + .15, .4, 8, 72); g.rotateX(Math.PI / 2); g.translate(r.x, y, r.z); mesh(g, trim); }
      const n = texture(canvas(256, 256, (g, a) => { g.clearRect(0, 0, a, a); center(g, String(r.unit), a / 2, a / 2 + 8, 250, '#1d5f86', 900); })); for (const [dx, dz, a] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) { const m = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshStandardMaterial({ map: n, transparent: true, roughness: .8 })); m.position.set(r.x + dx * (r.r + .5), 41, r.z + dz * (r.r + .5)); m.rotation.y = a; S.add(m); }
      const l = []; for (const a of [.6, 3.7]) { const x = r.x + Math.cos(a) * (r.r + .5), z = r.z + Math.sin(a) * (r.r + .5); for (const o of [-.35, .35]) l.push([V(x - Math.sin(a) * o, 26, z + Math.cos(a) * o), V(x - Math.sin(a) * o, r.h, z + Math.cos(a) * o), .06]); for (let y = 27; y < r.h; y += 1.2) l.push([V(x + Math.sin(a) * .35, y, z - Math.cos(a) * .35), V(x - Math.sin(a) * .35, y, z + Math.cos(a) * .35), .04]); } mesh(rods(l, 4), steel);
    }
    function tankSkin() { const c = X.tank.clone(); c.repeat.set(12, 4); c.needsUpdate = true; w.own = (w.own || []).concat(c); return c; }
    function tank(r) {
      const m = w.tank = w.tank || heatMat({ map: tankSkin(), color: '#dfe3e0', roughness: .42, metalness: .3, dirt: true }, 0, false, .8, 'wall'), c = new T.CylinderGeometry(r.r, r.r, r.h, 40, 1, true); c.translate(r.x, r.h / 2, r.z); mesh(c, m); const d = new T.SphereGeometry(r.r * 1.6, 40, 8, 0, Math.PI * 2, 0, .675); d.translate(r.x, r.h - r.r * 1.6 * Math.cos(.675), r.z); mesh(d, m);
      for (let y = 3; y <= r.h; y += 3) { const g = new T.TorusGeometry(r.r + .04, .09, 6, 40); g.rotateX(Math.PI / 2); g.translate(r.x, y, r.z); mesh(g, steel); }
      // 관은 탱크 바로 옆에서 땅속으로 들어간다. 예전에는 길 위를 가로질러서 길이 막힌 것처럼 보였다
      const e = r.x < 100 ? -1 : 1, X9 = r.x + e * (r.r + 1.1), q = [[V(r.x + e * (r.r - .3), .9, r.z), V(X9, .9, r.z), .22], [V(X9, 1.1, r.z), V(X9, 0, r.z), .22], [V(X9, .1, r.z), V(X9, .2, r.z), .34]]; mesh(rods(q, 14), steel);
      const l = [], a = e > 0 ? 2.4 : .75, cx = r.x + Math.cos(a) * (r.r + .3), cz = r.z + Math.sin(a) * (r.r + .3); for (const o of [-.25, .25]) l.push([V(cx - Math.sin(a) * o, .3, cz + Math.cos(a) * o), V(cx - Math.sin(a) * o, r.h + .9, cz + Math.cos(a) * o), .035]); for (let y = .5; y < r.h; y += .35) l.push([V(cx + Math.sin(a) * .25, y, cz - Math.cos(a) * .25), V(cx - Math.sin(a) * .25, y, cz + Math.cos(a) * .25), .02]); mesh(rods(l, 5), yellow);
    }
    /** 들어갈 수 있는 건물: 바깥벽 + 안쪽 벽 + 바닥·천장 + 등 + 비상구 */
    function hall(h) {
      const m = skin[h.skin], t = tile[h.skin], big = h.hi > 10, dh = big ? 4.6 : 3.4, x1 = h.x + h.w, z1 = h.z + h.d, up = r => [r[0], dh, r[1], r[0] + r[2], h.h, r[1] + r[3]];
      mesh(boxes(cells(lv, 'H', h.x, h.z, h.w, h.d).map(r => [r.x0, 0, r.z0, r.x1, h.h, r.z1]).concat(h.doors.map(up)), t, t), m); mesh(boxes([[h.x + 1, h.h - .5, h.z + 1, x1 - 1, h.h, z1 - 1]], 6, 6), skin.concrete); roof(h.x, h.z, x1, z1, h.h, trim, 2); details(h.x, h.z, x1, z1, h.h);
      if (h.skin === 'siding') { const b = []; for (const [y0, y1] of [[h.h - 4.5, h.h - 2.6]]) b.push([h.x - .06, y0, h.z - .06, x1 + .06, y1, h.z], [h.x - .06, y0, z1, x1 + .06, y1, z1 + .06], [h.x - .06, y0, h.z, h.x, y1, z1], [x1, y0, h.z, x1 + .06, y1, z1]); mesh(boxes(b, 4, 4), band); }
      const inner = cells(lv, '#', h.x, h.z, h.w, h.d); if (inner.length) mesh(boxes(inner.map(r => [r.x0, 0, r.z0, r.x1, h.hi, r.z1]).concat(h.gaps.map(r => [r[0], 3, r[1], r[0] + r[2], h.hi, r[1] + r[3]])), 4, h.hi), w.cor = w.cor || heatMat({ map: X.corridor, roughness: .62, envMapIntensity: .45 }, 0, false, .8, 'wall'));
      const lobby = !big && h.w < 60, inside = lobby ? { map: X.tile, color: '#c9c6bd', roughness: .34 } : big ? { map: X.epoxy, color: '#8f9b98', roughness: .42 } : { map: X.epoxy, color: '#93a59c', roughness: .36 };
      // 안쪽 벽: 바깥벽의 안쪽 면에도 실내 칠을 한다. 터빈건물은 아래만 칠한 벽이다
      const lin = [[h.x + 1, h.z + 1, x1 - 1, h.z + 1.02], [h.x + 1, z1 - 1.02, x1 - 1, z1 - 1], [h.x + 1, h.z + 1, h.x + 1.02, z1 - 1], [x1 - 1.02, h.z + 1, x1 - 1, z1 - 1]], cutout = ([a, b, c, d]) => { const wide = c - a > d - b, L = []; let p = wide ? a : b; const end = wide ? c : d, D = h.doors.filter(q => wide ? Math.abs(q[1] + .5 - b) < 1 : Math.abs(q[0] + .5 - a) < 1).map(q => wide ? [q[0], q[0] + q[2]] : [q[1], q[1] + q[3]]).sort((m, n) => m[0] - n[0]); for (const [u, v] of D) { L.push([p, u, 0], [u, v, dh]); p = v; } L.push([p, end, 0]); return L.map(([u, v, y]) => wide ? [u, y, b, v, h.hi, d] : [a, y, u, c, h.hi, v]); };
      mesh(boxes(lin.flatMap(cutout), big ? 3 : 4, big ? 3 : h.hi), big ? heatMat({ map: X.siding, color: '#c3ccca', roughness: .6, envMapIntensity: .4 }, 0, false, .8, 'wall') : w.cor);
      mesh(flat(h.x + .5, h.z + .5, x1 - .5, z1 - .5, .03, lobby ? 2.4 : 4), deco(heatMat(Object.assign({ envMapIntensity: .55, dirt: true }, inside), 0, true), 4));
      const top = lobby ? { map: X.ceil, color: '#d9dad5', emissive: '#8f918d', emissiveMap: X.ceil } : big ? { map: X.siding, color: '#8b969c', emissive: '#3b4348', emissiveMap: X.siding } : { map: X.concrete, color: '#c6cac6', emissive: '#6f7472', emissiveMap: X.concrete };
      mesh(flat(h.x + 1, h.z + 1, x1 - 1, z1 - 1, h.hi, lobby ? 1.2 : 4, false), heatMat(Object.assign({ roughness: .9, envMapIntensity: .3 }, top), 0, true));
      // 천장 등: 가까운 네 개만 실제로 빛을 낸다(lights)
      const tubes = [], cases = [], hot = red && big; for (const [x, z] of h.lamps) { const y = big ? 14.5 : h.hi - .02; if (big) { tubes.push([x - .7, y - .1, z - .7, x + .7, y, z + .7]); cases.push([x - .85, y, z - .85, x + .85, y + .35, z + .85], [x - .05, y + .35, z - .05, x + .05, h.hi, z + .05]); } else if (lobby) { tubes.push([x - .6, y - .02, z - .3, x + .6, y, z + .3]); cases.push([x - .64, y - .03, z - .34, x + .64, y - .005, z - .3], [x - .64, y - .03, z + .3, x + .64, y - .005, z + .34], [x - .64, y - .03, z - .3, x - .6, y - .005, z + .3], [x + .6, y - .03, z - .3, x + .64, y - .005, z + .3]); } else { tubes.push([x - .78, y - .2, z - .1, x + .78, y - .14, z - .03], [x - .78, y - .2, z + .03, x + .78, y - .14, z + .1]); cases.push([x - .84, y - .15, z - .16, x + .84, y - .06, z + .16], [x - .6, y - .06, z - .02, x - .56, y + .02, z + .02], [x + .56, y - .06, z - .02, x + .6, y + .02, z + .02]); } lamps.push({ x, y: big ? 8 : h.hi - .5, z, c: hot ? '#ff3a22' : big ? '#eaf2f6' : '#e6f1f7', i: hot ? 90 : big ? 130 : 20, d: big ? 40 : 19, hot }); } mesh(boxes(tubes, 1, 1), glow(hot ? '#ff5140' : '#f4faff')); mesh(boxes(cases, 1, 1), white);
      if (big) { const r = []; for (let x = h.x + 4; x < x1; x += 9) { r.push([V(x, h.hi - 1.2, h.z + 1), V(x, h.hi - 1.2, z1 - 1), .16], [V(x, h.hi - .2, h.z + 1), V(x, h.hi - .2, z1 - 1), .16]); for (let z = h.z + 1; z < z1 - 3; z += 4) r.push([V(x, h.hi - 1.2, z), V(x, h.hi - .2, z + 2), .08], [V(x, h.hi - .2, z + 2), V(x, h.hi - 1.2, z + 4), .08]); for (const z of [h.z + 1.3, z1 - 1.3]) r.push([V(x, 0, z), V(x, h.hi, z), .28]); } mesh(rods(r, 6), steel); mesh(boxes([[92, 16, h.z + 1, 93.2, 17.6, z1 - 1], [96, 16, h.z + 1, 97.2, 17.6, z1 - 1], [92, 17.4, 60, 97.2, 18.4, 65], [h.x + 1, 15.4, h.z + 1, x1 - 1, 16, h.z + 1.7], [h.x + 1, 15.4, z1 - 1.7, x1 - 1, 16, z1 - 1]], 3, 3), yellow); }
      else { // 복도 배관, 노란 선, 문
        const r = [], c = h.x + h.w / 2; if (h.w > 60) { for (const [o, y, k] of [[55.6, 4, .12], [56, 4.2, .08], [114.4, 4, .12], [114, 4.2, .08]]) r.push([V(o, y, 109), V(o, y, 169), k]); for (const [o, y, k] of [[109.6, 3.9, .12], [110, 4.15, .08], [168.4, 3.9, .12], [168, 4.15, .08]]) r.push([V(55, y, o), V(115, y, o), k]); for (const [a, b] of [[55.4, 111], [55.4, 167], [114.6, 111], [114.6, 167]]) r.push([V(a, 0, b), V(a, h.hi, b), .2]); }
        if (r.length) {
          mesh(rods(r, 12), heatMat({ map: X.tank, color: '#cdd2d0', roughness: .45, metalness: .3 })); const k = [], T0 = [], rung = [], cable = [];
          for (const q of r) { const [a, b, s] = q, L = a.distanceTo(b); if (s > .15) continue; for (let d = 1.5; d < L; d += 3) { const p = new T.Vector3().lerpVectors(a, b, d / L), e = new T.Vector3().lerpVectors(a, b, (d + .06) / L); k.push([p, e, s + .03], [V(p.x, p.y + s, p.z), V(p.x, h.hi, p.z), .015]); } }
          // 천장의 케이블 트레이: 사다리 모양 받침 위로 전선 다발이 지나간다
          for (const [a, b, c, d] of [[57.6, 109, 58.1, 169], [111.9, 109, 112.4, 169], [55, 111.6, 115, 112.1], [55, 165.9, 115, 166.4]]) { const wide = c - a > d - b; wide ? T0.push([a, 3.94, b, c, 4.04, b + .03], [a, 3.94, d - .03, c, 4.04, d]) : T0.push([a, 3.94, b, a + .03, 4.04, d], [c - .03, 3.94, b, c, 4.04, d]); for (let u = (wide ? a : b) + .3; u < (wide ? c : d); u += .6) rung.push(wide ? [u, 3.94, b, u + .04, 3.96, d] : [a, 3.94, u, c, 3.96, u + .04]); for (let i = 0; i < 5; i++) { const o = .08 + i * .085; cable.push(wide ? [V(a, 3.99, b + o), V(c, 3.99, b + o), .03] : [V(a + o, 3.99, b), V(a + o, 3.99, d), .03]); } }
          mesh(rods(k, 8), steel); mesh(boxes(T0.concat(rung), 1, 1), steel); mesh(rods(cable, 5), black);
        } else { const k = []; for (const [x, z] of [[158, 122], [158, 135], [187, 122], [187, 135]]) k.push([x - .03, .03, z - .03, x + 1.03, .16, z + 1.03], [x - .03, 2.2, z - .03, x + 1.03, 2.24, z + 1.03]); mesh(boxes(k, 1, 1), steel); }
        const D = []; if (h.w > 60) D.push([54.98, 130, Math.PI / 2, '계측실'], [54.98, 160, Math.PI / 2, '기계실'], [98, 108.98, 0, '자료실'], [64, 108.98, 0, '기계실'], [115 + -.02, 120, -Math.PI / 2, '공조실'], [114.98, 156, -Math.PI / 2, '밸브실']); else D.push([156, 118.02, 0, '회의실'], [184, 118.02, 0, '의무실'], [156, 139.98, Math.PI, '탈의실'], [184, 139.98, Math.PI, '교육실']);
        for (const [x, z, a, n] of D) { // 철문: 문틀, 손잡이, 작은 창, 발 닿는 곳의 철판, 문 위의 방 이름
          const d = board(1.1, 2.2, (g, p, q) => { const s = g.createLinearGradient(0, 0, p, 0); s.addColorStop(0, '#7e9490'); s.addColorStop(.5, '#90a5a0'); s.addColorStop(1, '#7a8f8b'); g.fillStyle = s; g.fillRect(0, 0, p, q); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5; g.strokeRect(3, 3, p - 6, q); g.fillStyle = '#1d2a30'; g.fillRect(p * .62, q * .16, p * .2, q * .2); g.strokeStyle = '#c9d0cd'; g.lineWidth = 6; g.strokeRect(p * .62, q * .16, p * .2, q * .2); g.fillStyle = 'rgba(210,225,230,.25)'; g.fillRect(p * .64, q * .17, p * .05, q * .18); g.fillStyle = '#b9c0be'; g.fillRect(p * .04, q * .88, p * .92, q * .1); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(p * .82, q * .505, p * .13, 14); g.fillStyle = '#dfe4e3'; g.fillRect(p * .8, q * .49, p * .14, 13); g.fillRect(p * .88, q * .47, p * .06, 46); }), G = new T.Group();
          d.position.set(0, 1.1, .015); const tag = board(.62, .2, (g, p, q) => { g.fillStyle = '#1f5d47'; g.fillRect(0, 0, p, q); center(g, n, p / 2, q / 2 + 2, 30, '#f2f6f3'); }); tag.position.set(0, 2.52, .03);
          G.add(d, tag, new T.Mesh(boxes([[-.65, 0, -.02, -.55, 2.3, .07], [.55, 0, -.02, .65, 2.3, .07], [-.65, 2.2, -.02, .65, 2.3, .07]], 1, 1), black)); G.position.set(x, 0, z); G.rotation.y = a; S.add(G); }
        if (h.w > 60) { const y = [[55.4, 109.4, 55.55, 168.6], [114.45, 109.4, 114.6, 168.6], [55.4, 109.4, 114.6, 109.55], [55.4, 168.45, 114.6, 168.6]].map(a => [a[0], 0, a[1], a[2], .045, a[3]]); mesh(boxes(y, 1, 1), deco(heatMat({ color: '#d2a01a', roughness: .5 }), 5)); }
      }
      // 문마다 안쪽 비상구 표시, 바깥쪽 건물 이름
      for (const [x, z, a, b] of h.doors) { const e = board(1.9, .6, (g, p, q) => { g.fillStyle = '#0b5d33'; g.fillRect(0, 0, p, q); drawIcon(g, 'run', 24, 20, 92, '#d9ffe6'); center(g, '비상구', p * .64, q / 2, 78, '#d9ffe6'); }, true), cx = x + a / 2, cz = z + b / 2, y = dh + (big ? 1 : .38); if (a < b) { const s = cx < h.x + h.w / 2 ? 1 : -1; e.position.set(cx + s * .56, y, cz); e.rotation.y = s * Math.PI / 2; } else { const s = cz < h.z + h.d / 2 ? 1 : -1; e.position.set(cx, y, cz + s * .56); e.rotation.y = s > 0 ? 0 : Math.PI; } if (big) e.scale.setScalar(1.7); S.add(e); }
      for (const [n, f] of h.signs) sign(n, f, h.x, h.z, x1, z1, h.h);
    }
    /** 마당 시설: 취수 크레인, 스위치야드 철구, 송전탑, 전선, 가로등, 정문 */
    function yard() {
      const g = [], ins = [], wire = [], sag = (a, b, s) => { let p = a; for (let i = 1; i <= 8; i++) { const k = i / 8, q = new T.Vector3().lerpVectors(a, b, k); q.y -= s * 4 * k * (1 - k); wire.push([p, q, .035]); p = q; } };
      for (const ox of [82, 252]) { for (const x of [ox - 12, ox + 12]) for (const z of [20.6, 22.6]) g.push([V(x, 0, z), V(x, 7.5, z), .16]); g.push([V(ox - 12, 7.5, 20.6), V(ox + 12, 7.5, 20.6), .22], [V(ox - 12, 7.5, 22.6), V(ox + 12, 7.5, 22.6), .22]); }
      const portal = (z, y) => { for (let x = 28; x <= 112; x += 21) { for (const s of [-1.3, 1.3]) g.push([V(x, 0, z + s), V(x, y, z), .14]); if (x < 112) { g.push([V(x, y, z - .5), V(x + 21, y, z - .5), .1], [V(x, y, z + .5), V(x + 21, y, z + .5), .1]); for (let k = 0; k < 21; k += 3) g.push([V(x + k, y, z - .5), V(x + k + 1.5, y, z + .5), .05], [V(x + k + 1.5, y, z + .5), V(x + k + 3, y, z - .5), .05]); for (const k of [5, 10.5, 16]) ins.push([V(x + k, y, z), V(x + k, y - 1.8, z), .13]); } } };
      for (const z of [213, 240, 267]) portal(z, 13); for (let x = 28; x < 112; x += 21) for (const k of [5, 10.5, 16]) { sag(V(x + k, 11.2, 213), V(x + k, 11.2, 240), .8); sag(V(x + k, 11.2, 240), V(x + k, 11.2, 267), .8); for (const z of [221, 231, 248, 258]) { g.push([V(x + k, 0, z), V(x + k, 2.4, z), .16]); ins.push([V(x + k, 2.4, z), V(x + k, 4.6, z), .17]); wire.push([V(x + k, 4.6, z), V(x + k, 10.9, z), .03]); } }
      const tower = (x, z) => { const H = 44, at = (s, u, y) => { const r = 4.2 - 3.4 * Math.min(1, y / 32); return V(x + s * r, y, z + u * r); }; for (const [s, u] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.push([at(s, u, 0), at(s, u, 32), .16], [at(s, u, 32), at(s, u, H), .12]); for (let y = 0; y < H; y += 5.5) { const e = Math.min(H, y + 5.5); for (const [a, b, c, d] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) g.push([at(a, b, y), at(c, d, e), .07], [at(c, d, y), at(a, b, e), .07]); } for (const y of [28, 34, 40]) { g.push([V(x - 9, y, z), V(x + 9, y, z), .12], [V(x - 9, y, z), V(x, y + 2.4, z), .08], [V(x + 9, y, z), V(x, y + 2.4, z), .08]); for (const s of [-9, 9]) ins.push([V(x + s, y, z), V(x + s, y - 2.4, z), .14]); } };
      const TW = [[70, 306], [70, 400], [92, 500]]; for (const p of TW) tower(...p); for (const s of [-9, 9]) for (const y of [25.6, 31.6, 37.6]) { sag(V(70 + s * .8, 13, 267), V(70 + s, y, 306), 1); sag(V(70 + s, y, 306), V(70 + s, y, 400), 5); sag(V(70 + s, y, 400), V(92 + s, y, 500), 5); }
      for (const x of [150, 190]) { for (const s of [-3, 3]) g.push([V(x + s, 0, 91), V(x + s, 24, 91), .22]); g.push([V(x - 3, 24, 91), V(x + 3, 24, 91), .16], [V(x - 3, 15, 91), V(x + 3, 24, 91), .08], [V(x + 3, 15, 91), V(x - 3, 24, 91), .08]); for (const s of [-2.4, 0, 2.4]) { sag(V(x + s, 23.6, 91), V((x < 170 ? 38 : 96) + 5 + (s + 2.4) * 2.2, 13, 213), 3); wire.push([V(x + s * .6, 12, 82), V(x + s, 23.6, 91), .035]); } }
      mesh(rods(g, 5), w.gal = heatMat({ color: '#8d969a', metalness: .5, roughness: .5 })); mesh(rods(ins, 7), std({ color: '#7a4a36', roughness: .3 })); mesh(rods(wire, 3), std({ color: '#22282b' }));
      const p = [], q = []; w.poles = []; for (const [x, z] of [[133, 97], [206, 95], [132, 186], [206, 200], [168, 202], [181, 236], [240, 183], [300, 199], [44, 192], [92, 200], [158, 46], [104, 41], [236, 41], [36, 100], [34, 142], [306, 142], [226, 262], [160, 272]]) { w.poles.push([x, z]); p.push([V(x, 0, z), V(x, 7, z), .09], [V(x, 7, z), V(x - 1.6, 7.1, z), .06]); q.push([x - 2, 6.98, z - .15, x - 1.2, 7.08, z + .15]); } mesh(rods(p, 6), steel); mesh(boxes(q, 1, 1), glow('#fff2cf'));
      // 정문과 동문
      const gate = (x, z, a) => { const G = new T.Group(); G.add(new T.Mesh(boxes([[-13, 0, -.6, -12, 5.4, .6], [12, 0, -.6, 13, 5.4, .6], [-13, 5.4, -.7, 13, 6.6, .7]], 3, 3), skin.concrete), new T.Mesh(rods([[V(-11.6, 1.1, 0), V(-.4, 1.1, 0), .09], [V(.4, 1.1, 0), V(11.6, 1.1, 0), .09]], 6), glow('#e8532a'))); const s = board(9, 1, (g, p, q) => { g.fillStyle = '#113c57'; g.fillRect(0, 0, p, q); center(g, a ? '동문' : '정문', p / 2, q / 2 + 6, 170, '#fff', 900); }, true); s.position.set(0, 6, -.75); s.rotation.y = Math.PI; G.add(s); G.position.set(x, 0, z); G.rotation.y = a; S.add(G); }; gate(172, 290.5, 0); gate(333.5, 190, Math.PI / 2);
      const y = lv.site.blocks.find(b => b.t === 'F' && b.x === 22 && b.z === 206); if (y) { sign('스위치야드 · 고전압', 'n', 40, 206, 100, 207, 5); sign('스위치야드 · 고전압', 'e', 117, 220, 118, 262, 5); }
    }
    function fences() {
      const fm = new T.MeshBasicMaterial({ map: X.fence, transparent: true, side: T.DoubleSide, color: '#aab4b8', alphaTest: .25 }), post = [];
      for (const b of lv.blocks) { if (b.t !== 'F') continue; const wide = b.w > b.d, L = wide ? b.w : b.d, g = new T.PlaneGeometry(L, b.h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * L / 1.3, u.getY(i) * 2); const m = new T.Mesh(g, fm), cx = b.x + b.w / 2, cz = b.z + b.d / 2; m.position.set(cx, b.h / 2, cz); if (!wide) m.rotation.y = Math.PI / 2; S.add(m); for (let k = .5; k <= L; k += 4) { const x = wide ? b.x + k : cx, z = wide ? cz : b.z + k; post.push([V(x, 0, z), V(x, b.h + .4, z), .05]); } post.push(wide ? [V(b.x, b.h, cz), V(b.x + L, b.h, cz), .04] : [V(cx, b.h, b.z), V(cx, b.h, b.z + L), .04]); }
      mesh(rods(post, 5), steel);
    }
    /** 공개된 3D 소품을 제자리에 놓는다: 소화기, 감시 카메라, 배전함, 시계, 밸브 달린 배관 */
    function props() {
      const N = Math.PI, hallA = red ? [] : [[55.3, 128, N / 2], [114.7, 124, -N / 2], [94, 109.3, 0], [100, 168.7, N], [55.3, 157, N / 2], [124.7, 146.6, -N / 2]], out = [];
      for (const p of hallA.concat([[161, 118.3, 0], [182, 139.7, N], [147.35, 124.6, N / 2], [192.65, 133, -N / 2], [130.6, 76, -N / 2], [58, 90.6, N], [104, 90.6, N], [39.4, 62, N / 2], [145.6, 136, -N / 2], [126.4, 148, N / 2]])) put('extinguisher', p[0], 0, p[1], p[2]);
      for (const [x, y, z, a] of [[55.2, 3.5, 134, N / 2], [114.8, 3.5, 134, -N / 2], [152, 3.6, 118.2, 0], [186, 3.6, 139.8, N], [126.2, 6, 152, N / 2], [145.8, 6, 116, -N / 2], [157.8, 6, 206 - .2, N], [132.2, 8, 60, N / 2], [96, 6, 180.2, 0]]) put('camera', x, y, z, a);
      put('clock', 170.5, 3.1, 139.94, N, 1.7); for (const [x, z, a, k] of [[126.35, 160, N / 2, 'boxA'], [126.35, 161, N / 2, 'boxB'], [145.65, 108, -N / 2, 'boxB'], [44.2 - .55, 118, -N / 2, 'boxA'], [120, 205.6, N, 'boxB'], [187.6, 214, -N / 2, 'boxA'], [160, 45 + 4.6, 0, 'boxB']]) put(k, x, 0, z, a, 1.25);
      if (!red) for (const [x, z, a] of [[55.12, 116, N / 2], [55.12, 146, N / 2], [114.88, 150, -N / 2]]) for (const [k, y] of [['pipe2', 0], ['pipe8', 1.9], ['pipe1', 2.22], ['pipe1', 3.05]]) put(k, x, y, z, a);
      if (!red) mesh(rods([[55.12, 116], [55.12, 146], [114.88, 150]].map(([x, z]) => [V(x, 3.85, z), V(x, 4.6, z), .055]), 10), steel);
      for (const k in places) { const p = Photos.props[k]; if (!p) continue; const m = heatMat({ map: p.map, color: k === 'barrier' ? new T.Color(1.9, 1.95, 2.05) : '#ffffff', roughness: k === 'barrier' ? .9 : .5, metalness: k === 'camera' ? .3 : .1, envMapIntensity: .6 }), I = new T.InstancedMesh(p.g, m, places[k].length); places[k].forEach((q, i) => I.setMatrixAt(i, q)); I.frustumCulled = false; S.add(I); far.push([I, places[k].map(q => [q.elements[12], q.elements[14], q])]); }
    }
    /** 울타리 밖과 산비탈의 소나무 숲(그래픽 장치가 없는 컴퓨터에서는 절반만 심는다). 사진 두 장을 십자로 세운 것을 한 번에 그린다 */
    function trees() {
      const list = [[], [], []], one = (x, y, z, s) => { const m = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromAxisAngle(V(0, 1, 0), rnd() * 6.3), V(s, s * (.9 + rnd() * .25), s)); list[rnd() * 3 | 0].push(m); };
      for (let i = 0; i < (soft ? 170 : 330); i++) { const a = rnd() * (ND + ND + NW), off = 3 + rnd() * 26; let x, z; if (a < ND) { x = 5 - off; z = 24 + a * .95; } else if (a < 2 * ND) { x = NW - 4 + off; z = 24 + (a - ND) * .95; if (Math.abs(z - 190) < 14) continue; } else { x = a - 2 * ND; z = ND - 8 + off; if (Math.abs(x - 172) < 16) continue; } one(x, -.1, z, 7 + rnd() * 6); }
      const { P, n, rows } = w.slope; for (let i = 1; i < rows; i++) for (let k = 0; k < (soft ? 11 : 30); k++) { const j = Math.min(n - 2, rnd() * rnd() * 4 | 0), a = (i - 1) * n + j, b = i * n + j, u = rnd(), v = rnd(), c = q => (P[a * 3 + q] * (1 - u) + P[b * 3 + q] * u) * (1 - v) + (P[a * 3 + 3 + q] * (1 - u) + P[b * 3 + 3 + q] * u) * v; one(c(0), c(1) - .8, c(2), 11 + rnd() * 9); }
      const m = shaded(new T.MeshStandardMaterial({ map: X.pine, color: clear ? '#cfd6b8' : '#9aa394', alphaTest: .42, side: T.DoubleSide, roughness: 1, envMapIntensity: .25 }), {});
      list.forEach((L, k) => { const g = new T.BufferGeometry(), A = [], U2 = [], I = [], Nn = []; for (const [dx, dz] of [[1, 0], [0, 1]]) { const o = A.length / 3; for (const [s, y] of [[-.25, 0], [.25, 0], [.25, 1], [-.25, 1]]) { A.push(dx * s, y, dz * s); U2.push((k + .5 + s * 1.96) / 3, y); Nn.push(dz * .25, .9, dx * .25); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); } g.setAttribute('position', new T.Float32BufferAttribute(A, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U2, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(Nn, 3)); g.setIndex(I); const M = new T.InstancedMesh(g, m, L.length); L.forEach((q, i) => M.setMatrixAt(i, q)); M.frustumCulled = false; S.add(M); });
    }
    /** XR 표시와 임무 물건 */
    function marks() {
      const dt = texture(canvas(256, 128, (g, a, b) => { g.fillStyle = 'rgba(255,208,46,.1)'; g.fillRect(0, 0, a, b); g.fillStyle = C.yellow; for (const y of [2, b - 10]) { g.fillRect(8, y, 110, 8); g.fillRect(136, y, 110, 8); } }), true);
      for (const r of lv.restricted || []) {
        const e = [[r.x, r.z, r.x + r.w, r.z], [r.x, r.z + r.d, r.x + r.w, r.z + r.d], [r.x, r.z, r.x, r.z + r.d], [r.x + r.w, r.z, r.x + r.w, r.z + r.d]], inside = lv.roofed(r.x + 1, r.z + r.d / 2);
        for (const [a, b, c, d] of e) { const L = Math.hypot(c - a, d - b), g = new T.PlaneGeometry(L, 1.15), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, u.getX(i) * L / 2); const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: dt, transparent: true, side: T.DoubleSide, depthWrite: false, fog: false })); m.position.set((a + c) / 2, .6, (b + d) / 2); m.rotation.y = -Math.atan2(d - b, c - a); m.renderOrder = 2; xr.add(m);
          const p = arPanel(inside ? '출입통제' : '접근 제한', 'hand', C.yellow, inside ? 1.5 : 3.2); p.position.set((a + c) / 2, inside ? 1.9 : 2.4, (b + d) / 2); if (lv.solid(p.position.x, p.position.z)) continue; xr.add(p); }
      }
      for (const d of lv.doors || []) { const m = isolationDoor(d.red); m.position.set(d.x, 0, d.z - .02 * Math.cos(d.turn)); m.rotation.y = d.turn; S.add(m); }
      if (lv.station) { const s = lv.station, G = new T.Group(), m = board(.8, .8, (g, a, b) => { g.fillStyle = '#e8ebe8'; g.fillRect(0, 0, a, b); drawIcon(g, 'badge', 54, 14, 70, '#1d5a3a'); center(g, '개인선량계', a / 2, b * .66, 30, '#16201b'); center(g, '보관함', a / 2, b * .85, 28, '#16201b'); }); m.position.set(0, 1.55, .1); G.add(m, new T.Mesh(boxes([[-.42, 1.13, 0, .42, 1.97, .09], [-.42, .95, 0, .42, 1.02, .3]], 1, 1), std({ color: '#3a4246' }))); G.position.set(s.x, 0, s.z); G.rotation.y = s.turn; S.add(G); w.stationPanel = arPanel('개인선량계', 'badge', C.green, 1.1, true); w.stationPanel.position.set(s.x + Math.sin(s.turn) * .4, 2.3, s.z + Math.cos(s.turn) * .4); xr.add(w.stationPanel); }
      // 견학 설명 자리: 바닥의 동그라미와 건물 이름. 설명을 들으면 옅어진다
      const seen = {}; for (const p of lv.spots) { const g = new T.Group(), a = arPanel(p.name, 'pin', C.green, 2.1, true), r = new T.Mesh(new T.RingGeometry(.75, .95, 40), new T.MeshBasicMaterial({ color: C.green, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false, fog: false })); a.position.y = 2.35; r.rotation.x = -Math.PI / 2; r.position.y = .06; g.add(a, r); g.position.set(p.x, 0, p.z); xr.add(g); seen[p.id] = () => { a.material.opacity = .4; r.visible = false; (w.read = w.read || []).push({ a, x: p.x, z: p.z }); }; }
      w.spotSeen = id => seen[id] && seen[id]();
      if (lv.jump) { w.jumpPanel = arPanel('배관 넘기', 'jump', C.yellow, 1.7, true); w.jumpPanel.position.set(lv.jump.x, 1.9, lv.jump.z); xr.add(w.jumpPanel); }
      w.goalMark = new T.Group(); xr.add(w.goalMark); const col = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 36, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(.15,.95,.42,pow(1.-v.y,2.2)*.5);}' })); w.goalMark.add(col);
      const gp = w.goalPanel = arPanel(clear ? '견학 끝' : '집결장소', clear ? 'pin' : 'people', C.green, 4, true); w.goalMark.add(gp); let low = false; w.setGoal = p => { low = lv.roofed(p.x, p.z); const h = low ? 3 : 9; col.scale.set(p.r || 2.6, h, p.r || 2.6); col.position.y = h / 2; gp.position.y = low ? 2.3 : 4.8; w.goalMin = low ? 1.9 : 4.4; w.goalMark.position.set(p.x, 0, p.z); };
      if (lv.decon) { // 오염검사 게이트(남북으로 통과)
        const k = lv.decon, g = new T.Group(), a = std({ color: '#cfd6d6', roughness: .4 }); g.add(new T.Mesh(boxes([[-1.6, 0, -.3, -1.25, 2.6, .3], [1.25, 0, -.3, 1.6, 2.6, .3], [-1.6, 2.6, -.3, 1.6, 3.05, .3]], 1, 1), a)); for (const s of [-1, 1]) { const b = board(2.8, .42, (q, x, y) => { q.fillStyle = '#123a57'; q.fillRect(0, 0, x, y); center(q, '오염검사', x / 2, y / 2 + 2, 60, '#fff'); }, true); b.position.set(0, 2.82, s * .31); if (s < 0) b.rotation.y = Math.PI; g.add(b); } g.position.set(k.x, 0, k.z); S.add(g);
        for (const [x, z, r] of [[-2.8, -1, 2.4], [2.9, .5, -1.8], [-3, 9, 2], [3.6, 12, -1]]) { w.addPerson('guard', k.x + x, k.z + z, r, z < 5 ? 'look' : 'idle'); }
      }
      // 복합건물 로비: 집결장소 안내판과 긴 의자
      for (const s of [-1, 1]) { const b = board(4.6, .85, (g, a, h) => { g.fillStyle = '#0e6b3c'; g.fillRect(0, 0, a, h); drawIcon(g, clear ? 'pin' : 'people', 40, 26, 134, '#fff'); center(g, clear ? '복합건물' : '집결장소', a * .58, h / 2 + 4, 116, '#fff', 900); }, true); b.position.set(178 + s * .04, 3.75, 129); b.rotation.y = s * Math.PI / 2; S.add(b); }
      const seat = []; for (const x of [149, 179, 184]) for (const z of [119, 138.2]) seat.push([x, .38, z, x + 4, .46, z + .6], [x, .46, z + (z < 130 ? 0 : .5), x + 4, .95, z + (z < 130 ? .1 : .6)], [x + .3, 0, z + .1, x + .4, .38, z + .5], [x + 3.6, 0, z + .1, x + 3.7, .38, z + .5]); mesh(boxes(seat, 1, 1), std({ color: '#2f5f7c', roughness: .6 }));
      for (const p of lv.people || []) w.addPerson(p.kind || 'worker', p.x, p.z, p.at ? Math.atan2(p.x - p.at[0], p.z - p.at[1]) : p.turn, p.act);
    }

    /* 움직이지 않는 물건은 재질과 자리(가로세로 90 m)가 같은 것끼리 하나로 합친다. 그림은 그대로이고 한 장을 그리는 시간이 준다 */
    const packs = new Map(); for (const o of still) { const g = o.geometry; g.computeBoundingSphere(); const c = g.boundingSphere, k = [o.material.uuid, c.radius > 70 ? o.uuid : (c.center.x / 90 | 0) + ',' + (c.center.z / 90 | 0), !!g.attributes.uv].join(); packs.has(k) ? packs.get(k).push(o) : packs.set(k, [o]); }
    // 원점을 물건 한가운데로 옮긴다. 그러면 three.js가 가까운 것부터 그려서, 가려진 벽과 땅을 칠하지 않는다. 땅은 맨 뒤에, 하늘은 그 뒤에 그린다
    function front(o) { const g = o.geometry; g.computeBoundingSphere(); const c = g.boundingSphere.center.clone(), big = g.boundingSphere.radius > 70 && c.y < 1; g.translate(-c.x, -c.y, -c.z); o.position.copy(c); if (big) o.renderOrder = 2; }
    packs.forEach(L => {
      if (L.length < 2) { front(L[0]); return; } let nv = 0, ni = 0; for (const o of L) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
      const g = new T.BufferGeometry(), I = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), A = {}; for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) if (L[0].geometry.attributes[k]) A[k] = new T.BufferAttribute(new Float32Array(nv * s), s);
      let v = 0, i = 0; for (const o of L) { const q = o.geometry, x = q.index.array; for (const k in A) A[k].array.set(q.attributes[k].array, v * A[k].itemSize); for (let j = 0; j < x.length; j++) I[i++] = x[j] + v; v += q.attributes.position.count; S.remove(o); q.dispose(); }
      for (const k in A) g.setAttribute(k, A[k]); g.setIndex(new T.BufferAttribute(I, 1)); const o = new T.Mesh(g, L[0].material); front(o); S.add(o);
    });

    /* 배기통 연기 */
    const c0 = site.stacks.find(c => c.unit === red); if (c0) { w.source = [c0.x, c0.y + c0.h, c0.z]; for (let i = 0; i < 48; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: X.puff, color: '#4d5054', transparent: true, depthWrite: false, opacity: .5 })); s.userData.k = i / 48; S.add(s); w.smoke.push(s); } }
    /* 빛 네 개를 가까운 등으로 옮겨 가며 쓴다 */
    const pool = [0, 1, 2, 3].map(() => { const l = new T.PointLight('#fff', 0, 15, 1.6); S.add(l); return l; }); let near = [], nearAt = -1, dark = 0;

    /* 3인칭 시점에서 보이는 나. y는 발 높이, floor는 바로 아래 바닥 높이다 */
    const me = w.me = People.make('me'); visor(me); me.visible = false; S.add(me);
    w.setMe = (show, p) => { me.visible = show; if (!p) return; me.position.set(p.x, p.y, p.z); me.rotation.y = p.face; me.userData.shadow.position.y = p.floor - p.y + .03; p.me = true; People.step(me, p.dt, p.speed, p); };
    w.setGuide = pts => { if (w.guide) { xr.remove(w.guide); w.guide.geometry.dispose(); w.guide = null; } if (pts && pts.length > 1) { w.guide = guideMesh(pts, lv); xr.add(w.guide); } };
    Crisis.build(w, lv, X.puff);
    let xrNow = 1, xrTo = 1; w.setXR = (v, now) => { xrTo = v ? 1 : 0; if (now) xrNow = xrTo; };
    w.update = (dt, t, cam, player) => {
      if (cam) {
        const d = Math.hypot(w.goalMark.position.x - cam.x, w.goalMark.position.z - cam.z), k = Math.max(w.goalMin || 2, d * .19); w.goalPanel.scale.set(k, k * 168 / 512, 1); // 멀어도 읽히게
        for (const q of w.read || []) q.a.visible = Math.hypot(q.x - cam.x, q.z - cam.z) > 9; // 설명이 안내 상자에 나온 건물의 안내판은 가까이에서 눈앞을 가리지 않게 숨긴다
        const inside = lv.roofed(cam.x, cam.z); dark += ((inside ? 1 : 0) - dark) * Math.min(1, dt ? dt * 4 : 1); sun.intensity = sky.sun * LIT; hemi.intensity = (sky.sky + (1.35 - sky.sky) * dark) * LIT * (w.light ? 1.3 + .75 * dark : 1); // 단순한 재질에는 반사와 등불이 없어서 전체 빛을 올려 밝기를 맞춘다
        if (nearAt < 0 || Math.abs(t - nearAt) > .25) { nearAt = t; for (const [I, L] of far) { let n = 0; for (const [x, z, q] of L) if (Math.hypot(x - cam.x, z - cam.z) < 75) I.setMatrixAt(n++, q); I.count = n; I.visible = n > 0; I.instanceMatrix.needsUpdate = true; } near = lamps.map(l => ({ l, d: Math.hypot(l.x - cam.x, l.z - cam.z) })).filter(o => o.d < 45).sort((a, b) => a.d - b.d).slice(0, 4); }
        pool.forEach((p, i) => { const o = near[i]; if (!o) { p.intensity = 0; return; } const l = o.l; p.position.set(l.x, l.y, l.z); p.color.set(l.c); p.distance = l.d; p.intensity = l.i * (l.hot ? .55 + .45 * Math.sin(t * 3.4 + i * 2) : 1) * w.flicker(l, t); });
      }
      if (w.light) { lit.uSky.value.copy(hemi.color).multiplyScalar(hemi.intensity); lit.uGround.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity); lit.uSun.value.copy(sun.color).multiplyScalar(sun.intensity); }
      xrNow += (xrTo - xrNow) * Math.min(1, dt * 9); if (Math.abs(xrTo - xrNow) < .01) xrNow = xrTo; U.uXR.value = xrNow; xr.visible = xrNow > .3; guideMat.uniforms.uT.value = t; guideMat.uniforms.uA.value = xrNow;
      for (const f of w.anim) f(t);
      if (cam) { w.moveCrowd(dt, cam, player); w.crisis(dt, t, cam, dark > .5); }
      if (w.source) { const a = lv.plume.toDeg * Math.PI / 180, cx = Math.cos(a), cz = Math.sin(a); for (const s of w.smoke) { const k = (s.userData.k + t * .02) % 1, d = 230 * Math.pow(k, 1.35); s.position.set(w.source[0] + cx * d + Math.sin(k * 19) * k * 9, w.source[1] + 1 + Math.sqrt(k) * 16, w.source[2] + cz * d + Math.cos(k * 23) * k * 9); s.scale.setScalar(5.5 + k * 64); s.material.opacity = .55 * (1 - k) * Math.min(1, k * 20); } }
    };
    /** 느린 기기와 '부드럽게': 반사와 등불 빛을 계산하지 않는 단순한 재질. 햇빛과 하늘빛은 점마다가 아니라 면의 꼭짓점에서만 계산한다. 건물은 거의 평평한 면이라 모습이 같고 훨씬 빠르다.
        모양, 색, 히트맵과 선량은 그대로다. 끄면 원래 재질로 돌아온다 */
    const lit = { uSky: { value: new T.Color() }, uGround: { value: new T.Color() }, uSun: { value: new T.Color() }, uDir: { value: sun.position.clone().normalize() } };
    S.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !m.userData.shade) shaded(m, {}); }); // 사람과 차도 건물 그늘에 들어가면 어두워진다
    const plain = new Map(), simple = m => {
      if (!m.isMeshStandardMaterial) return m; if (plain.has(m)) return plain.get(m);
      const p = new T.MeshBasicMaterial(); for (const k of ['map', 'side', 'alphaTest', 'transparent', 'opacity', 'depthWrite', 'fog', 'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits']) p[k] = m[k];
      const own = m.emissive.getHex() ? (m.emissiveMap ? 'uOwn*sampledDiffuseColor.rgb' : 'uOwn') : ''; // 스스로 내는 빛(천장, 표시등). 천장은 바닥과 같은 그림(map)을 쓴다
      p.color.copy(m.color); p.customProgramCacheKey = () => 'lit' + own + (m.userData.shade ? m.customProgramCacheKey() : '');
      p.onBeforeCompile = s => {
        if (m.userData.shade) m.onBeforeCompile(s, true); Object.assign(s.uniforms, lit, { uOwn: { value: m.emissive.clone().multiplyScalar(m.emissiveIntensity) } });
        s.vertexShader = 'uniform vec3 uSky,uGround,uSun,uDir;varying vec3 vLit,vSun;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec3 nL=normal;\n#ifdef USE_SKINNING\nnL=objectNormal;\n#endif\n#ifdef USE_INSTANCING\nnL=mat3(instanceMatrix)*nL;\n#endif\nnL=normalize(mat3(modelMatrix)*nL);vLit=mix(uGround,uSky,.5+.5*nL.y)*RECIPROCAL_PI;vSun=uSun*max(dot(nL,uDir),0.)*RECIPROCAL_PI;');
        s.fragmentShader = 'varying vec3 vLit,vSun;uniform vec3 uOwn;\n' + s.fragmentShader.replace('#include <aomap_fragment>', m.userData.shade ? 'reflectedLight.indirectDiffuse*=vLit+vSun*sunK;' : 'reflectedLight.indirectDiffuse*=vLit+vSun;')
          .replace('#include <colorspace_fragment>', 'vec3 q1=sqrt(max(gl_FragColor.rgb,0.)),q2=sqrt(q1),q3=sqrt(q2);gl_FragColor.rgb=clamp(.662002687*q1+.68412206*q2-.323583601*q3-.022541147*gl_FragColor.rgb,0.,1.);'); // sRGB 변환을 제곱근만으로 어림한 식(눈으로 구별되지 않는다)
        if (own) s.fragmentShader = s.fragmentShader.replace('#include <envmap_fragment>', 'outgoingLight+=' + own + ';');
      };
      plain.set(m, p); return p;
    };
    w.setLight = on => {
      if (on === w.light) return; w.light = on;
      S.traverse(o => { if (o.isPointLight) o.visible = !on; if (!o.isMesh) return; if (on) { o.userData.rich = o.material; o.material = Array.isArray(o.material) ? o.material.map(simple) : simple(o.material); } else if (o.userData.rich) { o.material = o.userData.rich; delete o.userData.rich; } });
    };
    w.dispose = () => { // 사람의 겉모양과 그림은 다음 스테이지에서도 쓰므로 남기고, 나머지는 모두 비운다
      w.setLight(false); plain.forEach(m => m.dispose());
      S.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.dispose(); return; } if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
        for (const m of [].concat(o.material || [])) { if (m === guideMat) continue; if (m.map && !m.map.userData.keep && !Object.values(X).includes(m.map)) m.map.dispose(); m.dispose(); } });
      (w.own || []).forEach(t => t.dispose()); sheen.dispose(); tex.dispose(); dt0.dispose();
    };
    return w;
  }
  window.World = { build, soft: false }; // soft: 그래픽 장치 없이 CPU로 그리는 컴퓨터(js/game.js가 알려 준다)
})();
