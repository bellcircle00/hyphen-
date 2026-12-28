"""붕괴열 곡선을 점 48개로 배우는 신경망 (강의자료 9주차 123~126쪽)

실행: python ml/decay_heat.py            (1분쯤 걸린다)
  → data/ai/decay.json        웹이 읽는 가중치(씨앗 0)와 실제로 잰 오차
  → ml/out/decay_loss.png     학습 곡선
  → ml/out/decay_curve.png    정답과 신경망의 곡선
설정 비교: python ml/decay_heat.py --compare   (파일은 만들지 않는다)

정답 식(Way–Wigner): P/P0 = 0.0622 × [t^-0.2 − (t + T0)^-0.2],  T0 = 10^8 s(약 3.2년 운전)
교육용 근사식이다. 인허가 해석에는 ANSI/ANS-5.1을 쓴다(강의자료 9주차 124쪽).

설정은 124쪽의 표를 그대로 따랐다. 표에 없어 여기서 정한 것은 셋이다.
  - 고치는 방법: 경사하강법(SGD). 9주차가 다루는 방법이다. 처음 값이 같을 때 검증 손실도
    네 경우 모두 Adam보다 작았다(--compare)
  - 가중치의 처음 값: Xavier 정규분포(tanh에 흔히 쓰는 방법), 편향은 0.
    씨앗 0에서 처음 값 네 가지를 견주어 검증 손실이 가장 작은 것을 골랐다(--compare).
    학습 범위 밖의 결과는 고르는 기준으로 쓰지 않았다
  - 검증 점: 60점 가운데 다섯 점마다 하나. 양 끝 점은 훈련에 들어간다
"""
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch
from torch import nn

from common import OUT, export_model, fix_seed, label, normalize

T0 = 1e8                                            # 정지 전 운전 시간(초)
LOW, HIGH = 1.0, 1e4                                # 학습하는 시간의 범위(초)
NORM = {"log10": True, "sub": [2.0], "div": [2.0]}  # log10(t) 0~4를 −1~1로 옮긴다
TABLE = [1.0, 100.0, 1e4, 1e5, 1e6]                 # 126쪽 표의 다섯 시각. 뒤의 둘은 학습 범위 밖이다
FINE = np.logspace(0, 4, 401)                       # 범위 안을 촘촘히 훑는 시험 점
EPOCHS, BATCH, RATE = 3000, 8, 0.02
SEEDS = 10


def way_wigner(t):
    """정지하고 t초 뒤의 붕괴열. 정지 전 출력의 몇 %인지로 낸다."""
    t = np.asarray(t, dtype=np.float64)
    return 100 * 0.0622 * (t ** -0.2 - (t + T0) ** -0.2)


def data():
    """1~10^4초를 로그 간격으로 나눈 60점을 훈련 48점, 검증 12점으로 나눈다."""
    t = np.logspace(np.log10(LOW), np.log10(HIGH), 60)
    held = np.arange(60) % 5 == 2

    def pair(pick):
        return normalize(t[pick].reshape(-1, 1), NORM), torch.tensor(way_wigner(t[pick]), dtype=torch.float32).reshape(-1, 1)
    return t, held, pair(~held), pair(held)


def build(start):
    """1 → 16 → 16 → 1, 은닉층은 tanh. start는 가중치의 처음 값을 뽑는 방법이다."""
    model = nn.Sequential(nn.Linear(1, 16), nn.Tanh(), nn.Linear(16, 16), nn.Tanh(), nn.Linear(16, 1))
    if start != "pytorch":
        for layer in model:
            if isinstance(layer, nn.Linear):
                if start == "xavier_normal":
                    nn.init.xavier_normal_(layer.weight)
                elif start == "xavier_uniform":
                    nn.init.xavier_uniform_(layer.weight)
                elif start == "fan_in":
                    nn.init.normal_(layer.weight, std=layer.in_features ** -0.5)
                nn.init.zeros_(layer.bias)
    return model


def train(seed=0, method="sgd", start="xavier_normal"):
    """학습하고 (모델, 에포크마다의 [훈련 손실, 검증 손실])을 돌려준다. 손실은 평균제곱오차(단위 %²)다."""
    fix_seed(seed)
    torch.set_num_threads(1)  # 아주 작은 신경망이라 한 갈래로 도는 편이 빠르다
    _, _, (x, y), (vx, vy) = data()
    model = build(start)
    rule = {"sgd": torch.optim.SGD, "adam": torch.optim.Adam}[method](model.parameters(), lr=RATE)
    loss, log = nn.MSELoss(), []
    for _ in range(EPOCHS):
        for pick in torch.randperm(len(x)).split(BATCH):  # 에포크마다 순서를 섞어 8개씩 묶는다
            rule.zero_grad()
            loss(model(x[pick]), y[pick]).backward()
            rule.step()
        with torch.no_grad():
            log.append([loss(model(x), y).item(), loss(model(vx), vy).item()])
    return model.eval(), np.array(log)


def predict(model, t):
    with torch.no_grad():
        return model(normalize(np.asarray(t, dtype=np.float64).reshape(-1, 1), NORM)).double().numpy().ravel()


def errors(model, t):
    """상대오차(%): (신경망 − 정답) ÷ 정답"""
    return 100 * (predict(model, t) / way_wigner(t) - 1)


def one(job):
    """설정 하나를 학습해 결과만 돌려준다. 여러 개를 함께 돌릴 때 쓴다."""
    model, log = train(*job)
    return {"job": job, "loss": log[-1].tolist(), "table": errors(model, TABLE).tolist(), "inside": float(np.abs(errors(model, FINE)).max())}


