"""설문 분석: 구글 폼에서 내려받은 사전·사후 CSV를 참여번호로 짝지어 전후를 견준다.

실행:  python analysis/survey_analysis.py --pre analysis/data/pre.csv --post analysis/data/post.csv
       python analysis/survey_analysis.py --device hyphen-survey.csv     (앱의 '엑셀용 파일(CSV)로 저장'으로 받은 파일)
결과:  analysis/out/ 에 result.md(표), scale.png(5점 문항), ox.png(O/X 문항)

문항과 정답은 웹페이지와 같은 data/quiz.json에서 읽는다. 그래서 문항을 바꿔도 이 파일은 고치지 않아도 된다.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import matplotlib
if 'ipykernel' not in sys.modules:
    matplotlib.use('Agg')  # 창을 띄우지 않고 그림 파일만 만든다
import matplotlib.pyplot as plt
import pandas as pd
from matplotlib import font_manager

ROOT = Path(__file__).resolve().parent.parent
FAKE = '가짜 데이터 — 보고서 사용 금지'
FAKE_FILE = '가짜데이터_보고서사용금지_'          # 가짜 데이터로 만든 파일 이름의 앞부분
COLOR = {'전': '#257de0', '후': '#f47230'}          # 색각 이상이 있어도 구별되는 두 색
BOLD = [False]                                      # 고른 글꼴에 굵은 글씨가 있는지
INK, SUB, LINE = '#191919', '#666666', '#d9d9d9'    # 글자, 보조 글자, 가는 선


# ── 1. 읽고 짝짓기 ─────────────────────────────────────────────
def survey():
    return json.loads((ROOT / 'data' / 'quiz.json').read_text(encoding='utf-8'))['survey']


def fields(sv, kind):
    """폼의 칸 이름(q1, ox1 …)과 질문 글을 짝지은 사전. js/survey.js의 fields()와 같다"""
    f = {'code': '참여번호'}
    f.update({f'q{i + 1}': t for i, t in enumerate(sv['items'])})
    f.update({f'ox{i + 1}': o['text'] for i, o in enumerate(sv['ox'])})
    f.update({a['id']: a['text'] for a in sv[kind]['ask']})
    return f


def plain(text):
    """질문을 견줄 때 쓰는 글: 앞의 번호, 빈칸, 문장부호를 뺀다"""
    return re.sub(r'[\s.,?!·*]', '', re.sub(r'^\s*\d+\s*[.)]\s*', '', str(text)))


def load_form(path, kind, sv):
    """구글 폼의 CSV 하나를 읽어 칸 이름을 q1, ox1 … 로 바꾼다"""
    raw = pd.read_csv(path, dtype=str, encoding='utf-8-sig')
    where = {plain(c): c for c in raw.columns}
    out, missing = {}, []
    for key, text in fields(sv, kind).items():
        if plain(text) in where:
            out[key] = raw[where[plain(text)]]
        else:
            missing.append(text)
    if missing:
        raise SystemExit(f'{path}에서 이 질문을 찾지 못했다(폼의 질문이 data/quiz.json과 다르다):\n  ' + '\n  '.join(missing))
    return clean(pd.DataFrame(out), sv)


def load_device(path, sv):
    """앱에서 내려받은 CSV 하나에는 전과 후가 한 줄에 있다. 둘로 나눈다"""
    raw = pd.read_csv(path, dtype=str, encoding='utf-8-sig')
    parts = []
    for kind, head in (('pre', '전_'), ('post', '후_')):
        out = {'code': raw['참여번호']}
        for key, text in fields(sv, kind).items():
            if key == 'code':
                continue
            name = sv['keys'][int(key[1:]) - 1] if re.fullmatch(r'q\d', key) else 'OX' + key[2:] if key.startswith('ox') else text
            out[key] = raw[head + name]
        d = pd.DataFrame(out)
        parts.append(clean(d[d['q1'].notna()], sv))  # 그 설문에 답하지 않은 줄은 뺀다
    return parts


def clean(d, sv):
    """참여번호의 빈칸과 소문자를 고르고, 점수를 숫자로 바꾼다. 1~5가 아닌 값은 빈 답으로 본다"""
    d = d.copy()
    d['code'] = d['code'].fillna('').str.replace(r'\s', '', regex=True).str.upper()
    d = d[(d['code'] != '') & ~d['code'].str.startswith('TEST')]  # 폼을 이을 때 보낸 시험 응답은 뺀다
    for c in d.columns:
        if re.fullmatch(r'q\d+|easy|look', c):
            v = pd.to_numeric(d[c], errors='coerce')
            d[c] = v.where(v.between(1, 5))
        elif c.startswith('ox'):
            v = d[c].fillna('').str.strip().str.upper()
            d[c] = v.where(v.isin(['O', 'X']))
    return d.reset_index(drop=True)


def match(pre, post):
    """참여번호로 짝짓는다. 같은 번호가 여러 번이면 사전은 처음 것, 사후는 마지막 것을 쓴다"""
    a, b = pre.drop_duplicates('code', keep='first'), post.drop_duplicates('code', keep='last')
    pair = a.merge(b, on='code', suffixes=('_전', '_후'))
    count = {'사전 응답': len(pre), '사후 응답': len(post), '짝지은 사람': len(pair), '사전만 있어 뺀 사람': len(a) - len(pair),
             '사후만 있어 뺀 사람': len(b) - len(pair), '같은 번호로 겹쳐 뺀 응답': len(pre) - len(a) + len(post) - len(b)}
    return pair, count


# ── 2. 셈하기 ──────────────────────────────────────────────────
def signed_rank(diff):
    """대응표본 윌콕슨 부호순위 검정(양쪽 검정, 정확한 확률).

    1) 변화가 0인 사람은 뺀다.  2) 변화의 크기로 순위를 매긴다(같으면 평균 순위).
    3) 오른 사람의 순위 합 W+와 내린 사람의 순위 합 W-를 구한다.
    4) 변화가 없다면 부호는 동전 던지기와 같다. 부호의 모든 경우(2^n)를 세어, 지금만큼 치우칠 확률 p를 구한다.
    효과 크기 r은 (W+ - W-) / (W+ + W-)로, -1(모두 내림)에서 1(모두 오름) 사이다(순위 이연 상관).
    사람이 적고 같은 점수가 많아 정규분포로 어림하지 않는다.
    """
    d = [x for x in diff if x != 0]
    n = len(d)
    if n == 0:
        return {'n': 0, 'up': 0.0, 'down': 0.0, 'p': None, 'r': None}
    rank2 = [int(round(2 * r)) for r in pd.Series([abs(x) for x in d]).rank()]  # 평균 순위에 .5가 있어 2배로 센다
    total, up = sum(rank2), sum(r for r, x in zip(rank2, d) if x > 0)
    ways = [1] + [0] * total  # ways[s] = 순위 합이 s가 되는 부호의 경우의 수
    for r in rank2:
        for s in range(total, r - 1, -1):
            ways[s] += ways[s - r]
    low, high = sum(ways[:up + 1]), sum(ways[up:])
    return {'n': n, 'up': up / 2, 'down': (total - up) / 2, 'p': min(1.0, 2 * min(low, high) / 2 ** n), 'r': (2 * up - total) / total}


def scale_table(pair, sv):
    rows = []
    for i, text in enumerate(sv['items']):
        d = pair[[f'q{i + 1}_전', f'q{i + 1}_후']].dropna()
        a, b = d.iloc[:, 0], d.iloc[:, 1]
        t = signed_rank(list(b - a))
        rows.append({'문항': text, '역문항': i in sv['low'], '사람': len(d), '전 평균': a.mean(), '후 평균': b.mean(), '변화': (b - a).mean(),
                     '전 중앙값': a.median(), '후 중앙값': b.median(), '바뀐 사람': t['n'], 'W+': t['up'], 'W-': t['down'], 'p': t['p'], 'r': t['r']})
    return pd.DataFrame(rows)


def ox_table(pair, sv):
    rows = []
    for i, o in enumerate(sv['ox']):
        d = pair[[f'ox{i + 1}_전', f'ox{i + 1}_후']].dropna()
        a, b = d.iloc[:, 0] == o['answer'], d.iloc[:, 1] == o['answer']
        rows.append({'문항': o['text'], '정답': o['answer'], '사람': len(d), '전 맞힌 사람': int(a.sum()), '후 맞힌 사람': int(b.sum()),
                     '전 정답률': a.mean() * 100, '후 정답률': b.mean() * 100, '틀림→맞음': int((~a & b).sum()), '맞음→틀림': int((a & ~b).sum())})
    return pd.DataFrame(rows)


# ── 3. 그리기 ──────────────────────────────────────────────────
def korean_font():
    """한글 글꼴을 고른다. 없으면 글자가 네모로 나오므로 알려 준다"""
    have = {f.name for f in font_manager.fontManager.ttflist}
    for name in ('NanumGothic', 'Malgun Gothic', 'Apple SD Gothic Neo', 'AppleGothic', 'Noto Sans CJK KR', 'Noto Sans KR', 'Noto Sans CJK JP'):
        if name in have:
            plt.rcParams['font.family'] = name
            BOLD[0] = any(f.name == name and str(f.weight) in ('700', 'bold') for f in font_manager.fontManager.ttflist)
            break
    else:
        print('한글 글꼴이 없어 그림의 글자가 깨진다. Colab에서는 노트북의 글꼴 칸을 먼저 실행한다.', file=sys.stderr)
    plt.rcParams['axes.unicode_minus'] = False


def wrap(text, width=22):
    """긴 문항을 낱말 사이에서 두세 줄로 나눈다"""
    lines, now = [], ''
    for w in text.split():
        if now and len(now) + len(w) + 1 > width:
            lines.append(now)
            now = w
        else:
            now = (now + ' ' + w).strip()
    return '\n'.join(lines + [now])


def bars(labels, before, after, start, end, ticks, title, note, show, path, fake):
    """문항마다 전·후 막대 두 개를 나란히 그린다. 막대 끝에 값을 적는다"""
    n, thick, gap = len(labels), .26, .03
    fig, ax = plt.subplots(figsize=(9, 1.5 + .82 * n), dpi=200)
    for k, (name, values, side) in enumerate((('전', before, -1), ('후', after, 1))):
        y = [i + side * (thick / 2 + gap) for i in range(n)]
        ax.barh(y, [v - start for v in values], left=start, height=thick, color=COLOR[name], label=name, zorder=3)
        for yy, v in zip(y, values):
            ax.text(v + (end - start) * .012, yy, show(v), va='center', ha='left', fontsize=10, color=INK, zorder=4)
    ax.set_yticks(range(n), labels, fontsize=10.5, color=INK, linespacing=1.35)
    ax.invert_yaxis()
    ax.set_xlim(start, end)
    ax.set_xticks(*ticks, fontsize=9.5, color=SUB)
    ax.grid(axis='x', color=LINE, linewidth=.6, zorder=0)
    ax.tick_params(length=0)
    for s in ('top', 'right', 'bottom'):
        ax.spines[s].set_visible(False)
    ax.spines['left'].set_color(SUB)
    fig.legend(*ax.get_legend_handles_labels(), loc='upper right', bbox_to_anchor=(.985, .985), ncols=2, frameon=False, fontsize=10.5, handlelength=1, handleheight=1, labelcolor=INK)
    fig.text(.015, .975, (FAKE + '\n' if fake else '') + title, fontsize=13, fontweight='bold' if BOLD[0] else 'normal', color=INK, va='top', linespacing=1.5)
    fig.text(.015, .015, note, fontsize=9, color=SUB, va='bottom')
    top = 1 - (.75 if fake else .5) / fig.get_figheight()
    fig.tight_layout(rect=(0, .3 / fig.get_figheight(), 1, top))
    fig.savefig(path, facecolor='white')
    plt.close(fig)


# ── 4. 결과 문서 ───────────────────────────────────────────────
def md_table(rows):
    rows = [[str(x).replace('|', '/').replace('\n', ' ') for x in r] for r in rows]
    return '\n'.join(['| ' + ' | '.join(rows[0]) + ' |', '|' + '---|' * len(rows[0])] + ['| ' + ' | '.join(r) + ' |' for r in rows[1:]])


def p_text(p):
    return '-' if p is None else '<0.001' if p < .001 else f'{p:.3f}'


def report(pair, count, sv, scale, ox, fake, names):
    n = len(pair)
    L = ['소규모 참고 조사' + (' · ' + FAKE if fake else ''), '', '# 설문 결과', '']
    L += [f'- 전후 설문에 모두 답한 {n}명의 응답이다. 익명 참여번호로 짝지었다.',
          '- 쓰지 않은 사람들과 견준 것이 아니고, 참여자를 무작위로 뽑지도 않았다. 그래서 변화가 모두 이 프로그램 때문이라거나, 다른 사람들도 같을 것이라고 말할 수 없다.', '']
    L += ['## 응답 수', md_table([['구분', '수']] + [[k, v] for k, v in count.items()]), '']
    if n == 0:
        return '\n'.join(L + ['짝지은 응답이 없어 전후를 견주지 못했다. 참여번호가 두 파일에 같은 모양으로 있는지 확인한다.', ''])
    L += ['## 5점 문항(1 전혀 아니다 ~ 5 매우 그렇다)', md_table([['문항', '사람', '전 평균', '후 평균', '변화', '전 중앙값', '후 중앙값', '바뀐 사람', 'W+ / W-', 'p', '효과 크기 r']] + [
        [('**(역문항)** ' if r['역문항'] else '') + r['문항'], r['사람'], f"{r['전 평균']:.2f}", f"{r['후 평균']:.2f}", f"{r['변화']:+.2f}", f"{r['전 중앙값']:g}", f"{r['후 중앙값']:g}", r['바뀐 사람'], f"{r['W+']:g} / {r['W-']:g}", p_text(r['p']), '-' if r['r'] is None or pd.isna(r['r']) else f"{r['r']:+.2f}"] for r in scale.to_dict('records')]), '',
        f"![5점 문항의 전후 평균]({names['scale']})", '',
        '- **역문항**은 점수가 내려가는 쪽이 바라는 변화다. 다른 문항과 합쳐 평균을 내지 않는다.',
        '- p는 대응표본 윌콕슨 부호순위 검정(양쪽, 정확한 확률)의 값이다. 변화가 0인 사람은 빼고 셈한다.',
        '- r은 순위 이연 상관이다. -1은 바뀐 사람이 모두 내렸다는 뜻이고, 1은 모두 올랐다는 뜻이다.',
        f"- 문항 {len(scale)}개를 따로 검정했으므로, 실제로 변화가 없어도 우연히 p가 0.05보다 작은 문항이 나올 수 있다."]
    if scale['바뀐 사람'].min() < 6:
        L += ['- 바뀐 사람이 5명 이하인 문항은 모두 같은 쪽으로 바뀌어도 p가 0.05보다 작아질 수 없다.']
    L += ['', '## O/X 문항', md_table([['문항', '정답', '사람', '전 정답률', '후 정답률', '틀림→맞음', '맞음→틀림']] + [
        [r['문항'], r['정답'], r['사람'], f"{r['전 정답률']:.0f}% ({r['전 맞힌 사람']}명)", f"{r['후 정답률']:.0f}% ({r['후 맞힌 사람']}명)", r['틀림→맞음'], r['맞음→틀림']] for r in ox.to_dict('records')]), '',
        f"![O/X 문항의 전후 정답률]({names['ox']})", '']
    who = [[a['text'], ', '.join(f'{o} {int((pair[a["id"]] == o).sum())}명' for o in a['options'])] for a in sv['pre']['ask'] if a['id'] in pair]
    L += ['## 참여자', md_table([['항목', '사람 수']] + who), '']
    L += ['## 써 본 느낌(사후만)', md_table([['문항', '사람', '평균', '중앙값']] + [[a['text'], int(pair[a['id']].count()), f"{pair[a['id']].mean():.2f}", f"{pair[a['id']].median():g}"] for a in sv['post']['ask'] if a['type'] == 'scale']), '']
    for a in sv['post']['ask']:
        if a['type'] == 'text':
            said = [t.strip() for t in pair[a['id']].dropna() if t.strip()]
            L += [f"### {a['text']} ({len(said)}명)"] + [f"- {' '.join(t.split())}" for t in said] + ['']
    L += ['참여자에게 '결과는 통계로만 쓴다'고 약속했다. 주관식 답은 문장 그대로 옮기지 말고, 비슷한 답끼리 묶어 몇 명인지 적는다.', '']
    return '\n'.join(L)


def analyze(pre, post, out, sv=None):
    """짝짓기부터 저장까지 한 번에 한다. 노트북도 이 함수를 쓴다"""
    sv, out = sv or survey(), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    pair, count = match(pre, post)
    fake = any(c.startswith('FAKE') for d in (pre, post) for c in d['code'])
    head = FAKE_FILE if fake else ''
    names = {'scale': head + 'scale.png', 'ox': head + 'ox.png', 'md': head + 'result.md'}
    scale = ox = None
    if len(pair):
        korean_font()
        scale, ox = scale_table(pair, sv), ox_table(pair, sv)
        bars([wrap(('(역문항) ' if r['역문항'] else '') + r['문항']) for r in scale.to_dict('records')], scale['전 평균'], scale['후 평균'], 1, 5.3,
             ([1, 2, 3, 4, 5], ['1\n전혀 아니다', '2', '3\n보통이다', '4', '5\n매우 그렇다']), f'전후 평균 점수 ({len(pair)}명)',
             '소규모 참고 조사. 가장 낮은 점수가 1점이라 막대는 1에서 시작한다. 역문항은 내려가는 쪽이 바라는 변화다.', lambda v: f'{v:.1f}', out / names['scale'], fake)
        bars([wrap(r['문항']) + f"\n(정답 {r['정답']})" for r in ox.to_dict('records')], ox['전 정답률'], ox['후 정답률'], 0, 108,
             ([0, 25, 50, 75, 100], ['0%', '25%', '50%', '75%', '100%']), f'O/X 문항의 전후 정답률 ({len(pair)}명)', '소규모 참고 조사.', lambda v: f'{v:.0f}%', out / names['ox'], fake)
    (out / names['md']).write_text(report(pair, count, sv, scale, ox, fake, names), encoding='utf-8')
    return {'count': count, 'scale': scale, 'ox': ox, 'files': [out / f for k, f in names.items() if k == 'md' or len(pair)], 'fake': fake}


def main():
    a = argparse.ArgumentParser(description='사전·사후 설문 분석')
    a.add_argument('--pre', help='구글 폼에서 내려받은 사전 설문 CSV')
    a.add_argument('--post', help='구글 폼에서 내려받은 사후 설문 CSV')
    a.add_argument('--device', help="앱의 '엑셀용 파일(CSV)로 저장'으로 받은 파일")
    a.add_argument('--out', default=str(ROOT / 'analysis' / 'out'))
    o = a.parse_args()
    sv = survey()
    if o.device:
        pre, post = load_device(o.device, sv)
    elif o.pre and o.post:
        pre, post = load_form(o.pre, 'pre', sv), load_form(o.post, 'post', sv)
    else:
        a.error('--pre와 --post를 함께 적거나 --device를 적는다')
    r = analyze(pre, post, o.out, sv)
    if r['fake']:
        print('※', FAKE)
    for k, v in r['count'].items():
        print(f'{k}: {v}')
    print('만든 파일:', *r['files'], sep='\n  ')


if __name__ == '__main__':
    main()
