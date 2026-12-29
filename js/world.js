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
  /** 바탕색 + 얼룩 + 잔점으로 콘크리트·아스팔트 느낌을 낸다 */
  function grime(base, amount, speck, extra) {
    return canvas(512, 512, (g, w) => {
      const img = g.createImageData(w, w), f = fbm(w, 4, 5);
      for (let i = 0; i < w * w; i++) {
        const k = 1 + (f[i] - 0.5) * amount * 2 + (rnd() - 0.5) * speck;
        for (let j = 0; j < 3; j++) img.data[i * 4 + j] = base[j] * k; img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0); if (extra) extra(g, w);
    });
  }
  const line = (g, x0, y0, x1, y1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };

  let TEX = null;
  function textures() {
    if (TEX) return TEX;
    const wet = fbm(256, 4, 4);
    TEX = {
      // 실내 복도 벽: 4 m × 3.4 m 한 칸, 초록 띠(발표자료 백색비상 화면)
      corridor: texture(grime([150, 153, 154], 0.32, 0.05, (g, w) => {
        g.fillStyle = 'rgba(30,34,36,.28)'; g.fillRect(0, w * 0.93, w, w * 0.07);
        g.fillStyle = 'rgba(38,92,68,.85)'; g.fillRect(0, w * 0.63, w, w * 0.05);
        for (const x of [0, w / 2]) { line(g, x + 1, 0, x + 1, w, 3, 'rgba(20,24,26,.5)'); line(g, x + 5, 0, x + 5, w, 2, 'rgba(255,255,255,.09)'); }
        for (let i = 0; i < 14; i++) { const x = rnd() * w, l = 40 + rnd() * 150, s = g.createLinearGradient(0, 0, 0, l); s.addColorStop(0, 'rgba(40,36,30,.24)'); s.addColorStop(1, 'rgba(40,36,30,0)'); g.fillStyle = s; g.fillRect(x, 0, 3 + rnd() * 8, l); }
      }), true),
      rust: texture(grime([128, 92, 80], 0.6, 0.12, (g, w) => {
        for (let x = 0; x < w; x += w / 4) { line(g, x + 2, 0, x + 2, w, 5, 'rgba(8,5,5,.75)'); line(g, x + 7, 0, x + 7, w, 2, 'rgba(255,170,140,.12)'); }
        line(g, 0, w * 0.45, w, w * 0.45, 5, 'rgba(8,5,5,.7)');
        for (let i = 0; i < 26; i++) { const x = rnd() * w, l = 60 + rnd() * 220; g.fillStyle = `rgba(${rnd() > .5 ? '20,10,8' : '120,58,34'},.22)`; g.fillRect(x, rnd() * w * 0.5, 3 + rnd() * 9, l); }
      }), true),
      concrete: texture(grime([132, 135, 136], 0.5, 0.07, (g, w) => {
        line(g, 0, 2, w, 2, 4, 'rgba(25,28,30,.55)'); line(g, 0, w / 2, w, w / 2, 3, 'rgba(25,28,30,.4)');
        line(g, 2, 0, 2, w, 4, 'rgba(25,28,30,.5)'); line(g, w / 2, 0, w / 2, w, 2, 'rgba(25,28,30,.32)');
        for (let i = 0; i < 30; i++) { const x = rnd() * w, y = rnd() > .5 ? 0 : w / 2, l = 40 + rnd() * 190, s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, 'rgba(25,24,22,.32)'); s.addColorStop(1, 'rgba(25,24,22,0)'); g.fillStyle = s; g.fillRect(x, y, 2 + rnd() * 9, l); }
      }), true),
      block: texture(grime([150, 150, 145], 0.4, 0.08, (g, w) => {
        for (let r = 0; r < 4; r++) { line(g, 0, r * w / 4 + 2, w, r * w / 4 + 2, 6, 'rgba(20,22,22,.7)'); const o = r % 2 ? w / 4 : 0; for (let i = 0; i < 3; i++) line(g, o + i * w / 2, r * w / 4, o + i * w / 2, (r + 1) * w / 4, 6, 'rgba(20,22,22,.7)'); }
      }), true),
      steel: texture(grime([52, 72, 98], 0.45, 0.05, (g, w) => { for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(x, 0, 12, w); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 14, 0, 4, w); } }), true),
      dome: texture(canvas(1024, 512, (g, w, h) => {
        g.fillStyle = '#a3a5a2'; g.fillRect(0, 0, w, h);
        const f = fbm(256, 4, 5); for (let i = 0; i < 5200; i++) { const x = rnd() * w, y = rnd() * h, k = f[((y / 2) | 0) * 256 + ((x / 4) | 0)]; g.fillStyle = k > .5 ? 'rgba(255,255,255,.03)' : 'rgba(30,32,32,.045)'; g.fillRect(x, y, 14, 30); }
        for (let i = 0; i < 32; i++) line(g, i * 32, 0, i * 32, h, 3, 'rgba(52,56,56,.6)');
        for (let i = 0; i < 9; i++) line(g, 0, i * 57, w, i * 57, 3, 'rgba(52,56,56,.5)');
      }), true),
      wall: texture(grime([176, 176, 168], 0.2, 0.05, (g, w) => {
        for (let i = 0; i < 4; i++) { line(g, 0, i * w / 4 + 2, w, i * w / 4 + 2, 3, 'rgba(40,44,46,.38)'); line(g, i * w / 4 + 2, 0, i * w / 4 + 2, w, 2, 'rgba(40,44,46,.28)'); }
        for (let i = 0; i < 22; i++) { const x = rnd() * w, y = (rnd() * 4 | 0) * w / 4, l = 50 + rnd() * 150, s = g.createLinearGradient(0, y, 0, y + l); s.addColorStop(0, 'rgba(50,46,40,.2)'); s.addColorStop(1, 'rgba(50,46,40,0)'); g.fillStyle = s; g.fillRect(x, y, 2 + rnd() * 7, l); }
      }), true),
      siding: texture(grime([158, 168, 174], 0.22, 0.03, (g, w) => { for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(20,30,36,.2)'; g.fillRect(x, 0, 5, w); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 7, 0, 3, w); } for (const y of [0, w / 2]) line(g, 0, y + 2, w, y + 2, 4, 'rgba(20,28,34,.45)'); for (let i = 0; i < 16; i++) { const x = rnd() * w, l = 60 + rnd() * 200, s = g.createLinearGradient(0, 0, 0, l); s.addColorStop(0, 'rgba(50,44,36,.2)'); s.addColorStop(1, 'rgba(50,44,36,0)'); g.fillStyle = s; g.fillRect(x, 0, 4 + rnd() * 9, l); } }), true),
      office: texture(grime([176, 172, 162], 0.2, 0.04, (g, w) => { for (const y of [w * .1, w * .6]) { g.fillStyle = 'rgba(60,58,54,.5)'; g.fillRect(0, y - 10, w, 4); for (let i = 0; i < 4; i++) { const x = i * w / 4 + 16, k = g.createLinearGradient(0, y, 0, y + w * .24); k.addColorStop(0, '#2b3b46'); k.addColorStop(1, '#53646c'); g.fillStyle = k; g.fillRect(x, y, w / 4 - 32, w * .24); g.strokeStyle = 'rgba(225,228,224,.75)'; g.lineWidth = 5; g.strokeRect(x, y, w / 4 - 32, w * .24); line(g, x + w / 8 - 16, y, x + w / 8 - 16, y + w * .24, 4, 'rgba(225,228,224,.7)'); } } }), true),
      floor: texture(grime([112, 115, 118], 0.35, 0.06), true),
      metal: texture(grime([112, 98, 92], 0.5, 0.1, (g, w) => { for (let i = 0; i < 4; i++) { line(g, i * w / 4, 0, i * w / 4, w, 4, 'rgba(10,8,8,.6)'); line(g, 0, i * w / 4, w, i * w / 4, 4, 'rgba(10,8,8,.6)'); } }), true),
      asphalt: texture(grime([66, 70, 74], 0.55, 0.22, (g, w) => { g.globalAlpha = .5; for (let k = 0; k < 7; k++) { let x = rnd() * w, y = rnd() * w; for (let i = 0; i < 16; i++) { const a = x + (rnd() - .5) * 46, b = y + rnd() * 26; line(g, x, y, a, b, 1.6, '#15181a'); x = a; y = b; } } g.globalAlpha = 1; }), true),
      // 젖은 바닥: 거칠기가 낮은 곳이 물웅덩이처럼 하늘을 비춘다
      wet: (() => { const t = new T.CanvasTexture(canvas(256, 256, (g, w) => { const d = g.createImageData(w, w); for (let i = 0; i < w * w; i++) { const v = wet[i] < .43 ? 40 : Math.min(225, 40 + (wet[i] - .43) * 1700); d.data.set([v, v, v, 255], i * 4); } g.putImageData(d, 0, 0); })); t.wrapS = t.wrapT = T.RepeatWrapping; return t; })(),
      fence: texture(canvas(128, 128, (g, w) => { g.strokeStyle = 'rgba(150,160,165,.9)'; g.lineWidth = 2.4; for (let i = -w; i < w * 2; i += 21.333) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + w, w); g.moveTo(i + w, 0); g.lineTo(i, w); g.stroke(); } }), true),
      puff: new T.CanvasTexture(canvas(128, 128, (g, w) => { const s = g.createRadialGradient(64, 64, 4, 64, 64, 62); s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(.5, 'rgba(255,255,255,.35)'); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(0, 0, w, w); }))
    };
    return TEX;
  }

  /* ── 히트맵 재질 ───────────────────────────────────── */
  const U = { uDose: { value: null }, uB: { value: new T.Vector2(1, 1) }, uXR: { value: 1 }, uFall: { value: 0.03 }, uAO: { value: 1 } };
  const glslRamp = 'vec3 heat(float t){vec3 c=vec3(' + Dose.RAMP[0][1].map(v => (v / 255).toFixed(3)) + ');' +
    Dose.RAMP.slice(1).map((s, i) => `c=mix(c,vec3(${s[1].map(v => (v / 255).toFixed(3))}),clamp((t-${Dose.RAMP[i][0].toFixed(3)})/${(s[0] - Dose.RAMP[i][0]).toFixed(3)},0.,1.));`).join('') + 'return c;}';
  function heatMat(opt, hot, ao, amount) {
    const m = new T.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, opt)), h = { value: hot || 0 }, amt = { value: amount === undefined ? 0.8 : amount };
    m.userData.hot = h;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U, { uHot: h, uAmt: amt });
      s.vertexShader = 'varying vec3 vWp;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpz=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpz=instanceMatrix*wpz;\n#endif\nvWp=(modelMatrix*wpz).xyz;');
      s.fragmentShader = 'varying vec3 vWp;uniform sampler2D uDose;uniform vec2 uB;uniform float uXR,uFall,uHot,uAO,uAmt;' + glslRamp + '\n' + s.fragmentShader
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>
          vec4 dq=texture2D(uDose,vWp.xz/uB);
          ${ao ? 'gl_FragColor.rgb*=mix(1.,.5,dq.g*uAO);' : ''}
          float ht=dq.r-max(0.,vWp.y-2.2)*uFall; ht=max(ht,uHot);
          float ha=smoothstep(.03,.56,ht)*uXR*uAmt;
          if(ha>0.){float lum=dot(gl_FragColor.rgb,vec3(.3,.59,.11));
          gl_FragColor.rgb=mix(gl_FragColor.rgb,heat(ht)*(.38+1.55*lum),ha);}`);
    };
    m.customProgramCacheKey = () => 'heat' + (ao ? 1 : 0);
    return m;
  }
  const std = o => new T.MeshStandardMaterial(Object.assign({ roughness: 0.8 }, o));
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
      const f = fbm(128, 4, 4); for (let i = 0; i < 2600; i++) { const x = rnd() * w, y = rnd() * h; g.fillStyle = f[((y / h * 127) | 0) * 128 + ((x / w * 127) | 0)] > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; g.fillRect(x, y, 10, 22); }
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
  const SKY = {
    clear: { top: [58, 112, 178], mid: [128, 176, 218], low: [206, 222, 232], ground: 128 },   // 평상시 견학: 맑은 날
    yard: { top: [58, 65, 78], mid: [128, 134, 146], low: [166, 165, 166] },
    plant: { top: [84, 86, 92], mid: [146, 147, 152], low: [172, 170, 168] },
    storm: { top: [40, 46, 57], mid: [92, 97, 107], low: [132, 130, 130] },   // 청색비상: 짙게 흐린 하늘
    smoke: { top: [36, 32, 34], mid: [84, 72, 67], low: [134, 108, 92] }      // 적색비상: 연기에 가린 하늘
  };
  function skyCanvas(s) {
    return canvas(512, 256, (g, w, h) => {
      const f = fbm(512, 3, 6), d = g.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const v = Math.min(1, y / (h * .52)), k = (f[((y * 1.9) | 0) % 512 * 512 + x] - .5) * 1.5 * (1 - v * .6), i = (y * w + x) * 4;
        for (let j = 0; j < 3; j++) { const a = v < .6 ? s.top[j] + (s.mid[j] - s.top[j]) * v / .6 : s.mid[j] + (s.low[j] - s.mid[j]) * (v - .6) / .4; d.data[i + j] = y > h * .52 ? s.ground || 42 : a * (1 + k * 1.05); } d.data[i + 3] = 255;
      } g.putImageData(d, 0, 0);
    });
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
    const mesh = (g, m) => { const o = new T.Mesh(g, m); S.add(o); return o; }, lamps = [];

    // 히트맵(R)과 벽 근처 그늘(G)을 한 장의 텍스처에 담는다(1 m = 1칸)
    const ao = new Uint8Array(NW * ND), data = new Uint8Array(NW * ND * 4);
    for (let j = 0; j < ND; j++) for (let i = 0; i < NW; i++) { let n = 0; for (let a = 0; a < 8; a++) for (const q of [1, 2.3]) if ('AHBWT#'.includes(lv.ch(i + .5 + Math.cos(a * .785) * q, j + .5 + Math.sin(a * .785) * q))) n++; ao[j * NW + i] = n * 15.9; }
    const tex = new T.DataTexture(data, NW, ND); tex.magFilter = tex.minFilter = T.LinearFilter;
    w.refreshHeat = () => { const h = w.heat = lv.bake(); for (let i = 0; i < NW * ND; i++) { data[i * 4] = h[i]; data[i * 4 + 1] = ao[i]; data[i * 4 + 3] = 255; } tex.needsUpdate = true; };
    w.refreshHeat(); U.uDose.value = tex; U.uB.value.set(NW, ND); U.uFall.value = .05;

    /* 하늘·빛·안개 */
    const sky = SKY[lv.sky], st = texture(skyCanvas(sky)); st.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(renderer); const sheen = pm.fromEquirectangular(st); S.environment = sheen.texture; pm.dispose();
    S.fog = new T.Fog(new T.Color(`rgb(${sky.low.map(v => v * .86 | 0)})`), red ? 40 : 80, red ? 360 : 520);
    const dome0 = new T.Mesh(new T.SphereGeometry(900, 32, 16), new T.MeshBasicMaterial({ map: st, side: T.BackSide, fog: false })); dome0.position.set(NW / 2, 0, ND / 2); S.add(dome0);
    const clear = lv.sky === 'clear', LIT = clear ? 1 : [1, 1, .86, .74][lv.crisis || 0], hemi = new T.HemisphereLight(clear ? '#dfe8f2' : '#c3cbd8', clear ? '#8a8272' : '#43413e', clear ? 1.3 : 1.15), sun = new T.DirectionalLight(clear ? '#fff0d2' : '#e9e6dd', clear ? 2.6 : 1); sun.position.set(-60, 80, 70); S.add(hemi, sun);

    /* 땅·바다·산 */
    const deco = (m, k) => { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -k; return m; };
    mesh(flat(0, 19, NW, ND, 0, 9), clear ? heatMat({ map: X.asphalt, color: new T.Color(2.6, 2.3, 1.95), roughness: .96, envMapIntensity: .5 }, 0, true) : heatMat({ map: X.asphalt, roughness: 1, roughnessMap: X.wet, envMapIntensity: .95 }, 0, true)); // 맑은 날에는 마른 바닥, 흐린 날에는 젖은 바닥
    const land = std({ map: X.floor, color: '#6f755f', roughness: 1 }); for (const a of [[-500, 19, 0, 900], [NW, 19, NW + 500, 900], [0, ND, NW, 900]]) mesh(flat(...a, -.03, 16), land);
    const sea = mesh(flat(-900, -900, NW + 900, 19, -1.5, 40), std({ color: '#31434d', roughness: .16, metalness: .1, envMapIntensity: 1.1 })); sea.material.fog = true;
    mesh(boxes([[-500, -2, 18, NW + 500, .28, 20]], 4, 4), heatMat({ map: X.concrete }));
    hills(); paint();

    /* 건물 */
    const skin = { concrete: heatMat({ map: X.wall, roughness: .85, envMapIntensity: .5 }), siding: heatMat({ map: X.siding, roughness: .55, metalness: .15, envMapIntensity: .5 }), office: heatMat({ map: X.office, roughness: .5, envMapIntensity: .6 }), block: heatMat({ map: X.block, roughness: .9, envMapIntensity: .3 }) };
    const tile = { concrete: 12, siding: 8, office: 8, block: 3 }, trim = std({ color: '#3f4a52', roughness: .6 }), band = std({ color: '#2d6f93', roughness: .55 }), steel = std({ color: '#7f8a90', metalness: .55, roughness: .45 }), yellow = std({ color: '#c79a1c', roughness: .55 });
    for (const b of lv.blocks) block(b);
    for (const h of site.halls) hall(h);
    for (const r of site.rounds) r.t === 'A' ? containment(r) : tank(r);
    for (const c of site.stacks) stack(S, c.x, c.z, c.h, c.unit === red ? .95 : 0, c.y);
    yard(); fences(); marks();
    for (const v of lv.vehicles || []) { const m = vehicle(v); S.add(m); if (m.userData.beacons) w.anim.push(t => m.userData.beacons.forEach((b, i) => b.visible = ((t * 3 + i) | 0) % 2 === 0)); }

    /** 바다를 등진 세 방향을 둘러싼 산 */
    function hills() {
      const f = fbm(128, 5, 4), P = [], I = [], path = []; for (let z = 0; z <= 420; z += 30) path.push([-130, z, -1, 0]); for (let a = 0; a <= 8; a++) path.push([-130 + 60 * (1 - Math.cos(a * .196)), 420 + 60 * Math.sin(a * .196), -Math.cos(a * .196), Math.sin(a * .196)]);
      for (let x = -40; x <= NW + 40; x += 30) path.push([x, 480, 0, 1]); for (let a = 8; a >= 0; a--) path.push([NW + 130 - 60 * (1 - Math.cos(a * .196)), 420 + 60 * Math.sin(a * .196), Math.cos(a * .196), Math.sin(a * .196)]); for (let z = 420; z >= 0; z -= 30) path.push([NW + 130, z, 1, 0]);
      const row = [[0, 0], [45, .42], [110, .8], [190, 1], [330, .7]], n = row.length; path.forEach(([x, z, nx, nz], i) => { const e = Math.min(1, i / 5, (path.length - 1 - i) / 5); row.forEach(([o, k], j) => { const h = (22 + 95 * f[((j * 17 + 5) % 128) * 128 + (i * 3) % 128]) * k * (.25 + .75 * e); P.push(x + nx * o, h - .5, z + nz * o); if (i && j) { const a = i * n + j; I.push(a - n - 1, a - 1, a, a - n - 1, a, a - n); } }); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); mesh(g, std({ color: '#46523f', roughness: 1, side: T.DoubleSide, flatShading: true }));
    }
    /** 도로 표시: 점선 차선, 가장자리 선, 콘크리트 바닥, 횡단보도 */
    function paint() {
      const pad = deco(heatMat({ map: X.floor, roughness: .9, color: clear ? '#fff1da' : '#ffffff', envMapIntensity: clear ? .5 : 1 }, 0, true), 1); for (const a of [[10, 19, 330, 38], [132, 50, 208, 96], [36, 92, 134, 98], [206, 92, 304, 98], [10, 104, 36, 184], [304, 104, 330, 184], [242, 208, 318, 236], [156, 238, 190, 288]]) mesh(flat(...a, .012, 7), pad);
      const L = [], dash = (x0, z0, x1, z1) => { const n = Math.hypot(x1 - x0, z1 - z0), h = x1 > x0; for (let k = 0; k < n; k += 5) h ? L.push([x0 + k, 0, z0 - .08, Math.min(x1, x0 + k + 3), .024, z0 + .08]) : L.push([x0 - .08, 0, z0 + k, x0 + .08, .024, Math.min(z1, z0 + k + 3)]); };
      dash(20, 44, 322, 44); dash(12, 193, 328, 193); dash(136, 100, 136, 180); dash(204, 100, 204, 180); dash(172, 200, 172, 236); dash(236, 214, 236, 284); dash(12, 284, 160, 284); mesh(boxes(L, 1, 1), deco(heatMat({ color: '#b08a24', roughness: .7 }), 3));
      const W = [], side = (x0, z0, x1, z1) => W.push([x0, 0, z0, x1, .022, z1]); side(12, 187, 126, 187.15); side(12, 199, 126, 199.15); side(224, 199, 236, 199.15); side(20, 39.5, 322, 39.65); side(20, 48.6, 322, 48.75); for (let i = 0; i < 7; i++) { W.push([130 + i * 1.8, 0, 183, 130.9 + i * 1.8, .022, 186.5], [198 + i * 1.8, 0, 183, 198.9 + i * 1.8, .022, 186.5], [165 + i * 1.8, 0, 200, 165.9 + i * 1.8, .022, 203.5]); } mesh(boxes(W, 1, 1), deco(heatMat({ color: '#b9bdbb', roughness: .7 }), 3));
    }
    function sign(text, dir, x0, z0, x1, z1, h) {
      const L = 'ns'.includes(dir) ? x1 - x0 : z1 - z0, H = h > 20 ? 3.4 : h > 6 ? 2 : 1.1, W = Math.min(L - 1, text.length * H * .82 + H * .8), k = Math.min(64, 900 / W);
      const t = texture(canvas(Math.round(W * k), Math.round(H * k), (g, a, b) => { g.fillStyle = '#e9ece8'; g.fillRect(0, 0, a, b); g.fillStyle = '#1d5f86'; g.fillRect(0, b * .9, a, b * .1); center(g, text, a / 2, b * .48, b * .62, '#17242b', 900); })), m = new T.Mesh(new T.PlaneGeometry(W, H), heatMat({ map: t, roughness: .6 }, 0, false, .34)), y = h > 20 ? 11 : Math.min(h - H * .7, 6.2);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, p = { n: [cx, z0 - .08, Math.PI], s: [cx, z1 + .08, 0], w: [x0 - .08, cz, -Math.PI / 2], e: [x1 + .08, cz, Math.PI / 2] }[dir]; m.position.set(p[0], y, p[1]); m.rotation.y = p[2]; S.add(m);
    }
    /** 지붕 난간과 환기 설비 */
    function roof(x0, z0, x1, z1, h, mat, t) {
      mesh(boxes([[x0 - .25, h, z0 - .25, x1 + .25, h + .9, z0 + .3], [x0 - .25, h, z1 - .3, x1 + .25, h + .9, z1 + .25], [x0 - .25, h, z0, x0 + .3, h + .9, z1], [x1 - .3, h, z0, x1 + .25, h + .9, z1]], t, t), mat);
      const u = []; if (x1 - x0 > 25) for (let x = x0 + 6; x < x1 - 6; x += 13) u.push([x, h, z0 + 5, x + 3.2, h + 2.1, z0 + 8], [x + 5, h, z1 - 8, x + 7, h + 1.5, z1 - 5]); if (u.length) mesh(boxes(u, 2, 2), steel);
    }
    function block(b) {
      const x0 = b.x, z0 = b.z, x1 = b.x + b.w, z1 = b.z + b.d, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (b.t === 'B' && b.k !== 'turbine') {
        const m = skin[b.skin], t = tile[b.skin]; mesh(boxes([[x0, 0, z0, x1, b.h, z1]], t, t), m); roof(x0, z0, x1, z1, b.h, trim, 2); if (b.skin === 'siding') mesh(boxes([[x0 - .06, b.h - 4.5, z0 - .06, x1 + .06, b.h - 2.6, z1 + .06], [x0 - .06, 0, z0 - .06, x1 + .06, 1.2, z1 + .06]], 4, 4), band);
        if (b.k === 'dry') { const v = []; for (let i = 0; i < 4; i++) for (const y of [.7, 5.4]) v.push([x0 + 1.6 + i * 3, y, z0 - .05, x0 + 3.2 + i * 3, y + .7, z1 + .05]); mesh(boxes(v, 1, 1), std({ color: '#15191b' })); }
        if (b.skin === 'concrete' && b.h >= 9 && b.h < 20) { const v = []; for (let z = z0 + 3; z < z1 - 3; z += 6) v.push([x0 - .06, 0, z, x1 + .06, 3.4, z + 2.8]); mesh(boxes(v, 2, 3.4), trim); }
        if (b.sign) for (const f of b.sign[1]) sign(b.sign[0], f, x0, z0, x1, z1, b.h);
      } else if (b.t === 'W') mesh(boxes([[x0, 0, z0, x1, b.h, z1]], 3, 3), skin.block);
      else if (b.k === 'box') mesh(boxes([[x0 + .1, 0, z0 + .1, x1 - .1, b.h, z1 - .1]], 3, 2.7), w.box = w.box || heatMat({ map: X.steel, roughness: .55, metalness: .2 }));
      else if (b.k === 'trafo') trafo(cx, cz); else if (b.k === 'turbine') turbine(b);
      else if (b.t === 'L') low(b, cx, cz);
    }
    /** 점프로 넘는 낮은 장애물 */
    function low(b, cx, cz) {
      if (b.k === 'crate') { mesh(boxes([[b.x + .06, 0, b.z + .06, b.x + b.w - .06, b.h, b.z + b.d - .06]], 2, 2), w.crate = w.crate || heatMat({ map: X.rust, roughness: .8 })); return; }
      if (b.k === 'pipe') { const m = heatMat({ color: '#8d4a2e', roughness: .6, metalness: .3 }), r = []; r.push([V(b.x + .55, .34, b.z), V(b.x + .55, .34, b.z + b.d), .33], [V(b.x + 1.4, .3, b.z), V(b.x + 1.4, .3, b.z + b.d), .28]); for (const z of [1.4, 4.2]) r.push([V(b.x + .55, .34, b.z + z), V(b.x + .55, .34, b.z + z + .22), .42]); mesh(rods(r, 12), m); return; }
      const a = [], c = [], wide = b.w >= b.d, L = wide ? b.w : b.d; for (let i = 0, k = 0; k < L - .2; i++, k += 2) { const e = Math.min(L, k + 1.92), q = (r, y0, y1) => wide ? [b.x + k, y0, cz - r, b.x + e, y1, cz + r] : [cx - r, y0, b.z + k, cx + r, y1, b.z + e]; (i % 2 ? c : a).push(q(.34, 0, .24), q(.2, .24, .5), q(.13, .5, b.h)); }
      mesh(boxes(a, 2, 2), w.barA = w.barA || heatMat({ color: '#d9dad5', roughness: .8 })); if (c.length) mesh(boxes(c, 2, 2), w.barB = w.barB || heatMat({ color: '#d2551f', roughness: .75 }));
    }
    function trafo(x, z) {
      const p = [[x - 2.6, .3, z - 1.7, x + 2.6, 3.4, z + 1.7], [x - 3.2, 0, z - 2.2, x + 3.2, .3, z + 2.2]], q = []; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.push([x - 2.2 + i * .7, .6, z + s * 1.75 - .02, x - 2 + i * .7, 3, z + s * 2.7]); mesh(boxes(p, 2, 2), w.tr = w.tr || heatMat({ color: '#7d8a83', roughness: .5, metalness: .3 })); mesh(boxes(q, 1, 1), w.tr);
      mesh(rods([[V(x - 2.2, 4.3, z - 1.2), V(x + 2.2, 4.3, z - 1.2), .55], ...[-1.5, 0, 1.5].flatMap(d => [[V(x + d, 3.3, z + .4), V(x + d, 5.4, z + .4), .16], [V(x + d, 5.4, z + .4), V(x + d, 12, z + .4), .035]])], 8), w.bush = w.bush || std({ color: '#6b4a3a', roughness: .35 }));
    }
    /** 터빈발전기: 고압터빈 1, 저압터빈 3, 발전기 1 */
    function turbine(b) {
      const z = b.z + b.d / 2, y = 4.4, m1 = heatMat({ color: '#6f8fa3', roughness: .4, metalness: .35 }), m2 = heatMat({ color: '#9aa39c', roughness: .45, metalness: .35 }); mesh(boxes([[b.x, 0, b.z, b.x + b.w, 2.6, b.z + b.d]], 6, 6), skin.concrete); mesh(boxes([[b.x - .1, 2.6, b.z - .1, b.x + b.w + .1, 2.8, b.z + b.d + .1]], 2, 2), steel);
      const cyl = (x0, x1, r, m) => { const g = new T.CylinderGeometry(r, r, x1 - x0, 28); g.rotateZ(Math.PI / 2); g.translate((x0 + x1) / 2, y, z); mesh(g, m); for (const x of [x0, x1]) { const c = new T.CylinderGeometry(r * 1.05, r * 1.05, .3, 28); c.rotateZ(Math.PI / 2); c.translate(x, y, z); mesh(c, steel); } };
      cyl(b.x + 2, b.x + 9, 1.9, m2); for (let i = 0; i < 3; i++) cyl(b.x + 11 + i * 10.4, b.x + 19.6 + i * 10.4, 3.1, m1); cyl(b.x + 43, b.x + 54, 2.1, m2);
      const r = [[V(b.x + 3, y, z), V(b.x + 53, y, z), .5]]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) r.push([V(b.x + 15 + i * 10.4, y + 2.6, z), V(b.x + 15 + i * 10.4, 13, z + s * 3), .55]); r.push([V(b.x + 5, 13, z - 3), V(b.x + 40, 13, z - 3), .6], [V(b.x + 5, 13, z + 3), V(b.x + 40, 13, z + 3), .6]); mesh(rods(r, 12), steel);
      const q = []; for (const s of [b.z + .3, b.z + b.d - .3]) { q.push([V(b.x, 3.9, s), V(b.x + b.w, 3.9, s), .05], [V(b.x, 3.4, s), V(b.x + b.w, 3.4, s), .04]); for (let x = b.x; x <= b.x + b.w; x += 2.9) q.push([V(x, 2.8, s), V(x, 3.9, s), .05]); } mesh(rods(q, 5), yellow);
    }
    function containment(r) {
      const hot = r.unit === red ? .95 : 0, A = hot ? .8 : 0, t1 = X.dome.clone(), t2 = X.dome.clone(); t1.repeat.set(5, 2); t2.repeat.set(5, 1); t1.needsUpdate = t2.needsUpdate = true; w.own = (w.own || []).concat(t1, t2);
      const c = new T.CylinderGeometry(r.r, r.r, r.h, 72, 1, true); c.translate(r.x, r.h / 2, r.z); const cm = heatMat({ map: t1, roughness: .8, envMapIntensity: .5 }, 0, false, .8); mesh(c, cm); const d = new T.SphereGeometry(r.r, 72, 20, 0, Math.PI * 2, 0, Math.PI / 2); d.translate(r.x, r.h, r.z); mesh(d, heatMat({ map: t2, roughness: .8, envMapIntensity: .5 }, hot, false, A));
      if (hot) { const u = new T.CylinderGeometry(r.r + .06, r.r + .06, r.h - 27, 72, 1, true); u.translate(r.x, 27 + (r.h - 27) / 2, r.z); mesh(u, heatMat({ map: t1, roughness: .8, envMapIntensity: .5 }, hot, false, A)); }
      for (const y of [27.5, r.h - .4]) { const g = new T.TorusGeometry(r.r + .15, .4, 8, 72); g.rotateX(Math.PI / 2); g.translate(r.x, y, r.z); mesh(g, trim); }
      const n = texture(canvas(256, 256, (g, a) => { g.clearRect(0, 0, a, a); center(g, String(r.unit), a / 2, a / 2 + 8, 250, '#1d5f86', 900); })); for (const [dx, dz, a] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) { const m = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshStandardMaterial({ map: n, transparent: true, roughness: .8 })); m.position.set(r.x + dx * (r.r + .5), 41, r.z + dz * (r.r + .5)); m.rotation.y = a; S.add(m); }
      const l = []; for (const a of [.6, 3.7]) { const x = r.x + Math.cos(a) * (r.r + .5), z = r.z + Math.sin(a) * (r.r + .5); for (const o of [-.35, .35]) l.push([V(x - Math.sin(a) * o, 26, z + Math.cos(a) * o), V(x - Math.sin(a) * o, r.h, z + Math.cos(a) * o), .06]); for (let y = 27; y < r.h; y += 1.2) l.push([V(x + Math.sin(a) * .35, y, z - Math.cos(a) * .35), V(x - Math.sin(a) * .35, y, z + Math.cos(a) * .35), .04]); } mesh(rods(l, 4), steel);
    }
    function tank(r) {
      const m = w.tank = w.tank || heatMat({ color: '#c3c9c6', roughness: .45, metalness: .35 }), c = new T.CylinderGeometry(r.r, r.r, r.h, 40, 1, true); c.translate(r.x, r.h / 2, r.z); mesh(c, m); const d = new T.SphereGeometry(r.r * 1.6, 40, 8, 0, Math.PI * 2, 0, .675); d.translate(r.x, r.h - r.r * 1.6 * Math.cos(.675), r.z); mesh(d, m);
      for (let y = 3; y <= r.h; y += 3) { const g = new T.TorusGeometry(r.r + .04, .09, 6, 40); g.rotateX(Math.PI / 2); g.translate(r.x, y, r.z); mesh(g, steel); }
      const q = [[V(r.x, .8, r.z), V(r.x + (r.x < 100 ? 19.5 : -19.5), .8, r.z), .3]]; mesh(rods(q, 10), steel);
    }
    /** 들어갈 수 있는 건물: 바깥벽 + 안쪽 벽 + 바닥·천장 + 등 + 비상구 */
    function hall(h) {
      const m = skin[h.skin], t = tile[h.skin], big = h.hi > 10, dh = big ? 4.6 : 3.4, x1 = h.x + h.w, z1 = h.z + h.d, up = r => [r[0], dh, r[1], r[0] + r[2], h.h, r[1] + r[3]];
      mesh(boxes(cells(lv, 'H', h.x, h.z, h.w, h.d).map(r => [r.x0, 0, r.z0, r.x1, h.h, r.z1]).concat(h.doors.map(up)), t, t), m); mesh(boxes([[h.x + 1, h.h - .5, h.z + 1, x1 - 1, h.h, z1 - 1]], 6, 6), skin.concrete); roof(h.x, h.z, x1, z1, h.h, trim, 2);
      if (h.skin === 'siding') { const b = []; for (const [y0, y1] of [[h.h - 4.5, h.h - 2.6]]) b.push([h.x - .06, y0, h.z - .06, x1 + .06, y1, h.z], [h.x - .06, y0, z1, x1 + .06, y1, z1 + .06], [h.x - .06, y0, h.z, h.x, y1, z1], [x1, y0, h.z, x1 + .06, y1, z1]); mesh(boxes(b, 4, 4), band); }
      const inner = cells(lv, '#', h.x, h.z, h.w, h.d); if (inner.length) mesh(boxes(inner.map(r => [r.x0, 0, r.z0, r.x1, h.hi, r.z1]).concat(h.gaps.map(r => [r[0], 3, r[1], r[0] + r[2], h.hi, r[1] + r[3]])), 4, h.hi), w.cor = w.cor || heatMat({ map: X.corridor, roughness: .7 }));
      mesh(flat(h.x + .5, h.z + .5, x1 - .5, z1 - .5, .03, 4), deco(heatMat({ map: big ? X.metal : X.floor, color: big ? '#b9c0bd' : '#ffffff', roughness: .5, roughnessMap: clear ? null : X.wet, envMapIntensity: .5 }, 0, true), 4)); mesh(flat(h.x + 1, h.z + 1, x1 - 1, z1 - 1, h.hi, 4, false), heatMat({ map: X.floor, color: big ? '#8b969c' : '#aeb5b8', emissive: big ? '#4a5358' : '#a3abae', emissiveMap: X.floor }, 0, true));
      // 천장 등: 가까운 네 개만 실제로 빛을 낸다(lights)
      const tubes = [], hot = red && big; for (const [x, z] of h.lamps) { const y = big ? 14.5 : h.hi - .02; tubes.push([x - .8, y - .1, z - .13, x + .8, y, z + .13]); lamps.push({ x, y: big ? 8 : h.hi - .5, z, c: hot ? '#ff3a22' : big ? '#eaf2f6' : '#e6f1f7', i: hot ? 90 : big ? 130 : 20, d: big ? 40 : 19, hot }); } mesh(boxes(tubes, 1, 1), glow(hot ? '#ff5140' : '#f4faff'));
      if (big) { const r = []; for (let x = h.x + 4; x < x1; x += 9) { r.push([V(x, h.hi - 1.2, h.z + 1), V(x, h.hi - 1.2, z1 - 1), .16], [V(x, h.hi - .2, h.z + 1), V(x, h.hi - .2, z1 - 1), .16]); for (let z = h.z + 1; z < z1 - 3; z += 4) r.push([V(x, h.hi - 1.2, z), V(x, h.hi - .2, z + 2), .08], [V(x, h.hi - .2, z + 2), V(x, h.hi - 1.2, z + 4), .08]); for (const z of [h.z + 1.3, z1 - 1.3]) r.push([V(x, 0, z), V(x, h.hi, z), .28]); } mesh(rods(r, 6), steel); mesh(boxes([[92, 16, h.z + 1, 93.2, 17.6, z1 - 1], [96, 16, h.z + 1, 97.2, 17.6, z1 - 1], [92, 17.4, 60, 97.2, 18.4, 65], [h.x + 1, 15.4, h.z + 1, x1 - 1, 16, h.z + 1.7], [h.x + 1, 15.4, z1 - 1.7, x1 - 1, 16, z1 - 1]], 3, 3), yellow); }
      else { // 복도 배관, 노란 선, 문
        const r = [], c = h.x + h.w / 2; if (h.w > 60) { for (const [o, y, k] of [[55.6, 4, .12], [56, 4.2, .08], [114.4, 4, .12], [114, 4.2, .08]]) r.push([V(o, y, 109), V(o, y, 169), k]); for (const [o, y, k] of [[109.6, 3.9, .12], [110, 4.15, .08], [168.4, 3.9, .12], [168, 4.15, .08]]) r.push([V(55, y, o), V(115, y, o), k]); for (const [a, b] of [[55.4, 111], [55.4, 167], [114.6, 111], [114.6, 167]]) r.push([V(a, 0, b), V(a, h.hi, b), .2]); }
        else for (const z of [118.6, 139.4]) r.push([V(h.x + 1, 4, z), V(x1 - 1, 4, z), .1]); mesh(rods(r, 8), steel);
        const D = []; if (h.w > 60) D.push([54.98, 130, Math.PI / 2, '계측실'], [54.98, 160, Math.PI / 2, '기계실'], [98, 108.98, 0, '자료실'], [64, 108.98, 0, '기계실'], [115 + -.02, 120, -Math.PI / 2, '공조실'], [114.98, 156, -Math.PI / 2, '밸브실']); else D.push([156, 118.02, 0, '회의실'], [184, 118.02, 0, '의무실'], [156, 139.98, Math.PI, '탈의실'], [184, 139.98, Math.PI, '교육실']);
        for (const [x, z, a, n] of D) { const d = board(1.1, 2.2, (g, p, q) => { g.fillStyle = '#6c7375'; g.fillRect(0, 0, p, q); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 8; g.strokeRect(4, 4, p - 8, q - 4); center(g, n, p / 2, q * .2, 40, '#15191b'); g.fillStyle = '#c5caca'; g.fillRect(p * .82, q * .5, 18, 44); }); d.position.set(x, 1.1, z); d.rotation.y = a; S.add(d); }
        if (h.w > 60) { const y = [[55.4, 109.4, 55.55, 168.6], [114.45, 109.4, 114.6, 168.6], [55.4, 109.4, 114.6, 109.55], [55.4, 168.45, 114.6, 168.6]].map(a => [a[0], 0, a[1], a[2], .045, a[3]]); mesh(boxes(y, 1, 1), deco(heatMat({ color: '#b98a12', roughness: .6 }), 5)); }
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
      const seen = {}; for (const p of lv.spots) { const g = new T.Group(), a = arPanel(p.name, 'pin', C.green, 2.1, true), r = new T.Mesh(new T.RingGeometry(.75, .95, 40), new T.MeshBasicMaterial({ color: C.green, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false, fog: false })); a.position.y = 2.35; r.rotation.x = -Math.PI / 2; r.position.y = .06; g.add(a, r); g.position.set(p.x, 0, p.z); xr.add(g); seen[p.id] = () => { a.material.opacity = .4; r.visible = false; }; }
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
        const inside = lv.roofed(cam.x, cam.z); dark += ((inside ? 1 : 0) - dark) * Math.min(1, dt ? dt * 4 : 1); sun.intensity = (1 - .86 * dark) * LIT; hemi.intensity = (1.15 + .35 * dark) * LIT * (w.light ? 1.35 + (clear ? 1.1 : .6) * dark : 1); // 단순한 재질에는 반사와 등불이 없어서 전체 빛을 올려 밝기를 맞춘다
        if (nearAt < 0 || Math.abs(t - nearAt) > .25) { nearAt = t; near = lamps.map(l => ({ l, d: Math.hypot(l.x - cam.x, l.z - cam.z) })).filter(o => o.d < 45).sort((a, b) => a.d - b.d).slice(0, 4); }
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
    const plain = new Map(), simple = m => {
      if (!m.isMeshStandardMaterial) return m; if (plain.has(m)) return plain.get(m);
      const p = new T.MeshBasicMaterial(); for (const k of ['map', 'side', 'alphaTest', 'transparent', 'opacity', 'depthWrite', 'fog', 'vertexColors', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits']) p[k] = m[k];
      const own = m.emissive.getHex() ? (m.emissiveMap ? 'uOwn*sampledDiffuseColor.rgb' : 'uOwn') : ''; // 스스로 내는 빛(천장, 표시등). 천장은 바닥과 같은 그림(map)을 쓴다
      p.color.copy(m.color); p.customProgramCacheKey = () => 'lit' + own + (m.userData.hot ? m.customProgramCacheKey() : '');
      p.onBeforeCompile = s => {
        if (m.userData.hot) m.onBeforeCompile(s); Object.assign(s.uniforms, lit, { uOwn: { value: m.emissive.clone().multiplyScalar(m.emissiveIntensity) } });
        s.vertexShader = 'uniform vec3 uSky,uGround,uSun,uDir;varying vec3 vLit;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvec3 nL=normal;\n#ifdef USE_SKINNING\nnL=objectNormal;\n#endif\n#ifdef USE_INSTANCING\nnL=mat3(instanceMatrix)*nL;\n#endif\nnL=normalize(mat3(modelMatrix)*nL);vLit=(mix(uGround,uSky,.5+.5*nL.y)+uSun*max(dot(nL,uDir),0.))*RECIPROCAL_PI;');
        s.fragmentShader = 'varying vec3 vLit;uniform vec3 uOwn;\n' + s.fragmentShader.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vLit;')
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
      S.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.dispose(); return; } if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose();
        for (const m of [].concat(o.material || [])) { if (m === guideMat) continue; if (m.map && !m.map.userData.keep && !Object.values(X).includes(m.map)) m.map.dispose(); m.dispose(); } });
      (w.own || []).forEach(t => t.dispose()); sheen.dispose(); tex.dispose();
    };
    return w;
  }
  window.World = { build, soft: false }; // soft: 그래픽 장치 없이 CPU로 그리는 컴퓨터(js/game.js가 알려 준다)
})();
