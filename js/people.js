/* people.js — 실사 비율의 사람. models/people.json(뼈대·겉모양·동작)과 그림을 읽어 세우고 움직인다.
   모델과 동작: Microsoft Rocketbox (MIT), 점프 동작: CMU Motion Capture Database (models/LICENSE.txt). 모두 실제 사람의 움직임을 기록한 것이다. */
(function () {
  'use strict';
  const T = window.THREE, People = window.People = {}, kinds = {}, clips = {}; let bones, parent, blob; // 이 파일은 훈련을 시작할 때 App.need3D가 불러온다
  /** base64 글자를 숫자 배열로 되돌린다 */
  const unpack = (s, Type) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Type(u.buffer); };

  People.load = async function () {
    const d = await fetch('models/people.json').then(r => { if (!r.ok) throw new Error('people'); return r.json(); }), loader = new T.TextureLoader(), jobs = [];
    bones = d.bones; parent = d.parent;
    const pic = (name, color) => { const p = loader.loadAsync('models/' + name + '.webp').then(t => { if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }); jobs.push(p); return p; };
    for (const k in d.people) {
      const a = d.people[k], q = unpack(a.pos, Int16Array), P = new Float32Array(q.length), g = new T.BufferGeometry(); for (let i = 0; i < q.length; i++) P[i] = q[i] * a.scale + a.offset[i % 3];
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(unpack(a.nor, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(unpack(a.uv, Uint16Array), 2, true));
      g.setAttribute('skinIndex', new T.BufferAttribute(unpack(a.si, Uint8Array), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(unpack(a.sw, Uint8Array), 4, true)); g.setIndex(new T.BufferAttribute(unpack(a.idx, Uint16Array), 1));
      const m = new T.MeshStandardMaterial({ roughness: .78, metalness: 0, envMapIntensity: .75 }); if (a.hair) { m.alphaTest = .45; m.side = T.DoubleSide; }
      Promise.all([pic(k, true), pic(k + '-n')]).then(([c, n]) => { m.map = c; m.normalMap = n; m.needsUpdate = true; }); kinds[k] = { g, m, rest: a.rest, inverse: null, female: !!a.female };
    }
    for (const k in d.clips) {
      const c = d.clips[k], q = unpack(c.q, Int16Array), n = c.n, B = bones.length, t = Float32Array.from({ length: n }, (_, i) => c.dur * i / (n - 1)), tracks = [];
      for (let b = 0; b < B; b++) { const v = new Float32Array(n * 4); for (let f = 0; f < n; f++) for (let j = 0; j < 4; j++) v[f * 4 + j] = q[(f * B + b) * 4 + j] / 32767; tracks.push(new T.QuaternionKeyframeTrack(bones[b] + '.quaternion', t, v)); }
      tracks.push(new T.VectorKeyframeTrack(bones[0] + '.position', t, c.pos)); clips[k] = Object.assign({}, c, { clip: new T.AnimationClip(k, c.dur, tracks), q: null, pos: null });
    }
    // 발밑 그림자: 가장자리로 갈수록 옅어진다
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.72)'); gr.addColorStop(.45, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); blob = new T.CanvasTexture(cv); blob.userData.keep = true;
    await Promise.all(jobs);
  };

  /** 사람 하나 만들기. 겉모양과 그림은 같이 쓰고, 뼈대는 저마다 따로 가진다 */
  People.make = function (kind) {
    const K = kinds[kind] || kinds.worker, P = new T.Group(), body = new T.Group(); body.scale.setScalar(.01); body.rotation.y = Math.PI; P.add(body);
    const B = bones.map((n, i) => { const b = new T.Bone(), r = K.rest[i]; b.name = n; b.position.set(r[0], r[1], r[2]); b.quaternion.set(r[3], r[4], r[5], r[6]); return b; }); B.forEach((b, i) => (parent[i] < 0 ? body : B[parent[i]]).add(b));
    const mesh = new T.SkinnedMesh(K.g, K.m); body.add(mesh); P.updateMatrixWorld(true); const back = body.matrixWorld.clone().invert();
    if (!K.inverse) K.inverse = B.map(b => new T.Matrix4().multiplyMatrices(back, b.matrixWorld).invert()); mesh.bind(new T.Skeleton(B, K.inverse), new T.Matrix4()); mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 95, 0), 150); mesh.geometry.boundingSphere = mesh.boundingSphere;
    const sh = new T.Mesh(new T.PlaneGeometry(1.25, 1.25), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .03; P.add(sh);
    P.userData = { person: true, kind, female: K.female, shadow: sh, mixer: new T.AnimationMixer(body), acts: {}, now: null, bone: n => B[bones.indexOf('Bip01_' + n)] }; return P;
  };

  /** 동작 바꾸기: 앞 동작에서 자연스럽게 이어진다. phase(0~1)를 주면 동작의 그 자리부터 시작한다 */
  People.play = function (p, name, fade, rate, phase) {
    const u = p.userData, c = clips[name]; if (!c) return; let a = u.acts[name]; if (!a) { a = u.acts[name] = u.mixer.clipAction(c.clip); if (c.once) { a.setLoop(T.LoopOnce); a.clampWhenFinished = true; } else a.time = Math.random() * c.clip.duration; }
    if (rate !== undefined) a.timeScale = rate; if (u.now === a) return; a.enabled = true; a.paused = false; if (c.once) a.reset(); if (phase !== undefined) a.time = ((phase % 1) + 1) % 1 * c.clip.duration; a.setEffectiveWeight(1); a.play(); if (u.now) u.now.crossFadeTo(a, fade === undefined ? .22 : fade, false); u.now = a; u.name = name;
  };
  /** 지금 동작이 한 바퀴 중 어디쯤인지 (0~1) */
  const phase = u => u.now.time / clips[u.name].clip.duration;
  /** 점프: 녹화한 도약을 '구르기 → 공중 → 딛기'의 진행에 맞춰 보여 준다. 달리던 중이면 지금 땅을 딛는 발로 도약한다 */
  function leap(p, u, j, speed) {
    if (u.leapId !== j.count) {
      const c = clips[u.name]; u.leapId = j.count; u.leap = 'hop';
      if (speed > 1) { u.leap = 'leapR'; if (c && c.off) { const at = phase(u) + Jump.PREP * u.now.timeScale / c.clip.duration, gap = f => { const d = Math.abs(at - c.off[f]) % 1; return Math.min(d, 1 - d); }; if (gap(0) < gap(1)) u.leap = 'leapL'; } }
      People.play(p, u.leap, .12);
    }
    const c = clips[u.leap]; u.now.timeScale = 0; u.now.time = j.prep > 0 ? c.up * (1 - .9 * j.prep / Jump.PREP) : !j.ground ? c.up + (c.down - c.up) * j.u : Math.min(c.clip.duration - .001, c.down + Jump.LAND - j.land);
  }
  /** 한 프레임 움직이기. speed는 움직이는 빠르기(m/s), o.jump는 점프 상태(js/jump.js) */
  People.step = function (p, dt, speed, o) {
    const u = p.userData, j = o && o.jump, still = (o && o.idle) || u.idle || 'idle', passed = j ? Jump.LAND - j.land : 0;
    if (j && u.leapOut !== j.count && (j.prep > 0 || !j.ground || (j.land > 0 && (speed < 1 || passed < .1)))) { leap(p, u, j, speed); u.mixer.update(dt); return; }
    if (speed > .3) {
      const f = u.female ? 'f' : '', n = speed < 2.6 ? f + 'walk' : speed > 4 || (o && o.me) ? f + 'run' : f + 'jog', c = clips[n], rate = Math.max(n === f + 'run' ? .7 : .4, speed / c.speed); let at;
      if (u.now && u.name !== n) { const b = clips[u.name]; if (b.foot && u.leapId === j.count) at = c.on[b.foot[1]] + passed * rate / c.clip.duration; else if (b.off) at = c.off[0] + phase(u) - b.off[0]; } // 디딘 발이 이어지게 맞춘다
      People.play(p, n, .2, rate, at);
    } else People.play(p, still, .3, 1);
    if (j) u.leapOut = j.count; u.mixer.update(dt);
  };
  People.clips = clips;
})();
