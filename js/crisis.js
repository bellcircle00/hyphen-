/* crisis.js — 위기 상황 연출: 경광등, 깜박이는 등, 증기, 불, 불꽃, 날리는 재, 폭발의 흔들림.
   자리는 data/levels.json의 crisis, steam, fire, sparks, booms에 적는다. 선량 계산에는 영향을 주지 않는다. */
(function () {
  'use strict';
  const T = window.THREE, still = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => still.matches || !!App.state.calm; // 기기의 '움직임 줄이기'나 게임 설정의 '연출 차분하게'를 켜면 흔들림과 깜박임을 끈다
  const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

  function build(w, lv, puff) {
    const S = w.scene, L = lv.crisis || 0, color = new T.Color(L > 2 ? '#ff3a1c' : '#ff9d1f'), jobs = []; w.shake = 0; let black = 0;
    const sprite = (c, add) => { const s = new T.Sprite(new T.SpriteMaterial({ map: puff, color: c, transparent: true, depthWrite: false, opacity: 0, blending: add ? T.AdditiveBlending : T.NormalBlending })); S.add(s); return s; };

    /* 경광등: 문 안팎, 복도 천장, 가로등 위. 빛줄기는 가까운 여섯 개만 그린다 */
    const spots = [];
    for (const h of lv.site.halls) {
      const big = h.hi > 10; for (const [x, z, a, b] of h.doors) { const cx = x + a / 2, cz = z + b / 2, y = big ? 6.6 : 4, s = a < b ? (cx < h.x + h.w / 2 ? 1 : -1) : (cz < h.z + h.d / 2 ? 1 : -1); for (const k of [.75, -.75]) spots.push(a < b ? [cx + s * k, y, cz + 1.4] : [cx + 1.4, y, cz + s * k]); }
      if (!big) for (const [x, z] of h.lamps) if (!lv.solid(x + 2.4, z)) spots.push([x + 2.4, h.hi - .16, z]);
    }
    for (const p of w.poles || []) spots.push([p[0], 7.25, p[1]]);
    const lamp = new T.MeshBasicMaterial({ color }), dome = new T.InstancedMesh(new T.CylinderGeometry(.1, .13, .2, 10), lamp, spots.length), m4 = new T.Matrix4(); spots.forEach((p, i) => dome.setMatrixAt(i, m4.makeTranslation(...p))); dome.frustumCulled = false; if (L) S.add(dome);
    const cone = document.createElement('canvas'); cone.width = 128; cone.height = 64; { const g = cone.getContext('2d'), im = g.createImageData(128, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 128; x++) { const u = x / 127, v = Math.abs(y - 31.5) / 32 / (.1 + .9 * u), a = Math.max(0, 1 - v * v) * Math.pow(1 - u, 1.7); im.data.set([255, 255, 255, a * 255], (y * 128 + x) * 4); } g.putImageData(im, 0, 0); }
    const bm = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cone), color, transparent: true, opacity: .5, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false }), bg = new T.PlaneGeometry(1, 1); bg.translate(.5, 0, 0);
    const beams = Array.from({ length: L ? 6 : 0 }, () => { const g = new T.Group(); for (const a of [0, Math.PI]) for (const r of [0, Math.PI / 2]) { const m = new T.Mesh(bg, bm); m.rotation.set(r, 0, 0); const h = new T.Group(); h.rotation.y = a; h.add(m); g.add(h); } S.add(g); return g; });
    const glow = new T.PointLight(color, 0, 18, 1.5); if (L) S.add(glow); let near = [], at = -9;
    if (L) jobs.push((dt, t, c, inside) => {
      if (Math.abs(t - at) > .3) { at = t; near = spots.map(p => ({ p, d: Math.hypot(p[0] - c.x, p[2] - c.z) + (p[1] > 7 === inside ? 60 : 0) })).sort((a, b) => a.d - b.d).slice(0, 6); }
      const spin = calm() ? .6 : t * 4.6, k = calm() ? .6 : .5 + .5 * Math.sin(t * 4.6); lamp.color.copy(color).multiplyScalar(.45 + .75 * k);
      beams.forEach((b, i) => { const p = near[i].p, out = p[1] > 7; b.visible = near[i].d < 70; b.position.set(...p); b.rotation.y = spin + i * 1.3; b.scale.set(out ? 9 : 5.5, out ? 3.2 : 1.7, out ? 3.2 : 1.7); });
      const p = near[0].p; glow.position.set(p[0], p[1] - .3, p[2]); glow.distance = p[1] > 7 ? 30 : 17; glow.intensity = (p[1] > 7 ? 26 : 15) * k * k * (near[0].d < 60 ? 1 : 0);
    });
    /** 천장 등이 얼마나 밝은지(0~1): 정전되면 0, 몇 개는 가끔 깜박인다 */
    w.flicker = (l, t) => { const h = hash(l.x + l.z * 3), bad = L && !calm() && h < .4 && Math.sin(t * .8 + h * 30) > .45; return (1 - black * .93) * (bad ? .5 + .5 * Math.sin(t * 11 + h * 9) * Math.sin(t * 7.1 + h) : 1); };

    /* 새는 증기 */
    for (const [x, y, z, dx, dy, dz] of lv.steam || []) { const list = Array.from({ length: 11 }, (_, i) => { const s = sprite('#c9ced2'); s.userData.k = i / 11; return s; });
      jobs.push((dt, t, c) => { const on = Math.hypot(x - c.x, z - c.z) < 60; for (const s of list) { s.visible = on; if (!on) continue; const k = (s.userData.k + t * .75) % 1, r = Math.sin(s.userData.k * 40); s.position.set(x + dx * k * 2.6 + r * k * .3, y + dy * k * 2.6 + k * k * .9, z + dz * k * 2.6 + Math.cos(s.userData.k * 57) * k * .3); s.scale.setScalar(.16 + k * 1.9); s.material.opacity = .42 * (1 - k) * Math.min(1, k * 9); } }); }

    /* 불과 검은 연기 */
    let flare = 0; for (const [x, y, z, size] of lv.fire || []) {
      const smoke = Array.from({ length: 26 }, (_, i) => { const s = sprite('#17171a'); s.userData.k = i / 26; return s; }), fl = Array.from({ length: 18 }, (_, i) => { const s = sprite(i % 3 ? '#ff7a1c' : '#ffc64a', true); s.userData.k = i / 18; return s; }), halo = sprite('#ff5a14', true); halo.position.set(x, y + 2, z);
      jobs.push((dt, t, c) => { const F = 1 + flare * .9, far = Math.hypot(x - c.x, z - c.z) > 190; for (const s of [...fl, ...smoke, halo]) s.visible = !far; if (far) return; for (const s of fl) { const k = (s.userData.k + t * 1.15) % 1, h = s.userData.k * 97; s.position.set(x + Math.sin(h) * size * .5 * (1 - k * .5) + Math.sin(t * 5 + h) * .15, y + k * size * 1.9 * F, z + Math.cos(h * 1.7) * size * .5 * (1 - k * .5)); s.scale.setScalar(size * (1.15 - k * .85) * F); s.material.opacity = .75 * (1 - k) * Math.min(1, k * 6); } halo.scale.setScalar(size * (6 + Math.sin(t * 9) * .4) * F); halo.material.opacity = .22;
        for (const s of smoke) { const k = (s.userData.k + t * .05) % 1, h = s.userData.k * 61; s.position.set(x + 34 * k * k + Math.sin(h) * k * 5, y + size * 1.2 + 46 * Math.pow(k, .75), z - 9 * k * k + Math.cos(h) * k * 5); s.scale.setScalar(size * (1.3 + k * 9)); s.material.opacity = .8 * (1 - k) * Math.min(1, k * 14); } }); }

    /* 끊어진 전선의 불꽃 */
    for (const [x, y, z] of lv.sparks || []) { const n = 34, P = new Float32Array(n * 3), v = new Float32Array(n * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); const m = new T.PointsMaterial({ color: '#ffd98a', map: puff, size: .09, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), p = new T.Points(g, m), f = sprite('#bfe0ff', true); p.frustumCulled = false; f.position.set(x, y, z); S.add(p); let life = 9, next = 1 + hash(x) * 2;
      jobs.push((dt, t, c) => { const d = Math.hypot(x - c.x, z - c.z); life += dt; next -= dt; if (next < 0 && d < 45) { next = 1.4 + Math.random() * 2.6; life = 0; for (let i = 0; i < n; i++) { P.set([x, y, z], i * 3); const a = Math.random() * 6.3, r = Math.random() * 2.2; v.set([Math.cos(a) * r, Math.random() * 1.6 - .4, Math.sin(a) * r], i * 3); } if (w.onSpark) w.onSpark(Math.max(0, 1 - d / 28)); }
        p.visible = life < 1.1; if (p.visible) { for (let i = 0; i < n; i++) { v[i * 3 + 1] -= 9.8 * dt; for (let j = 0; j < 3; j++) P[i * 3 + j] += v[i * 3 + j] * dt; if (P[i * 3 + 1] < .04) { P[i * 3 + 1] = .04; v[i * 3 + 1] *= -.35; } } g.attributes.position.needsUpdate = true; m.opacity = 1 - life / 1.1; } f.material.opacity = life < .3 ? .8 * (1 - life / .3) : 0; f.scale.setScalar(1.7); }); }

    /* 날리는 재와 먼지: 카메라 둘레의 상자 안에서 끝없이 돈다 */
    if (L) { const n = 150 * L, B = [28, 9, 28], base = Float32Array.from({ length: n * 3 }, (_, i) => hash(i + 1) * B[i % 3]), P = new Float32Array(n * 3), g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); const m = new T.PointsMaterial({ color: L > 2 ? '#d8b696' : '#c8cac8', map: puff, size: .06, transparent: true, opacity: .7, depthWrite: false }), p = new T.Points(g, m); p.frustumCulled = false; S.add(p);
      jobs.push((dt, t, c) => { const w0 = [t * .5 * L, -t * .28, t * .22 * L], o = [c.x, c.y, c.z]; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const b = B[j], q = base[i * 3 + j] + w0[j] + (j === 1 ? 0 : Math.sin(t * .9 + i) * .25) - o[j]; P[i * 3 + j] = o[j] + ((q % b) + b) % b - b / 2; } for (let i = 0; i < n; i++) if (Math.hypot(P[i * 3] - c.x, P[i * 3 + 1] - c.y, P[i * 3 + 2] - c.z) < 1.6) P[i * 3 + 1] -= 40; // 눈앞의 것은 숨긴다
        g.attributes.position.needsUpdate = true; }); }

    /* 천장에서 쏟아지는 먼지(폭발 때) */
    const dust = Array.from({ length: L ? 16 : 0 }, () => { const s = sprite('#8f887c'); s.userData.life = 9; return s; });
    jobs.push(dt => { for (const s of dust) { const u = s.userData; u.life += dt; if (u.life > 2.4) { s.visible = false; continue; } s.visible = true; s.position.y -= dt * (1.5 - u.life * .4); s.scale.setScalar(.5 + u.life * 1.25); s.material.opacity = .5 * (1 - u.life / 2.4) * Math.min(1, u.life * 6); } });
    /** 폭발: 화면이 흔들리고 불이 나갔다 들어오고 먼지가 쏟아진다 */
    w.boom = (p, c) => { w.shake = calm() ? 0 : p; black = calm() ? 0 : 1; flare = p; dust.forEach(s => { s.userData.life = -Math.random() * .35; s.position.set(c.x + (Math.random() - .5) * 11, lv.roofed(c.x, c.z) ? 4.3 : 9, c.z + (Math.random() - .5) * 11); }); };

    /** 대피하다 떨어뜨린 종이와 천장판을 길가에 흩어 놓는다 */
    w.scatter = pts => {
      if (!L) return; const sheets = [], tiles = [], e = new T.Euler(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1); let n = 0; const put = (list, x, z, y, rx, rz) => { if ([[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]].some(([a, b]) => lv.solid(x + a, z + b)) || lv.lowAt(x, z)) return; list.push(new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, hash(n * 3.3) * 6.3, rz)), one)); };
      let left = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], D = Math.hypot(b.x - a.x, b.z - a.z); left += D; while (left > 1.3) { left -= 1.3; n++; const s = (hash(n) - .5) * 2, x = b.x + s * 2.8, z = b.z + (hash(n * 1.7) - .5) * 5.6, r = hash(n * 2.9); if (r < .5) put(sheets, x, z, .04, 0, 0); else if (r < .62 && lv.roofed(x, z)) put(tiles, x, z, .06, .06 * hash(n * 5), .1 * hash(n * 7)); } }
      for (const [list, g, m] of [[sheets, new T.BoxGeometry(.24, .004, .33), '#d4d2c8'], [tiles, new T.BoxGeometry(.62, .03, .62), '#a5a39b']]) if (list.length) { const I = new T.InstancedMesh(g, new T.MeshStandardMaterial({ color: m, roughness: .95 }), list.length); list.forEach((x, i) => I.setMatrixAt(i, x)); I.frustumCulled = false; S.add(I); }
    };
    w.crisis = (dt, t, cam, inside) => { w.shake *= Math.exp(-dt * 1.7); if (w.shake < .004) w.shake = 0; black = Math.max(0, black - dt * .85); flare *= Math.exp(-dt * 1.2); for (const f of jobs) f(dt, t, cam, inside); };
  }
  window.Crisis = { build };
})();
