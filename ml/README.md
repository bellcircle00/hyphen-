# 신경망 학습 (`ml/`)

"원자력과 AI" 화면에 쓰는 신경망을 여기서 학습한다. 웹페이지는 학습하지 않고, 여기서 내보낸 가중치를 `js/nn.js`로 계산만 한다. 그래서 **웹페이지를 여는 데는 파이썬이 필요 없다.** 모델을 다시 학습할 때만 쓴다.

## 실행하는 두 가지 방법

### 1. Colab (설치 없음)
[Colab에서 열기](https://colab.research.google.com/github/bellcircle00/hyphen-/blob/main/ml/hyphen_ml.ipynb)를 누르고 칸을 위에서부터 차례로 실행한다. torch, numpy, matplotlib이 이미 들어 있다. 구글 로그인이 필요하다.

### 2. 내 컴퓨터
Python 3.10 이상이 필요하다. 저장소 폴더에서 차례로 실행한다.

```bash
python -m venv .venv
```

윈도우(PowerShell):

```bash
.venv\Scripts\Activate.ps1
```

맥, 리눅스:

```bash
source .venv/bin/activate
```

그다음은 같다.

```bash
pip install -r ml/requirements.txt
```

```bash
python ml/make_reference.py
```

```bash
python ml/decay_heat.py
```

```bash
python ml/diagnosis.py
```

리눅스에서는 torch가 그래픽카드용 파일까지 함께 받아 몇 GB가 된다. 이 폴더의 모델은 작아서 그래픽카드가 필요 없다.

## 파일
| 파일 | 하는 일 |
|---|---|
| `common.py` | 씨앗 고정, 손잡이 수 세기, 가중치를 JSON으로 내보내기 |
| `make_reference.py` | 웹 계산기가 파이썬과 같은 답을 내는지 시험할 자료를 만든다 |
| `decay_heat.py` | 붕괴열 곡선을 배우는 신경망(강의자료 9주차 123~126쪽). `--compare`를 붙이면 설정 여덟 가지의 결과를 견준다 |
| `diagnosis.py` | 신호 6개로 정상·LOCA·SGTR을 가리는 신경망(강의자료 9주차 87쪽). 합성 데이터도 여기서 만들고, 감시기가 낯선 사고와 센서 고장을 얼마나 잡는지 잰다 |
| `hyphen_ml.ipynb` | 위 스크립트를 Colab에서 돌리는 노트북 |
| `out/` | 시험용 기대 출력(`reference.json`, `diagnosis_check.json`)과 학습 곡선 그림. 웹 화면은 읽지 않는다 |

## 배운 모델
| 모델 | 신경망 | 손잡이 | 실제로 잰 성능 |
|---|---|---|---|
| 붕괴열 `data/ai/decay.json` | 1 → 16 → 16 → 1, tanh | (1×16+16) + (16×16+16) + (16×1+1) = 321 | 학습 범위(1~10⁴초) 안 401곳의 최대 오차 0.38%, 범위 밖 10⁵초 −8.5%, 10⁶초 −54.7% |
| 사고 진단 `data/ai/diagnosis.json` | 6 → 16(ReLU) → 3(소프트맥스) | (6×16+16) + (16×3+3) = 163 | 시험 450개에서 98.4%(씨앗 0~9는 98.2~99.6%). 틀린 7개는 모두 사고를 '정상'으로 본 것 |

씨앗을 고정했으므로 같은 판의 torch로 다시 돌리면 같은 가중치가 나온다. 판이나 컴퓨터가 다르면 끝자리가 달라질 수 있고, 학습 범위 밖의 값은 크게 달라질 수 있다.

## 가중치 JSON의 짜임
| 이름 | 뜻 |
|---|---|
| `input` | 입력의 크기. `[6]`은 숫자 6개, `[1,16,16]`은 16×16 그림 한 장 |
| `norm` | 입력 다듬기: (log₁₀ 또는 그대로 − `sub`) ÷ `div` |
| `familiar` | 배운 종류마다의 평균과 흩어짐(공분산의 역행렬), 거리의 한계 `limit`. 신호 하나하나는 범위 안이라도 조합이 낯설면 감시기가 켜진다 |
| `range` | 학습한 입력의 범위. 이 밖의 입력에는 답을 믿지 말라는 표시를 띄운다 |
| `layers` | 층의 종류와 가중치 `w`, 편향 `b`(유효숫자 6자리) |
| `meta` | 손잡이 수, 씨앗, 만든 날짜, torch 판, 실제로 잰 검증·시험 성능 |

## 바꾼 뒤에는
```bash
node --test tests/*.test.js
```
`tests/nn.test.js`가 웹 계산기의 답을 층마다 파이썬의 답과 견준다(허용 오차 0.0001).
