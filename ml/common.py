"""여러 학습 스크립트가 함께 쓰는 함수.

- fix_seed: 난수의 씨앗을 고정해, 다시 돌려도 같은 결과가 나오게 한다
- count_params: 손잡이(가중치와 편향)의 수를 센다
- export_model: 배운 가중치를 웹의 js/nn.js가 읽는 JSON으로 내보낸다
- label: 그림의 글을 한글(글꼴이 없으면 영어)로 적는다
"""
import datetime
import json
import random
from pathlib import Path

import numpy as np
import torch
from torch import nn

ROOT = Path(__file__).resolve().parent.parent  # 저장소의 맨 위 폴더
OUT = ROOT / "ml" / "out"                      # 학습 곡선 그림과 시험용 기대 출력
WEB = ROOT / "data" / "ai"                     # 웹이 읽는 가중치


def fix_seed(seed=0):
    """파이썬, numpy, torch의 난수를 같은 씨앗으로 시작한다."""
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.use_deterministic_algorithms(True)  # 같은 계산은 늘 같은 순서로


def count_params(model):
    """손잡이 수. Linear(a, b)는 a×b+b개다(강의자료 12주차 28쪽)."""
    return sum(p.numel() for p in model.parameters())


def numbers(tensor, digits=6):
    """텐서를 한 줄로 펴서 유효숫자 6자리의 숫자 목록으로 바꾼다. 파일 크기를 줄이기 위해서다."""
    return [float(f"{v:.{digits}g}") for v in tensor.detach().cpu().double().flatten().tolist()]


def normalize(x, norm):
    """입력 다듬기. js/nn.js의 normalize와 같은 식이다: (log10(x) 또는 x − sub) ÷ div"""
    x = torch.as_tensor(x, dtype=torch.float64)
    if norm is None:
        return x.float()
    if norm.get("log10"):
        x = torch.log10(x)
    shape = x.shape
    flat = x.reshape(shape[0], -1)  # 첫 칸은 묶음(배치)
    flat = (flat - torch.tensor(norm["sub"], dtype=torch.float64)) / torch.tensor(norm["div"], dtype=torch.float64)
    return flat.reshape(shape).float()


def layer_list(model):
    """nn.Sequential의 층을 차례로 JSON 꼴로 바꾼다. js/nn.js가 모르는 설정이면 멈춘다."""
    out = []
    for m in model:
        if isinstance(m, nn.Linear):
            assert m.bias is not None, "편향이 없는 Linear는 쓰지 않는다"
            out.append({"type": "dense", "in": m.in_features, "out": m.out_features, "w": numbers(m.weight), "b": numbers(m.bias)})
        elif isinstance(m, nn.Conv2d):
            plain = m.stride == (1, 1) and m.padding == (0, 0) and m.dilation == (1, 1) and m.groups == 1
            assert plain and m.kernel_size[0] == m.kernel_size[1] and m.bias is not None, "한 칸씩 옮기고 덧대지 않는 정사각형 필터만 쓴다"
            out.append({"type": "conv2d", "in": m.in_channels, "out": m.out_channels, "k": m.kernel_size[0], "w": numbers(m.weight), "b": numbers(m.bias)})
        elif isinstance(m, nn.MaxPool2d):
            assert m.kernel_size == m.stride and m.padding == 0 and not m.ceil_mode, "묶음이 겹치지 않는 풀링만 쓴다"
            out.append({"type": "maxpool2d", "k": m.kernel_size})
        elif isinstance(m, nn.Flatten):
            out.append({"type": "flatten"})
        elif isinstance(m, nn.ReLU):
            out.append({"type": "relu"})
        elif isinstance(m, nn.Tanh):
            out.append({"type": "tanh"})
        elif isinstance(m, nn.Softmax):
            out.append({"type": "softmax"})
        else:
            raise TypeError(f"js/nn.js에 없는 층: {m}")
    return out


def model_dict(model, name, input_shape, norm=None, range_=None, seed=0, valid=None, test=None, familiar=None, monitor=None, **more):
    """웹용 JSON의 내용을 만든다.

    norm   입력 다듬기 값 {"log10": bool, "sub": [...], "div": [...]}
    range_ 학습한 입력의 범위 {"min": [...], "max": [...]}. 다듬기 전의 원래 단위로 적는다
    familiar 학습 데이터의 분포(무리마다의 평균과 흩어짐). 있으면 웹의 감시기가 낯선 조합을 가려낸다
    monitor 감시기가 입력 대신 따로 뽑은 특징을 볼 때, 그 특징의 범위와 분포(입력이 특징인 작은 모델 꼴)
    valid, test  실제로 잰 검증·시험 성능. 재지 않았으면 None으로 둔다
    """
    meta = {"params": count_params(model), "seed": seed, "date": datetime.date.today().isoformat(),
            "torch": torch.__version__.split("+")[0], "valid": valid, "test": test, **more}
    out = {"name": name, "input": list(input_shape), "norm": norm, "range": range_, "layers": layer_list(model), "meta": meta}
    if familiar is not None:
        out["familiar"] = familiar
    if monitor is not None:
        out["monitor"] = monitor
    return out


def export_model(model, name, input_shape, folder=WEB, **info):
    """가중치를 folder/이름.json으로 저장하고 파일 크기를 알려 준다."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{name}.json"
    save_json(path, model_dict(model, name, input_shape, **info))
    return path


def label(korean, english):
    """그림에 쓸 글. 한글 글꼴이 없는 곳(Colab 등)에서는 네모로 깨지므로 영어로 적는다."""
    from matplotlib import font_manager, rcParams
    have = {f.name for f in font_manager.fontManager.ttflist}
    for name in ("Malgun Gothic", "AppleGothic", "NanumGothic", "Noto Sans KR", "Noto Sans CJK KR", "Noto Sans CJK JP"):
        if name in have:
            rcParams["font.family"] = name
            rcParams["axes.unicode_minus"] = False
            return korean
    return english


def save_json(path, data):
    """빈칸 없이 저장해 파일을 작게 한다."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    print(f"저장: {path.relative_to(ROOT) if path.is_relative_to(ROOT) else path} ({path.stat().st_size / 1000:.1f} KB)")
