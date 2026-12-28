/* 바람 방향을 짐작하는 CNN의 데이터 만들기: 16×16칸 센서 지도 (강의자료 13주차 39~46쪽)
 *
 * 실행: node ml/make_plume_maps.mjs      (ml/plume_cnn.py가 알아서 먼저 부른다)
 *   → ml/maps/이름.f32                  지도(칸 256개씩 이어 붙인 32비트 실수). 다시 만들 수 있으므로 저장소에는 올리지 않는다
 *   → ml/maps/maps.json                 지도마다의 정답과 조건
 *
 * 웹이 쓰는 js/plume.js를 그대로 불러 쓰므로, 화면의 지도와 학습 데이터는 같은 식으로 만들어진다.
 * 모두 계산으로 만든 합성 데이터이며 실제 측정값이 아니다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Plume from '../js/plume.js';

const DIR = fileURLToPath(new URL('./maps/', import.meta.url)), CELL = Plume.MAP.cell;
const LEAST = 3; // 신호가 잡힌 칸이 이보다 적으면 방향을 알 만한 정보가 없다. 학습에서 빼고 다시 뽑는다
mkdirSync(DIR, { recursive: true });
const lit = map => map.filter(v => v > 0).length;

/** 바람과 방출 조건 하나. 방향은 화면의 풍향 조절과 같은 5° 간격이라 8방향의 경계(22.5°)에 걸리지 않는다 */
function weather(r) {
  const between = (a, b) => a + (b - a) * r();
  return { Q: 1, u: between(1, 8), H: between(30, 100), cls: 'ABCDEF'[Math.floor(r() * 6)], toDeg: 5 * Math.floor(r() * 72) };
}
/** 정답: 연기가 흘러가는 쪽과 가장 가까운 방향의 번호(0 = 동 0°, 1 = 남동 45°, 2 = 남 90° … 7 = 북동 315°) */
const answer = toDeg => Math.round(toDeg / 45) % 8;
/** 방출 지점: 지도 가운데에서 동서와 남북으로 각각 ±n칸 안 */
const near = (r, n) => ({ x: (2 * r() - 1) * n * CELL, y: (2 * r() - 1) * n * CELL });

const made = {};
/** count장을 만들어 저장한다. source(r)는 방출 목록을 돌려준다. keep은 남길 지도의 조건 */
function make(name, seed, count, source, keep = m => lit(m) >= LEAST) {
  const r = Plume.random(seed), maps = new Float32Array(count * 256), label = [], move = [], deg = [], cls = []; let skipped = 0;
  while (label.length < count) {
    const list = source(r), map = Plume.sense(Plume.grid(list), r);
    if (!keep(map)) { skipped++; continue; }
    maps.set(map, label.length * 256); label.push(answer(list[0].toDeg)); deg.push(list[0].toDeg); cls.push(list[0].cls);
    move.push(+Math.max(Math.abs(list[0].x), Math.abs(list[0].y)).toFixed(1) / CELL);
  }
  writeFileSync(DIR + name + '.f32', Buffer.from(maps.buffer));
  made[name] = { count, skipped, label, move, deg, cls }; console.log(`${name}: ${count}장, 신호가 없어 다시 뽑은 것 ${skipped}장`);
}

make('near', 1, 8000, r => [{ ...weather(r), ...near(r, 1) }]);            // 훈련·검증·시험: 방출 지점이 가운데에서 ±1칸 안
make('far', 12, 8000, r => [{ ...weather(r), ...near(r, 4) }]);            // 위치 이동 시험: ±4칸까지. 학습에는 한 장도 쓰지 않는다
make('wide', 15, 8000, r => [{ ...weather(r), ...near(r, 4) }]);           // 견주기: 처음부터 ±4칸까지 옮긴 지도로 배우면 어떻게 되는지
make('two', 13, 2000, r => {                                               // 두 곳에서 방출: 같은 바람, 두 번째는 첫 번째에서 3~6칸 떨어진 곳
  const w = weather(r), a = near(r, 1), far = (3 + 3 * r()) * CELL, t = 2 * Math.PI * r();
  return [{ ...w, ...a }, { ...w, x: a.x + far * Math.cos(t), y: a.y + far * Math.sin(t) }];
});
make('faint', 14, 2000, r => [{ ...weather(r), Q: 10 ** (-3 - r()), ...near(r, 1) }], () => true); // 방출이 거의 없음: 방출률이 1/1,000~1/10,000
writeFileSync(DIR + 'maps.json', JSON.stringify(made));
