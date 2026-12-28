"""센서 지도에서 연기가 흘러가는 방향을 읽는 CNN (강의자료 13주차 39~46쪽)

실행: python ml/plume_cnn.py              (1분쯤 걸린다. Node.js가 있어야 한다)
  → data/ai/plume.json                   웹이 읽는 CNN의 가중치와 감시기
  → ml/out/plume_loss.png                학습 곡선(CNN, 펴서 넣은 신경망)
  → ml/out/plume_check.json              웹 계산기를 시험할 지도와 기대 출력

데이터는 make_plume_maps.mjs가 웹의 js/plume.js로 만든 합성 지도다. 실제 측정값이 아니다.

  지도    16×16칸(4 km × 4 km), 칸마다 상대 농도를 log₁₀으로 바꿔 0~1로 맞춘 값
  정답    연기가 흘러가는 쪽 8방향: 0 = 동, 1 = 남동, 2 = 남 … 7 = 북동
  CNN     돋보기 8장 → 꺾기 → 줄이기 → 돋보기 16장 → 꺾기 → 줄이기 → 펴기 → 8방향
  견주기  지도를 256칸 한 줄로 펴서 넣는 보통 신경망(256 → 32 → 8). 정확도만 견주고 웹에는 싣지 않는다

학습 설정(Adam, 학습률 0.003, 한 묶음 128장)은 학습률 0.001·0.003·0.01과 한 묶음 32·128장의 여섯 가지 가운데
씨앗 0에서 CNN의 검증 손실이 가장 작은 것이다. 여섯 가지 모두에서 펴서 넣은 신경망이 CNN보다 정확했다.
"""
import json
import shutil
import subprocess
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch
from torch import nn

from common import OUT, ROOT, count_params, export_model, fix_seed, label, numbers, save_json

MAPS = ROOT / "ml" / "maps"
RATE, BATCH, WAIT, MOST = 0.003, 128, 20, 300  # 학습률, 한 묶음, 조기 종료까지 기다릴 바퀴, 최대 바퀴
A, B = 5600, 6800                              # 8,000장을 훈련 70 · 검증 15 · 시험 15%로 나누는 자리
SEEDS = 5
MIDDLE = np.arange(16) - 7.5                   # 칸의 자리. 지도 가운데가 0, 동쪽과 남쪽이 +


def cnn():
    return nn.Sequential(nn.Conv2d(1, 8, 3), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(8, 16, 3), nn.ReLU(), nn.MaxPool2d(2), nn.Flatten(), nn.Linear(64, 8))


def once():
    """줄이기(풀링)를 한 번만 하는 CNN. 자리를 덜 잊으면 어떻게 되는지 보려고 견준다."""
    return nn.Sequential(nn.Conv2d(1, 8, 3), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(8, 16, 3), nn.ReLU(), nn.Flatten(), nn.Linear(400, 8))


def flat():
    return nn.Sequential(nn.Flatten(), nn.Linear(256, 32), nn.ReLU(), nn.Linear(32, 8))


def load(name):
    """지도와 그 조건을 읽는다."""
    info = json.loads((MAPS / "maps.json").read_text())[name]
    x = np.fromfile(MAPS / f"{name}.f32", "<f4").reshape(-1, 1, 16, 16)
    return x, {k: np.array(v) if isinstance(v, list) else v for k, v in info.items()}


def train(job):
    """한 모델을 학습한다. job = (모델 이름, 배울 지도의 이름, 씨앗)"""
    kind, name, seed = job
    fix_seed(seed)
    torch.set_num_threads(1)
    x, info = load(name)
    x, y = torch.tensor(x), torch.tensor(info["label"])
    model = {"cnn": cnn, "once": once, "flat": flat}[kind]()
    rule, loss, log, best = torch.optim.Adam(model.parameters(), lr=RATE), nn.CrossEntropyLoss(), [], float("inf")
    for epoch in range(1, MOST + 1):
        for pick in torch.randperm(A).split(BATCH):
            rule.zero_grad()
            loss(model(x[pick]), y[pick]).backward()
            rule.step()
        with torch.no_grad():
            log.append([loss(model(x[:A]), y[:A]).item(), loss(model(x[A:B]), y[A:B]).item()])
        if log[-1][1] < best:
            best, at, keep = log[-1][1], epoch, {k: v.clone() for k, v in model.state_dict().items()}
        elif epoch - at >= WAIT:
            break
    model.load_state_dict(keep)
    return nn.Sequential(*model, nn.Softmax(dim=1)).eval(), np.array(log), at


def chance(model, x):
    with torch.no_grad():
        return model(torch.tensor(x)).double().numpy()


