"""신호 여섯 개로 정상 · LOCA · SGTR을 가리는 사고 진단 신경망 (강의자료 9주차 87쪽)

실행: python ml/diagnosis.py               (1분이 안 걸린다)
  → data/ai/diagnosis.json                웹이 읽는 가중치, 학습 범위와 분포
  → ml/out/diagnosis_loss.png             학습 곡선
  → ml/out/diagnosis_check.json           웹 계산기를 시험할 입력과 기대 출력

데이터는 모두 여기서 만든 합성 데이터다. 실제 발전소의 기록이나 해석 결과가 아니다.
신호의 눈금은 수업용이다: 정상 = 0, 크게 낮음 = −1, 크게 높음 = +1. 실제 압력이나 수위의 값이 아니다.

  정상   모든 신호가 0 근처
  LOCA   냉각재 상실: 가압기 압력·수위 ↓, 격납건물 압력·방사선 ↑, 2차측 방사선과 증기발생기 수위는 그대로
  SGTR   증기발생기 세관 파단: 가압기 압력·수위 ↓, 2차측 방사선 ↑, 증기발생기 수위 ↑, 격납건물은 그대로
"""
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch
from torch import nn

from common import OUT, export_model, fix_seed, label, numbers, save_json

NAMES = ["정상", "LOCA", "SGTR"]
SIGNALS = ["가압기 압력", "가압기 수위", "격납건물 압력", "격납건물 방사선", "2차측 방사선", "증기발생기 수위"]
# 사고의 크기 s가 1일 때 신호가 움직이는 정도. 정상은 모두 0이다
MOVE = np.array([[0, 0, 0, 0, 0, 0], [-0.90, -0.90, 0.80, 0.85, 0, 0], [-0.65, -0.80, 0, 0, 0.85, 0.60]])
SMALL, LARGE = 0.1, 1.0   # 사고의 크기는 이 사이에서 무작위로 뽑는다
VARY = 0.15               # 같은 크기라도 신호마다 ±15% 안팎으로 다르게 움직인다
NOISE = 0.05              # 계기 잡음
COUNT = 3000              # 세 종류를 1,000개씩
RATE, BATCH, WAIT, MOST = 0.01, 32, 20, 300  # 학습률, 한 묶음, 조기 종료까지 기다릴 바퀴, 최대 바퀴


def signals(rng, kind, size):
    """종류와 크기로 신호 6개를 만든다. 계기의 눈금 끝(±1)을 넘지 않는다."""
    n = len(kind)
    vary = 1 + VARY * rng.standard_normal((n, 6))
    return np.clip(MOVE[kind] * size[:, None] * vary + NOISE * rng.standard_normal((n, 6)), -1, 1)