def show(r):
    print(f"{r['job'][1]:4} {r['job'][2]:14} 씨앗 {r['job'][0]}  훈련 {r['loss'][0]:.1e} 검증 {r['loss'][1]:.1e}"
          f"  범위 안 최대 {r['inside']:.2f} %  다섯 시각 " + " ".join(f"{e:+.1f}" for e in r["table"]))


def draw(model, log):
    """학습 곡선과 결과 곡선을 그림으로 남긴다."""
    import matplotlib
    matplotlib.use("Agg")  # 창을 띄우지 않고 파일로만 그린다
    from matplotlib import pyplot as plt
    L = label
    L("", "")  # 글꼴을 먼저 정한다

    fig, ax = plt.subplots(figsize=(7, 4), dpi=150)
    ax.semilogy(range(1, EPOCHS + 1), log[:, 0], color="#1f77b4", lw=1.5, label=L("훈련 손실(48점)", "training loss (48 points)"))
    ax.semilogy(range(1, EPOCHS + 1), log[:, 1], color="#d95f02", lw=1.5, ls="--", label=L("검증 손실(12점)", "validation loss (12 points)"))
    ax.set(xlabel=L("에포크", "epoch"), ylabel=L("평균제곱오차 (%²)", "mean squared error (%²)"), title=L("붕괴열 신경망의 학습 곡선", "Learning curve of the decay heat network"))
    ax.yaxis.set_major_formatter(lambda v, _: f"{v:g}")  # 10의 거듭제곱 대신 0.001처럼 적는다. 한글 글꼴에는 지수의 빼기표가 없다
    ax.grid(alpha=0.3)
    ax.legend()
    fig.tight_layout()
    fig.savefig(OUT / "decay_loss.png")

    t = np.logspace(0, 6, 601)
    fig, (a, b) = plt.subplots(2, 1, figsize=(7, 6), dpi=150, sharex=True, height_ratios=[2, 1])
    points, held, _, _ = data()
    a.semilogx(t, way_wigner(t), color="#999999", lw=5, label=L("정답(Way–Wigner 식)", "Way-Wigner formula"))
    a.semilogx(t, predict(model, t), color="#d95f02", lw=1.6, label=L("신경망", "network"))
    a.plot(points[~held], way_wigner(points[~held]), ".", color="#1f77b4", ms=5, label=L("훈련 점 48개", "48 training points"))
    a.set(ylabel=L("붕괴열 (정지 전 출력의 %)", "decay heat (% of power before shutdown)"), title=L("학습 범위 안은 맞고, 밖은 어긋난다", "Accurate inside the training range, wrong outside"))
    a.legend()
    b.semilogx(t, errors(model, t), color="#d95f02", lw=1.6)
    b.axhline(0, color="#999999", lw=1)
    b.set(xlabel=L("정지한 뒤 지난 시간 (초)", "time after shutdown (s)"), ylabel=L("상대오차 (%)", "relative error (%)"))
    for ax in (a, b):
        ax.axvspan(LOW, HIGH, color="#000000", alpha=0.07, lw=0)
        ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "decay_curve.png")
    print("저장: ml/out/decay_loss.png, ml/out/decay_curve.png")


def main():
    model, log = train(0)
    inside, table = errors(model, FINE), errors(model, TABLE)
    t, held, _, _ = data()

    # 같은 설정에서 씨앗만 바꾸면 답이 얼마나 달라지는지 잰다
    with ProcessPoolExecutor() as pool:
        runs = list(pool.map(one, [(seed,) + ("sgd", "xavier_normal") for seed in range(SEEDS)]))
    for r in runs:
        show(r)
    assert np.allclose(runs[0]["table"], table), "씨앗 0의 결과가 두 번 다르게 나왔다"
    far = [r["table"][-1] for r in runs]

    draw(model, log)
    export_model(
        model, "decay", [1], norm=NORM, range_={"min": [LOW], "max": [HIGH]}, seed=0,
        valid={"points": int(held.sum()), "mse": float(f"{log[-1, 1]:.3g}"), "maxErr": round(float(np.abs(errors(model, t[held])).max()), 3)},
        test={"points": len(FINE), "maxErr": round(float(np.abs(inside).max()), 3),
              "table": [{"t": a, "nn": float(f"{p:.5g}"), "err": round(float(e), 2)} for a, p, e in zip(TABLE, predict(model, TABLE), table)]},
        train={"points": int((~held).sum()), "mse": float(f"{log[-1, 0]:.3g}"), "epochs": EPOCHS, "batch": BATCH, "rate": RATE, "method": "SGD", "start": "Xavier normal"},
        # 씨앗 0~9: 범위 안에서 가장 큰 오차의 최대, 10^6초 오차의 최소와 최대, 붕괴열이 0보다 작게 나온 횟수
        spread={"seeds": SEEDS, "insideMax": round(max(r["inside"] for r in runs), 2), "far": TABLE[-1],
                "farMin": round(min(far), 1), "farMax": round(max(far), 1), "negative": sum(e < -100 for e in far)})
    print(f"검증 12점의 최대 오차 {np.abs(errors(model, t[held])).max():.2f} %, 범위 안 401점의 최대 오차 {np.abs(inside).max():.2f} %")


if __name__ == "__main__":
    if "--compare" in sys.argv:
        starts = ("pytorch", "xavier_uniform", "xavier_normal", "fan_in")
        with ProcessPoolExecutor() as pool:
            for r in pool.map(one, [(0, m, s) for m in ("sgd", "adam") for s in starts]):
                show(r)
    else:
        main()