def outline(x):
    """감시기가 보는 지도의 모양 9가지. js/ai.js의 AI.outline과 같은 계산이다.

    신호의 합, 신호가 잡힌 칸 수, 신호의 가운데(가로, 세로), 퍼진 정도(가로, 세로, 비스듬히), 가장 진한 곳(가로, 세로)
    """
    m = x[:, 0].astype(np.float64)
    total = m.sum(axis=(1, 2))
    w = np.where(total > 0, total, 1)
    across, down = MIDDLE[None, None, :], MIDDLE[None, :, None]
    mean = lambda v, by=m, s=w: (by * v).sum(axis=(1, 2)) / s
    cx, cy = mean(across), mean(down)
    dx, dy = across - cx[:, None, None], down - cy[:, None, None]
    strong = m ** 4  # 네제곱을 무게로 쓰면 진한 칸이 거의 전부를 차지한다
    s = strong.sum(axis=(1, 2))
    s = np.where(s > 0, s, 1)
    return np.stack([total, (m > 0).sum(axis=(1, 2)), cx, cy, mean(dx * dx), mean(dy * dy), mean(dx * dy), mean(across, strong, s), mean(down, strong, s)], axis=1)


class Watch:
    """감시기: 지도의 모양이 배운 범위를 벗어났거나, 배운 무리 24개(8방향 × 안정도 AB·CD·EF) 모두에서 멀면 켜진다."""

    def __init__(self, x, info):
        f = outline(x)
        group = info["label"] * 3 + np.array(["ABCDEF".index(c) // 2 for c in info["cls"]])
        self.low, self.high, self.groups = f[:A].min(axis=0), f[:A].max(axis=0), []
        for k in range(24):
            g = f[:A][group[:A] == k]
            inv = np.linalg.inv(np.cov(g.T))
            self.groups.append((g.mean(axis=0), (inv + inv.T) / 2))
        self.limit = float(np.quantile(self.far(x[A:B]), 0.99))  # 검증 지도의 99%가 들어오는 거리

    def far(self, x):
        f = outline(x)
        return np.sqrt(np.min([np.einsum("ni,ij,nj->n", f - m, inv, f - m) for m, inv in self.groups], axis=0))

    def on(self, x):
        f = outline(x)
        return ((f < self.low) | (f > self.high)).any(axis=1) | (self.far(x) > self.limit)


def draw(runs):
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib import pyplot as plt
    L = label
    L("", "")
    fig, axes = plt.subplots(1, 2, figsize=(9, 4), dpi=150, sharey=True)
    for ax, (name, log, at) in zip(axes, runs):
        n = range(1, len(log) + 1)
        ax.plot(n, log[:, 0], color="#1f77b4", lw=1.5, label=L("훈련 손실", "training loss"))
        ax.plot(n, log[:, 1], color="#d95f02", lw=1.5, ls="--", label=L("검증 손실", "validation loss"))
        ax.axvline(at, color="#666666", lw=1, ls=":")
        ax.annotate(L(f"가장 좋던 {at}바퀴", f"best epoch {at}"), (at, 1.2), xytext=(-6, 0), textcoords="offset points", ha="right")
        ax.set(xlabel=L("에포크(바퀴)", "epoch"), title=name, ylim=(0, 2))
        ax.grid(alpha=0.3)
        ax.legend()
    axes[0].set_ylabel(L("교차 엔트로피", "cross entropy"))
    fig.tight_layout()
    fig.savefig(OUT / "plume_loss.png")
    print("저장: ml/out/plume_loss.png")


def main():
    if not shutil.which("node"):
        raise SystemExit("Node.js가 필요하다(https://nodejs.org). 지도를 웹과 같은 js/plume.js로 만들기 때문이다.")
    subprocess.run(["node", str(ROOT / "ml" / "make_plume_maps.mjs")], check=True)
    jobs = [("cnn", "wide", 0), ("once", "near", 0), *[("cnn", "near", s) for s in range(SEEDS)], *[("flat", "near", s) for s in range(SEEDS)], ("flat", "wide", 0)]
    with ProcessPoolExecutor(4) as pool:
        done = dict(zip(jobs, pool.map(train, jobs)))
    x, info = load("near")
    y = info["label"]
    far, finfo = load("far")
    bins = np.minimum(finfo["move"].astype(int), 3)  # 가운데에서 0~1, 1~2, 2~3, 3~4칸
    hit = lambda m, a, b: chance(m, a).argmax(axis=1) == b
    ce = lambda m, a, b: float(-np.log(chance(m, a)[np.arange(len(b)), b]).mean())
    shift = lambda m: [round(float(hit(m, far, finfo["label"])[bins == k].mean()), 4) for k in range(4)]
    (net, log, at), (other, log2, at2) = done["cnn", "near", 0], done["flat", "near", 0]

    p = chance(net, x[B:])
    side = np.abs(p.argmax(axis=1) - y[B:])
    side = np.minimum(side, 8 - side)  # 정답에서 몇 방향 떨어졌나
    exact = info["deg"][B:] % 45 == 0  # 정확히 8방향 가운데 하나로 부는 지도
    test = {"n": len(p), "acc": round(float((side == 0).mean()), 4), "loss": round(ce(net, x[B:], y[B:]), 4), "side": np.bincount(side, minlength=5).tolist(),
            "exact": {"n": int(exact.sum()), "acc": round(float((side[exact] == 0).mean()), 4)},
            "cls": {c: round(float((side[info["cls"][B:] == c] == 0).mean()), 4) for c in "ABCDEF"}}
    valid = {"n": B - A, "acc": round(float(hit(net, x[A:B], y[A:B]).mean()), 4), "loss": round(ce(net, x[A:B], y[A:B]), 4)}
    test2 = {"n": len(p), "acc": round(float(hit(other, x[B:], y[B:]).mean()), 4), "loss": round(ce(other, x[B:], y[B:]), 4)}
    print(f"CNN {len(log)}바퀴에서 멈춤, {at}바퀴로 돌아감. 검증 {valid}, 시험 {test}")
    print(f"펴서 넣은 신경망 {len(log2)}바퀴에서 멈춤, {at2}바퀴로 돌아감. 시험 {test2}")
    table = {"n": np.bincount(bins, minlength=4).tolist(), **{f"{k}{'Wide' if w == 'wide' else ''}": shift(done[k, w, 0][0]) for w in ("near", "wide") for k in ("cnn", "flat")}}
    print("위치 이동(0~1, 1~2, 2~3, 3~4칸)", table)
    single = done["once", "near", 0][0]
    less = {"params": count_params(single), "acc": round(float(hit(single, x[B:], y[B:]).mean()), 4), "shift": shift(single)}
    print("줄이기를 한 번만 하는 CNN", less)
    seeds = {k: [round(float(hit(done[k, "near", s][0], x[B:], y[B:]).mean()), 4) for s in range(SEEDS)] for k in ("cnn", "flat")}
    seeds.update({k + "Far": [shift(done[k, "near", s][0])[3] for s in range(SEEDS)] for k in ("cnn", "flat")})
    print("씨앗 0~4: 시험 정확도와 3~4칸 옮겼을 때", seeds)

    watch = Watch(x, info)

    def count(a, truth):
        wrong, on = ~hit(net, a, truth), watch.on(a)
        return {"n": len(a), "caught": int(on.sum()), "wrong": int(wrong.sum()), "missedWrong": int((wrong & ~on).sum())}
    two, tinfo = load("two")
    faint, einfo = load("faint")
    caught = {"near": count(x[B:], y[B:]), "far": [count(far[bins == k], finfo["label"][bins == k]) for k in range(4)], "two": count(two, tinfo["label"]), "faint": count(faint, einfo["label"])}
    print("감시기 한계", round(watch.limit, 3), caught)

    draw([(label("CNN", "CNN"), log, at), (label("펴서 넣은 신경망", "flattened network"), log2, at2)])
    row = lambda a: numbers(torch.tensor(a))
    export_model(
        net, "plume", [1, 16, 16], seed=0, valid=valid, test=test,
        train={"n": A, "stopped": len(log), "best": at, "batch": BATCH, "rate": RATE, "method": "Adam", "skipped": info["skipped"], "speed": [1, 8]},
        flat={"params": count_params(other), "test": test2, "stopped": len(log2), "best": at2}, shift=table, once=less, seeds=seeds, caught=caught,
        monitor={"name": "plume-watch", "input": [9], "range": {"min": row(watch.low), "max": row(watch.high)}, "layers": [],
                 "familiar": {"limit": float(f"{watch.limit:.6g}"), "groups": [{"mean": row(m), "inv": row(inv)} for m, inv in watch.groups]}})
    pick = np.concatenate([x[B:B + 6], far[bins == 3][:3], two[:4], faint[:3]])
    pick = np.round(pick.astype(np.float64), 4)  # 웹도 같은 값으로 계산하도록 먼저 줄인다
    out = chance(net, pick.astype(np.float32))
    save_json(OUT / "plume_check.json", {"rows": [{"map": m[0].flatten().tolist(), "p": numbers(torch.tensor(q)), "far": float(f"{f:.5g}"), "on": bool(o)} for m, q, f, o in zip(pick, out, watch.far(pick), watch.on(pick))]})


if __name__ == "__main__":
    main()
