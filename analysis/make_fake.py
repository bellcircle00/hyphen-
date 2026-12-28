"""분석 프로그램을 시험할 가짜 설문 응답을 만든다. 실제 사람의 답이 아니므로 보고서에 쓰지 않는다.

실행:  python analysis/make_fake.py            (사람 수를 바꾸려면 --n 20)
결과:  analysis/fake/가짜데이터_보고서사용금지_pre.csv, …_post.csv
참여번호가 모두 FAKE로 시작하므로, 파일 이름을 바꿔도 분석 결과의 제목에 '가짜 데이터 — 보고서 사용 금지'가 붙는다.
"""
import argparse
import random

import pandas as pd

from survey_analysis import FAKE_FILE, ROOT, fields, survey


def make(n, seed):
    """폼에서 내려받은 것과 같은 모양의 표 두 개. 점수는 주사위로 정하므로 아무 뜻이 없다. 전후의 변화도 오르는 쪽과 내리는 쪽이 똑같이 나오게 했다"""
    sv, dice = survey(), random.Random(seed)
    near = lambda v: max(1, min(5, v + dice.choice([-2, -1, -1, 0, 0, 1, 1, 2])))
    pre, post = [], []
    for i in range(n):
        code, base = f'FAKE-{i + 1:02d}', {}
        for q in range(len(sv['items'])):
            base[f'q{q + 1}'] = dice.randint(1, 5)
        a = {'code': code, **base, **{f'ox{k + 1}': dice.choice('OX') for k in range(len(sv['ox']))}, **{f['id']: dice.choice(f['options']) for f in sv['pre']['ask']}}
        b = {'code': code, **{k: near(v) for k, v in base.items()}, **{f'ox{k + 1}': dice.choice('OX') for k in range(len(sv['ox']))},
             'easy': dice.randint(2, 5), 'look': dice.randint(2, 5), 'best': dice.choice(['가짜 답: 오해 카드', '가짜 답: 전화 연습', '']), 'hard': dice.choice(['가짜 답: 단위', '', ''])}
        if i != 1:
            pre.append(a)      # 2번은 사후만 있는 사람
        if i not in (4, 7):
            post.append(b)     # 5번과 8번은 사전만 있는 사람
    post.append({**post[0], 'easy': 5})  # 1번은 사후를 두 번 보낸 사람
    out = []
    for kind, rows in (('pre', pre), ('post', post)):
        F = fields(sv, kind)
        d = pd.DataFrame(rows)[list(F)].rename(columns=F)
        d.insert(0, '타임스탬프', [f'2000/01/01 {9 + k // 60}:{k % 60:02d}:00 오전 GMT+9' for k in range(len(d))])
        out.append(d)
    return out


if __name__ == '__main__':
    a = argparse.ArgumentParser(description='가짜 설문 응답 만들기')
    a.add_argument('--n', type=int, default=15)
    a.add_argument('--seed', type=int, default=7)
    o = a.parse_args()
    folder = ROOT / 'analysis' / 'fake'
    folder.mkdir(exist_ok=True)
    for name, d in zip(('pre', 'post'), make(max(9, o.n), o.seed)):
        d.to_csv(folder / f'{FAKE_FILE}{name}.csv', index=False, encoding='utf-8-sig')
        print(folder / f'{FAKE_FILE}{name}.csv', len(d), '줄')
