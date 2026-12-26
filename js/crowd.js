/* crowd.js — 함께 대피하는 사람들. 길 안내선처럼 선량을 줄인 길을 따라 뛰고, 서로와 나를 피하고, 집결지에 모인다. */
(function () {
  'use strict';
  const T = window.THREE, KIND = ['worker', 'a', 'worker', 'b', 'worker', 'c'], WAIT = ['nervous', 'phone', 'look', 'idle', 'look', 'phone', 'nervous'], few = matchMedia('(pointer:coarse)').matches; // 휴대전화에서는 사람 수를 줄인다
  const angle = (a, b, k) => { const d = b - a; return a + Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, k); };

  function build(w, lv) {
    const S = w.scene, npcs = w.npcs, still = w.still = []; let goal = null, flow = null, wait = 0, frame = 0, rush = 2; w.live = false;
    const stand = (kind, x, z, turn, act) => { const m = People.make(kind); m.position.set(x, 0, z); m.rotation.y = turn; m.userData.idle = act || 'idle'; People.step(m, 0, 0); S.add(m); return m; };
    w.addPerson = (kind, x, z, turn, act) => { const m = stand(kind, x, z, turn || 0, act); still.push(m); return m; };
    /** 길을 따라 뛰는 사람 추가. o.pace 빠르기(m/s), o.side 길 가운데에서 비켜 선 거리(m) */
    w.addWalker = (kind, pts, o) => { const p = pts[0], m = stand(kind, p.x, p.z, 0); o = o || {}; const n = { m, pts, i: 1, side: o.side || 0, pace: o.pace || 5, v: 0, jump: m.userData.jump = Jump.make(), home: o.home || null, late: o.late || 0, done: false }; if (pts[1]) m.rotation.y = Math.atan2(p.x - pts[1].x, p.z - pts[1].z); npcs.push(n); return n; };
    /** levels.json의 crowd([x, z, 사람 수])에서 집결지까지 뛰는 무리 */
    w.startCrowd = g => {
      if (!lv.crowd) return; goal = g; flow = Route.flow(lv, g); let k = 0;
      lv.crowd.forEach(([x, z, n]) => { const path = flow({ x, z }); for (let i = 0; i < Math.ceil(few ? n * .55 : n); i++, k++) { const N = w.addWalker(KIND[k % KIND.length], path, { side: ((k * 37) % 26) / 10 - 1.3, pace: 4.7 + ((k * 53) % 12) / 10, home: path, late: i * .8 }); N.m.scale.setScalar(.95 + ((k * 29) % 11) / 100); const s = i + 1; N.i = Math.min(path.length - 1, 1 + s * 2); const p = path[N.i - 1]; N.m.position.set(p.x + clear(p, N.side), 0, p.z); } });
    };
    /** 집결지가 바뀌면 모두 새 길로 돌아선다 */
    w.turnCrowd = g => { if (!flow) return; goal = g; flow = Route.flow(lv, g); const again = new Map(); for (const n of npcs) { if (n.home) { if (!again.has(n.home)) again.set(n.home, flow(n.home[0])); n.home = again.get(n.home); } n.pts = flow(n.m.position); n.i = 1; n.done = false; n.spot = null; } };
    const okAt = (x, z) => !lv.solid(x + .35, z + .35) && !lv.solid(x - .35, z + .35) && !lv.solid(x + .35, z - .35) && !lv.solid(x - .35, z - .35);
    const clear = (p, s) => okAt(p.x + s, p.z) ? s : okAt(p.x + s / 2, p.z) ? s / 2 : 0;
    /** 집결지 둘레에 빈 자리 찾기 */
    const seat = k => { for (let j = 0; j < 14; j++) { const a = (k + j) * 2.4, r = 3.4 + ((k + j) % 5) * .8, x = goal.x + Math.cos(a) * r, z = goal.z + Math.sin(a) * r; if (okAt(x, z) && !lv.lowAt(x, z)) return { x, z }; } return { x: goal.x, z: goal.z }; };

    /** 한 사람을 dt초 움직인다 */
    function run(n, k, dt, me) {
      const p = n.m.position; if (n.late > 0) { n.late -= dt; return 0; }
      let to = n.pts[n.i]; if (!to && !n.done && n.home) { n.spot = n.spot || seat(k); to = n.spot; } if (!to || n.done) { n.v += -n.v * Math.min(1, dt * 6); return n.v; }
      const q = n.pts[Math.min(n.i + 1, n.pts.length - 1)] || to, last = n.pts[n.i - 1] || p, ax = q.x - last.x, az = q.z - last.z, al = Math.hypot(ax, az) || 1; let tx = to.x, tz = to.z;
      if (n.pts[n.i]) { const sx = -az / al * n.side, sz = ax / al * n.side; if (okAt(to.x + sx, to.z + sz)) { tx += sx; tz += sz; } else if (okAt(to.x + sx / 2, to.z + sz / 2)) { tx += sx / 2; tz += sz / 2; } }
      let dx = tx - p.x, dz = tz - p.z; const L = Math.hypot(dx, dz) || 1; if (L < (n.pts[n.i] ? .9 : .3)) { if (n.pts[n.i]) n.i++; else { n.done = true; n.m.userData.idle = WAIT[k % WAIT.length]; } return n.v; }
      dx /= L; dz /= L; let px = 0, pz = 0; const push = (x, z, r, f) => { const ex = p.x - x, ez = p.z - z, d = Math.hypot(ex, ez); if (d < r && d > .001) { const g = (r - d) / d * f; px += ex * g; pz += ez * g; } }; // 겹치지 않게 서로 밀어낸다
      for (const o of npcs) if (o !== n && Math.abs(o.m.position.x - p.x) < 1) push(o.m.position.x, o.m.position.z, .85, 3); if (me) push(me.x, me.z, 1.15, 5);
      n.v += (n.pace * Math.min(1, n.pts[n.i] ? 1 : L / 2 + .3) - n.v) * Math.min(1, dt * 3.5); const x = p.x + (dx * n.v + px) * dt, z = p.z + (dz * n.v + pz) * dt; if (okAt(x, p.z)) p.x = x; if (okAt(p.x, z)) p.z = z;
      n.stuck = (n.stuck || 0) + dt; if (n.stuck > .5) { const o = n.was || p; if (Math.hypot(p.x - o.x, p.z - o.z) < .25 && n.pts[n.i]) { p.x += (to.x - p.x) * .3; p.z += (to.z - p.z) * .3; } n.was = { x: p.x, z: p.z }; n.stuck = 0; } // 모서리에 걸리면 길 가운데로 되돌린다
      n.m.rotation.y = angle(n.m.rotation.y, Math.atan2(-dx, -dz), dt * 7);
      const f = lv.lowAt(p.x, p.z), far = .1 + n.v * (Jump.PREP + .24); if ([.5, 1].some(k => lv.lowAt(p.x + dx * far * k, p.z + dz * far * k) > p.y + .2)) Jump.start(n.jump); Jump.step(n.jump, dt, f); p.y = n.jump.y; n.m.userData.shadow.position.y = f - p.y + .03; // 낮은 장애물은 뛰어넘는다
      return n.v;
    }
    /** 카메라에서 (x, z)가 벽에 가리지 않고 보이는지 */
    const seen = (cam, x, z) => { const dx = x - cam.x, dz = z - cam.z, n = Math.ceil(Math.hypot(dx, dz)); for (let k = 1; k < n; k++) if (lv.solid(cam.x + dx * k / n, cam.z + dz * k / n)) return false; return true; };
    /** 내 주변이 비면 멀리 있는 사람을 데려온다. 반드시 화면에 보이지 않는 자리(모퉁이 너머, 등 뒤)에서만 나타난다 */
    function fill(cam, me) {
      const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), front = (x, z) => (x - cam.x) * fx + (z - cam.z) * fz, dist = p => Math.hypot(p.x - cam.x, p.z - cam.z); if (Math.hypot(goal.x - me.x, goal.z - me.z) < 30) return;
      const near = npcs.filter(n => { const p = n.m.position, d = dist(p); return d < 42 && front(p.x, p.z) > d * .5 && seen(cam, p.x, p.z); }); if (near.length >= 5) return;
      const free = npcs.filter(n => { const p = n.m.position, d = dist(p); return n.home && d > 24 && (d > 130 || front(p.x, p.z) < 0 || !seen(cam, p.x, p.z)); }).sort((a, b) => dist(b.m.position) - dist(a.m.position)); if (!free.length) return; const beside = npcs.filter(n => dist(n.m.position) < 30).map(n => n.m.userData.kind), pick = () => { const i = free.findIndex(n => !beside.includes(n.m.userData.kind)), n = free.splice(Math.max(0, i), 1)[0]; beside.push(n.m.userData.kind); return n; }; // 똑같이 생긴 사람이 나란히 뛰지 않게 고른다
      const send = (n, p, side, pace) => { n.pts = flow(p); n.i = 1; n.done = false; n.spot = null; n.late = 0; n.v = pace; n.side = side; n.pace = pace; n.m.userData.idle = 'idle'; Object.assign(n.jump, { y: lv.lowAt(p.x, p.z), ground: true, prep: 0, land: 0 }); n.m.position.set(p.x, n.jump.y, p.z); };
      // 앞쪽: 안내선 위에서 벽에 가려 안 보이는 가장 가까운 자리
      const g = me.guide; if (g) { let b = 0, bd = 1e9, L = 0; g.forEach((p, i) => { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < bd) { bd = d; b = i; } }); for (let i = b + 1; i < g.length && L < 95; i++) { L += Math.hypot(g[i].x - g[i - 1].x, g[i].z - g[i - 1].z); const p = g[i]; if (L < 16 || dist(p) < 12 || [[0, 0], [.8, 0], [-.8, 0], [0, .8], [0, -.8]].some(([u, v]) => seen(cam, p.x + u, p.z + v)) || npcs.some(n => Math.hypot(n.m.position.x - p.x, n.m.position.z - p.z) < 4)) continue; if (!free.length) return; const n = pick(); send(n, p, (i % 5) * .6 - 1.2, 4.6 + (i % 4) * .25); break; } }
      // 등 뒤: 같은 쪽으로 가는 사람이 달려와 앞질러 간다
      const k = me.track.length - 1, back = me.track[Math.max(0, k - 12)], was = me.track[Math.max(0, k - 3)], hx = me.x - was.x, hz = me.z - was.z; if (k < 13 || !free.length || Math.hypot(hx, hz) < 2 || dist(back) < 9 || dist(back) > 40 || front(back.x, back.z) > -5) return;
      const path = flow(me), a = path[Math.min(path.length - 1, 9)]; if ((a.x - me.x) * hx + (a.z - me.z) * hz > .5 * Math.hypot(a.x - me.x, a.z - me.z) * Math.hypot(hx, hz)) { const n = pick(); send(n, back, n.side < 0 ? 1.5 : -1.5, lv.speed + .55 + (frame % 5) * .12); }
    }

    /** 매 프레임: 멀리 있는 사람은 동작 계산을 아낀다 */
    w.moveCrowd = (dt, cam, me) => {
      frame++; wait -= dt; const live = w.live;
      const show = (m, k, v) => { const d = Math.hypot(m.position.x - cam.x, m.position.z - cam.z), u = m.userData; m.visible = d < 190 && !u.gone; u.owe = (u.owe || 0) + dt; const every = d < 40 ? 1 : d < 80 ? 2 : 5; if (!m.visible || (frame + k) % every) return; People.step(m, Math.min(.2, u.owe), v, u.jump ? u : null); u.owe = 0; };
      npcs.forEach((n, k) => show(n.m, k, live ? run(n, k, dt, me) : 0)); still.forEach((m, k) => show(m, k, 0));
      rush -= dt; if (live && flow && me && me.track && rush < 0) { rush = .8; fill(cam, me); }
      if (live && wait < 0) { // 도착한 사람이 많아지면 안 보이는 곳에서 다시 출발시켜 대피 행렬이 끊기지 않게 한다
        wait = .7; const got = npcs.filter(n => n.done && n.home); if (got.length > 5) { const n = got.find(o => { const h = o.home[0]; return Math.hypot(h.x - cam.x, h.z - cam.z) > 75 && (Math.hypot(o.m.position.x - cam.x, o.m.position.z - cam.z) > 60 || lv.roofed(cam.x, cam.z) !== lv.roofed(o.m.position.x, o.m.position.z)); }); if (n) { const h = n.home; n.pts = h; n.i = 1; n.done = false; n.spot = null; n.m.userData.idle = 'idle'; n.m.position.set(h[0].x, 0, h[0].z); } }
      }
    };
  }
  window.Crowd = { build };
})();