def data(seed=0):
    rng = np.random.default_rng(seed)
    y = np.repeat(np.arange(3), COUNT // 3)
    x = signals(rng, y, rng.uniform(SMALL, LARGE, COUNT))
    order = rng.permutation(COUNT)
    x, y = x[order], y[order]
    a, b = int(COUNT * 0.70), int(COUNT * 0.85)  # 훈련 70 · 검증 15 · 시험 15%
    return (x[:a], y[:a]), (x[a:b], y[a:b]), (x[b:], y[b:])


def tensors(pair):
    return torch.tensor(pair[0], dtype=torch.float32), torch.tensor(pair[1])


def train(seed=0):
    """교차 엔트로피와 Adam으로 학습한다. 검증 손실이 20바퀴 동안 나아지지 않으면 멈추고 가장 좋던 바퀴로 돌아간다(강의자료 11주차 31쪽)."""
    fix_seed(seed)
    torch.set_num_threads(1)
    (x, y), (vx, vy), _ = map(tensors, data(seed))
    model = nn.Sequential(nn.Linear(6, 16), nn.ReLU(), nn.Linear(16, 3))  # 마지막 소프트맥스는 손실 함수에 들어 있다
    rule, loss, log = torch.optim.Adam(model.parameters(), lr=RATE), nn.CrossEntropyLoss(), []
    best, keep = float("inf"), None
    for epoch in range(1, MOST + 1):
        for pick in torch.randperm(len(x)).split(BATCH):
            rule.zero_grad()
            loss(model(x[pick]), y[pick]).backward()
            rule.step()
        with torch.no_grad():
            log.append([loss(model(x), y).item(), loss(model(vx), vy).item()])
        if log[-1][1] < best:
            best, at, keep = log[-1][1], epoch, {k: v.clone() for k, v in model.state_dict().items()}
        elif epoch - at >= WAIT:
            break
    model.load_state_dict(keep)
    return nn.Sequential(*model, nn.Softmax(dim=1)).eval(), np.array(log), at


def chance(model, x):
    """세 종류의 확률"""
    with torch.no_grad():
        return model(torch.tensor(np.atleast_2d(x), dtype=torch.float32)).double().numpy()


def familiar(x, y):
    """무리(종류)마다 평균과 흩어짐을 재 둔다. 낯선 조합을 가려내는 데 쓴다."""
    out = []
    for k in range(3):
        inv = np.linalg.inv(np.cov(x[y == k].T))
        out.append({"mean": x[y == k].mean(axis=0), "inv": (inv + inv.T) / 2})
    return out


def distance(groups, x):
    """가장 가까운 무리까지의 거리. 무리가 흩어진 방향과 정도를 견주어 잰다(마할라노비스 거리)."""
    x = np.atleast_2d(x)
    return np.sqrt(np.min([np.einsum("ni,ij,nj->n", x - g["mean"], g["inv"], x - g["mean"]) for g in groups], axis=0))


def why(model, x, k):
    """신호를 하나씩 정상값(0)으로 되돌렸을 때 k번 종류의 확률이 얼마나 줄어드는지"""
    base = chance(model, x)[:, k]
    out = []
    for i in range(6):
        z = x.copy()
        z[:, i] = 0
        out.append(base - chance(model, z)[:, k])
    return np.array(out).T


def score(seed):
    model, log, at = train(seed)
    _, _, (x, y) = data(seed)
    return seed, at, float((chance(model, x).argmax(axis=1) == y).mean())


def draw(log, at):
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib import pyplot as plt
    L = label
    L("", "")
    fig, ax = plt.subplots(figsize=(7, 4), dpi=150)
    n = range(1, len(log) + 1)
    ax.plot(n, log[:, 0], color="#1f77b4", lw=1.5, label=L("훈련 손실", "training loss"))
    ax.plot(n, log[:, 1], color="#d95f02", lw=1.5, ls="--", label=L("검증 손실", "validation loss"))
    ax.axvline(at, color="#666666", lw=1, ls=":")
    ax.annotate(L(f"가장 좋던 {at}바퀴로 돌아감", f"best epoch {at}"), (at, ax.get_ylim()[1] * 0.6), xytext=(-6, 0), textcoords="offset points", ha="right")
    ax.set(xlabel=L("에포크(바퀴)", "epoch"), ylabel=L("교차 엔트로피", "cross entropy"), title=L("사고 진단 신경망의 학습 곡선", "Learning curve of the diagnosis network"))
    ax.grid(alpha=0.3)
    ax.legend()
    fig.tight_layout()
    fig.savefig(OUT / "diagnosis_loss.png")
    print("저장: ml/out/diagnosis_loss.png")


def main():
    model, log, at = train(0)
    (x, y), (vx, vy), (tx, ty) = data(0)
    loss = lambda a, b: float(-np.log(chance(model, a)[np.arange(len(b)), b]).mean())
    right = lambda a, b: float((chance(model, a).argmax(axis=1) == b).mean())
    table = [[int(((ty == i) & (chance(model, tx).argmax(axis=1) == j)).sum()) for j in range(3)] for i in range(3)]
    print(f"{len(log)}바퀴에서 멈춤, {at}바퀴로 돌아감. 검증 {right(vx, vy):.1%}, 시험 {right(tx, ty):.1%}, 시험 표(줄=정답) {table}")

    # 감시기: ① 신호 하나라도 학습한 최솟값~최댓값을 벗어났는가 ② 조합이 배운 무리에서 먼가
    # 거리의 한계는 검증 데이터의 99%가 들어오는 값이다. 시험 데이터와 낯선 데이터는 한계를 정할 때 쓰지 않았다
    groups, low, high = familiar(x, y), x.min(axis=0), x.max(axis=0)
    limit = float(np.quantile(distance(groups, vx), 0.99))
    range_on = lambda a: ((a < low) | (a > high)).any(axis=1)
    on = lambda a: range_on(a) | (distance(groups, a) > limit)

    rng = np.random.default_rng(100)
    n = 1000
    # 처음 보는 사고: 급수 상실형. 증기발생기 수위 크게 ↓, 가압기 압력 ↑, 가압기 수위 조금 ↑. 학습 데이터에는 한 번도 넣지 않았다
    size = rng.uniform(0.5, 1, n)
    new = np.clip(np.array([0.5, 0.35, 0, 0, 0, -0.9]) * size[:, None] * (1 + VARY * rng.standard_normal((n, 6))) + NOISE * rng.standard_normal((n, 6)), -1, 1)
    p = chance(model, new)
    unseen = {"n": n, "caught": int(on(new).sum()), "sure": int((p.max(axis=1) >= 0.9).sum()), "top": p.max(axis=1).mean().round(3).item(), "as": np.bincount(p.argmax(axis=1), minlength=3).tolist()}
    # 센서 고장: LOCA나 SGTR인데, 움직여야 할 신호 하나가 정상값에 멈췄다
    kind = rng.integers(1, 3, n)
    size = rng.uniform(SMALL, LARGE, n)
    stuck = signals(rng, kind, size)
    which = np.array([rng.choice(np.flatnonzero(MOVE[k])) for k in kind])
    stuck[np.arange(n), which] = 0

    def count(a, truth):
        wrong = chance(model, a).argmax(axis=1) != truth
        return {"n": len(a), "caught": int(on(a).sum()), "wrong": int(wrong.sum()), "missedWrong": int((wrong & ~on(a)).sum())}
    still = count(stuck, kind)
    missed = (chance(model, stuck).argmax(axis=1) != kind) & ~on(stuck)
    print(f"정상값에 멈춘 계기: AI가 틀렸는데 감시기도 놓친 사고의 크기 {size[missed].min():.2f}~{size[missed].max():.2f} (전체 {SMALL}~{LARGE})")
    still["missedSizeMax"] = round(float(size[missed].max()), 2)
    # 센서 고장 둘째: 정상, LOCA, SGTR 가운데 하나인데, 아무 계기 하나가 −1~1의 엉뚱한 값에 멈췄다
    kind = rng.integers(0, 3, n)
    stuck = signals(rng, kind, rng.uniform(SMALL, LARGE, n))
    stuck[np.arange(n), rng.integers(0, 6, n)] = rng.uniform(-1, 1, n)
    watch = {"limit": limit, "falseAlarm": float(on(tx).mean()), "falseCount": int(on(tx).sum()), "unseen": unseen, "still": still, "odd": count(stuck, kind)}
    print("감시기", watch)

    # 어떤 신호가 답을 움직였나: 시험 데이터에서 맞힌 사고의 평균
    effect = {}
    for k in (1, 2):
        a = tx[(ty == k) & (chance(model, tx).argmax(axis=1) == k)]
        effect[NAMES[k]] = why(model, a, k).mean(axis=0).round(3).tolist()
        print("영향", NAMES[k], sorted(zip(effect[NAMES[k]], SIGNALS), reverse=True)[:3])

    with ProcessPoolExecutor() as pool:
        runs = list(pool.map(score, range(10)))
    print("씨앗 0~9의 시험 정확도", " ".join(f"{r[2]:.1%}" for r in runs))

    draw(log, at)
    six = lambda a: numbers(torch.tensor(a))
    export_model(
        model, "diagnosis", [6], range_={"min": six(low), "max": six(high)}, seed=0,
        valid={"n": len(vy), "acc": round(right(vx, vy), 4), "loss": round(loss(vx, vy), 4)},
        test={"n": len(ty), "acc": round(right(tx, ty), 4), "loss": round(loss(tx, ty), 4), "table": table},
        train={"n": len(y), "acc": round(right(x, y), 4), "loss": round(loss(x, y), 4), "stopped": len(log), "best": at, "batch": BATCH, "rate": RATE, "method": "Adam"},
        spread={"seeds": len(runs), "accMin": round(min(r[2] for r in runs), 4), "accMax": round(max(r[2] for r in runs), 4)},
        watch={**watch, "limit": round(limit, 4), "falseAlarm": round(watch["falseAlarm"], 4)}, effect=effect,
        familiar={"limit": float(f"{limit:.6g}"), "groups": [{"mean": six(g["mean"]), "inv": six(g["inv"])} for g in groups]})
    pick = np.concatenate([tx[:12], new[:6], stuck[:6]])
    save_json(OUT / "diagnosis_check.json", {
        "note": "웹 계산기 시험용. ml/diagnosis.py가 만든다. 앞의 12개는 시험 데이터, 다음 6개는 처음 보는 사고, 끝 6개는 센서 고장이다.",
        "rows": [{"x": numbers(torch.tensor(a), 8), "p": numbers(torch.tensor(chance(model, a)[0]), 8), "far": float(f"{distance(groups, a)[0]:.8g}"), "on": bool(on(np.atleast_2d(a))[0])} for a in pick]})


if __name__ == "__main__":
    main()
