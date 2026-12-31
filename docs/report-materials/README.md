# 보고서 재료

보고서를 쓸 때 가져다 쓸 재료를 모았다. 보고서 자체는 여기 없다. 바로 실행: https://bellcircle00.github.io/hyphen-/

| 파일 | 내용 |
|---|---|
| [features.md](features.md) | 기능마다 무엇을 / 왜 / 어떻게 |
| [feedback-log.md](feedback-log.md) | 1차·2차 피드백과 반영한 내용, 전후 사진 |
| [summer-school.md](summer-school.md) | 방사선 여름학교 발표의 문제 제기, 단계별 XR, 기대한 점과 게임의 차이 |
| [sources.md](sources.md) | 출처 표와 "확인 필요" 목록(자동으로 만든다) |
| [checklist.md](checklist.md) | 동아리원이 실제 휴대폰으로 볼 점검 목록 |
| [screens/](screens/) | 휴대폰 크기 화면 사진 23장 |

설문 결과는 아직 없다. 구글 폼으로 응답을 모은 뒤([docs/survey-setup.md](../survey-setup.md)) [analysis/](../../analysis/README.md)로 분석한다. **`가짜데이터_보고서사용금지_`로 시작하는 파일은 보고서에 쓰지 않는다.**

## 화면 사진
Chromium의 휴대폰 흉내(390×844 px, 2배 밀도)로 찍었다. 실제 휴대폰에서 찍은 사진이 아니다. 보고서에는 "휴대폰 크기 화면"이라고 쓴다.

| 사진 | 화면 |
|---|---|
| [01-home](screens/01-home.jpg) | 첫 화면 |
| [02-survey](screens/02-survey.jpg) | 시작 전 설문과 익명 안내 |
| [03-xr-card](screens/03-xr-card.jpg), [18-learn-xr](screens/18-learn-xr.jpg) | XR이 뭐예요? 카드와 배우기의 견주는 그림 |
| [03-dose-card1](screens/03-dose-card1.jpg), [2](screens/03-dose-card2.jpg), [3](screens/03-dose-card3.jpg) | 선량이 뭐예요? 30초 설명 카드 3장 |
| [04-tour](screens/04-tour.jpg) | 평상시 견학, 건물 설명 |
| [05-white](screens/05-white.jpg) | 백색비상 |
| [06-blue](screens/06-blue.jpg) | 청색비상, 팀원 앞 |
| [06-blue-wide](screens/06-blue-wide.jpg) | 가로로 든 휴대폰(844×390)의 청색비상 |
| [07-red](screens/07-red.jpg), [07-red-wind](screens/07-red-wind.jpg) | 적색비상, 바람이 바뀌었다는 방송 |
| [08-learn](screens/08-learn.jpg), [09-learn-dose](screens/09-learn-dose.jpg) | 방사선 바로 알기, 양과 단위 |
| [10-myth](screens/10-myth.jpg) | 오해 vs 사실 카드 |
| [11-phone](screens/11-phone.jpg) | 전화 연습 |
| [12-quiz](screens/12-quiz.jpg) | 퀴즈 |
| [13-record](screens/13-record.jpg) | 내 기록. **별과 점수는 사진을 찍으려고 넣은 본보기 값이다** |
| [14-wind](screens/14-wind.jpg) | 바람과 대피 |
| [15-learn-plant](screens/15-learn-plant.jpg) | 원자력발전소: 건물이 하는 일 |
| [16-sources](screens/16-sources.jpg) | 출처 모음 |
| [17-learn-color](screens/17-learn-color.jpg) | 보이지 않는 방사선을 색으로 본다면: 짧은 길과 덜 받는 길 |

훈련 사진 04~07은 장면이 잘 보이는 자리로 주인공을 옮겨 찍었다. 화면의 선량은 모두 게임용 가상 값이고, 청색·적색의 불과 연기는 긴장감을 위한 연출이다. 사진 설명에 함께 적는다.

## 보고서에 쓸 수 있는 숫자
모두 저장소에서 다시 잴 수 있는 값이다.

| 무엇 | 값 | 근거 |
|---|---|---|
| 휴대폰 훈련 화면의 글 상자(390×844) | 5~7개 → 2개 | [docs/screens](../screens/README.md) |
| 휴대폰 훈련 화면의 글자 수(다섯 장면) | 127~208자 → 37~64자 | 같은 문서 |
| 가장 작은 글자 | 11.7 px → 14 px | 같은 문서 |
| 50자가 넘는 문장 | 101개 → 0개 | [docs/easy-words.md](../easy-words.md), `tests/plain.test.js` |
| 접지 않은 글에 풀이 없이 나오는 식과 기호 | 20곳 → 0곳 | [docs/easy-words.md](../easy-words.md) |
| 원문을 열어 대조한 기관 자료 | 81개 | [sources.md](sources.md) |
| 배우기의 갈래, 오해 카드, 전화 상황, 퀴즈 | 8갈래, 6장, 11통, 8문제 | `data/` |
| 자동 시험 | 웹 85개, 설문 분석 5개 | `node --test tests/*.test.js`, `python analysis/test_analysis.py` |
| 처음 받는 용량(압축 전) | 첫 화면 약 0.6 MB, 훈련까지 약 4.2 MB | 로컬 서버에서 잰 값 |

글자가 줄어든 것은 화면이 단순해졌다는 뜻이지, 이해가 늘었다는 증거는 아니다. 이해가 늘었는지는 설문으로 본다.

## 쓸 때 주의할 것
- 설문 결과가 없는 동안 "효과가 있었다"고 쓰지 않는다.
- 게임의 선량, 벽의 효과, 연기는 단순하게 만든 가상 모형이다. 가정과 한계는 [docs/model-review.md](../model-review.md)에 있다.
- "확인 필요"에 있는 값은 보고서에 쓰기 전에 원문을 찾는다.
- 원자력 분야 전문가의 검토는 아직 받지 않았다. 전화 해설과 시설 설명은 교수님이나 전공자에게 확인을 부탁한다.
