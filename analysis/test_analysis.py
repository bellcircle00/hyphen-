"""분석 프로그램의 시험.  실행: python analysis/test_analysis.py  (pandas, matplotlib이 있어야 한다)"""
import itertools
import random
import tempfile
import unittest
from pathlib import Path

import pandas as pd

import make_fake
import survey_analysis as A

SV = A.survey()


def by_hand(diff):
    """부호의 모든 경우를 하나씩 만들어 센 p. 순위 합을 나눠 세는 본 프로그램과 다른 방법이다"""
    d = [x for x in diff if x]
    size = sorted(abs(x) for x in d)
    rank = [sum(i + 1 for i, s in enumerate(size) if s == abs(x)) / size.count(abs(x)) for x in d]
    up, mid = sum(r for r, x in zip(rank, d) if x > 0), sum(rank) / 2
    sums = [sum(r for r, s in zip(rank, signs) if s) for signs in itertools.product((0, 1), repeat=len(d))]
    return sum(abs(s - mid) >= abs(up - mid) - 1e-9 for s in sums) / len(sums)


class Test(unittest.TestCase):
    def test_wilcoxon(self):
        dice = random.Random(1)
        for _ in range(60):
            d = [dice.randint(-3, 4) for _ in range(dice.randint(3, 11))]
            if any(d):
                self.assertAlmostEqual(A.signed_rank(d)['p'], by_hand(d), places=9, msg=str(d))
        r = A.signed_rank([1, 2, 3, 4, 5, 6])  # 여섯 명이 모두 오르면 2 / 2^6
        self.assertEqual((r['up'], r['down'], r['p'], r['r']), (21, 0, 2 / 64, 1))
        self.assertEqual(A.signed_rank([-1, -2, 0])['r'], -1)
        self.assertIsNone(A.signed_rank([0, 0])['p'])

    def test_scipy(self):
        try:
            from scipy.stats import wilcoxon
        except ImportError:
            self.skipTest('scipy가 없다')
        d = [1.5, -2.1, 3.2, 4.8, -0.3, 6.6, 7.1, 8.4, 9.9]  # 같은 크기와 0이 없으면 scipy의 정확한 검정과 같아야 한다
        self.assertAlmostEqual(A.signed_rank(d)['p'], wilcoxon(d, method='exact').pvalue, places=12)

    def test_match(self):
        make = lambda codes, q: A.clean(pd.DataFrame({'code': codes, 'q1': q}), SV)
        pair, n = A.match(make(['k7q2-31', 'A2B3-45', 'TEST-00', 'A2B3-45', 'C4D5-67'], ['5', '2', '1', '9', '3']), make(['A2B3-45', ' K7Q2-31 ', 'A2B3-45', 'Z9Z9-99'], ['1', '4', '3', '2']))
        self.assertEqual(n, {'사전 응답': 4, '사후 응답': 4, '짝지은 사람': 2, '사전만 있어 뺀 사람': 1, '사후만 있어 뺀 사람': 1, '같은 번호로 겹쳐 뺀 응답': 2})
        got = pair.set_index('code')
        self.assertEqual(tuple(got.loc['A2B3-45']), (2, 3))  # 사전은 처음 것, 사후는 마지막 것
        self.assertEqual(tuple(got.loc['K7Q2-31']), (5, 4))  # 소문자와 빈칸은 고쳐 읽는다

    def test_whole(self):
        with tempfile.TemporaryDirectory() as t:
            t, files = Path(t), []
            for kind, d in zip(('pre', 'post'), make_fake.make(15, 3)):
                d.columns = [f'{i}. {c}' if i else c for i, c in enumerate(d.columns)]  # 질문에 번호가 붙어도 찾는다
                d.to_csv(t / f'{kind}.csv', index=False, encoding='utf-8-sig')
                files.append(A.load_form(t / f'{kind}.csv', kind, SV))
            r = A.analyze(*files, t / 'out')
            text = (t / 'out' / (A.FAKE_FILE + 'result.md')).read_text(encoding='utf-8')
            self.assertTrue(text.startswith('소규모 참고 조사'))
            self.assertIn(A.FAKE, text.splitlines()[0])       # 파일 이름을 바꿔도 가짜라는 표시가 남는다
            self.assertTrue(all(f.name.startswith(A.FAKE_FILE) and f.stat().st_size > 500 for f in r['files']))
            self.assertEqual(r['count']['짝지은 사람'], 12)
            self.assertEqual(text.count('(역문항)'), 1)
            pair, _ = A.match(*files)
            self.assertAlmostEqual(r['scale'].iloc[0]['변화'], sum(b - a for a, b in zip(pair['q1_전'], pair['q1_후'])) / len(pair))
            self.assertEqual(r['ox'].iloc[1]['후 맞힌 사람'], sum(x == SV['ox'][1]['answer'] for x in pair['ox2_후']))

    def test_real_first_line_and_empty(self):
        with tempfile.TemporaryDirectory() as t:
            pre, post = (d.assign(참여번호=d['참여번호'].str.replace('FAKE', 'K7Q2')) for d in make_fake.make(12, 4))
            pre.to_csv(Path(t) / 'a.csv', index=False); post.to_csv(Path(t) / 'b.csv', index=False)
            a, b = A.load_form(Path(t) / 'a.csv', 'pre', SV), A.load_form(Path(t) / 'b.csv', 'post', SV)
            A.analyze(a, b, Path(t) / 'x')
            self.assertEqual((Path(t) / 'x' / 'result.md').read_text(encoding='utf-8').splitlines()[0], '소규모 참고 조사')
            b['code'] = 'NONE-' + b.index.astype(str)
            r = A.analyze(a, b, Path(t) / 'y')
            self.assertEqual(r['count']['짝지은 사람'], 0)
            self.assertIn('짝지은 응답이 없어', (Path(t) / 'y' / 'result.md').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
