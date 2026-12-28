"""js/nn.js가 파이썬(PyTorch)과 같은 답을 내는지 시험할 자료를 만든다.

실행: python ml/make_reference.py   →  ml/out/reference.json
시험: node --test tests/nn.test.js

여기의 신경망은 학습하지 않은 것이다. 씨앗 0으로 뽑은 무작위 가중치이고, 모양만 뒤에 쓸 모델과 같다.
계산이 같은지만 보려는 것이므로 답의 내용에는 뜻이 없다.
"""
import torch
from torch import nn

from common import OUT, fix_seed, model_dict, normalize, numbers, save_json


def case(model, name, input_shape, inputs, norm=None):
    """고정 입력마다 모든 층의 출력을 적는다. 어느 층에서 틀렸는지 바로 알 수 있다."""
    model.eval()
    rows = []
    for x in inputs:
        x = torch.as_tensor(x, dtype=torch.float64)
        with torch.no_grad():
            v = normalize(x.reshape(1, *input_shape), norm)
            steps = [numbers(v, 8)]
            for layer in model:
                v = layer(v)
                steps.append(numbers(v, 8))
        rows.append({"x": numbers(x, 8), "steps": steps})
    return {"net": model_dict(model, name, input_shape, norm=norm), "rows": rows}


def main():
    fix_seed(0)
    cases = []

    # ① 붕괴열과 같은 모양: 1 → 16 → 16 → 1, tanh. 입력은 log10을 취해 -1~1로 맞춘다
    net = nn.Sequential(nn.Linear(1, 16), nn.Tanh(), nn.Linear(16, 16), nn.Tanh(), nn.Linear(16, 1))
    cases.append(case(net, "ref-decay", [1], [[1.0], [100.0], [1e4], [1e5], [1e6]], {"log10": True, "sub": [2.0], "div": [2.0]}))

    # ② 사고 진단과 같은 모양: 6 → 16(ReLU) → 3(소프트맥스). 마지막 입력은 아주 커서 소프트맥스가 넘치기 쉬운 경우다
    net = nn.Sequential(nn.Linear(6, 16), nn.ReLU(), nn.Linear(16, 3), nn.Softmax(dim=1))
    x = torch.randn(4, 6, dtype=torch.float64)
    x[3] *= 5000
    norm = {"log10": False, "sub": [0.1, -0.2, 0.3, 0.0, 0.5, -0.4], "div": [1.0, 2.0, 0.5, 1.5, 1.0, 0.8]}
    cases.append(case(net, "ref-diagnosis", [6], x, norm))

    # ③ 연기 방향 CNN과 같은 모양: 16×16 그림 → 8방향. 그림은 무작위 한 장과 구석의 한 칸만 밝은 한 장
    net = nn.Sequential(nn.Conv2d(1, 8, 3), nn.ReLU(), nn.MaxPool2d(2), nn.Conv2d(8, 16, 3), nn.ReLU(), nn.MaxPool2d(2),
                        nn.Flatten(), nn.Linear(64, 8), nn.Softmax(dim=1))
    dot = torch.zeros(256, dtype=torch.float64)
    dot[1 * 16 + 3] = 1.0  # 위에서 둘째 줄, 왼쪽에서 넷째 칸. 가로세로를 바꿔 읽으면 답이 달라진다
    cases.append(case(net, "ref-cnn", [1, 16, 16], [torch.rand(256, dtype=torch.float64), dot]))

    save_json(OUT / "reference.json", {
        "note": "학습 전 시험용. 씨앗 0의 무작위 가중치라 답의 내용에는 뜻이 없다. ml/make_reference.py가 만든다.",
        "cases": cases})
    for c in cases:
        print(f"  {c['net']['name']}: 손잡이 {c['net']['meta']['params']:,}개, 입력 {len(c['rows'])}개")


if __name__ == "__main__":
    main()
