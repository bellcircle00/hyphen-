/* photos.js — 사진으로 만든 재질과 하늘(img/tex/), 3D 소품(models/props.json)을 읽는다.
   모두 Poly Haven의 CC0(누구나 자유롭게 쓸 수 있는) 자료를 이 게임에 맞게 줄인 것이다. 이름과 만든 사람은 img/tex/LICENSE.txt.
   js/world.js가 이 사진 위에 이음매, 색 띠, 글자를 그려 벽과 바닥을 만든다. */
(function () {
  'use strict';
  const T = window.THREE, Photos = window.Photos = { img: {}, props: {} };
  const COLOR = ['asphalt', 'concrete', 'plaster', 'epoxy', 'slab', 'siding', 'shutter', 'grass', 'gravel', 'plank', 'pine'], BUMP = ['asphalt', 'concrete', 'slab', 'siding'];
  const SKY = { clear: 'sky-clear', yard: 'sky-cloud', plant: 'sky-cloud', storm: 'sky-storm', smoke: 'sky-storm' }; // 스테이지의 하늘(levels.json의 sky)마다 쓰는 사진
  const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
  /** base64 글자를 숫자 배열로 되돌린다 */
  const unpack = (s, Type) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Type(u.buffer); };
  /** 되풀이해 까는 그림. keep: 스테이지가 끝나도 지우지 않는다 */
  function tiled(img, color) { const t = new T.Texture(img); t.wrapS = t.wrapT = T.RepeatWrapping; if (color) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; t.userData.keep = true; return t; }

  Photos.load = async function () {
    const jobs = COLOR.map(async k => { Photos.img[k] = await picture(`img/tex/${k}.webp`); });
    Photos.bump = {}; for (const k of BUMP) jobs.push(picture(`img/tex/${k}-n.webp`).then(i => { Photos.bump[k] = tiled(i); }));
    jobs.push(fetch('models/props.json').then(r => { if (!r.ok) throw new Error('props'); return r.json(); }).then(async d => {
      const pic = {}; for (const k in d) pic[d[k].tex] = null; await Promise.all(Object.keys(pic).map(async k => { pic[k] = tiled(await picture(`models/p-${k}.webp`), true); pic[k].flipY = false; }));
      for (const k in d) {
        const a = d[k], q = unpack(a.pos, Int16Array), P = new Float32Array(q.length), g = new T.BufferGeometry(); for (let i = 0; i < q.length; i++) P[i] = q[i] * a.scale + a.offset[i % 3];
        g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(unpack(a.nor, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(unpack(a.uv, Uint16Array), 2, true)); g.setIndex(new T.BufferAttribute(unpack(a.idx, Uint16Array), 1));
        g.translate(0, -a.low, 0); g.userData = { keep: true }; Photos.props[k] = { g, map: pic[a.tex], size: a.size }; // 바닥이 y=0에 오게 한다
      }
    }));
    await Promise.all(jobs);
  };
  /** 하늘 사진은 스테이지마다 한 장만 쓰므로 그때 받는다. 못 받으면 js/world.js가 색만 칠한다 */
  Photos.sky = name => { const k = SKY[name] || SKY.yard; return (Photos.img[k] ? Promise.resolve() : picture(`img/tex/${k}.webp`).then(i => { Photos.img[k] = i; })).catch(() => { }); };
  Photos.skyOf = name => Photos.img[SKY[name] || SKY.yard];
})();
